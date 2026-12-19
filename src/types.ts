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
  | ""
  | "overdue"
  | "today"
  | "upcoming"
  | "has_callback";

export type ActivityType =
  | "created"
  | "status_change"
  | "note"
  | "callback_scheduled"
  | "callback_cleared"
  | "follow_up"
  | "profile_updated";

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  status: LeadStatus;
  source: string;
  notes: string;
  followUpCount: number;
  callbackAt: string | null;
  lastFollowUpAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmUser {
  username: string;
  role: "admin" | "user";
  createdAt: string;
}

export interface SessionInfo {
  authenticated: boolean;
  username?: string;
  role?: "admin" | "user";
  isAdmin?: boolean;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: ActivityType;
  createdAt: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  callbackAt: string | null;
  meta: Record<string, string> | null;
}

export interface LeadDetail extends Lead {
  history: LeadActivity[];
}

export interface LeadProfileData {
  name: string;
  email: string;
  phone: string;
  company: string;
  source: string;
  notes: string;
}

export interface LeadTouchData {
  status?: LeadStatus;
  callbackAt?: string | null;
  note?: string;
  countAsFollowUp?: boolean;
}

export interface TodayAction {
  priority: number;
  reason: string;
  title: string;
  subtitle: string;
  lead: Lead;
}

export interface LeadListFilters {
  search: string;
  status: LeadStatus | "";
  source: LeadSource | "";
  callbackDue: CallbackDueFilter;
  callbackFrom: string;
  callbackTo: string;
  createdFrom: string;
  createdTo: string;
  approachedFrom: string;
  approachedTo: string;
  sortByCallback: boolean;
}

export const DEFAULT_FILTERS: LeadListFilters = {
  search: "",
  status: "",
  source: "",
  callbackDue: "",
  callbackFrom: "",
  callbackTo: "",
  createdFrom: "",
  createdTo: "",
  approachedFrom: "",
  approachedTo: "",
  sortByCallback: false,
};

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  called: "Called",
  no_response: "No response",
  callback_requested: "Call back requested",
  whatsapp_shared: "WhatsApp msg shared",
  demo_scheduled: "Demo scheduled",
  demo_done: "Demo done",
  interested: "Interested",
  not_interested: "Not interested",
  on_hold: "On hold",
  closed_won: "Closed — won",
  closed_lost: "Closed — lost",
};

export const STATUS_ORDER: LeadStatus[] = [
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

export const LEAD_SOURCES = ["google", "meta", "reference"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  google: "Google",
  meta: "Meta",
  reference: "Reference",
};

export function normalizeLeadSource(source: string): LeadSource {
  const lower = source.trim().toLowerCase();
  if (lower === "meta" || lower === "facebook" || lower === "fb") return "meta";
  if (lower === "reference" || lower === "referral" || lower === "ref") {
    return "reference";
  }
  if ((LEAD_SOURCES as readonly string[]).includes(lower)) {
    return lower as LeadSource;
  }
  return "google";
}

export const EMPTY_PROFILE: LeadProfileData = {
  name: "",
  email: "",
  phone: "",
  company: "",
  source: "google",
  notes: "",
};

export function truncateNotes(notes: string, max = 72): string {
  const t = notes.trim();
  if (!t) return "";
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function canDeleteLead(
  lead: Lead,
  session: { username: string; isAdmin: boolean }
): boolean {
  if (session.isAdmin) return true;
  if (!lead.createdBy) return false;
  return lead.createdBy === session.username;
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as LeadStatus] ?? status;
}

export function statusBadgeClass(status: string): string {
  if (status in STATUS_LABELS) {
    return `badge-${status}`;
  }
  return "badge-default";
}

export function isCallbackOverdue(lead: Lead): boolean {
  if (!lead.callbackAt) return false;
  if (["closed_won", "closed_lost", "not_interested"].includes(lead.status)) {
    return false;
  }
  return new Date(lead.callbackAt).getTime() < Date.now();
}

export function phoneTelUri(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 6 ? `tel:${digits}` : null;
}

export function activityTitle(activity: LeadActivity): string {
  switch (activity.type) {
    case "created":
      return "Lead created";
    case "status_change":
      return `Status → ${statusLabel(activity.toStatus ?? "")}`;
    case "note":
      return "Note";
    case "callback_scheduled":
      return "Callback scheduled";
    case "callback_cleared":
      return "Callback cleared";
    case "follow_up":
      return "Follow-up";
    case "profile_updated":
      return "Profile updated";
    default:
      return activity.type;
  }
}