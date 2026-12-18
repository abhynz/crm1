import type { InArgs } from "@libsql/client";
import { v4 as uuidv4 } from "uuid";
import {
  CLOSED_STATUSES,
  getLead,
  mapLead,
  type LeadRow,
  type LeadStatus,
  normalizeStatus,
} from "./db.js";
import { exec, queryRows, runBatch } from "./sql.js";

export type ActivityType =
  | "created"
  | "status_change"
  | "note"
  | "callback_scheduled"
  | "callback_cleared"
  | "follow_up"
  | "profile_updated";

export interface ActivityRow {
  id: string;
  lead_id: string;
  type: ActivityType;
  created_at: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  callback_at: string | null;
  meta: string | null;
}

export interface ActivityTouchInput {
  status?: string;
  callbackAt?: string | null;
  note?: string;
  countAsFollowUp?: boolean;
}

export interface TodayActionItem {
  priority: number;
  reason: string;
  title: string;
  subtitle: string;
  lead: LeadRow;
}

function mapActivity(row: Record<string, unknown>): ActivityRow {
  return {
    id: String(row.id),
    lead_id: String(row.lead_id),
    type: row.type as ActivityType,
    created_at: String(row.created_at),
    from_status: row.from_status ? String(row.from_status) : null,
    to_status: row.to_status ? String(row.to_status) : null,
    note: row.note ? String(row.note) : null,
    callback_at: row.callback_at ? String(row.callback_at) : null,
    meta: row.meta ? String(row.meta) : null,
  };
}

let activitiesReady: Promise<void> | null = null;

export async function initActivities(): Promise<void> {
  if (!activitiesReady) {
    activitiesReady = (async () => {
      await runBatch([
        {
          sql: `CREATE TABLE IF NOT EXISTS lead_activities (
            id TEXT PRIMARY KEY,
            lead_id TEXT NOT NULL,
            type TEXT NOT NULL,
            created_at TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            note TEXT,
            callback_at TEXT,
            meta TEXT,
            FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
          )`,
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_activities_lead ON lead_activities(lead_id)",
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_activities_created ON lead_activities(created_at)",
        },
      ]);
      if (!process.env.VERCEL) {
        await backfillCreatedEvents();
      }
    })();
  }
  await activitiesReady;
}

async function backfillCreatedEvents() {
  const missing = await queryRows(
    `SELECT l.id, l.created_at, l.status FROM leads l
     WHERE NOT EXISTS (
       SELECT 1 FROM lead_activities a WHERE a.lead_id = l.id AND a.type = 'created'
     )`
  );

  const statements = missing.map((row) => ({
    sql: `INSERT INTO lead_activities (id, lead_id, type, created_at, from_status, to_status, note, callback_at, meta)
          VALUES (?, ?, 'created', ?, NULL, ?, 'Lead added to CRM', NULL, NULL)`,
    args: [
      uuidv4(),
      String(row.id),
      String(row.created_at),
      String(row.status),
    ] as InArgs,
  }));
  await runBatch(statements);
}

export function activityToJson(row: ActivityRow) {
  return {
    id: row.id,
    leadId: row.lead_id,
    type: row.type,
    createdAt: row.created_at,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    note: row.note,
    callbackAt: row.callback_at,
    meta: row.meta ? (JSON.parse(row.meta) as Record<string, string>) : null,
  };
}

export async function listActivities(leadId: string): Promise<ActivityRow[]> {
  const rows = await queryRows(
    `SELECT * FROM lead_activities WHERE lead_id = ? ORDER BY datetime(created_at) DESC`,
    [leadId]
  );
  return rows.map(mapActivity);
}

async function insertActivity(
  leadId: string,
  type: ActivityType,
  fields: {
    fromStatus?: string | null;
    toStatus?: string | null;
    note?: string | null;
    callbackAt?: string | null;
    meta?: Record<string, string> | null;
    createdAt?: string;
  }
) {
  const now = fields.createdAt ?? new Date().toISOString();
  await exec(
    `INSERT INTO lead_activities (id, lead_id, type, created_at, from_status, to_status, note, callback_at, meta)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuidv4(),
      leadId,
      type,
      now,
      fields.fromStatus ?? null,
      fields.toStatus ?? null,
      fields.note ?? null,
      fields.callbackAt ?? null,
      fields.meta ? JSON.stringify(fields.meta) : null,
    ]
  );
}

function appendLeadNotes(existing: string, line: string): string {
  return existing ? `${existing}\n${line}` : line;
}

export async function logLeadCreated(lead: LeadRow): Promise<void> {
  await insertActivity(lead.id, "created", {
    toStatus: lead.status,
    note: lead.notes?.trim() || "Lead added to CRM",
    callbackAt: lead.callback_at,
    createdAt: lead.created_at,
  });
}

/** Single Turso round-trip for new lead + created activity. */
export async function persistNewLead(row: LeadRow): Promise<void> {
  const activityId = uuidv4();
  const createdNote = row.notes?.trim() || "Lead added to CRM";
  await runBatch([
    {
      sql: `INSERT INTO leads (
        id, name, email, phone, company, status, source, notes,
        follow_up_count, callback_at, last_follow_up_at, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        row.id,
        row.name,
        row.email,
        row.phone,
        row.company,
        row.status,
        row.source,
        row.notes,
        row.follow_up_count,
        row.callback_at,
        row.last_follow_up_at,
        row.created_by,
        row.created_at,
        row.updated_at,
      ],
    },
    {
      sql: `INSERT INTO lead_activities (
        id, lead_id, type, created_at, from_status, to_status, note, callback_at, meta
      ) VALUES (?, ?, 'created', ?, NULL, ?, ?, ?, NULL)`,
      args: [
        activityId,
        row.id,
        row.created_at,
        row.status,
        createdNote,
        row.callback_at,
      ],
    },
  ]);
}

export async function logProfileChanges(
  _before: LeadRow,
  after: LeadRow,
  changed: Record<string, string>
): Promise<void> {
  if (Object.keys(changed).length === 0) return;
  await insertActivity(after.id, "profile_updated", {
    note: Object.entries(changed)
      .map(([k, v]) => `${k}: ${v}`)
      .join("; "),
    meta: changed,
  });
}

export async function applyLeadTouch(
  leadId: string,
  input: ActivityTouchInput
): Promise<LeadRow | undefined> {
  const existing = await getLead(leadId);
  if (!existing) return undefined;

  const now = new Date().toISOString();
  const hasStatus = input.status !== undefined && input.status !== "";
  const hasCallback = input.callbackAt !== undefined;
  const hasNote = Boolean(input.note?.trim());
  const countFollowUp = Boolean(input.countAsFollowUp);

  if (!hasStatus && !hasCallback && !hasNote && !countFollowUp) {
    return existing;
  }

  let status = existing.status;
  let callback_at = existing.callback_at;
  let notes = existing.notes;
  let follow_up_count = existing.follow_up_count ?? 0;
  let last_follow_up_at = existing.last_follow_up_at;

  const statusChanged =
    hasStatus && normalizeStatus(input.status!) !== existing.status;
  if (statusChanged) {
    const next = normalizeStatus(input.status!);
    await insertActivity(leadId, "status_change", {
      fromStatus: existing.status,
      toStatus: next,
      note: input.note?.trim() || null,
    });
    status = next;
  }

  const nextCallbackIso = hasCallback ? (input.callbackAt ?? null) : null;
  const callbackChanged =
    hasCallback && nextCallbackIso !== (existing.callback_at ?? null);

  if (hasCallback && callbackChanged) {
    if (nextCallbackIso) {
      await insertActivity(leadId, "callback_scheduled", {
        callbackAt: nextCallbackIso,
        note: input.note?.trim() || null,
      });
    } else {
      await insertActivity(leadId, "callback_cleared", {
        note: input.note?.trim() || "Callback cleared",
      });
    }
    callback_at = nextCallbackIso;
  }

  if (hasNote) {
    const text = input.note!.trim();
    if (!statusChanged && !callbackChanged) {
      await insertActivity(leadId, "note", { note: text });
    }
    notes = appendLeadNotes(notes, text);
  }

  if (countFollowUp) {
    follow_up_count += 1;
    last_follow_up_at = now;
    await insertActivity(leadId, "follow_up", {
      note: input.note?.trim() || `Follow-up attempt #${follow_up_count}`,
      toStatus: status,
    });
  }

  await exec(
    `UPDATE leads SET
      status = ?, callback_at = ?, notes = ?,
      follow_up_count = ?, last_follow_up_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      status,
      callback_at,
      notes,
      follow_up_count,
      last_follow_up_at,
      now,
      leadId,
    ]
  );

  return getLead(leadId);
}

export async function adjustLeadFollowUpCount(
  leadId: string,
  delta: number
): Promise<LeadRow | undefined> {
  if (delta !== 1 && delta !== -1) {
    throw new Error("Follow-up adjustment must be +1 or -1.");
  }
  const existing = await getLead(leadId);
  if (!existing) return undefined;

  const current = existing.follow_up_count ?? 0;
  const next = current + delta;
  if (next < 0) {
    throw new Error("Follow-up count cannot be negative.");
  }

  const now = new Date().toISOString();
  let last_follow_up_at = existing.last_follow_up_at;
  if (next === 0) {
    last_follow_up_at = null;
  } else if (delta > 0) {
    last_follow_up_at = now;
  }

  await insertActivity(leadId, "follow_up", {
    note:
      delta > 0
        ? `Follow-up count increased to ${next}`
        : `Follow-up count corrected to ${next}`,
    toStatus: existing.status,
  });

  await exec(
    `UPDATE leads SET follow_up_count = ?, last_follow_up_at = ?, updated_at = ?
     WHERE id = ?`,
    [next, last_follow_up_at, now, leadId]
  );

  return {
    ...existing,
    follow_up_count: next,
    last_follow_up_at,
    updated_at: now,
  };
}

const closedList = CLOSED_STATUSES.map(() => "?").join(", ");

async function queryLeads(sql: string) {
  const rows = await queryRows(sql, [...CLOSED_STATUSES]);
  return rows.map(mapLead);
}

function pushQueueItems(
  items: TodayActionItem[],
  seen: Set<string>,
  leads: LeadRow[],
  priority: number,
  reason: TodayActionItem["reason"],
  subtitle: string
) {
  for (const lead of leads) {
    if (seen.has(lead.id)) continue;
    seen.add(lead.id);
    items.push({
      priority,
      reason,
      title: lead.name,
      subtitle,
      lead,
    });
  }
}

export async function getTodayActionQueue(): Promise<TodayActionItem[]> {
  const closedParams = [...CLOSED_STATUSES];
  const [overdue, today, newLeads, stale] = await Promise.all([
    queryRows(
      `SELECT * FROM leads
       WHERE callback_at IS NOT NULL AND datetime(callback_at) < datetime('now')
         AND status NOT IN (${closedList})
       ORDER BY datetime(callback_at) ASC`,
      closedParams
    ).then((rows) => rows.map(mapLead)),
    queryRows(
      `SELECT * FROM leads
       WHERE callback_at IS NOT NULL
         AND date(callback_at, 'localtime') = date('now', 'localtime')
         AND datetime(callback_at) >= datetime('now')
         AND status NOT IN (${closedList})
       ORDER BY datetime(callback_at) ASC`,
      closedParams
    ).then((rows) => rows.map(mapLead)),
    queryRows(
      `SELECT * FROM leads
       WHERE status = 'new' AND follow_up_count = 0
         AND date(created_at, 'localtime') < date('now', 'localtime')
         AND status NOT IN (${closedList})
       ORDER BY datetime(created_at) ASC
       LIMIT 50`,
      closedParams
    ).then((rows) => rows.map(mapLead)),
    queryRows(
      `SELECT * FROM leads
       WHERE status = 'no_response'
         AND (
           last_follow_up_at IS NULL
           OR datetime(last_follow_up_at) < datetime('now', '-2 days')
         )
         AND status NOT IN (${closedList})
       ORDER BY datetime(COALESCE(last_follow_up_at, created_at)) ASC
       LIMIT 30`,
      closedParams
    ).then((rows) => rows.map(mapLead)),
  ]);

  const items: TodayActionItem[] = [];
  const seen = new Set<string>();
  pushQueueItems(items, seen, overdue, 1, "overdue_callback", "Overdue callback");
  pushQueueItems(items, seen, today, 2, "callback_today", "Callback scheduled today");
  pushQueueItems(items, seen, newLeads, 3, "new_untouched", "New lead — not contacted yet");
  pushQueueItems(items, seen, stale, 4, "no_response_retry", "No response — retry follow-up");

  items.sort((a, b) => a.priority - b.priority);
  return items;
}

export async function getActionQueues(): Promise<{
  today: TodayActionItem[];
  tomorrow: TodayActionItem[];
}> {
  const [today, tomorrow] = await Promise.all([
    getTodayActionQueue(),
    getTomorrowActionQueue(),
  ]);
  return { today, tomorrow };
}

export async function getTomorrowActionQueue(): Promise<TodayActionItem[]> {
  const leads = await queryLeads(
    `SELECT * FROM leads
     WHERE callback_at IS NOT NULL AND callback_at != ''
       AND date(callback_at, 'localtime') = date('now', 'localtime', '+1 day')
       AND status NOT IN (${closedList})
     ORDER BY datetime(callback_at) ASC`
  );

  return leads.map((lead, index) => ({
    priority: index + 1,
    reason: "callback_tomorrow",
    title: lead.name,
    subtitle: "Callback scheduled tomorrow",
    lead,
  }));
}