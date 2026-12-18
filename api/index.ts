import type { VercelRequest, VercelResponse } from "@vercel/node";
import serverless from "serverless-http";
import { createApp } from "../server/createApp.js";

type Handler = ReturnType<typeof serverless>;

let handlerPromise: Promise<Handler> | null = null;

async function getHandler(): Promise<Handler> {
  if (!handlerPromise) {
    handlerPromise = createApp().then((app) =>
      serverless(app, { binary: false })
    );
  }
  return handlerPromise;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  try {
    const h = await getHandler();
    await h(req, res);
  } catch (err) {
    console.error("API handler error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Server error. Check Vercel function logs.",
      });
    }
  }
}