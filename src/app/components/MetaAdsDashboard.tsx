import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, LogOut, LockKeyhole, RefreshCw, Wallet, Eye, MousePointerClick, ShoppingBag } from "lucide-react";
import { isMetaPixelConfigured } from "../../lib/metaPixel";

type Range = "last_7d" | "last_30d" | "this_month";
type Campaign = {
  campaignId: string;
  campaignName: string;
  platform: string;
  placement: string;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number;
  cpc: number;
  purchases: number;
  purchaseValue: number;
  roas: number;
};
type Report = {
  account: { name: string; currency: string; timezoneName: string };
  range: Range;
  summary: {
    spend: number;
    impressions: number;
    clicks: number;
    purchases: number;
    purchaseValue: number;
    ctr: number;
    cpc: number;
    roas: number;
  };
  campaigns: Campaign[];
  hasMore: boolean;
};

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return value.toLocaleString("en-IN");
  }
}

function compact(value: number): string {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function MetaAdsDashboard() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [range, setRange] = useState<Range>("last_30d");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pixelConfigured = isMetaPixelConfigured();

  const loadReport = useCallback(async (selectedRange: Range) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/meta/insights?range=" + encodeURIComponent(selectedRange), {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Unable to load Meta Ads data.");
      setReport(body as Report);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load Meta Ads data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const originalRobots = robots?.content;
    if (robots) robots.content = "noindex,nofollow,noarchive";
    let active = true;
    fetch("/api/meta/session", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Unable to check dashboard access.");
        if (!active) return;
        setConfigured(Boolean(body.configured));
        setAuthenticated(Boolean(body.authenticated));
      })
      .catch((caught) => {
        if (active) {
          setConfigured(false);
          setError(caught instanceof Error ? caught.message : "Unable to check dashboard access.");
        }
      });
    return () => {
      active = false;
      if (robots && originalRobots !== undefined) robots.content = originalRobots;
    };
  }, []);

  useEffect(() => {
    if (authenticated) loadReport(range);
  }, [authenticated, range, loadReport]);

  const chartData = useMemo(
    () => (report?.campaigns ?? []).slice(0, 8).map((campaign) => ({
      name: campaign.campaignName.length > 22
        ? campaign.campaignName.slice(0, 19) + "…"
        : campaign.campaignName,
      spend: campaign.spend,
    })),
    [report],
  );

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError("");
    try {
      const response = await fetch("/api/meta/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Access denied.");
      setPassword("");
      setAuthenticated(true);
    } catch (caught) {
      setLoginError(caught instanceof Error ? caught.message : "Access denied.");
    }
  };

  const logout = async () => {
    await fetch("/api/meta/session", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    }).catch(() => undefined);
    setAuthenticated(false);
    setReport(null);
  };

  if (configured === null) {
    return <main className="min-h-screen bg-[#FAF5E4] p-6 font-['Sora'] text-[#1F3D2B]">Checking secure dashboard setup…</main>;
  }

  if (!configured) {
    return (
      <main className="min-h-screen bg-[#FAF5E4] px-5 py-12 text-[#1F3D2B]">
        <section className="mx-auto max-w-2xl rounded-3xl border border-[#1F3D2B]/10 bg-white p-7 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-[#1F3D2B] p-3 text-[#E2BD87]"><BarChart3 size={25}/></div>
            <div>
              <p className="font-['Sora'] text-xs font-semibold uppercase tracking-[0.18em] text-[#B36235]">Underground</p>
              <h1 className="font-['Anton'] text-3xl">Meta Ads Dashboard</h1>
            </div>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-[#1A1209]/70">
            The dashboard shell is installed, but the read-only Meta connection has not been configured yet.
            No account actions or messages are enabled by this dashboard.
          </p>
          <div className="mt-6 rounded-2xl bg-[#F5EDD0] p-4">
            <p className="font-semibold">Required server-side settings</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li><code>META_AD_ACCOUNT_ID</code></li>
              <li><code>META_ADS_ACCESS_TOKEN</code> — token with <code>ads_read</code> only</li>
              <li><code>META_DASHBOARD_PASSWORD</code></li>
              <li><code>META_DASHBOARD_SESSION_SECRET</code> — at least 32 random characters</li>
            </ul>
          </div>
          <p className="mt-5 text-sm">
            Pixel installation: {pixelConfigured ? "Pixel ID configured; visitor opt-in is still required." : "Waiting for the public VITE_META_PIXEL_ID setting."}
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#1A1209]/55">
            Keep the Ads token and dashboard password in Vercel server environment variables. Never paste them into
            website code, GitHub, or the browser.
          </p>
        </section>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#1F3D2B] px-5 py-12">
        <form onSubmit={login} className="w-full max-w-md rounded-3xl bg-[#FAF5E4] p-7 shadow-2xl">
          <div className="mb-5 inline-flex rounded-2xl bg-[#1F3D2B] p-3 text-[#E2BD87]"><LockKeyhole size={25}/></div>
          <h1 className="font-['Anton'] text-3xl text-[#1F3D2B]">Meta Ads Dashboard</h1>
          <p className="mt-2 text-sm text-[#1A1209]/65">Private, read-only advertising reports for Underground.</p>
          <label className="mt-6 block text-sm font-semibold text-[#1F3D2B]">
            Dashboard password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-2 w-full rounded-xl border border-[#1F3D2B]/20 bg-white px-4 py-3 outline-none focus:border-[#1F3D2B]"
              required
            />
          </label>
          {loginError && <p role="alert" className="mt-3 text-sm text-red-700">{loginError}</p>}
          <button type="submit" className="mt-5 w-full rounded-full bg-[#1F3D2B] px-5 py-3 font-semibold text-white hover:bg-[#162d1f]">
            Unlock dashboard
          </button>
          <p className="mt-4 text-xs text-[#1A1209]/50">This page cannot create, edit, pause, or message anything in Meta.</p>
        </form>
      </main>
    );
  }

  const currency = report?.account.currency || "INR";
  const summary = report?.summary;

  return (
    <main className="min-h-screen bg-[#F7F1DF] px-5 py-8 text-[#1F3D2B] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-[#1F3D2B] p-3 text-[#E2BD87]"><BarChart3 size={25}/></div>
            <div>
              <p className="font-['Sora'] text-xs font-semibold uppercase tracking-[0.18em] text-[#B36235]">Underground</p>
              <h1 className="font-['Anton'] text-3xl">Meta Ads Dashboard</h1>
              <p className="text-xs text-[#1A1209]/55">{report?.account.name || "Advertising account"} · Instagram placements · Read-only reports</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={range} onChange={(event) => setRange(event.target.value as Range)} className="rounded-full border border-[#1F3D2B]/20 bg-white px-4 py-2.5 text-sm">
              <option value="last_7d">Last 7 days</option>
              <option value="last_30d">Last 30 days</option>
              <option value="this_month">This month</option>
            </select>
            <button type="button" onClick={() => loadReport(range)} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#1F3D2B]/20 bg-white px-4 py-2.5 text-sm disabled:opacity-50">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""}/> Refresh
            </button>
            <button type="button" onClick={logout} className="inline-flex items-center gap-2 rounded-full bg-[#1F3D2B] px-4 py-2.5 text-sm text-white">
              <LogOut size={15}/> Lock
            </button>
          </div>
        </header>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {loading && !report ? (
          <p className="mt-10 text-sm">Loading campaign insights…</p>
        ) : report && summary ? (
          <>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard title="Ad spend" value={money(summary.spend, currency)} icon={<Wallet size={18}/>}/>
              <MetricCard title="Impressions" value={compact(summary.impressions)} icon={<Eye size={18}/>}/>
              <MetricCard title="Clicks" value={compact(summary.clicks)} icon={<MousePointerClick size={18}/>}/>
              <MetricCard title="Reported purchases" value={compact(summary.purchases)} icon={<ShoppingBag size={18}/>}/>
              <MetricCard title="Purchase value" value={money(summary.purchaseValue, currency)} icon={<ShoppingBag size={18}/>}/>
              <MetricCard title="CTR" value={summary.ctr.toFixed(2) + "%"} icon={<MousePointerClick size={18}/>}/>
              <MetricCard title="Average CPC" value={money(summary.cpc, currency)} icon={<Wallet size={18}/>}/>
              <MetricCard title="Reported ROAS" value={summary.roas.toFixed(2) + "x"} icon={<BarChart3 size={18}/>}/>
            </div>

            <section className="mt-6 grid gap-5 lg:grid-cols-[1.1fr_1.4fr]">
              <div className="rounded-2xl border border-[#1F3D2B]/10 bg-white p-5">
                <h2 className="font-semibold">Spend by campaign</h2>
                <p className="mt-1 text-xs text-[#1A1209]/50">Top campaigns in the selected period</p>
                <div className="mt-5 h-72">
                  {chartData.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 38 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false}/>
                        <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} height={60} tick={{fontSize:10}}/>
                        <YAxis tickFormatter={(value) => compact(Number(value))} tick={{fontSize:10}}/>
                        <Tooltip formatter={(value) => money(Number(value), currency)}/>
                        <Bar dataKey="spend" name="Spend" fill="#1F6B50" radius={[7,7,0,0]}/>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <p className="pt-8 text-sm text-[#1A1209]/55">No campaigns returned for this period.</p>}
                </div>
              </div>

              <div className="rounded-2xl border border-[#1F3D2B]/10 bg-white p-5">
                <h2 className="font-semibold">Campaign performance</h2>
                <p className="mt-1 text-xs text-[#1A1209]/50">Meta-reported results; attribution can differ from confirmed orders.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="border-b border-[#1F3D2B]/10 text-xs text-[#1A1209]/50">
                      <tr><th className="py-2 pr-3">Campaign</th><th className="py-2 pr-3">Placement</th><th className="py-2 pr-3">Spend</th><th className="py-2 pr-3">Clicks</th><th className="py-2 pr-3">CTR</th><th className="py-2 pr-3">Purchases</th><th className="py-2">ROAS</th></tr>
                    </thead>
                    <tbody>
                      {report.campaigns.map((campaign) => (
                        <tr key={campaign.campaignId + ":" + campaign.platform + ":" + campaign.placement} className="border-b border-[#1F3D2B]/5 align-top">
                          <td className="max-w-[210px] py-3 pr-3 font-medium">{campaign.campaignName}</td>
                          <td className="py-3 pr-3 whitespace-nowrap text-xs capitalize">{campaign.platform} / {campaign.placement.replaceAll("_", " ")}</td>
                          <td className="py-3 pr-3 whitespace-nowrap">{money(campaign.spend,currency)}</td>
                          <td className="py-3 pr-3">{compact(campaign.clicks)}</td>
                          <td className="py-3 pr-3">{campaign.ctr.toFixed(2)}%</td>
                          <td className="py-3 pr-3">{campaign.purchases}</td>
                          <td className="py-3">{campaign.roas.toFixed(2)}x</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {report.hasMore && <p className="mt-3 text-xs text-amber-700">Meta returned more campaigns than the current report page. Increase the page size or use a narrower date range.</p>}
                </div>
              </div>
            </section>

            <p className="mt-5 text-xs leading-relaxed text-[#1A1209]/50">
              Reported purchases, purchase value and ROAS come from Meta attribution, not directly from Underground's order database.
              Numbers may differ because of attribution windows, consent choices, browser restrictions and reporting delays.
              No customer contact information or ingredient selections are sent to this dashboard.
            </p>
          </>
        ) : !error ? (
          <p className="mt-10 text-sm">No campaign data is available for this period.</p>
        ) : null}
      </div>
    </main>
  );
}

function MetricCard({ title, value, icon }: { title: string; value: string; icon: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#1F3D2B]/10 bg-white p-4">
      <div className="flex items-center justify-between text-[#1F3D2B]/60"><span className="text-xs">{title}</span>{icon}</div>
      <p className="mt-2 font-['Anton'] text-2xl text-[#1F3D2B]">{value}</p>
    </section>
  );
}
