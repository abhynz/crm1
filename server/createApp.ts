import cookieParser from "cookie-parser";
import cors from "cors";
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { v4 as uuidv4 } from "uuid";
import {
  activityToJson,
  adjustLeadFollowUpCount,
  applyLeadTouch,
  getActionQueues,
  getTodayActionQueue,
  getTomorrowActionQueue,
  initActivities,
  listActivities,
  persistNewLead,
  logProfileChanges,
} from "./activities.js";
import {
  requireAdmin,
  requireAuth,
  readSessionUser,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "./auth.js";
import {
  authenticateUser,
  createUserAccount,
  ensureUserSchema,
  listUsersPublic,
  syncUsersFromEnvForLogin,
  type SessionUser,
} from "./users.js";
import {
  deleteLead,
  getLead,
  initDb,
  listLeads,
  normalizeStatus,
  updateLead,
  type CallbackDueFilter,
  type LeadListQuery,
  type LeadRow,
  type LeadStatus,
} from "./db.js";
import {
  normalizeLeadSource,
  validateLeadInput,
  validateTouchInput,
} from "./validate.js";

function rowToJson(row: LeadRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    company: row.company,
    status: row.status,
    source: row.source,
    notes: row.notes,
    followUpCount: row.follow_up_count ?? 0,
    callbackAt: row.callback_at,
    lastFollowUpAt: row.last_follow_up_at,
    createdBy: row.created_by || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function canDeleteLead(user: SessionUser, row: LeadRow): boolean {
  if (user.isAdmin) return true;
  if (!row.created_by) return false;
  return row.created_by === user.username;
}

function parseListQuery(req: express.Request): LeadListQuery {
  const search =
    typeof req.query.search === "string" ? req.query.search : undefined;

  let status: LeadStatus[] | undefined;
  if (typeof req.query.status === "string" && req.query.status.trim()) {
    status = req.query.status
      .split(",")
      .map((s) => normalizeStatus(s.trim()))
      .filter(Boolean);
  }

  const callbackDueRaw =
    typeof req.query.callbackDue === "string"
      ? req.query.callbackDue.trim()
      : "";
  const allowedDue: CallbackDueFilter[] = [
    "overdue",
    "today",
    "upcoming",
    "has_callback",
  ];
  const callbackDue = allowedDue.includes(callbackDueRaw as CallbackDueFilter)
    ? (callbackDueRaw as CallbackDueFilter)
    : undefined;

  const callbackFrom =
    typeof req.query.callbackFrom === "string"
      ? req.query.callbackFrom.trim()
      : undefined;
  const callbackTo =
    typeof req.query.callbackTo === "string"
      ? req.query.callbackTo.trim()
      : undefined;
  const createdFrom =
    typeof req.query.createdFrom === "string"
      ? req.query.createdFrom.trim()
      : undefined;
  const createdTo =
    typeof req.query.createdTo === "string"
      ? req.query.createdTo.trim()
      : undefined;
  const approachedFrom =
    typeof req.query.approachedFrom === "string"
      ? req.query.approachedFrom.trim()
      : undefined;
  const approachedTo =
    typeof req.query.approachedTo === "string"
      ? req.query.approachedTo.trim()
      : undefined;

  const sortByCallback =
    req.query.sortByCallback === "1" ||
    req.query.sortByCallback === "true" ||
    Boolean(callbackDue);

  const sourceRaw =
    typeof req.query.source === "string" ? req.query.source.trim() : "";
  const source = sourceRaw ? normalizeLeadSource(sourceRaw) : undefined;

  return {
    search,
    status,
    callbackDue,
    callbackFrom,
    callbackTo,
    createdFrom,
    createdTo,
    approachedFrom,
    approachedTo,
    sortByCallback,
    source,
  };
}

async function actionQueueToJson(
  queue: Awaited<ReturnType<typeof getTodayActionQueue>>
) {
  return queue.map((item) => ({
    priority: item.priority,
    reason: item.reason,
    title: item.title,
    subtitle: item.subtitle,
    lead: rowToJson(item.lead),
  }));
}

let appReady: Promise<Express> | null = null;
let dataLayerReady: Promise<void> | null = null;

const DB_STARTUP_MS = 8_000;

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

function ensureDataLayer(): Promise<void> {
  if (!dataLayerReady) {
    dataLayerReady = withTimeout(
      (async () => {
        await ensureUserSchema();
        await initDb();
        await initActivities();
      })(),
      DB_STARTUP_MS,
      "Database startup timed out. Check TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel, and use a Turso region close to your users."
    ).catch((err) => {
      dataLayerReady = null;
      throw err;
    });
  }
  return dataLayerReady;
}

export async function createApp(): Promise<Express> {
  if (appReady) return appReady;

  appReady = (async () => {
    const app = express();
    app.use(
      cors({
        origin: true,
        credentials: true,
      })
    );
    app.use(cookieParser());
    app.use(express.json({ limit: "256kb" }));

    const api = express.Router();

    api.get("/health", (_req, res) => {
      res.json({ ok: true });
    });

    api.post("/auth/login", async (req, res) => {
      try {
        const username =
          typeof req.body?.username === "string" ? req.body.username : "";
        const password =
          typeof req.body?.password === "string" ? req.body.password : "";
        await syncUsersFromEnvForLogin();
        const user = await authenticateUser(username, password);
        if (!user) {
          res.status(401).json({ error: "Invalid username or password." });
          return;
        }
        const token = signSession(user);
        res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
        res.json({
          ok: true,
          username: user.username,
          role: user.role,
          isAdmin: user.isAdmin,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : "Login unavailable.",
        });
      }
    });

    api.post("/auth/logout", (_req, res) => {
      res.clearCookie(SESSION_COOKIE, { path: "/" });
      res.json({ ok: true });
    });

    api.get("/auth/me", (req, res) => {
      try {
        const token = req.cookies?.[SESSION_COOKIE];
        const user = token ? readSessionUser(token) : null;
        if (!user) {
          res.status(401).json({ authenticated: false });
          return;
        }
        res.json({
          authenticated: true,
          username: user.username,
          role: user.role,
          isAdmin: user.isAdmin,
        });
      } catch {
        res.status(401).json({ authenticated: false });
      }
    });

    api.use(async (_req, res, next) => {
      try {
        await ensureDataLayer();
        next();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Database unavailable.";
        res.status(500).json({ error: message });
      }
    });

    api.use(requireAuth);

    api.get("/users", requireAdmin, async (_req, res, next) => {
      try {
        res.json(await listUsersPublic());
      } catch (e) {
        next(e);
      }
    });

    api.post("/users", requireAdmin, async (req, res, next) => {
      try {
        const username =
          typeof req.body?.username === "string" ? req.body.username : "";
        const password =
          typeof req.body?.password === "string" ? req.body.password : "";
        const roleRaw =
          typeof req.body?.role === "string" ? req.body.role.trim() : "user";
        await createUserAccount({
          username,
          password,
          role: roleRaw === "admin" ? "admin" : "user",
        });
        res.status(201).json({ ok: true });
      } catch (e) {
        if (e instanceof Error && e.message) {
          res.status(400).json({ error: e.message });
          return;
        }
        next(e);
      }
    });

    api.get("/actions/queues", async (_req, res, next) => {
      try {
        const queues = await getActionQueues();
        res.json({
          today: await actionQueueToJson(queues.today),
          tomorrow: await actionQueueToJson(queues.tomorrow),
        });
      } catch (e) {
        next(e);
      }
    });

    api.get("/actions/today", async (_req, res, next) => {
      try {
        res.json(await actionQueueToJson(await getTodayActionQueue()));
      } catch (e) {
        next(e);
      }
    });

    api.get("/actions/tomorrow", async (_req, res, next) => {
      try {
        res.json(await actionQueueToJson(await getTomorrowActionQueue()));
      } catch (e) {
        next(e);
      }
    });

    api.get("/leads", async (req, res, next) => {
      try {
        const rows = await listLeads(parseListQuery(req));
        res.json(rows.map(rowToJson));
      } catch (e) {
        next(e);
      }
    });

    api.get("/leads/:id", async (req, res, next) => {
      try {
        const row = await getLead(req.params.id);
        if (!row) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        const history = (await listActivities(req.params.id)).map(activityToJson);
        res.json({ ...rowToJson(row), history });
      } catch (e) {
        next(e);
      }
    });

    api.post("/leads", async (req, res, next) => {
      try {
        const validated = validateLeadInput(req.body ?? {});
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        const now = new Date().toISOString();
        const d = validated.data;
        const row: LeadRow = {
          id: uuidv4(),
          name: d.name,
          email: d.email,
          phone: d.phone,
          company: d.company,
          status: d.status as LeadRow["status"],
          source: d.source,
          notes: d.notes,
          follow_up_count: 0,
          callback_at: d.callbackAt ?? null,
          last_follow_up_at: null,
          created_by: req.user!.username,
          created_at: now,
          updated_at: now,
        };
        await persistNewLead(row);
        res.status(201).json(rowToJson(row));
      } catch (e) {
        next(e);
      }
    });

    api.put("/leads/:id", async (req, res, next) => {
      try {
        const existing = await getLead(req.params.id);
        if (!existing) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        const validated = validateLeadInput(req.body ?? {}, true);
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        const d = validated.data;
        const row: LeadRow = {
          id: existing.id,
          name: d.name || existing.name,
          email: d.email ?? existing.email,
          phone: d.phone ?? existing.phone,
          company: d.company ?? existing.company,
          status: existing.status,
          source:
            typeof req.body?.source === "string" ? d.source : existing.source,
          notes:
            typeof req.body?.notes === "string" ? d.notes : existing.notes,
          follow_up_count: existing.follow_up_count ?? 0,
          callback_at: existing.callback_at,
          last_follow_up_at: existing.last_follow_up_at,
          created_by: existing.created_by,
          created_at: existing.created_at,
          updated_at: new Date().toISOString(),
        };
        if (!row.name.trim()) {
          res.status(400).json({ error: "Name is required." });
          return;
        }

        const changed: Record<string, string> = {};
        if (row.name !== existing.name) changed.name = row.name;
        if (row.email !== existing.email)
          changed.email = row.email || "(cleared)";
        if (row.phone !== existing.phone)
          changed.phone = row.phone || "(cleared)";
        if (row.company !== existing.company)
          changed.company = row.company || "(cleared)";
        if (row.source !== existing.source)
          changed.source = row.source || "(cleared)";
        if (row.notes !== existing.notes)
          changed.notes = row.notes ? "(updated)" : "(cleared)";

        await updateLead(row);
        await logProfileChanges(existing, row, changed);
        res.json(rowToJson(row));
      } catch (e) {
        next(e);
      }
    });

    api.post("/leads/:id/touch", async (req, res, next) => {
      try {
        const validated = validateTouchInput(req.body ?? {});
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        const updated = await applyLeadTouch(req.params.id, validated.data);
        if (!updated) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        const history = (await listActivities(req.params.id)).map(activityToJson);
        res.json({ ...rowToJson(updated), history });
      } catch (e) {
        next(e);
      }
    });

    api.post("/leads/:id/follow-up", async (req, res, next) => {
      try {
        const note =
          typeof req.body?.note === "string" ? req.body.note : undefined;
        const updated = await applyLeadTouch(req.params.id, {
          note,
          countAsFollowUp: true,
        });
        if (!updated) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        res.json(rowToJson(updated));
      } catch (e) {
        next(e);
      }
    });

    api.post("/leads/:id/follow-up-count", async (req, res, next) => {
      try {
        const raw = req.body?.delta;
        const delta =
          raw === 1 || raw === "1" ? 1 : raw === -1 || raw === "-1" ? -1 : NaN;
        if (Number.isNaN(delta)) {
          res.status(400).json({ error: "delta must be 1 or -1." });
          return;
        }
        const updated = await adjustLeadFollowUpCount(req.params.id, delta);
        if (!updated) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        const history = (await listActivities(req.params.id)).map(activityToJson);
        res.json({ ...rowToJson(updated), history });
      } catch (e) {
        if (e instanceof Error && e.message) {
          res.status(400).json({ error: e.message });
          return;
        }
        next(e);
      }
    });

    api.delete("/leads/:id", async (req, res, next) => {
      try {
        const existing = await getLead(req.params.id);
        if (!existing) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        const user = req.user!;
        if (!canDeleteLead(user, existing)) {
          res.status(403).json({
            error: "You can only delete leads you created. Ask admin to remove this lead.",
          });
          return;
        }
        const changes = await deleteLead(req.params.id);
        if (changes === 0) {
          res.status(404).json({ error: "Lead not found." });
          return;
        }
        res.status(204).send();
      } catch (e) {
        next(e);
      }
    });

    api.use(
      (
        _err: unknown,
        _req: Request,
        res: Response,
        _next: NextFunction
      ) => {
        console.error(_err);
        res.status(500).json({ error: "Server error." });
      }
    );

    app.use("/api", api);

    if (process.env.VERCEL) {
      void ensureDataLayer().catch((e) =>
        console.error("DB warmup failed:", e)
      );
    }

    return app;
  })();

  return appReady;
}