import { createClient, type Client } from "@libsql/client";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

let client: Client | null = null;

export function getClient(): Client {
  if (client) return client;

  const tursoUrl = process.env.TURSO_DATABASE_URL;
  if (tursoUrl) {
    client = createClient({
      url: tursoUrl,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    return client;
  }

  const root = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.join(root, "..", "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "crm.db").replace(/\\/g, "/");
  client = createClient({ url: `file:${dbPath}` });
  return client;
}

export async function exec(sql: string, args: unknown[] = []) {
  return getClient().execute({ sql, args });
}

export async function queryRows(
  sql: string,
  args: unknown[] = []
): Promise<Record<string, unknown>[]> {
  const result = await exec(sql, args);
  return result.rows as Record<string, unknown>[];
}

export async function runBatch(statements: { sql: string; args?: unknown[] }[]) {
  if (statements.length === 0) return;
  await getClient().batch(
    statements.map((s) => ({ sql: s.sql, args: s.args ?? [] })),
    "write"
  );
}