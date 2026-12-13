type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  url?: string;
};

type ApiResponse = {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
};

declare const process: { env: Record<string, string | undefined> };

const ALLOWED_RANGES = new Set(["last_7d", "last_30d", "this_month"]);
const PURCHASE_ACTIONS = [
  "omni_purchase",
  "purchase",
  "offsite_conversion.fb_pixel_purchase",
  "offsite_conversion.purchase",
  "onsite_conversion.purchase",
  "onsite_web_purchase",
];

function send(res: ApiResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Vary", "Authorization");
  res.end(JSON.stringify(payload));
}

function bearerToken(req: ApiRequest): string {
  const value = req.headers.authorization;
  if (typeof value !== "string") return "";
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? "";
}

function allowedEmails(): Set<string> {
  return new Set(
    (process.env.META_ADS_ALLOWED_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function verifyStaff(token: string): Promise<{ ok: boolean; email?: string; reason?: string }> {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (!supabaseUrl || !anonKey) return { ok: false, reason: "SUPABASE_NOT_CONFIGURED" };

  const allowed = allowedEmails();
  if (!allowed.size) return { ok: false, reason: "EMAIL_ALLOWLIST_NOT_CONFIGURED" };

  try {
    const response = await fetch(supabaseUrl + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: anonKey,
        Authorization: "Bearer " + token,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return { ok: false, reason: "INVALID_STAFF_SESSION" };
    const user = await response.json() as { email?: string };
    const email = String(user.email ?? "").trim().toLowerCase();
    if (!email || !allowed.has(email)) return { ok: false, reason: "STAFF_NOT_ALLOWED" };
    return { ok: true, email };
  } catch {
    return { ok: false, reason: "AUTH_CHECK_UNAVAILABLE" };
  }
}

function numberValue(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function actionMetric(rows: unknown, actionTypes: string[]): number {
  if (!Array.isArray(rows)) return 0;
  for (const actionType of actionTypes) {
    const row = rows.find((item: any) => item?.action_type === actionType);
    if (row) return numberValue((row as any).value);
  }
  return 0;
}

function purchaseCount(rows: unknown): number {
  return actionMetric(rows, PURCHASE_ACTIONS);
}

function purchaseAmount(rows: unknown): number {
  return actionMetric(rows, PURCHASE_ACTIONS);
}

async function metaGet(url: URL, token: string): Promise<any> {
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.error) {
    const metaError = body?.error ?? {};
    const error = new Error("Meta Graph API request failed.");
    (error as any).metaError = {
      code: metaError.code,
      subcode: metaError.error_subcode,
      type: metaError.type,
      message: typeof metaError.message === "string" ? metaError.message.slice(0, 400) : undefined,
      userTitle: typeof metaError.error_user_title === "string" ? metaError.error_user_title.slice(0, 200) : undefined,
      userMessage: typeof metaError.error_user_msg === "string" ? metaError.error_user_msg.slice(0, 400) : undefined,
      fbtraceId: typeof metaError.fbtrace_id === "string" ? metaError.fbtrace_id.slice(0, 80) : undefined,
    };
    throw error;
  }
  return body;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return send(res, 405, { error: "Method not allowed." });
  }

  const token = bearerToken(req);
  if (!token) return send(res, 401, { error: "Please sign in to Kitchen Dashboard again." });

  const staff = await verifyStaff(token);
  if (!staff.ok) {
    if (staff.reason === "EMAIL_ALLOWLIST_NOT_CONFIGURED") {
      return send(res, 503, {
        code: "META_NOT_CONFIGURED",
        error: "Meta Ads access is not enabled for any staff account yet. Configure the reporting email allowlist in the Kitchen Dashboard Vercel project.",
      });
    }
    if (staff.reason === "SUPABASE_NOT_CONFIGURED") {
      return send(res, 503, { code: "META_NOT_CONFIGURED", error: "Kitchen Dashboard authentication configuration is missing." });
    }
    if (staff.reason === "STAFF_NOT_ALLOWED") return send(res, 403, { error: "Your staff account is not on the Meta Ads reporting access list." });
    if (staff.reason === "INVALID_STAFF_SESSION") return send(res, 401, { error: "Your Kitchen Dashboard session has expired. Sign in again." });
    return send(res, 503, { error: "Unable to verify the Kitchen Dashboard staff session. Please try again." });
  }

  const adAccountId = (process.env.META_AD_ACCOUNT_ID ?? "").trim().replace(/^act_/i, "");
  const metaToken = (process.env.META_ADS_ACCESS_TOKEN ?? "").trim();
  if (!/^\d+$/.test(adAccountId) || !metaToken) {
    return send(res, 503, {
      code: "META_NOT_CONFIGURED",
      error: "Meta reporting is not connected yet. Configure the ad account ID and read-only Meta token on the Kitchen Dashboard Vercel project.",
    });
  }

  let range: string;
  try {
    const url = new URL(req.url ?? "/api/meta/insights", "https://" + String(req.headers.host ?? "localhost"));
    const requested = url.searchParams.get("range") ?? "last_30d";
    range = ALLOWED_RANGES.has(requested) ? requested : "last_30d";
  } catch {
    return send(res, 400, { error: "Invalid report period." });
  }

  const version = (process.env.META_GRAPH_API_VERSION ?? "v27.0").trim();
  if (!/^v\d+\.\d+$/.test(version)) {
    return send(res, 500, { error: "Meta Graph API version configuration is invalid." });
  }

  try {
    const accountUrl = new URL("https://graph.facebook.com/" + version + "/act_" + adAccountId);
    accountUrl.searchParams.set("fields", "name,currency,timezone_name");

    // Verify token + ad-account visibility first, so access errors are separated
    // from Insights query/parameter errors.
    const account = await metaGet(accountUrl, metaToken);

    const allRows: any[] = [];
    let after = "";
    let hasMore = false;
    const pageLimit = 100;
    const maxPagesPerRefresh = 5;

    for (let page = 0; page < maxPagesPerRefresh; page += 1) {
      const insightsUrl = new URL("https://graph.facebook.com/" + version + "/act_" + adAccountId + "/insights");
      insightsUrl.searchParams.set("level", "ad");
      insightsUrl.searchParams.set("breakdowns", "publisher_platform,platform_position");
      insightsUrl.searchParams.set("date_preset", range);
      insightsUrl.searchParams.set("limit", String(pageLimit));
      insightsUrl.searchParams.set("fields", [
        "ad_id", "ad_name", "adset_id", "adset_name", "campaign_id", "campaign_name",
        "spend", "impressions", "reach", "clicks", "inline_link_clicks", "ctr", "cpc", "cpm",
        "actions", "action_values",
      ].join(","));
      if (after) insightsUrl.searchParams.set("after", after);

      const data = await metaGet(insightsUrl, metaToken);
      if (Array.isArray(data.data)) allRows.push(...data.data);
      const nextAfter = String(data?.paging?.cursors?.after ?? "");
      hasMore = Boolean(data?.paging?.next && nextAfter);
      if (!hasMore || !nextAfter || nextAfter === after) {
        hasMore = false;
        break;
      }
      after = nextAfter;
      if (page === maxPagesPerRefresh - 1) hasMore = true;
    }

    const ads = allRows
      .filter((row) => String(row.publisher_platform ?? "").toLowerCase() === "instagram")
      .map((row) => {
        const purchases = purchaseCount(row.actions);
        const reportedPurchaseValue = purchaseAmount(row.action_values);
        return {
          adId: String(row.ad_id ?? row.ad_name ?? "unknown"),
          adName: String(row.ad_name ?? ""),
          adSetName: String(row.adset_name ?? ""),
          campaignName: String(row.campaign_name ?? ""),
          placement: String(row.platform_position ?? "instagram"),
          spend: numberValue(row.spend),
          impressions: numberValue(row.impressions),
          reach: numberValue(row.reach),
          clicks: numberValue(row.clicks),
          linkClicks: numberValue(row.inline_link_clicks),
          ctr: numberValue(row.ctr),
          cpc: numberValue(row.cpc),
          cpm: numberValue(row.cpm),
          purchases,
          purchaseValue: reportedPurchaseValue,
          roas: numberValue(row.spend) > 0 ? reportedPurchaseValue / numberValue(row.spend) : 0,
        };
      })
      .sort((a: any, b: any) => b.spend - a.spend);

    const total = (key: "spend" | "impressions" | "reach" | "clicks" | "linkClicks" | "purchases" | "purchaseValue") =>
      ads.reduce((sum, ad) => sum + ad[key], 0);

    const spend = total("spend");
    const impressions = total("impressions");
    const clicks = total("clicks");
    const linkClicks = total("linkClicks");
    const purchases = total("purchases");
    const totalPurchaseValue = total("purchaseValue");

    return send(res, 200, {
      account: {
        name: String(account.name ?? "Meta Ad Account"),
        currency: String(account.currency ?? "INR"),
        timezoneName: String(account.timezone_name ?? ""),
      },
      range,
      summary: {
        spend,
        impressions,
        reach: total("reach"),
        clicks,
        linkClicks,
        purchases,
        purchaseValue: totalPurchaseValue,
        ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
        cpc: clicks > 0 ? spend / clicks : 0,
        roas: spend > 0 ? totalPurchaseValue / spend : 0,
      },
      ads,
      hasMore,
      pagesFetched: Math.min(maxPagesPerRefresh, Math.max(1, Math.ceil(allRows.length / pageLimit))),
    });
  } catch (error) {
    const metaError = (error as any)?.metaError;
    const metaCode = Number(metaError?.code);
    if (Number.isFinite(metaCode) && metaCode > 0) {
      // Return only Meta's diagnostic fields; never return the access token.
      return send(res, 502, {
        error: "Meta rejected the reporting request.",
        metaCode,
        ...(Number.isFinite(Number(metaError?.subcode)) ? { metaSubcode: Number(metaError.subcode) } : {}),
        ...(typeof metaError?.type === "string" ? { metaType: metaError.type } : {}),
        ...(typeof metaError?.message === "string" ? { metaMessage: metaError.message.replace(metaToken, "[redacted]") } : {}),
        ...(typeof metaError?.userTitle === "string" ? { metaUserTitle: metaError.userTitle } : {}),
        ...(typeof metaError?.userMessage === "string" ? { metaUserMessage: metaError.userMessage } : {}),
        ...(typeof metaError?.fbtraceId === "string" ? { fbtraceId: metaError.fbtraceId } : {}),
      });
    }
    const cause = (error as any)?.cause;
    const rawMessage = error instanceof Error ? error.message : String(error ?? "Unknown error");
    const safeMessage = rawMessage.replace(metaToken, "[redacted]").slice(0, 400);
    const causeMessage = typeof cause?.message === "string"
      ? cause.message.replace(metaToken, "[redacted]").slice(0, 300)
      : undefined;
    const diagnosticCode = typeof cause?.code === "string" ? cause.code.slice(0, 80) : undefined;
    const diagnosticType = error instanceof Error ? error.name : "UnknownError";

    // Keep useful diagnostics for operators without ever logging or returning credentials.
    console.error("[meta-insights] Unexpected reporting error", {
      type: diagnosticType,
      message: safeMessage,
      causeMessage,
      diagnosticCode,
    });

    return send(res, 502, {
      error: "Unable to retrieve Meta Ads reports right now. Please try again later.",
      metaType: diagnosticType,
      metaMessage: safeMessage,
      ...(causeMessage ? { metaCause: causeMessage } : {}),
      ...(diagnosticCode ? { metaDiagnosticCode: diagnosticCode } : {}),
    });
  }
}
