import { normalizeStatus } from "./db.js";

const LEAD_SOURCES = new Set(["google", "meta", "reference"]);

export function normalizeLeadSource(source: string): string {
  const lower = source.trim().toLowerCase();
  if (lower === "meta" || lower === "facebook" || lower === "fb") return "meta";
  if (lower === "reference" || lower === "referral" || lower === "ref") {
    return "reference";
  }
  if (LEAD_SOURCES.has(lower)) return lower;
  return "google";
}

/** SQLite expression: canonical source for a leads.source column value. */
export const CANONICAL_LEAD_SOURCE_SQL = `(CASE
  WHEN lower(trim(source)) IN ('meta', 'facebook', 'fb') THEN 'meta'
  WHEN lower(trim(source)) IN ('reference', 'referral', 'ref') THEN 'reference'
  ELSE 'google'
END)`;

export interface LeadInput {
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  status?: string;
  source?: string;
  notes?: string;
  callbackAt?: string | null;
}

export interface ValidatedLeadInput {
  name: string;
  email: string;
  phone: string;
  company: string;
  status: string;
  source: string;
  notes: string;
  /** undefined = leave unchanged (updates only) */
  callbackAt?: string | null;
}

function parseCallbackAt(
  raw: unknown,
  partial: boolean
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  if (raw === undefined) {
    return { ok: true, value: partial ? undefined : null };
  }
  if (raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Callback date/time is invalid." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) {
    return { ok: false, error: "Callback date/time is invalid." };
  }
  return { ok: true, value: d.toISOString() };
}

export function validateLeadInput(
  body: LeadInput,
  partial = false
): { ok: true; data: ValidatedLeadInput } | { ok: false; error: string } {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const company = typeof body.company === "string" ? body.company.trim() : "";
  let source = typeof body.source === "string" ? normalizeLeadSource(body.source) : "";
  if (!partial && !source) {
    source = "google";
  }
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  let status = typeof body.status === "string" ? body.status.trim() : "new";

  if (!partial && !name) {
    return { ok: false, error: "Name is required." };
  }
  if (name.length > 200) {
    return { ok: false, error: "Name must be 200 characters or less." };
  }
  if (email.length > 320) {
    return { ok: false, error: "Email is too long." };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Email format is invalid." };
  }
  status = normalizeStatus(status);

  const callbackParsed = parseCallbackAt(body.callbackAt, partial);
  if (!callbackParsed.ok) {
    return { ok: false, error: callbackParsed.error };
  }

  let callbackAt: string | null | undefined;
  if (callbackParsed.value === undefined) {
    callbackAt = partial ? undefined : null;
  } else {
    callbackAt = callbackParsed.value;
  }

  return {
    ok: true,
    data: { name, email, phone, company, status, source, notes, callbackAt },
  };
}

export interface TouchInput {
  status?: string;
  callbackAt?: string | null;
  note?: string;
  countAsFollowUp?: boolean;
}

export function validateTouchInput(
  body: TouchInput
): { ok: true; data: TouchInput } | { ok: false; error: string } {
  const status =
    typeof body.status === "string" && body.status.trim()
      ? normalizeStatus(body.status.trim())
      : undefined;

  const callbackParsed = parseCallbackAt(body.callbackAt, true);
  if (!callbackParsed.ok) {
    return { ok: false, error: callbackParsed.error };
  }

  const note = typeof body.note === "string" ? body.note.trim() : "";
  const countAsFollowUp = body.countAsFollowUp === true;

  if (!status && callbackParsed.value === undefined && !note && !countAsFollowUp) {
    return { ok: false, error: "Add a status, callback time, note, or follow-up." };
  }

  return {
    ok: true,
    data: {
      status,
      callbackAt: callbackParsed.value,
      note: note || undefined,
      countAsFollowUp,
    },
  };
}