import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
    Activity,
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    BarChart3,
    CalendarDays,
    Crown,
    Gauge,
    Lock,
    RefreshCw,
    Search,
    Stethoscope,
    TrendingUp,
    X,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatMonth } from "../../utils/format";
import TrendBadge from "../../components/TrendBadge";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "min-w-0 rounded-2xl border border-line-light bg-card shadow-card";
const tick = { fill: "#756B99", fontSize: 12 };

const CONFIDENCE = {
    high: { tone: "bg-success-bg text-success", label: "High" },
    medium: { tone: "bg-warning-bg text-warning", label: "Medium" },
    low: { tone: "bg-danger-bg text-danger", label: "Low" },
};

const SORT_COLUMNS = [
    { key: "name", label: "Doctor", className: "" },
    { key: "last", label: "Last month", className: "hidden sm:table-cell" },
    { key: "current", label: "This month", className: "" },
    { key: "completion", label: "Completion", className: "hidden md:table-cell" },
    { key: "rx", label: "Prescriptions", className: "hidden md:table-cell" },
];

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

const rateTone = (rate) =>
    rate >= 80 ? { bar: "bg-success", text: "text-success" } : rate >= 50 ? { bar: "bg-warning", text: "text-warning" } : { bar: "bg-danger", text: "text-danger" };

/* ------------------------------------------------------------------ */
/*  Hooks                                                              */
/* ------------------------------------------------------------------ */
function useCountUp(target, duration = 800) {
    const [val, setVal] = useState(0);
    useEffect(() => {
        if (typeof target !== "number") return;
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
            setVal(target);
            return;
        }
        let raf;
        let start;
        const step = (t) => {
            start ??= t;
            const p = Math.min((t - start) / duration, 1);
            setVal(Math.round(target * (1 - Math.pow(1 - p, 3))));
            if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [target, duration]);
    return typeof target === "number" ? val : target;
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function StatCard({ label, value, icon: Icon, tone, hint, delayMs }) {
    const shown = useCountUp(value);
    return (
        <div
            className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
            style={delay(delayMs)}
        >
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />
            <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-secondary">{label}</p>
                    <div className="mt-2 truncate text-3xl font-bold tracking-tight tabular-nums text-ink">{shown}</div>
                </div>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition duration-300 group-hover:rotate-6 group-hover:scale-110 ${tone}`}>
                    <Icon size={20} />
                </div>
            </div>
            {hint && <p className="relative mt-3 truncate text-xs text-ink-muted">{hint}</p>}
        </div>
    );
}

function MiniBars({ months }) {
    const max = Math.max(1, ...months.map((m) => m.total || 0));
    return (
        <div className="flex h-8 items-end gap-0.5" aria-hidden="true">
            {months.slice(-6).map((m, i, arr) => (
                <div
                    key={i}
                    title={`${m.total || 0}`}
                    className={`w-1.5 rounded-sm transition-all duration-500 ${i === arr.length - 1 ? "bg-primary" : "bg-lavender-medium"}`}
                    style={{ height: `${Math.max(((m.total || 0) / max) * 100, 8)}%` }}
                />
            ))}
        </div>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="h-12 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-32 animate-pulse rounded-2xl bg-lavender-light/50" />
                ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="h-96 animate-pulse rounded-2xl bg-lavender-light/40 lg:col-span-2" />
                <div className="h-96 animate-pulse rounded-2xl bg-lavender-light/50" />
            </div>
        </div>
    );
}

function PageTitle({ subtitle = "Predictions and doctor performance" }) {
    return (
        <div className="animate-fade-up mb-6 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                <BarChart3 size={22} />
            </div>
            <div>
                <h1 className="text-2xl font-bold text-ink">Analytics</h1>
                <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Analytics() {
    const [data, setData] = useState(null);
    const [state, setState] = useState("loading"); // loading | ok | locked | error

    const [showActual, setShowActual] = useState(true);
    const [showForecast, setShowForecast] = useState(true);
    const [hoverDx, setHoverDx] = useState(null);

    const [docQuery, setDocQuery] = useState("");
    const [sortKey, setSortKey] = useState("current");
    const [sortDir, setSortDir] = useState("desc");

    const load = useCallback(() => {
        setState("loading");
        return api
            .get(ENDPOINTS.analytics.predictions)
            .then(({ data }) => {
                setData(data);
                setState("ok");
            })
            .catch((e) => {
                if (e.response?.data?.code === "FEATURE_LOCKED") return setState("locked");
                toast.error(errMsg(e));
                setState("error");
            });
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const f = data?.patientLoadForecast;

    const chart = useMemo(() => {
        if (!f) return [];
        const hist = (f.history || []).map((h) => ({ label: formatMonth(h.month), count: h.count, predicted: null }));
        if (hist.length) hist[hist.length - 1].predicted = hist[hist.length - 1].count; // joins the dashed line
        return [...hist, { label: formatMonth(f.nextMonth), count: null, predicted: f.predictedAppointments }];
    }, [f]);

    const doctors = useMemo(() => {
        const rows = (data?.doctorPerformance || []).map((d) => {
            const cur = d.months[d.months.length - 1];
            const last = d.months[d.months.length - 2];
            return { ...d, cur, last, rx: d.prescriptionsThisMonth ?? 0 };
        });

        const s = docQuery.trim().toLowerCase();
        const filtered = s
            ? rows.filter((d) => [d.name, d.specialization].some((v) => v?.toLowerCase().includes(s)))
            : rows;

        const value = {
            name: (d) => (d.name || "").toLowerCase(),
            last: (d) => d.last?.total ?? 0,
            current: (d) => d.cur?.total ?? 0,
            completion: (d) => d.cur?.completionRate ?? 0,
            rx: (d) => d.rx,
        }[sortKey];

        return [...filtered].sort((a, b) => {
            const x = value(a);
            const y = value(b);
            const cmp = typeof x === "string" ? x.localeCompare(y) : x - y;
            return sortDir === "asc" ? cmp : -cmp;
        });
    }, [data, docQuery, sortKey, sortDir]);

    const topDoctorId = useMemo(() => {
        const all = data?.doctorPerformance || [];
        if (!all.length) return null;
        const best = [...all].sort((a, b) => (b.months[b.months.length - 1]?.total ?? 0) - (a.months[a.months.length - 1]?.total ?? 0))[0];
        return (best.months[best.months.length - 1]?.total ?? 0) > 0 ? best.doctorId : null;
    }, [data]);

    const toggleSort = (key) => {
        if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        else {
            setSortKey(key);
            setSortDir(key === "name" ? "asc" : "desc");
        }
    };

    if (state === "loading") return <Skeleton />;

    if (state === "locked") {
        return (
            <div className="mx-auto max-w-3xl pb-10">
                <PageTitle />
                <div className="animate-fade-up relative overflow-hidden rounded-3xl bg-ai-gradient p-10 text-center text-white shadow-card">
                    <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-52 w-52 rounded-full bg-white/25 blur-2xl" />
                    <div className="relative z-10 flex flex-col items-center gap-3">
                        <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40 backdrop-blur-sm">
                            <Lock size={28} />
                        </div>
                        <h3 className="text-xl font-bold">This feature is part of the Pro plan</h3>
                        <p className="max-w-sm text-sm text-white/90">
                            Turn on the Pro plan to get advanced analytics, patient load forecasts and doctor performance.
                        </p>
                        <Link
                            to="/plans"
                            className={`mt-2 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-ai-primary shadow-md transition hover:-translate-y-0.5 hover:shadow-hover active:translate-y-0 ${focusRing}`}
                        >
                            <Crown size={16} /> View plans
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    if (state === "error") {
        return (
            <div className="mx-auto max-w-lg">
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-bg text-danger">
                        <AlertTriangle size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">Could not load analytics</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">Please try again in a moment.</p>
                    <button
                        onClick={load}
                        className={`inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover ${focusRing}`}
                    >
                        <RefreshCw size={15} /> Try again
                    </button>
                </div>
            </div>
        );
    }

    const top = data.topDiagnosesThisMonth || [];
    const maxTop = Math.max(1, ...top.map((d) => d.count));
    const common = data.mostCommonDiseaseThisMonth;
    const confidence = CONFIDENCE[String(f.confidence || "").toLowerCase()];

    return (
        <div className="mx-auto max-w-6xl pb-10">
            <PageTitle />

            {/* ---------- Stats ---------- */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Booked this month" value={f.thisMonthBooked} icon={CalendarDays} tone="bg-lavender-light text-lavender-deep" delayMs={60} />
                <StatCard
                    label={`Forecast: ${formatMonth(f.nextMonth)}`}
                    value={f.predictedAppointments}
                    icon={TrendingUp}
                    tone="bg-info-bg text-info"
                    hint={`Based on ${f.basedOnMonths} months of data`}
                    delayMs={130}
                />
                <StatCard
                    label="Confidence"
                    value={
                        confidence ? (
                            <span className={`inline-block rounded-full px-3 py-1 text-lg font-bold ${confidence.tone}`}>{confidence.label}</span>
                        ) : (
                            <span className="capitalize">{f.confidence}</span>
                        )
                    }
                    icon={Gauge}
                    tone="bg-success-bg text-success"
                    hint="How reliable the forecast is"
                    delayMs={200}
                />
                <StatCard
                    label="Most common illness"
                    value={<span className="text-xl capitalize">{common ? common.name : "—"}</span>}
                    icon={Activity}
                    tone="bg-warning-bg text-warning"
                    hint={common ? `${common.count} time${common.count === 1 ? "" : "s"} this month` : "No data yet"}
                    delayMs={270}
                />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                {/* ---------- Forecast chart ---------- */}
                <div className={`${card} animate-fade-up p-6 transition duration-300 hover:shadow-hover lg:col-span-2`} style={delay(330)}>
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 className="font-semibold text-ink">Patient load forecast</h2>
                            <p className="mt-0.5 text-xs text-ink-muted">Solid line is actual appointments, dashed line is next month's forecast</p>
                        </div>
                        <TrendBadge trend={f.trend} />
                    </div>

                    <div className="mb-3 flex flex-wrap gap-2">
                        <button
                            type="button"
                            aria-pressed={showActual}
                            onClick={() => setShowActual((v) => !v)}
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${showActual ? "bg-lavender-light text-lavender-deep ring-1 ring-lavender-medium" : "border border-line bg-card text-ink-muted"
                                }`}
                        >
                            <span className="h-0.5 w-5 rounded bg-primary" /> Actual
                        </button>
                        <button
                            type="button"
                            aria-pressed={showForecast}
                            onClick={() => setShowForecast((v) => !v)}
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${showForecast ? "bg-lavender-light text-lavender-deep ring-1 ring-lavender-medium" : "border border-line bg-card text-ink-muted"
                                }`}
                        >
                            <span className="h-0 w-5 border-t-2 border-dashed border-lavender-deep" /> Forecast
                        </button>
                    </div>

                    <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={chart} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                            <CartesianGrid vertical={false} stroke="#E6DFF5" strokeDasharray="4 4" />
                            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} />
                            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} />
                            <Tooltip
                                cursor={{ stroke: "#D9CCF5", strokeWidth: 1.5 }}
                                contentStyle={{ borderRadius: 12, border: "1px solid #E6DFF5", boxShadow: "0 8px 25px rgba(143,120,191,0.14)" }}
                                formatter={(v, name) => [v, name === "count" ? "Actual" : "Forecast"]}
                            />
                            <Line
                                type="monotone"
                                dataKey="count"
                                hide={!showActual}
                                stroke="#8F78BF"
                                strokeWidth={3}
                                dot={{ r: 4, fill: "#8F78BF" }}
                                activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }}
                                connectNulls={false}
                                animationDuration={800}
                            />
                            <Line
                                type="monotone"
                                dataKey="predicted"
                                hide={!showForecast}
                                stroke="#A08DD3"
                                strokeWidth={3}
                                strokeDasharray="6 6"
                                dot={{ r: 4, fill: "#fff", stroke: "#A08DD3", strokeWidth: 2 }}
                                activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }}
                                connectNulls={false}
                                animationDuration={800}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                {/* ---------- Top diagnoses ---------- */}
                <div className={`${card} animate-fade-up h-fit p-6 transition duration-300 hover:shadow-hover`} style={delay(390)}>
                    <h2 className="font-semibold text-ink">This month's illnesses</h2>
                    <p className="mt-0.5 text-xs text-ink-muted">Most frequent diagnoses</p>

                    {top.length === 0 ? (
                        <div className="mt-4 flex flex-col items-center gap-2 rounded-xl bg-section py-10 text-center">
                            <Stethoscope size={26} className="animate-float text-lavender-dark" />
                            <p className="text-sm text-ink-secondary">No diagnoses this month.</p>
                        </div>
                    ) : (
                        <ul className="mt-4 space-y-3">
                            {top.map((d, i) => (
                                <li
                                    key={d.name}
                                    onMouseEnter={() => setHoverDx(i)}
                                    onMouseLeave={() => setHoverDx(null)}
                                    className={`animate-fade-up rounded-xl px-3 py-2.5 transition ${hoverDx === i ? "bg-lavender-soft" : ""}`}
                                    style={delay(i * 60)}
                                >
                                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                                        <span className="flex min-w-0 items-center gap-2">
                                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-lavender-light text-[11px] font-bold text-lavender-deep">
                                                {i + 1}
                                            </span>
                                            <span className="truncate font-medium capitalize text-ink">{d.name}</span>
                                        </span>
                                        <span className="font-semibold tabular-nums text-ink">{d.count}</span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-lavender-light">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-700"
                                            style={{ width: `${(d.count / maxTop) * 100}%` }}
                                        />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            {/* ---------- Doctor performance ---------- */}
            <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-ink">Doctor performance</h2>
                {(data.doctorPerformance || []).length > 3 && (
                    <div className="flex w-full items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15 sm:w-64">
                        <Search size={15} className="shrink-0 text-placeholder" />
                        <input
                            value={docQuery}
                            onChange={(e) => setDocQuery(e.target.value)}
                            placeholder="Search a doctor"
                            className="w-full bg-transparent py-2 text-sm text-ink outline-none placeholder:text-placeholder"
                        />
                        {docQuery && (
                            <button
                                onClick={() => setDocQuery("")}
                                aria-label="Clear search"
                                className="rounded-md p-1 text-ink-muted transition hover:bg-lavender-soft hover:text-ink"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                )}
            </div>

            {(data.doctorPerformance || []).length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-14 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <Stethoscope size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No doctors yet</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">Once you add doctors, their performance will show up here.</p>
                </div>
            ) : (
                <div className={`${card} animate-fade-up overflow-hidden`} style={delay(450)}>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-section text-xs uppercase tracking-wide text-ink-muted">
                                <tr>
                                    {SORT_COLUMNS.slice(0, 1).map((c) => (
                                        <th key={c.key} className="px-5 py-3.5 font-semibold">
                                            <SortHead col={c} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                                        </th>
                                    ))}
                                    <th className="px-5 py-3.5 font-semibold">Trend</th>
                                    {SORT_COLUMNS.slice(1).map((c) => (
                                        <th key={c.key} className={`px-5 py-3.5 font-semibold ${c.className}`}>
                                            <SortHead col={c} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody key={`${sortKey}-${sortDir}-${docQuery}`} className="divide-y divide-line-light">
                                {doctors.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-10 text-center text-sm text-ink-secondary">
                                            No doctors match "{docQuery.trim()}".
                                        </td>
                                    </tr>
                                )}
                                {doctors.map((d, i) => {
                                    const rate = d.cur?.completionRate ?? 0;
                                    const tone = rateTone(rate);
                                    return (
                                        <tr
                                            key={d.doctorId}
                                            style={delay(Math.min(i, 8) * 45)}
                                            className="animate-fade-up group transition hover:bg-lavender-soft/60"
                                        >
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm transition group-hover:scale-105">
                                                        {initials(cleanDoctor(d.name))}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="flex items-center gap-2 font-semibold text-ink">
                                                            <span className="truncate">Dr. {cleanDoctor(d.name)}</span>
                                                            {d.doctorId === topDoctorId && (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
                                                                    <Crown size={10} /> Busiest
                                                                </span>
                                                            )}
                                                        </p>
                                                        {d.specialization && <p className="truncate text-xs text-ink-secondary">{d.specialization}</p>}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3">
                                                    <TrendBadge trend={d.trend} />
                                                    <MiniBars months={d.months} />
                                                </div>
                                            </td>
                                            <td className="hidden px-5 py-4 tabular-nums text-ink-secondary sm:table-cell">{d.last?.total ?? 0}</td>
                                            <td className="px-5 py-4">
                                                <span className="font-semibold tabular-nums text-ink">{d.cur?.total ?? 0}</span>
                                                <span className="text-xs text-ink-muted"> ({d.cur?.completed ?? 0} completed)</span>
                                            </td>
                                            <td className="hidden px-5 py-4 md:table-cell">
                                                <div className="flex items-center gap-3">
                                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-lavender-light">
                                                        <div className={`h-full rounded-full transition-all duration-700 ${tone.bar}`} style={{ width: `${rate}%` }} />
                                                    </div>
                                                    <span className={`text-xs font-semibold tabular-nums ${tone.text}`}>{rate}%</span>
                                                </div>
                                            </td>
                                            <td className="hidden px-5 py-4 font-semibold tabular-nums text-ink md:table-cell">{d.rx}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {data.method && <p className="mt-4 text-xs text-ink-muted">{data.method}</p>}
        </div>
    );
}

function SortHead({ col, sortKey, sortDir, onSort }) {
    const active = sortKey === col.key;
    return (
        <button
            type="button"
            onClick={() => onSort(col.key)}
            className={`inline-flex items-center gap-1.5 rounded-md uppercase tracking-wide transition hover:text-lavender-deep ${focusRing} ${active ? "text-lavender-deep" : ""
                }`}
        >
            {col.label}
            {active ? sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : <ArrowUpDown size={12} className="opacity-50" />}
        </button>
    );
}