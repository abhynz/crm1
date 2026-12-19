import { exec, queryRows, runBatch } from "./sql.js";
import {
  CANONICAL_LEAD_SOURCE_SQL,
  normalizeLeadSource,
} from "./validate.js";

export type LeadStatus =
  | "new"
  | "called"
  | "no_response"
  | "callback_requested"
  | "whatsapp_shared"
  | "demo_scheduled"
  | "demo_done"
  | "interested"
  | "not_interested"
  | "on_hold"
  | "closed_won"
  | "closed_lost";

export type CallbackDueFilter =
  | "overdue"
  | "today"
  | "upcoming"
  | "has_callback";

export interface LeadRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  status: LeadStatus;
  source: string;
  notes: string;
  follow_up_count: number;
  callback_at: string | null;
  last_follow_up_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface LeadListQuery {
  search?: string;
  status?: LeadStatus[];
  callbackDue?: CallbackDueFilter;
  callbackFrom?: string;
  callbackTo?: string;
  createdFrom?: string;
  createdTo?: string;
  approachedFrom?: string;
  approachedTo?: string;
  sortByCallback?: boolean;
  source?: string;
}

const APPROACH_ACTIVITY_TYPES = [
  "follow_up",
  "status_change",
  "note",
  "callback_scheduled",
] as const;

export const VALID_STATUSES: LeadStatus[] = [
  "new",
  "called",
  "no_response",
  "callback_requested",
  "whatsapp_shared",
  "demo_scheduled",
  "demo_done",
  "interested",
  "not_interested",
  "on_hold",
  "closed_won",
  "closed_lost",
];

export const CLOSED_STATUSES: LeadStatus[] = [
  "closed_won",
  "closed_lost",
  "not_interested",
];

const LEGACY_STATUS_MAP: Record<string, LeadStatus> = {
  contacted: "called",
  qualified: "interested",
  proposal: "demo_scheduled",
  won: "closed_won",
  lost: "closed_lost",
};

let dbReady: Promise<void> | null = null;

export function mapLead(row: Record<string, unknown>): LeadRow {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email ?? ""),
    phone: String(row.phone ?? ""),
    company: String(row.company ?? ""),
    status: normalizeStatus(String(row.status)),
    source: String(row.source ?? ""),
    notes: String(row.notes ?? ""),
    follow_up_count: Number(row.follow_up_count ?? 0),
    callback_at: row.callback_at ? String(row.callback_at) : null,
    last_follow_up_at: row.last_follow_up_at
      ? String(row.last_follow_up_at)
      : null,
    created_by: row.created_by ? String(row.created_by) : "",
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

async function ensureLeadExtensionColumns() {
  const cols = await queryRows("PRAGMA table_info(leads)");
  const names = new Set(cols.map((c) => String(c.name)));
  const alters: { sql: string }[] = [];
  if (!names.has("follow_up_count")) {
    alters.push({
      sql: "ALTER TABLE leads ADD COLUMN follow_up_count INTEGER NOT NULL DEFAULT 0",
    });
  }
  if (!names.has("callback_at")) {
    alters.push({ sql: "ALTER TABLE leads ADD COLUMN callback_at TEXT" });
  }
  if (!names.has("last_follow_up_at")) {
    alters.push({
      sql: "ALTER TABLE leads ADD COLUMN last_follow_up_at TEXT",
    });
  }
  if (!names.has("created_by")) {
    alters.push({ sql: "ALTER TABLE leads ADD COLUMN created_by TEXT NOT NULL DEFAULT ''" });
  }
  if (alters.length > 0) {
    await runBatch(alters);
  }
}

export async function initDb(): Promise<void> {
  if (!dbReady) {
    dbReady = (async () => {
      await runBatch([
        { sql: "PRAGMA foreign_keys = ON" },
        {
          sql: `CREATE TABLE IF NOT EXISTS leads (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            company TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'new',
            source TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
          )`,
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status)",
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at)",
        },
      ]);
      await ensureLeadExtensionColumns();
      await exec("CREATE INDEX IF NOT EXISTS idx_leads_callback ON leads(callback_at)");
      await runBatch([
        { sql: "UPDATE leads SET status = 'called' WHERE status = 'contacted'" },
        { sql: "UPDATE leads SET status = 'interested' WHERE status = 'qualified'" },
        { sql: "UPDATE leads SET status = 'demo_scheduled' WHERE status = 'proposal'" },
        { sql: "UPDATE leads SET status = 'closed_won' WHERE status = 'won'" },
        { sql: "UPDATE leads SET status = 'closed_lost' WHERE status = 'lost'" },
      ]);
    })();
  }
  await dbReady;
}

export function normalizeStatus(s: string): LeadStatus {
  if (VALID_STATUSES.includes(s as LeadStatus)) {
    return s as LeadStatus;
  }
  return LEGACY_STATUS_MAP[s] ?? "new";
}

function closedStatusPlaceholders() {
  return CLOSED_STATUSES.map(() => "?").join(", ");
}

export async function listLeads(query: LeadListQuery = {}): Promise<LeadRow[]> {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  const q = (query.search ?? "").trim().toLowerCase();
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      `(lower(name) LIKE ? OR lower(email) LIKE ? OR lower(company) LIKE ? OR lower(phone) LIKE ?)`
    );
    params.push(like, like, like, like);
  }

  if (query.status && query.status.length > 0) {
    const placeholders = query.status.map(() => "?").join(", ");
    conditions.push(`status IN (${placeholders})`);
    params.push(...query.status);
  }

  const sourceFilter = (query.source ?? "").trim();
  if (sourceFilter) {
    conditions.push(`${CANONICAL_LEAD_SOURCE_SQL} = ?`);
    params.push(normalizeLeadSource(sourceFilter));
  }

  const due = query.callbackDue;
  if (due === "has_callback") {
    conditions.push(`callback_at IS NOT NULL AND callback_at != ''`);
    conditions.push(`status NOT IN (${closedStatusPlaceholders()})`);
    params.push(...CLOSED_STATUSES);
  } else if (due === "overdue") {
    conditions.push(
      `callback_at IS NOT NULL AND datetime(callback_at) < datetime('now')`
    );
    conditions.push(`status NOT IN (${closedStatusPlaceholders()})`);
    params.push(...CLOSED_STATUSES);
  } else if (due === "today") {
    conditions.push(
      `callback_at IS NOT NULL AND date(callback_at, 'localtime') = date('now', 'localtime')`
    );
    conditions.push(`status NOT IN (${closedStatusPlaceholders()})`);
    params.push(...CLOSED_STATUSES);
  } else if (due === "upcoming") {
    conditions.push(
      `callback_at IS NOT NULL AND datetime(callback_at) >= datetime('now')`
    );
    conditions.push(`datetime(callback_at) <= datetime('now', '+7 days')`);
    conditions.push(`status NOT IN (${closedStatusPlaceholders()})`);
    params.push(...CLOSED_STATUSES);
  }

  if (query.callbackFrom) {
    conditions.push(`date(callback_at) >= date(?)`);
    params.push(query.callbackFrom);
  }
  if (query.callbackTo) {
    conditions.push(`date(callback_at) <= date(?)`);
    params.push(query.callbackTo);
  }
  if (query.createdFrom) {
    conditions.push(`date(created_at, 'localtime') >= date(?)`);
    params.push(query.createdFrom);
  }
  if (query.createdTo) {
    conditions.push(`date(created_at, 'localtime') <= date(?)`);
    params.push(query.createdTo);
  }

  if (query.approachedFrom || query.approachedTo) {
    const approachTypes = APPROACH_ACTIVITY_TYPES.map(() => "?").join(", ");
    const sub: string[] = [
      `SELECT 1 FROM lead_activities a WHERE a.lead_id = leads.id AND a.type IN (${approachTypes})`,
    ];
    params.push(...APPROACH_ACTIVITY_TYPES);
    if (query.approachedFrom) {
      sub.push(`AND date(a.created_at, 'localtime') >= date(?)`);
      params.push(query.approachedFrom);
    }
    if (query.approachedTo) {
      sub.push(`AND date(a.created_at, 'localtime') <= date(?)`);
      params.push(query.approachedTo);
    }
    conditions.push(`EXISTS (${sub.join(" ")})`);
  }

  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sortByApproached = Boolean(query.approachedFrom || query.approachedTo);
  const order =
    query.sortByCallback || due
      ? `ORDER BY (callback_at IS NULL OR callback_at = ''), datetime(callback_at) ASC`
      : sortByApproached
        ? `ORDER BY datetime(updated_at) DESC`
        : `ORDER BY datetime(created_at) DESC`;

  const rows = await queryRows(`SELECT * FROM leads ${where} ${order}`, params);
  return rows.map(mapLead);
}

export async function getLead(id: string): Promise<LeadRow | undefined> {
  const row = await queryRows(`SELECT * FROM leads WHERE id = ?`, [id]);
  return row[0] ? mapLead(row[0]) : undefined;
}

export async function insertLead(lead: LeadRow): Promise<void> {
  await exec(
    `INSERT INTO leads (
      id, name, email, phone, company, status, source, notes,
      follow_up_count, callback_at, last_follow_up_at, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lead.id,
      lead.name,
      lead.email,
      lead.phone,
      lead.company,
      lead.status,
      lead.source,
      lead.notes,
      lead.follow_up_count,
      lead.callback_at,
      lead.last_follow_up_at,
      lead.created_by,
      lead.created_at,
      lead.updated_at,
    ]
  );
}

export async function updateLead(lead: LeadRow): Promise<number> {
  const result = await exec(
    `UPDATE leads SET
      name = ?, email = ?, phone = ?, company = ?,
      status = ?, source = ?, notes = ?,
      follow_up_count = ?, callback_at = ?,
      last_follow_up_at = ?, created_by = ?, updated_at = ?
     WHERE id = ?`,
    [
      lead.name,
      lead.email,
      lead.phone,
      lead.company,
      lead.status,
      lead.source,
      lead.notes,
      lead.follow_up_count,
      lead.callback_at,
      lead.last_follow_up_at,
      lead.created_by,
      lead.updated_at,
      lead.id,
    ]
  );
  return Number(result.rowsAffected ?? 0);
}

export async function deleteLead(id: string): Promise<number> {
  const result = await exec(`DELETE FROM leads WHERE id = ?`, [id]);
  return Number(result.rowsAffected ?? 0);
}