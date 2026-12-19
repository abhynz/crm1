import type {
  CrmUser,
  Lead,
  LeadDetail,
  LeadListFilters,
  LeadProfileData,
  LeadTouchData,
  SessionInfo,
  TodayAction,
} from "./types";

const fetchOpts: RequestInit = { credentials: "include" };

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data.error === "string" ? data.error : "Request failed.";
    throw new Error(message);
  }
  return data as T;
}

export async function fetchSession(): Promise<SessionInfo> {
  const res = await fetch("/api/auth/me", fetchOpts);
  if (res.status === 401) {
    return { authenticated: false };
  }
  return handleResponse<SessionInfo>(res);
}

export async function login(
  username: string,
  password: string
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/auth/login", {
      ...fetchOpts,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error(
      "Could not reach the server (timeout or network). If you just changed CRM_USERS, check the format and redeploy."
    );
  }
  await handleResponse(res);
}

export async function logout(): Promise<void> {
  const res = await fetch("/api/auth/logout", {
    ...fetchOpts,
    method: "POST",
  });
  await handleResponse(res);
}

export function buildLeadsQuery(filters: LeadListFilters): string {
  const params = new URLSearchParams();
  if (filters.search.trim()) {
    params.set("search", filters.search.trim());
  }
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.source) {
    params.set("source", filters.source);
  }
  if (filters.callbackDue) {
    params.set("callbackDue", filters.callbackDue);
  }
  if (filters.callbackFrom) {
    params.set("callbackFrom", filters.callbackFrom);
  }
  if (filters.callbackTo) {
    params.set("callbackTo", filters.callbackTo);
  }
  if (filters.createdFrom) {
    params.set("createdFrom", filters.createdFrom);
  }
  if (filters.createdTo) {
    params.set("createdTo", filters.createdTo);
  }
  if (filters.approachedFrom) {
    params.set("approachedFrom", filters.approachedFrom);
  }
  if (filters.approachedTo) {
    params.set("approachedTo", filters.approachedTo);
  }
  if (filters.sortByCallback) {
    params.set("sortByCallback", "true");
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchLeads(filters: LeadListFilters): Promise<Lead[]> {
  const res = await fetch(`/api/leads${buildLeadsQuery(filters)}`, fetchOpts);
  return handleResponse<Lead[]>(res);
}

export async function fetchLeadDetail(id: string): Promise<LeadDetail> {
  const res = await fetch(`/api/leads/${id}`, fetchOpts);
  return handleResponse<LeadDetail>(res);
}

export async function fetchTodayActions(): Promise<TodayAction[]> {
  const res = await fetch("/api/actions/today", fetchOpts);
  return handleResponse<TodayAction[]>(res);
}

export async function fetchTomorrowActions(): Promise<TodayAction[]> {
  const res = await fetch("/api/actions/tomorrow", fetchOpts);
  return handleResponse<TodayAction[]>(res);
}

export async function fetchActionQueues(): Promise<{
  today: TodayAction[];
  tomorrow: TodayAction[];
}> {
  const res = await fetch("/api/actions/queues", fetchOpts);
  return handleResponse<{ today: TodayAction[]; tomorrow: TodayAction[] }>(res);
}

export async function createLead(payload: LeadProfileData): Promise<Lead> {
  const res = await fetch("/api/leads", {
    ...fetchOpts,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, status: "new" }),
  });
  return handleResponse<Lead>(res);
}

export async function updateLeadProfile(
  id: string,
  payload: LeadProfileData
): Promise<Lead> {
  const res = await fetch(`/api/leads/${id}`, {
    ...fetchOpts,
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Lead>(res);
}

export async function touchLead(
  id: string,
  payload: LeadTouchData
): Promise<LeadDetail> {
  const res = await fetch(`/api/leads/${id}/touch`, {
    ...fetchOpts,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<LeadDetail>(res);
}

export async function logFollowUp(
  id: string,
  note?: string
): Promise<Lead> {
  const res = await fetch(`/api/leads/${id}/follow-up`, {
    ...fetchOpts,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(note ? { note } : {}),
  });
  return handleResponse<Lead>(res);
}

export async function adjustFollowUpCount(
  id: string,
  delta: 1 | -1
): Promise<LeadDetail> {
  const res = await fetch(`/api/leads/${id}/follow-up-count`, {
    ...fetchOpts,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ delta }),
  });
  return handleResponse<LeadDetail>(res);
}

export async function deleteLead(id: string): Promise<void> {
  const res = await fetch(`/api/leads/${id}`, {
    ...fetchOpts,
    method: "DELETE",
  });
  await handleResponse<void>(res);
}

export async function fetchUsers(): Promise<CrmUser[]> {
  const res = await fetch("/api/users", fetchOpts);
  return handleResponse<CrmUser[]>(res);
}

export async function createUser(input: {
  username: string;
  password: string;
  role: "admin" | "user";
}): Promise<void> {
  const res = await fetch("/api/users", {
    ...fetchOpts,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  await handleResponse(res);
}