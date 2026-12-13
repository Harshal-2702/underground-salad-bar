declare const process: { env: Record<string, string | undefined> };

const COOKIE_NAME = "usb_meta_dashboard_session";
const ALLOWED_RANGES = new Set(["last_7d", "last_30d", "this_month"]);
const PURCHASE_TYPES = [
  "omni_purchase",
  "purchase",
  "offsite_conversion.fb_pixel_purchase",
  "offsite_conversion.purchase",
  "onsite_conversion.purchase",
  "onsite_web_purchase",
];

function send(res: any, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Vary", "Cookie");
  res.end(JSON.stringify(body));
}

function readCookie(req: any): string {
  const header = req.headers?.cookie;
  if (typeof header !== "string") return "";
  const entry = header.split(";").map((part: string) => part.trim()).find((part: string) => part.startsWith(COOKIE_NAME + "="));
  return entry ? entry.slice(COOKIE_NAME.length + 1) : "";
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

async function sessionValid(req: any): Promise<boolean> {
  const parts = readCookie(req).split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expiry = Number(parts[1]);
  const secret = process.env.META_DASHBOARD_SESSION_SECRET || "";
  if (!Number.isFinite(expiry) || expiry <= Math.floor(Date.now() / 1000) || secret.length < 32) return false;
  const expected = await hmacHex(secret, parts[0] + "." + parts[1]);
  return equalDigest(expected, parts[2]);
}

function numeric(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function actionValue(rows: any, candidates: string[]): number {
  if (!Array.isArray(rows)) return 0;
  for (const candidate of candidates) {
    const found = rows.find((row: any) => row?.action_type === candidate);
    if (found) return numeric(found.value);
  }
  return 0;
}

async function graphGet(url: URL, token: string): Promise<any> {
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.error) {
    const code = body?.error?.code;
    const error = new Error("Meta Graph API request failed" + (code ? " (code " + String(code) + ")" : "."));
    (error as any).metaCode = code;
    throw error;
  }
  return body;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }

  if (!(await sessionValid(req))) return send(res, 401, { error: "Please unlock the dashboard again." });

  const token = process.env.META_ADS_ACCESS_TOKEN || "";
  const rawAccountId = process.env.META_AD_ACCOUNT_ID || "";
  const accountId = rawAccountId.replace(/^act_/i, "");
  if (!token || !/^\d+$/.test(accountId)) {
    return send(res, 503, { error: "Meta Ads reporting credentials are not configured." });
  }

  let range = "last_30d";
  try {
    const requestUrl = new URL(req.url || "/api/meta/insights", "https://" + String(req.headers?.host || "localhost"));
    const requestedRange = requestUrl.searchParams.get("range") || "last_30d";
    if (ALLOWED_RANGES.has(requestedRange)) range = requestedRange;
  } catch {
    return send(res, 400, { error: "Invalid report range." });
  }

  const graphVersion = (process.env.META_GRAPH_API_VERSION || "v27.0").replace(/^\/+|\/+$/g, "");
  if (!/^v\d+\.\d+$/.test(graphVersion)) return send(res, 500, { error: "Meta Graph API version configuration is invalid." });

  try {
    const accountUrl = new URL("https://graph.facebook.com/" + graphVersion + "/act_" + accountId);
    accountUrl.searchParams.set("fields", "name,currency,timezone_name");

    const insightsUrl = new URL("https://graph.facebook.com/" + graphVersion + "/act_" + accountId + "/insights");
    insightsUrl.searchParams.set("level", "campaign");
    insightsUrl.searchParams.set("breakdowns", "publisher_platform,platform_position");
    insightsUrl.searchParams.set("date_preset", range);
    insightsUrl.searchParams.set("fields", [
      "campaign_id", "campaign_name", "spend", "impressions", "reach",
      "clicks", "ctr", "cpc", "actions", "action_values", "purchase_roas", "publisher_platform", "platform_position",
    ].join(","));
    insightsUrl.searchParams.set("limit", "200");

    const [account, insights] = await Promise.all([
      graphGet(accountUrl, token),
      graphGet(insightsUrl, token),
    ]);

    const campaigns = (Array.isArray(insights.data) ? insights.data : []).map((row: any) => {
      const purchases = actionValue(row.actions, PURCHASE_TYPES);
      const purchaseValue = actionValue(row.action_values, PURCHASE_TYPES);
      const roas = actionValue(row.purchase_roas, PURCHASE_TYPES);
      return {
        campaignId: String(row.campaign_id || row.campaign_name || "unknown"),
        campaignName: String(row.campaign_name || "Unnamed campaign"),
        platform: String(row.publisher_platform || "unknown"),
        placement: String(row.platform_position || "all"),
        spend: numeric(row.spend),
        impressions: numeric(row.impressions),
        reach: numeric(row.reach),
        clicks: numeric(row.clicks),
        ctr: numeric(row.ctr),
        cpc: numeric(row.cpc),
        purchases,
        purchaseValue,
        roas,
      };
    }).filter((row: any) => row.platform === "instagram").sort((a: any, b: any) => b.spend - a.spend);

    const sum = (key: "spend" | "impressions" | "clicks" | "purchases" | "purchaseValue") =>
      campaigns.reduce((total: number, row: any) => total + row[key], 0);
    const spend = sum("spend");
    const impressions = sum("impressions");
    const clicks = sum("clicks");
    const purchases = sum("purchases");
    const purchaseValue = sum("purchaseValue");

    return send(res, 200, {
      account: {
        name: String(account.name || "Meta Ad Account"),
        currency: String(account.currency || "INR"),
        timezoneName: String(account.timezone_name || ""),
      },
      range,
      summary: {
        spend,
        impressions,
        clicks,
        purchases,
        purchaseValue,
        ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
        cpc: clicks > 0 ? spend / clicks : 0,
        roas: spend > 0 ? purchaseValue / spend : 0,
      },
      campaigns,
      hasMore: Boolean(insights?.paging?.next),
    });
  } catch (error) {
    const code = Number((error as any)?.metaCode);
    if (Number.isFinite(code) && code > 0) {
      return send(res, 502, { error: "Meta Ads access failed. Check the ads_read permission and ad-account assignment.", metaCode: code });
    }
    return send(res, 502, { error: "Unable to retrieve Meta Ads data right now. Please try again later." });
  }
}
