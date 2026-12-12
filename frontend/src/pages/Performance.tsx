import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { EmptyState, LoadingState, PageHeader, formatSubrole } from "../components/ui";
import api from "../api/axios";

type Summary = {
  reported: number;
  fixed: number;
  pending: number;
  inProgress: number;
  medianHoursToFix: number | null;
  medianHoursToPickup: number | null;
  oldestPendingHours: number | null;
};
type TradeRow = {
  trade: string | null;
  workers: number;
  pending: number;
  inProgress: number;
  oldestPendingHours: number | null;
  fixed: number;
};
type WorkerRow = {
  registration_number: string;
  name: string;
  role: string;
  subrole: string | null;
  fixed: number;
  onTradeShare: number | null;
  medianPickupHours: number | null;
  medianFixHours: number | null;
  pace: number | null;
  inProgress: number;
  oldestInProgressHours: number | null;
  lastFixedAt: string | null;
};
type Report = { days: number | null; summary: Summary; trades: TradeRow[]; workers: WorkerRow[] };

const PERIODS = [
  [7, "7 days"],
  [30, "30 days"],
  [90, "90 days"],
  [0, "All time"],
] as const;

// 0.6 -> "36m", 13.2 -> "13h", 80 -> "3.3d"
const duration = (h: number | null) => {
  if (h === null) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${Math.round(h)}h`;
  const d = h / 24;
  return `${d < 10 ? d.toFixed(1) : Math.round(d)}d`;
};

const STALE_HOURS = 7 * 24; // open longer than a week deserves a look

// Pace: time taken relative to the typical time for the same kind of job
const Pace = ({ pace }: { pace: number | null }) => {
  if (pace === null) return <span className="text-stone-400" title="Needs at least 3 timed jobs">—</span>;
  const word = pace < 0.85 ? "faster" : pace > 1.15 ? "slower" : "typical";
  const arrow = pace < 0.85 ? "↓" : pace > 1.15 ? "↑" : "≈";
  return (
    <span className="whitespace-nowrap" title={`Takes ${pace.toFixed(2)}× the usual time for the same kind of job`}>
      <span className="font-mono tabular-nums text-stone-900">{pace.toFixed(2)}×</span>{" "}
      <span className="text-xs text-stone-500">
        {arrow} {word}
      </span>
    </span>
  );
};

const Performance = () => {
  const [days, setDays] = useState<number>(30);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await api.get("/admin/performance", { params: { days } });
        if (!cancelled) setReport(res.data);
      } catch (err: any) {
        if (err?.response?.status === 403) {
          navigate("/dashboard");
          return;
        }
        if (!cancelled) setError("Couldn't load the numbers. Is the server running?");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [days, navigate]);

  const s = report?.summary;
  const maxFixed = Math.max(1, ...(report?.workers.map((w) => w.fixed) ?? [1]));
  const periodLabel = days ? `last ${days} days` : "all time";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="page">
        <PageHeader
          title="Performance"
          subtitle="How fast tickets get picked up and fixed, and who's doing the fixing."
          actions={
            <div className="segmented" role="group" aria-label="Time period">
              {PERIODS.map(([value, label]) => (
                <button key={value} aria-pressed={days === value} onClick={() => setDays(value)}>
                  {label}
                </button>
              ))}
            </div>
          }
        />

        {error && <div className="alert-error mb-6">{error}</div>}

        {loading && !report ? (
          <LoadingState label="Crunching the numbers…" />
        ) : report && s ? (
          <div className={`space-y-10 transition-opacity ${loading ? "opacity-60" : ""}`}>
            {/* Headline numbers */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-5" aria-label="Summary">
              <div className="stat">
                <p className="stat-label">Reported</p>
                <p className="stat-value">{s.reported}</p>
                <p className="mt-1 text-xs text-stone-500">{periodLabel}</p>
              </div>
              <div className="stat">
                <p className="stat-label">Fixed</p>
                <p className="stat-value">{s.fixed}</p>
                <p className="mt-1 text-xs text-stone-500">{periodLabel}</p>
              </div>
              <div className="stat">
                <p className="stat-label">Wait before pickup</p>
                <p className="stat-value">{duration(s.medianHoursToPickup)}</p>
                <p className="mt-1 text-xs text-stone-500">median, reported → started</p>
              </div>
              <div className="stat">
                <p className="stat-label">Time to fix</p>
                <p className="stat-value">{duration(s.medianHoursToFix)}</p>
                <p className="mt-1 text-xs text-stone-500">median, reported → fixed</p>
              </div>
              <div className="stat border-ink bg-ink col-span-2 lg:col-span-1">
                <p className="stat-label text-stone-400">Open right now</p>
                <p className="stat-value text-stone-50">{s.pending + s.inProgress}</p>
                <p className="mt-1 text-xs text-stone-400">
                  {s.pending} waiting · {s.inProgress} in progress
                  {s.oldestPendingHours !== null && <> · oldest {duration(s.oldestPendingHours)}</>}
                </p>
              </div>
            </section>

            {/* Backlog by trade */}
            <section>
              <div className="mb-4">
                <h2 className="section-title">Backlog by trade</h2>
                <p className="text-sm text-stone-500">What's open right now for each trade, and how much it fixed in the {periodLabel}.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {report.trades.map((t) => {
                  const open = t.pending + t.inProgress;
                  const stale = t.oldestPendingHours !== null && t.oldestPendingHours > STALE_HOURS;
                  return (
                    <div key={t.trade ?? "none"} className="card p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-base font-semibold">{t.trade ? formatSubrole(t.trade) : "No trade"}</p>
                          <p className="text-xs text-stone-500">
                            {t.trade ? `${t.workers} worker${t.workers === 1 ? "" : "s"}` : "Objects no trade covers"}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-2xl leading-none font-semibold tabular-nums">{open}</p>
                          <p className="mt-1 text-xs text-stone-500">open</p>
                        </div>
                      </div>

                      {/* Thin split of the open tickets; the figures below carry the numbers */}
                      <div className="mt-4 flex h-2 gap-[2px] overflow-hidden rounded-full bg-stone-100" aria-hidden>
                        {t.pending > 0 && <span className="h-full rounded-full bg-amber-400" style={{ flexGrow: t.pending }} />}
                        {t.inProgress > 0 && <span className="h-full rounded-full bg-sky-500" style={{ flexGrow: t.inProgress }} />}
                      </div>
                      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="flex items-center gap-1.5 text-stone-500">
                            <span className="h-2 w-2 rounded-[2px] bg-amber-400" /> Waiting
                          </dt>
                          <dd className="mt-0.5 font-mono text-sm text-stone-900 tabular-nums">{t.pending}</dd>
                        </div>
                        <div>
                          <dt className="flex items-center gap-1.5 text-stone-500">
                            <span className="h-2 w-2 rounded-[2px] bg-sky-500" /> In progress
                          </dt>
                          <dd className="mt-0.5 font-mono text-sm text-stone-900 tabular-nums">{t.inProgress}</dd>
                        </div>
                        <div>
                          <dt className="text-stone-500">Fixed</dt>
                          <dd className="mt-0.5 font-mono text-sm text-stone-900 tabular-nums">{t.fixed}</dd>
                        </div>
                      </dl>
                      {t.oldestPendingHours !== null && (
                        <p className={`mt-3 text-xs ${stale ? "font-medium text-rose-700" : "text-stone-500"}`}>
                          {stale && "⚠ "}Oldest waiting ticket: {duration(t.oldestPendingHours)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Per worker */}
            <section>
              <div className="mb-4">
                <h2 className="section-title">Workers</h2>
                <p className="text-sm text-stone-500">
                  Pace compares each job with the usual time for that kind of object, so a projector and a chair count fairly.
                </p>
              </div>
              {report.workers.length === 0 ? (
                <EmptyState title="No workers yet">Add worker accounts from the Users page.</EmptyState>
              ) : (
                <div className="overflow-hidden rounded-md border border-stone-300/80 bg-white">
                  <div className="overflow-x-auto">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Worker</th>
                          <th>Trade</th>
                          <th className="min-w-44">Fixed</th>
                          <th title="Share of their fixes that were in their own trade">In trade</th>
                          <th title="Median time from reported to started">Pickup</th>
                          <th title="Median time from started to fixed">Fix time</th>
                          <th>Pace</th>
                          <th>On their plate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.workers.map((w) => {
                          const stale = w.oldestInProgressHours !== null && w.oldestInProgressHours > STALE_HOURS;
                          return (
                            <tr key={w.registration_number}>
                              <td>
                                <Link to={`/profile/${w.registration_number}`} className="font-medium text-stone-900 hover:underline">
                                  {w.name}
                                </Link>
                                <div className="font-mono text-[11px] text-stone-500">{w.registration_number}</div>
                              </td>
                              <td>
                                {w.role === "admin" ? (
                                  <span className="badge badge-accent">Admin</span>
                                ) : w.subrole ? (
                                  formatSubrole(w.subrole)
                                ) : (
                                  <span className="text-stone-400">General</span>
                                )}
                              </td>
                              <td>
                                <div className="flex items-center gap-3" title={`${w.fixed} fixed in the ${periodLabel}`}>
                                  <span className="w-7 text-right font-mono text-stone-900 tabular-nums">{w.fixed}</span>
                                  <span className="h-1.5 flex-1 rounded-full bg-stone-200">
                                    {w.fixed > 0 && (
                                      <span className="block h-full rounded-full bg-stone-800" style={{ width: `${(w.fixed / maxFixed) * 100}%` }} />
                                    )}
                                  </span>
                                </div>
                              </td>
                              <td className="font-mono tabular-nums">
                                {w.onTradeShare === null ? <span className="text-stone-400">—</span> : `${Math.round(w.onTradeShare * 100)}%`}
                              </td>
                              <td className="font-mono tabular-nums">{duration(w.medianPickupHours)}</td>
                              <td className="font-mono tabular-nums">{duration(w.medianFixHours)}</td>
                              <td>
                                <Pace pace={w.pace} />
                              </td>
                              <td>
                                {w.inProgress === 0 ? (
                                  <span className="text-stone-400">Nothing</span>
                                ) : (
                                  <span className="whitespace-nowrap">
                                    <span className="font-mono text-stone-900 tabular-nums">{w.inProgress}</span>
                                    <span className={`ml-1.5 text-xs ${stale ? "font-medium text-rose-700" : "text-stone-500"}`}>
                                      {stale && "⚠ "}oldest {duration(w.oldestInProgressHours)}
                                    </span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
};

export default Performance;
