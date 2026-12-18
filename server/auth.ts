import type { CookieOptions, NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { sessionUserFromPayload, type SessionUser } from "./users.js";

export const SESSION_COOKIE = "chcrm_session";

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function getSessionSecret(): string {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "";
  if (secret) return secret;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("SESSION_SECRET environment variable is required.");
  }
  return "dev-insecure-session-secret-change-me";
}

export function signSession(user: SessionUser): string {
  return jwt.sign(
    { sub: user.username, role: user.role },
    getSessionSecret(),
    { expiresIn: "7d" }
  );
}

export function readSessionUser(token: string): SessionUser | null {
  try {
    const payload = jwt.verify(token, getSessionSecret()) as {
      sub?: string;
      role?: string;
    };
    return sessionUserFromPayload(payload);
  } catch {
    return null;
  }
}

/** @deprecated Use readSessionUser */
export function verifySessionToken(token: string): boolean {
  return readSessionUser(token) !== null;
}

export function sessionCookieOptions(): CookieOptions {
  const secure =
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  return {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[SESSION_COOKIE];
  const user = token ? readSessionUser(token) : null;
  if (!user) {
    res.status(401).json({ error: "Unauthorized. Please sign in." });
    return;
  }
  req.user = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  next();
}