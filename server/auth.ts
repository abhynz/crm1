import { timingSafeEqual } from "crypto";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export const SESSION_COOKIE = "chcrm_session";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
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

export function getCredentials(): { username: string; password: string } {
  const username = process.env.CRM_USERNAME?.trim() || "admin";
  const password =
    process.env.CRM_PASSWORD?.trim() ||
    (process.env.NODE_ENV === "production" || process.env.VERCEL
      ? ""
      : "admin");
  if (!password) {
    throw new Error("CRM_PASSWORD environment variable is required.");
  }
  return { username, password };
}

export function verifyLogin(username: string, password: string): boolean {
  const creds = getCredentials();
  return (
    safeEqual(username.trim(), creds.username) &&
    safeEqual(password.trim(), creds.password)
  );
}

export function signSession(username: string): string {
  return jwt.sign({ sub: username }, getSessionSecret(), { expiresIn: "7d" });
}

export function verifySessionToken(token: string): boolean {
  try {
    jwt.verify(token, getSessionSecret());
    return true;
  } catch {
    return false;
  }
}

export function sessionCookieOptions(): CookieOptions {
  const secure = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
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
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ error: "Unauthorized. Please sign in." });
    return;
  }
  next();
}