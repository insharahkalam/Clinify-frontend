import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    ArrowRight,
    BarChart3,
    CalendarDays,
    Clock,
    Crown,
    FileText,
    Lock,
    RefreshCw,
    ShieldCheck,
    Stethoscope,
    UserCog,
    UserPlus,
    Users,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { formatDate, formatDay, formatMonth, planLimit, planUsed, todayStr } from "../../utils/format";

/* ------------------------------------------------------------------ */
/*  Routes: set these to match your app                                */
/* ------------------------------------------------------------------ */
const LINKS = {
    doctors: "/doctors",
    staff: "/receptionists",
    patients: "/patients",
    analytics: "/analytics",
    plans: "/plans",
};

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "min-w-0 rounded-2xl border border-line-light bg-card shadow-card";
const tick = { fill: "#756B99", fontSize: 12 };

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
}

function timeAgo(value) {
    const t = new Date(value).getTime();
    if (!t) return "";
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} h ago`;
    const days = Math.round(hrs / 24);
    if (days < 30) return `${days} day${days > 1 ? "s" : ""} ago`;
    return formatDate(value);
}

// The API may return a plain array or { patients: [...] } / { staff: [...] }
const asList = (data, key) => (Array.isArray(data) ? data : data?.[key] || []);
const time = (v) => new Date(v || 0).getTime();

/* ------------------------------------------------------------------ */
/*  Hooks                                                              */
/* ------------------------------------------------------------------ */
function useCountUp(target, duration = 900) {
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

function useClock() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(id);
    }, []);
    return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function StatCard({ label, value, icon: Icon, tone, hint, to, delayMs }) {
    const shown = useCountUp(value);
    const body = (
        <>
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />
            <div className="relative flex items-start justify-between">
                <div>
                    <p className="text-sm font-medium text-ink-secondary">{label}</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-ink">
                        {typeof shown === "number" ? shown.toLocaleString() : shown}
                    </p>
                </div>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition duration-300 group-hover:rotate-6 group-hover:scale-110 ${tone}`}>
                    <Icon size={20} />
                </div>
            </div>
            {hint && <p className="relative mt-3 truncate text-xs text-ink-muted">{hint}</p>}
        </>
    );
    const cls = `${card} animate-fade-up group relative block overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover ${focusRing}`;
    return to ? (
        <Link to={to} className={cls} style={delay(delayMs)}>
            {body}
        </Link>
    ) : (
        <div className={cls} style={delay(delayMs)}>
            {body}
        </div>
    );
}

function Panel({ title, subtitle, action, delayMs = 0, className = "", children }) {
    return (
        <section className={`${card} animate-fade-up p-6 transition duration-300 hover:shadow-hover ${className}`} style={delay(delayMs)}>
            <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                    <h2 className="font-semibold text-ink">{title}</h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

function ViewAll({ to }) {
    return (
        <Link to={to} className="group flex shrink-0 items-center gap-1 text-sm font-medium text-lavender-deep hover:underline">
            All <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
        </Link>
    );
}

function EmptyNote({ icon: Icon, text }) {
    return (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-section py-9 text-center">
            <Icon size={24} className="animate-float text-lavender-dark" />
            <p className="text-sm text-ink-secondary">{text}</p>
        </div>
    );
}

function Notice({ children }) {
    return (
        <p className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-xs text-ink">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warning" />
            {children}
        </p>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <div className="h-48 animate-pulse rounded-3xl bg-lavender-light/60" />
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-32 animate-pulse rounded-2xl bg-lavender-light/50" />
                ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="h-80 animate-pulse rounded-2xl bg-lavender-light/40 lg:col-span-2" />
                <div className="h-80 animate-pulse rounded-2xl bg-lavender-light/50" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function AdminDashboard() {
    const { user } = useAuth();
    const today = todayStr();
    const clock = useClock();

    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const [showActual, setShowActual] = useState(true);
    const [showForecast, setShowForecast] = useState(true);

    const load = useCallback(async () => {
        setRefreshing(true);
        const [pat, docs, recs, feat, usage, sub, analytics] = await Promise.allSettled([
            api.get(ENDPOINTS.admin.patients),
            api.get(ENDPOINTS.admin.staff, { params: { role: "doctor" } }),
            api.get(ENDPOINTS.admin.staff, { params: { role: "receptionist" } }),
            api.get(ENDPOINTS.subscription.features),
            api.get(ENDPOINTS.subscription.usage),
            api.get(ENDPOINTS.subscription.base),
            api.get(ENDPOINTS.analytics.predictions),
        ]);

        const ok = (r) => r.status === "fulfilled";
        const coreOk = ok(pat) || ok(docs) || ok(recs);

        if (!coreOk) {
            setFailed(true);
        } else {
            setFailed(false);
            setData({
                patients: ok(pat) ? asList(pat.value.data, "patients") : null,
                doctors: ok(docs) ? asList(docs.value.data, "staff") : null,
                receptionists: ok(recs) ? asList(recs.value.data, "staff") : null,
                plan: ok(feat) ? { features: feat.value.data, usage: ok(usage) ? usage.value.data : null, sub: ok(sub) ? sub.value.data : null } : null,
                analytics: ok(analytics)
                    ? { status: "ok", data: analytics.value.data }
                    : analytics.reason?.response?.data?.code === "FEATURE_LOCKED"
                        ? { status: "locked" }
                        : { status: "error" },
            });
        }
        setRefreshing(false);
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    /* ---------- derived data ---------- */
    const patients = data?.patients;
    const doctors = data?.doctors;
    const receptionists = data?.receptionists;

    const registrations = useMemo(() => {
        if (!patients) return null;
        const now = new Date();
        const months = Array.from({ length: 6 }, (_, i) => {
            const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
            return { y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString("en-US", { month: "short" }), count: 0 };
        });
        patients.forEach((p) => {
            const d = new Date(p.createdAt);
            const slot = months.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
            if (slot) slot.count += 1;
        });
        return months;
    }, [patients]);

    const recentPatients = useMemo(
        () => [...(patients || [])].sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, 5),
        [patients]
    );

    const recentDoctors = useMemo(
        () => [...(doctors || [])].sort((a, b) => time(b.createdAt) - time(a.createdAt)).slice(0, 5),
        [doctors]
    );

    const analytics = data?.analytics;
    const forecast = analytics?.status === "ok" ? analytics.data.patientLoadForecast : null;

    const chart = useMemo(() => {
        if (!forecast) return [];
        const hist = (forecast.history || []).map((h) => ({ label: formatMonth(h.month), count: h.count, predicted: null }));
        if (hist.length) hist[hist.length - 1].predicted = hist[hist.length - 1].count; // joins the dashed line
        return [...hist, { label: formatMonth(forecast.nextMonth), count: null, predicted: forecast.predictedAppointments }];
    }, [forecast]);

    const busiest = useMemo(() => {
        if (analytics?.status !== "ok") return [];
        return (analytics.data.doctorPerformance || [])
            .map((d) => ({ ...d, cur: d.months[d.months.length - 1] }))
            .sort((a, b) => (b.cur?.total ?? 0) - (a.cur?.total ?? 0))
            .slice(0, 5);
    }, [analytics]);
    const maxBusy = Math.max(1, ...busiest.map((d) => d.cur?.total ?? 0));

    const topDx = analytics?.status === "ok" ? analytics.data.topDiagnosesThisMonth || [] : [];
    const maxDx = Math.max(1, ...topDx.map((d) => d.count));

    if (failed) {
        return (
            <div className="mx-auto max-w-lg">
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-bg text-danger">
                        <AlertTriangle size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">Could not load the dashboard</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">Check your connection and try again.</p>
                    <button
                        onClick={() => {
                            setFailed(false);
                            load();
                        }}
                        className={`inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover ${focusRing}`}
                    >
                        <RefreshCw size={15} /> Try again
                    </button>
                </div>
            </div>
        );
    }
    if (!data) return <Skeleton />;

    /* ---------- plan ---------- */
    const features = data.plan?.features;
    const usage = data.plan?.usage;
    const sub = data.plan?.sub;
    const isPro = features?.plan === "pro";
    const expired = Boolean(sub?.expired);
    const daysLeft = sub?.expiresAt ? Math.ceil((new Date(sub.expiresAt).getTime() - Date.now()) / 86400000) : null;

    const used = usage ? Number(planUsed(usage.patientLimit)) || 0 : null;
    const rawLimit = usage ? planLimit(usage.patientLimit) : null;
    const limitNum = Number(rawLimit);
    const unlimited = rawLimit == null || !Number.isFinite(limitNum) || limitNum <= 0;
    const pct = unlimited || used === null ? 0 : Math.min(100, Math.round((used / limitNum) * 100));

    const tm = usage?.thisMonth;
    const monthMax = registrations ? Math.max(...registrations.map((m) => m.count), 1) : 1;
    const thisMonthRegs = registrations ? registrations[5].count : null;

    const partialFailures = [
        patients === null && "patients",
        doctors === null && "doctors",
        receptionists === null && "staff",
        !data.plan && "plan details",
    ].filter(Boolean);

    const activity = [
        { label: "New patients", value: tm?.newPatients, icon: UserPlus, tone: "bg-lavender-light text-lavender-deep" },
        { label: "Appointments", value: tm?.appointments, icon: CalendarDays, tone: "bg-info-bg text-info" },
        { label: "Diagnoses", value: tm?.diagnoses, icon: Stethoscope, tone: "bg-success-bg text-success" },
        { label: "Prescriptions", value: tm?.prescriptions, icon: FileText, tone: "bg-warning-bg text-warning" },
    ];

    return (
        <div className="mx-auto max-w-7xl pb-10">
            {partialFailures.length > 0 && (
                <div className="animate-fade-up mb-5">
                    <Notice>Some data could not be loaded ({partialFailures.join(", ")}). The rest of the dashboard is still accurate.</Notice>
                </div>
            )}

            {/* ---------- Hero ---------- */}
            <section className="animate-fade-up relative mb-6 overflow-hidden rounded-3xl bg-ai-gradient p-7 text-white shadow-card sm:p-9">
                <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-56 w-56 rounded-full bg-white/20 blur-2xl" />
                <div className="animate-blob pointer-events-none absolute -bottom-16 right-1/3 h-44 w-44 rounded-full bg-lavender-light/30 blur-2xl" style={delay(2500)} />

                <div className="animate-float pointer-events-none absolute right-6 top-8 hidden sm:block md:right-12">
                    <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/20 shadow-hover ring-1 ring-white/40 backdrop-blur-sm">
                        <ShieldCheck size={36} />
                    </div>
                </div>

                <div className="relative z-10">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-white/85">
                        <span>{formatDay(today)}</span>
                        <span className="h-1 w-1 rounded-full bg-white/60" />
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Clock size={14} /> {clock}
                        </span>
                        {features && (
                            <>
                                <span className="h-1 w-1 rounded-full bg-white/60" />
                                <span className="inline-flex items-center gap-1.5 capitalize">
                                    <Crown size={14} /> {features.plan} plan
                                </span>
                            </>
                        )}
                    </div>

                    <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                        {greeting()}, {(user?.name || "Admin").split(" ")[0]} <span className="animate-wave inline-block origin-[70%_70%]">👋</span>
                    </h1>
                    <p className="mt-2 max-w-xl text-sm text-white/90">
                        {[
                            patients && `${patients.length.toLocaleString()} patients`,
                            doctors && `${doctors.length} doctors`,
                            receptionists && `${receptionists.length} receptionists`,
                        ]
                            .filter(Boolean)
                            .join(", ") || "Welcome back."}
                        {thisMonthRegs !== null && ` ${thisMonthRegs} new patient${thisMonthRegs === 1 ? "" : "s"} registered this month.`}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                        <Link
                            to={LINKS.doctors}
                            className={`group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-ai-primary shadow-md transition hover:-translate-y-0.5 hover:shadow-hover active:translate-y-0 ${focusRing}`}
                        >
                            <UserPlus size={16} className="transition group-hover:rotate-6" /> Manage doctors
                        </Link>
                        <button
                            onClick={load}
                            disabled={refreshing}
                            className={`inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-70 ${focusRing}`}
                        >
                            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh
                        </button>
                    </div>
                </div>
            </section>

            {/* ---------- Stats ---------- */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Total patients"
                    value={patients ? patients.length : "—"}
                    icon={Users}
                    tone="bg-lavender-light text-lavender-deep"
                    to={LINKS.patients}
                    hint={thisMonthRegs !== null ? `${thisMonthRegs} new this month` : undefined}
                    delayMs={100}
                />
                <StatCard label="Doctors" value={doctors ? doctors.length : "—"} icon={Stethoscope} tone="bg-info-bg text-info" to={LINKS.doctors} hint="Active on the platform" delayMs={170} />
                <StatCard label="Receptionists" value={receptionists ? receptionists.length : "—"} icon={UserCog} tone="bg-success-bg text-success" to={LINKS.staff} hint="Front-desk staff" delayMs={240} />
                <StatCard
                    label="Appointments this month"
                    value={typeof tm?.appointments === "number" ? tm.appointments : "—"}
                    icon={CalendarDays}
                    tone="bg-warning-bg text-warning"
                    hint={typeof tm?.prescriptions === "number" ? `${tm.prescriptions} prescriptions written` : undefined}
                    delayMs={310}
                />
            </div>

            {/* ---------- Registrations + plan ---------- */}
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Panel title="New patient registrations" subtitle="Last 6 months" delayMs={380} className="lg:col-span-2">
                    {registrations ? (
                        <>
                            <div className="flex h-52 items-end gap-3">
                                {registrations.map((m, i) => (
                                    <div key={m.label + i} className="group flex flex-1 flex-col items-center gap-2">
                                        <span className="text-xs font-semibold tabular-nums text-lavender-deep opacity-0 transition group-hover:opacity-100">
                                            {m.count}
                                        </span>
                                        <div className="flex w-full flex-1 items-end">
                                            <div
                                                className={`w-full rounded-t-xl transition-all duration-700 ${i === registrations.length - 1 ? "bg-primary" : "bg-lavender-medium group-hover:bg-primary/70"
                                                    }`}
                                                style={{ height: `${Math.max((m.count / monthMax) * 100, m.count ? 6 : 2)}%` }}
                                            />
                                        </div>
                                        <span className="text-xs font-medium text-ink-muted">{m.label}</span>
                                    </div>
                                ))}
                            </div>
                            <p className="mt-3 text-xs text-ink-muted">
                                {registrations.reduce((s, m) => s + m.count, 0)} patients registered in the last 6 months
                            </p>
                        </>
                    ) : (
                        <EmptyNote icon={Users} text="Patient data is unavailable right now." />
                    )}
                </Panel>

                <Panel title="Your plan" delayMs={440} action={<ViewAll to={LINKS.plans} />}>
                    {features ? (
                        <>
                            <div className="flex items-center gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-sm">
                                    <Crown size={22} />
                                </div>
                                <div>
                                    <p className="text-xl font-bold capitalize text-ink">{features.plan}</p>
                                    <p className={`text-xs font-semibold ${expired ? "text-warning" : "text-success"}`}>
                                        {expired ? "Expired" : "Active"}
                                        {isPro && sub?.expiresAt && !expired && daysLeft !== null && ` · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
                                    </p>
                                </div>
                            </div>

                            {used !== null && (
                                <div className="mt-5">
                                    <div className="mb-1.5 flex items-center justify-between text-xs text-ink-secondary">
                                        <span>Patient limit</span>
                                        <span className="font-semibold tabular-nums text-lavender-deep">
                                            {used}
                                            {unlimited ? " / Unlimited" : ` / ${limitNum}`}
                                        </span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-lavender-light">
                                        <div
                                            className={`h-full rounded-full transition-all duration-700 ${pct >= 90 ? "bg-danger" : "bg-gradient-to-r from-ai-start to-primary"}`}
                                            style={{ width: unlimited ? "100%" : `${pct}%`, opacity: unlimited ? 0.4 : 1 }}
                                        />
                                    </div>
                                    {!unlimited && pct >= 90 && <p className="mt-2 text-xs font-medium text-danger">You are close to the patient limit.</p>}
                                </div>
                            )}

                            {!isPro && (
                                <Link
                                    to={LINKS.plans}
                                    className={`mt-5 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] ${focusRing}`}
                                >
                                    <Crown size={15} /> Upgrade to Pro
                                </Link>
                            )}
                        </>
                    ) : (
                        <EmptyNote icon={Crown} text="Plan details are unavailable right now." />
                    )}
                </Panel>
            </div>

            {/* ---------- Forecast + activity ---------- */}
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                {analytics?.status === "ok" && forecast ? (
                    <Panel
                        title="Appointments forecast"
                        subtitle={`Next month (${formatMonth(forecast.nextMonth)}): about ${forecast.predictedAppointments} appointments`}
                        delayMs={500}
                        className="lg:col-span-2"
                        action={
                            <Link to={LINKS.analytics} className="group flex shrink-0 items-center gap-1 text-sm font-medium text-lavender-deep hover:underline">
                                Analytics <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
                            </Link>
                        }
                    >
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
                        <ResponsiveContainer width="100%" height={240}>
                            <LineChart data={chart} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="#E6DFF5" strokeDasharray="4 4" />
                                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={tick} />
                                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} />
                                <Tooltip
                                    cursor={{ stroke: "#D9CCF5", strokeWidth: 1.5 }}
                                    contentStyle={{ borderRadius: 12, border: "1px solid #E6DFF5", boxShadow: "0 8px 25px rgba(143,120,191,0.14)" }}
                                    formatter={(v, name) => [v, name === "count" ? "Actual" : "Forecast"]}
                                />
                                <Line type="monotone" dataKey="count" hide={!showActual} stroke="#8F78BF" strokeWidth={3} dot={{ r: 4, fill: "#8F78BF" }} activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }} connectNulls={false} animationDuration={800} />
                                <Line type="monotone" dataKey="predicted" hide={!showForecast} stroke="#A08DD3" strokeWidth={3} strokeDasharray="6 6" dot={{ r: 4, fill: "#fff", stroke: "#A08DD3", strokeWidth: 2 }} activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }} connectNulls={false} animationDuration={800} />
                            </LineChart>
                        </ResponsiveContainer>
                    </Panel>
                ) : analytics?.status === "locked" ? (
                    <section className="animate-fade-up relative overflow-hidden rounded-2xl bg-ai-gradient p-7 text-white shadow-card lg:col-span-2" style={delay(500)}>
                        <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-white/25 blur-2xl" />
                        <div className="relative z-10 flex h-full flex-col items-start justify-center gap-3">
                            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40 backdrop-blur-sm">
                                <Lock size={22} />
                            </div>
                            <h3 className="text-lg font-bold">Unlock forecasts and doctor performance</h3>
                            <p className="max-w-md text-sm text-white/90">
                                The Pro plan adds appointment forecasts, the most common illnesses and a performance breakdown for every doctor.
                            </p>
                            <Link
                                to={LINKS.plans}
                                className={`mt-1 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-ai-primary shadow-md transition hover:-translate-y-0.5 hover:shadow-hover active:translate-y-0 ${focusRing}`}
                            >
                                <Crown size={15} /> View plans
                            </Link>
                        </div>
                    </section>
                ) : (
                    <Panel title="Appointments forecast" delayMs={500} className="lg:col-span-2">
                        <EmptyNote icon={BarChart3} text="Analytics are unavailable right now." />
                    </Panel>
                )}

                <div className="space-y-6">
                    <Panel title="This month's activity" delayMs={560}>
                        {tm ? (
                            <ul className="space-y-2.5">
                                {activity.map((a) => {
                                    const Icon = a.icon;
                                    return (
                                        <li key={a.label} className="flex items-center gap-3 rounded-xl bg-section px-3.5 py-3">
                                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${a.tone}`}>
                                                <Icon size={16} />
                                            </span>
                                            <span className="flex-1 text-sm text-ink-secondary">{a.label}</span>
                                            <span className="text-lg font-bold tabular-nums text-ink">{a.value ?? 0}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <EmptyNote icon={Activity} text="Usage data is unavailable right now." />
                        )}
                    </Panel>

                    {topDx.length > 0 && (
                        <Panel title="Common illnesses" subtitle="This month" delayMs={620}>
                            <ul className="space-y-3">
                                {topDx.slice(0, 4).map((d) => (
                                    <li key={d.name}>
                                        <div className="mb-1.5 flex items-center justify-between text-sm">
                                            <span className="truncate font-medium capitalize text-ink">{d.name}</span>
                                            <span className="ml-3 font-semibold tabular-nums text-ink">{d.count}</span>
                                        </div>
                                        <div className="h-1.5 overflow-hidden rounded-full bg-lavender-light">
                                            <div className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-700" style={{ width: `${(d.count / maxDx) * 100}%` }} />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}
                </div>
            </div>

            {/* ---------- Doctors, new patients, quick actions ---------- */}
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <Panel
                    title={busiest.length > 0 ? "Busiest doctors" : "Doctors"}
                    subtitle={busiest.length > 0 ? "Appointments this month" : "Most recently added"}
                    delayMs={680}
                    action={<ViewAll to={LINKS.doctors} />}
                >
                    {busiest.length > 0 ? (
                        <ul className="space-y-4">
                            {busiest.map((d, i) => (
                                <li key={d.doctorId} className="animate-fade-up" style={delay(i * 60)}>
                                    <div className="mb-1.5 flex items-center gap-3">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-xs font-bold text-white">
                                            {initials(cleanDoctor(d.name))}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-ink">Dr. {cleanDoctor(d.name)}</p>
                                            <p className="truncate text-xs text-ink-secondary">{d.specialization || "General Physician"}</p>
                                        </div>
                                        <span className="rounded-full bg-lavender-light px-2 py-0.5 text-xs font-semibold tabular-nums text-lavender-deep">
                                            {d.cur?.total ?? 0}
                                        </span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-lavender-light">
                                        <div className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-700" style={{ width: `${((d.cur?.total ?? 0) / maxBusy) * 100}%` }} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : recentDoctors.length > 0 ? (
                        <ul className="space-y-1">
                            {recentDoctors.map((d, i) => (
                                <li key={d._id} className="animate-fade-up group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-lavender-soft/60" style={delay(i * 60)}>
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white transition group-hover:scale-105">
                                        {initials(cleanDoctor(d.name))}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-ink">Dr. {cleanDoctor(d.name)}</p>
                                        <p className="truncate text-xs text-ink-secondary">{d.specialization || "No specialization"}</p>
                                    </div>
                                    <span className="shrink-0 text-xs text-ink-muted">{timeAgo(d.createdAt)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyNote icon={Stethoscope} text="No doctors yet." />
                    )}
                </Panel>

                <Panel title="New patients" subtitle="Most recent registrations" delayMs={740} action={<ViewAll to={LINKS.patients} />}>
                    {recentPatients.length > 0 ? (
                        <ul className="space-y-1">
                            {recentPatients.map((p, i) => (
                                <li key={p._id} className="animate-fade-up group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-lavender-soft/60" style={delay(i * 60)}>
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white transition group-hover:scale-105">
                                        {initials(p.user?.name)}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-ink">{p.user?.name}</p>
                                        <p className="truncate text-xs text-ink-secondary">{p.user?.email}</p>
                                    </div>
                                    <span className="shrink-0 text-xs text-ink-muted">{timeAgo(p.createdAt)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <EmptyNote icon={Users} text="No patients yet." />
                    )}
                </Panel>

                <Panel title="Quick actions" delayMs={800}>
                    <div className="space-y-3">
                        {[
                            { to: LINKS.doctors, icon: Stethoscope, title: "Manage doctors", text: doctors ? `${doctors.length} active` : "Add or edit doctors" },
                            { to: LINKS.staff, icon: UserCog, title: "Manage receptionists", text: receptionists ? `${receptionists.length} on the team` : "Add or edit staff" },
                            { to: LINKS.patients, icon: Users, title: "All patients", text: patients ? `${patients.length.toLocaleString()} registered` : "Browse patients" },
                            { to: LINKS.plans, icon: Crown, title: "Plan and billing", text: features ? `${features.plan} plan` : "Manage your plan" },
                        ].map((a, i) => {
                            const Icon = a.icon;
                            return (
                                <Link
                                    key={a.to}
                                    to={a.to}
                                    className={`group flex items-center gap-3 rounded-xl border px-4 py-3 transition active:scale-[0.98] ${focusRing} ${i === 0
                                        ? "border-transparent bg-primary text-on-primary shadow-md shadow-primary/30 hover:bg-primary-hover active:bg-primary-active"
                                        : "border-input-line bg-card text-ink hover:border-lavender-medium hover:bg-lavender-soft"
                                        }`}
                                >
                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-105 ${i === 0 ? "bg-white/20" : "bg-lavender-light text-lavender-deep"}`}>
                                        <Icon size={17} />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-sm font-semibold">{a.title}</span>
                                        <span className={`block truncate text-xs capitalize ${i === 0 ? "text-white/80" : "text-ink-muted"}`}>{a.text}</span>
                                    </span>
                                    <ArrowRight size={15} className="shrink-0 transition group-hover:translate-x-1" />
                                </Link>
                            );
                        })}
                    </div>
                </Panel>
            </div>
        </div>
    );
}