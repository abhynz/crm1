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
  const h = await getHandler();
  return h(req, res);
}