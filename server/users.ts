import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { exec, queryRows, runBatch } from "./sql.js";

export type UserRole = "admin" | "user";

export interface SessionUser {
  username: string;
  role: UserRole;
  isAdmin: boolean;
}

export const ADMIN_USERNAME = "abhi";

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function isAbhi(username: string): boolean {
  return normalizeUsername(username) === ADMIN_USERNAME;
}

interface UserRow {
  username: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

let schemaReady: Promise<void> | null = null;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

function normalizeRole(username: string, roleRaw: string): UserRole {
  if (isAbhi(username)) return "admin";
  return roleRaw === "admin" ? "admin" : "user";
}

function resolveIsAdmin(username: string, role: UserRole): boolean {
  return role === "admin" || isAbhi(username);
}

function parseOneCrmUserEntry(entry: string): {
  username: string;
  password: string;
  role: UserRole;
} {
  const parts = entry.split(":");
  if (parts.length < 2) {
    throw new Error(
      `Invalid CRM_USERS entry "${entry}". Use username:password or username:password:role`
    );
  }
  const username = normalizeUsername(parts[0]!);
  const last = parts[parts.length - 1]!.trim().toLowerCase();
  if (parts.length >= 3 && (last === "admin" || last === "user")) {
    return {
      username,
      password: parts.slice(1, -1).join(":"),
      role: normalizeRole(username, last),
    };
  }
  return {
    username,
    password: parts.slice(1).join(":"),
    role: normalizeRole(username, "user"),
  };
}

/** CRM_USERS=abhi:secret:admin|jane:pass:user (use | between accounts; : allowed in passwords) */
export function parseCrmUsersEnv(): {
  username: string;
  password: string;
  role: UserRole;
}[] {
  const raw = process.env.CRM_USERS?.trim();
  if (raw) {
    return raw
      .split(/[,|]/)
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map(parseOneCrmUserEntry);
  }

  const username = normalizeUsername(
    process.env.CRM_USERNAME?.trim() || ADMIN_USERNAME
  );
  const password =
    process.env.CRM_PASSWORD?.trim() ||
    (process.env.NODE_ENV === "production" || process.env.VERCEL ? "" : "admin");
  if (!password) {
    throw new Error(
      "Set CRM_USERS or CRM_PASSWORD (and CRM_USERNAME) for login accounts."
    );
  }
  return [
    {
      username,
      password,
      role: normalizeRole(username, "admin"),
    },
  ];
}

async function upsertUser(
  username: string,
  password: string,
  role: UserRole
): Promise<void> {
  const roleFinal = normalizeRole(username, role);
  const now = new Date().toISOString();
  const hash = hashPassword(password);
  await exec(
    `INSERT INTO crm_users (username, password_hash, role, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(username) DO UPDATE SET
       password_hash = excluded.password_hash,
       role = excluded.role`,
    [username, hash, roleFinal, now]
  );
}

async function syncOneUserFromEnv(spec: {
  username: string;
  password: string;
  role: UserRole;
}): Promise<void> {
  const roleFinal = normalizeRole(spec.username, spec.role);
  const existing = await queryRows(
    `SELECT username FROM crm_users WHERE lower(username) = lower(?)`,
    [spec.username]
  );
  if (existing.length === 0) {
    await upsertUser(spec.username, spec.password, roleFinal);
    return;
  }
  await exec(
    `UPDATE crm_users SET role = ? WHERE lower(username) = lower(?)`,
    [roleFinal, spec.username]
  );
  if (process.env.CRM_SYNC_PASSWORDS === "1") {
    await upsertUser(spec.username, spec.password, roleFinal);
  }
}

async function ensureEnvUsersExist(): Promise<void> {
  for (const spec of parseCrmUsersEnv()) {
    await syncOneUserFromEnv(spec);
  }
}

export async function ensureUserSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = runBatch([
      {
        sql: `CREATE TABLE IF NOT EXISTS crm_users (
            username TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user',
            created_at TEXT NOT NULL
          )`,
      },
    ]);
  }
  await schemaReady;
}

/** Ensure accounts from CRM_USERS exist (scrypt only for new users). */
export async function syncUsersFromEnvForLogin(): Promise<void> {
  await ensureUserSchema();
  await ensureEnvUsersExist();
}

export async function authenticateUser(
  username: string,
  password: string
): Promise<SessionUser | null> {
  const name = normalizeUsername(username);
  if (!name) return null;
  const rows = await queryRows(
    `SELECT username, password_hash, role, created_at FROM crm_users
     WHERE lower(username) = lower(?)`,
    [name]
  );
  const row = rows[0];
  if (!row) return null;
  if (!verifyPassword(password, String(row.password_hash))) return null;
  const role = normalizeRole(
    String(row.username),
    String(row.role)
  );
  return {
    username: String(row.username),
    role,
    isAdmin: resolveIsAdmin(String(row.username), role),
  };
}

export async function listUsersPublic(): Promise<
  { username: string; role: UserRole; createdAt: string }[]
> {
  const rows = await queryRows(
    `SELECT username, role, created_at FROM crm_users ORDER BY username COLLATE NOCASE`
  );
  return rows.map((row) => ({
    username: String(row.username),
    role: normalizeRole(String(row.username), String(row.role)),
    createdAt: String(row.created_at),
  }));
}

export async function createUserAccount(input: {
  username: string;
  password: string;
  role?: UserRole;
}): Promise<void> {
  await ensureUserSchema();
  const username = normalizeUsername(input.username);
  if (!username || username.length > 64) {
    throw new Error("Username is required (max 64 characters).");
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    throw new Error(
      "Username may only use letters, numbers, dots, underscores, and hyphens."
    );
  }
  if (!input.password || input.password.length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }
  const role = normalizeRole(username, input.role ?? "user");
  await upsertUser(username, input.password, role);
}

export function sessionUserFromPayload(payload: {
  sub?: string;
  role?: string;
}): SessionUser | null {
  if (!payload.sub) return null;
  const username = payload.sub;
  const role = normalizeRole(username, payload.role ?? "user");
  return {
    username,
    role,
    isAdmin: resolveIsAdmin(username, role),
  };
}