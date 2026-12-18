import type { Client, InArgs, InStatement } from "@libsql/client";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

let client: Client | null = null;
let clientPromise: Promise<Client> | null = null;

function requireTursoConfig(): { url: string; authToken: string | undefined } {
  const url = process.env.TURSO_DATABASE_URL?.trim() ?? "";
  if (!url) {
    throw new Error(
      "TURSO_DATABASE_URL is required in production. Set it in Vercel → Settings → Environment Variables."
    );
  }
  return { url, authToken: process.env.TURSO_AUTH_TOKEN };
}

async function openClient(): Promise<Client> {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();

  if (process.env.VERCEL || tursoUrl) {
    const { url, authToken } = requireTursoConfig();
    const { createClient } = await import("@libsql/client/web");
    const remote = createClient({ url, authToken });
    await remote.execute("SELECT 1");
    return remote;
  }

  const { createClient } = await import("@libsql/client");
  const root = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.join(root, "..", "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "crm.db").replace(/\\/g, "/");
  return createClient({ url: `file:${dbPath}` });
}

export async function getClient(): Promise<Client> {
  if (client) return client;
  if (!clientPromise) {
    clientPromise = openClient().then((c) => {
      client = c;
      return c;
    });
  }
  return clientPromise;
}

export async function exec(sql: string, args: InArgs = []) {
  return (await getClient()).execute({ sql, args });
}

export async function queryRows(
  sql: string,
  args: InArgs = []
): Promise<Record<string, unknown>[]> {
  const result = await exec(sql, args);
  return result.rows as Record<string, unknown>[];
}

export async function runBatch(
  statements: { sql: string; args?: InArgs }[]
) {
  if (statements.length === 0) return;
  const batch: InStatement[] = statements.map((s) => ({
    sql: s.sql,
    args: s.args ?? [],
  }));
  await (await getClient()).batch(batch, "write");
}