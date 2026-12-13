import { useCallback, useEffect, useMemo, useState } from "react";
import "../meta-ads.css";

type Range = "last_7d" | "last_30d" | "this_month";

type AdRow = {
  adId: string;
  adName: string;
  adSetName: string;
  campaignName: string;
  placement: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  linkClicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  purchases: number;
  purchaseValue: number;
  roas: number;
};

type MetaReport = {
  account: { name: string; currency: string; timezoneName: string };
  range: Range;
  summary: {
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    linkClicks: number;
    purchases: number;
    purchaseValue: number;
    ctr: number;
    cpc: number;
    roas: number;
  };
  ads: AdRow[];
  hasMore: boolean;
  pagesFetched: number;
};

type Props = {
  accessToken: string;
  signedInEmail: string;
  onBackToOrders: () => void;
  onSignOut: () => Promise<void>;
};

function currency(value: number, code: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code || "INR",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return "₹" + Math.round(value).toLocaleString("en-IN");
  }
}

function compact(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function Metric({ label, value, helper }: { label: string; value: string; helper?: string }) {
  return (
    <article className="meta-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {helper && <small>{helper}</small>}
    </article>
  );
}

export default function MetaAdsPage({ accessToken, signedInEmail, onBackToOrders, onSignOut }: Props) {
  const [range, setRange] = useState<Range>("last_30d");
  const [report, setReport] = useState<MetaReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [setupMissing, setSetupMissing] = useState(false);

  const loadReport = useCallback(async (selectedRange: Range) => {
    setLoading(true);
    setError("");
    setSetupMissing(false);
    try {
      const response = await fetch("/api/meta/insights?range=" + encodeURIComponent(selectedRange), {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: "Bearer " + accessToken,
        },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 503 && body.code === "META_NOT_CONFIGURED") {
          setSetupMissing(true);
        }
        const diagnosticParts: string[] = [];
        if (body.metaCode) diagnosticParts.push("Meta error code " + body.metaCode);
        if (body.metaSubcode) diagnosticParts.push("subcode " + body.metaSubcode);
        if (body.metaType) diagnosticParts.push(String(body.metaType));
        const metaDetail = body.metaUserMessage || body.metaMessage;
        if (metaDetail) diagnosticParts.push(String(metaDetail));
        if (body.metaCause) diagnosticParts.push("Cause: " + String(body.metaCause));
        if (body.metaDiagnosticCode) diagnosticParts.push("Diagnostic code " + String(body.metaDiagnosticCode));
        if (body.fbtraceId) diagnosticParts.push("Reference " + body.fbtraceId);
        const diagnostic = diagnosticParts.length ? " (" + diagnosticParts.join(" · ") + ")" : "";
        throw new Error((body.error || "Unable to retrieve Meta Ads reports.") + diagnostic);
      }
      setReport(body as MetaReport);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to retrieve Meta Ads reports.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadReport(range);
  }, [loadReport, range]);

  const topSpend = useMemo(() => Math.max(1, ...((report?.ads ?? []).map((ad) => ad.spend))), [report]);
  const code = report?.account.currency || "INR";
  const summary = report?.summary;

  return (
    <main className="meta-ads-shell">
      <header className="meta-ads-header">
        <div>
          <p className="meta-ads-eyebrow">UNDERGROUND KITCHEN OS · MARKETING</p>
          <h1>Meta Ads Insights</h1>
          <p className="meta-ads-muted">Private advertising reports · Signed in as {signedInEmail}</p>
        </div>
        <div className="meta-ads-actions">
          <button type="button" className="meta-ads-button meta-ads-button-secondary" onClick={onBackToOrders}>Back to orders</button>
          <button type="button" className="meta-ads-button meta-ads-button-quiet" onClick={() => void onSignOut()}>Sign out</button>
        </div>
      </header>

      <section className="meta-ads-toolbar">
        <div>
          <strong>Instagram ad placements</strong>
          <p>Read-only data from your selected Meta ad account. No campaign controls are available here.</p>
        </div>
        <div className="meta-ads-controls">
          <label>
            Reporting period
            <select value={range} onChange={(event) => setRange(event.target.value as Range)}>
              <option value="last_7d">Last 7 days</option>
              <option value="last_30d">Last 30 days</option>
              <option value="this_month">This month</option>
            </select>
          </label>
          <button type="button" className="meta-ads-button" onClick={() => void loadReport(range)} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh report"}
          </button>
        </div>
      </section>

      {setupMissing && (
        <section className="meta-ads-notice">
          <h2>Meta connection not configured yet</h2>
          <p>The reporting screen is installed inside Kitchen Dashboard. To activate live reports, add these values as server-side environment variables to the Kitchen Dashboard Vercel project:</p>
          <ul>
            <li><code>META_AD_ACCOUNT_ID</code> — only the ad account ID you want to report on</li>
            <li><code>META_ADS_ACCESS_TOKEN</code> — a server-side system-user token scoped to <code>ads_read</code> only</li>
            <li><code>META_ADS_ALLOWED_EMAILS</code> — comma-separated staff emails allowed to view ad data</li>
            <li><code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> — existing Kitchen Dashboard login configuration</li>
          </ul>
          <p className="meta-ads-security-note">Never put the Meta access token in a VITE_ variable, browser storage, chat, or GitHub. Do not add messaging, publishing, or ads_management permissions.</p>
        </section>
      )}

      {error && !setupMissing && <div className="meta-ads-error" role="alert">{error}</div>}

      {loading && !report ? (
        <div className="meta-ads-empty">Loading Instagram advertising data…</div>
      ) : report && summary ? (
        <>
          <section className="meta-ads-metrics" aria-label="Instagram ad performance summary">
            <Metric label="Ad spend" value={currency(summary.spend, code)} helper="Selected period"/>
            <Metric label="Impressions" value={compact(summary.impressions)}/>
            <Metric label="Ad-level reach (sum)" value={compact(summary.reach)} helper="May count people across multiple ads"/>
            <Metric label="Link clicks" value={compact(summary.linkClicks)}/>
            <Metric label="CTR" value={summary.ctr.toFixed(2) + "%"}/>
            <Metric label="Average CPC" value={currency(summary.cpc, code)}/>
            <Metric label="Reported purchases" value={compact(summary.purchases)} helper="Meta attribution"/>
            <Metric label="Reported ROAS" value={summary.roas.toFixed(2) + "x"} helper="Meta attribution"/>
          </section>

          <section className="meta-ads-panel">
            <div className="meta-ads-panel-heading">
              <div>
                <h2>Spend by ad</h2>
                <p>{report.ads.length} Instagram ad placement rows · {report.account.name}</p>
              </div>
              <span className="meta-ads-readonly">READ ONLY</span>
            </div>
            {report.ads.length === 0 ? (
              <div className="meta-ads-empty">No Instagram placements returned for this period. Check that the selected ad account contains Instagram-delivered ads.</div>
            ) : (
              <div className="meta-ads-table-wrap">
                <table className="meta-ads-table">
                  <thead>
                    <tr>
                      <th>Campaign / Ad set / Ad</th>
                      <th>Placement</th>
                      <th>Spend</th>
                      <th>Impressions</th>
                      <th>Link clicks</th>
                      <th>CTR</th>
                      <th>Purchases</th>
                      <th>ROAS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.ads.map((ad) => (
                      <tr key={ad.adId + ":" + ad.placement}>
                        <td>
                          <strong>{ad.adName || "Unnamed ad"}</strong>
                          <small>{ad.campaignName}</small>
                          <small>{ad.adSetName}</small>
                        </td>
                        <td>{ad.placement.replaceAll("_", " ")}</td>
                        <td className="meta-ads-nowrap">{currency(ad.spend, code)}</td>
                        <td>{compact(ad.impressions)}</td>
                        <td>{compact(ad.linkClicks)}</td>
                        <td>{ad.ctr.toFixed(2)}%</td>
                        <td>{compact(ad.purchases)}</td>
                        <td>{ad.roas.toFixed(2)}x</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="meta-ads-panel">
            <h2>Highest spend ads</h2>
            <div className="meta-ads-bars">
              {report.ads.slice(0, 8).map((ad) => (
                <div className="meta-ads-bar-row" key={ad.adId + ":" + ad.placement}>
                  <div><span>{ad.adName || ad.campaignName}</span><strong>{currency(ad.spend, code)}</strong></div>
                  <div className="meta-ads-bar-track"><span style={{ width: Math.min(100, (ad.spend / topSpend) * 100) + "%" }}/></div>
                </div>
              ))}
            </div>
          </section>

          <p className="meta-ads-footnote">
            Reach is summed from ad-placement rows and is not a deduplicated account-level audience. Purchases and ROAS are Meta-attributed results, not a direct count from the Underground order database.
            Attribution windows and reporting delays can cause differences. This dashboard only reads ad reports;
            it cannot create, edit, pause, or send messages through Meta.
          </p>
          {report.hasMore && <p className="meta-ads-footnote">Meta has more rows than the report limit loaded in this refresh. Narrow the period to inspect fewer ads.</p>}
        </>
      ) : !error ? (
        <div className="meta-ads-empty">No report data is available yet.</div>
      ) : null}
    </main>
  );
}
