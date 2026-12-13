declare const process: { env: Record<string, string | undefined> };

const COOKIE_NAME = "usb_meta_dashboard_session";
const SESSION_SECONDS = 6 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function send(res: any, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Vary", "Cookie");
  res.end(JSON.stringify(body));
}

function configured(): boolean {
  return Boolean(
    process.env.META_AD_ACCOUNT_ID &&
    process.env.META_ADS_ACCESS_TOKEN &&
    process.env.META_DASHBOARD_PASSWORD &&
    (process.env.META_DASHBOARD_SESSION_SECRET || "").length >= 32
  );
}

function sameOrigin(req: any): boolean {
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (typeof origin !== "string" || typeof host !== "string") return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host.toLowerCase() && parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function hmacHex(secret: string, value: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function equalDigest(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([
    globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(a)),
    globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(b)),
  ]);
  const x = new Uint8Array(left);
  const y = new Uint8Array(right);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function readCookie(req: any): string {
  const header = req.headers?.cookie;
  if (typeof header !== "string") return "";
  const entry = header.split(";").map((part: string) => part.trim()).find((part: string) => part.startsWith(COOKIE_NAME + "="));
  return entry ? entry.slice(COOKIE_NAME.length + 1) : "";
}

async function sessionValid(req: any): Promise<boolean> {
  const raw = readCookie(req);
  const parts = raw.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expiry = Number(parts[1]);
  if (!Number.isFinite(expiry) || expiry <= Math.floor(Date.now() / 1000)) return false;
  const secret = process.env.META_DASHBOARD_SESSION_SECRET || "";
  if (secret.length < 32) return false;
  const expected = await hmacHex(secret, parts[0] + "." + parts[1]);
  return equalDigest(expected, parts[2]);
}

export default async function handler(req: any, res: any) {
  if (req.method === "GET") {
    const isConfigured = configured();
    const authenticated = isConfigured ? await sessionValid(req) : false;
    return send(res, 200, { configured: isConfigured, authenticated });
  }

  if (req.method === "POST") {
    if (!sameOrigin(req)) return send(res, 403, { error: "Origin not allowed." });
    if (!configured()) return send(res, 503, { error: "Secure dashboard access is not configured yet." });

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { return send(res, 400, { error: "Invalid request." }); }
    }
    const supplied = typeof body?.password === "string" ? body.password : "";
    const expected = process.env.META_DASHBOARD_PASSWORD || "";
    const forwarded = req.headers?.["x-forwarded-for"];
    const ip = (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "") || "unknown";
    const now = Date.now();
    const attempts = loginAttempts.get(ip);
    if (attempts && attempts.resetAt > now && attempts.count >= LOGIN_MAX_ATTEMPTS) {
      return send(res, 429, { error: "Too many attempts. Please wait 15 minutes and try again." });
    }
    if (!supplied || supplied.length > 256 || !(await equalDigest(supplied, expected))) {
      const currentAttempts = attempts && attempts.resetAt > now ? attempts : { count: 0, resetAt: now + LOGIN_WINDOW_MS };
      currentAttempts.count += 1;
      loginAttempts.set(ip, currentAttempts);
      return send(res, 401, { error: "Incorrect dashboard password." });
    }
    loginAttempts.delete(ip);

    const expiry = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
    const payload = "v1." + expiry;
    const signature = await hmacHex(process.env.META_DASHBOARD_SESSION_SECRET || "", payload);
    res.setHeader(
      "Set-Cookie",
      COOKIE_NAME + "=" + payload + "." + signature +
      "; Path=/api/meta; HttpOnly; Secure; SameSite=Strict; Max-Age=" + SESSION_SECONDS
    );
    return send(res, 200, { ok: true });
  }

  if (req.method === "DELETE") {
    if (!sameOrigin(req)) return send(res, 403, { error: "Origin not allowed." });
    res.setHeader("Set-Cookie", COOKIE_NAME + "=; Path=/api/meta; HttpOnly; Secure; SameSite=Strict; Max-Age=0");
    return send(res, 200, { ok: true });
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return send(res, 405, { error: "Method not allowed." });
}
