import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
    ArrowRight,
    CalendarDays,
    CheckCheck,
    CheckCircle2,
    Clock,
    Plus,
    Stethoscope,
    UserPlus,
    Users,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { useAuth } from "../../context/AuthContext";
import { errMsg, formatDay, formatTime, todayStr } from "../../utils/format";
import StatusBadge from "../../components/StatusBadge";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "min-w-0 rounded-2xl border border-line-light bg-card shadow-card";

const PREVIEW_ROWS = 8;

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
function StatCard({ label, value, icon: Icon, tone, hint, delayMs }) {
    const shown = useCountUp(value);
    return (
        <div
            className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
            style={delay(delayMs)}
        >
            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />
            <div className="relative flex items-start justify-between">
                <div>
                    <p className="text-sm font-medium text-ink-secondary">{label}</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-ink">{shown}</p>
                </div>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition duration-300 group-hover:rotate-6 group-hover:scale-110 ${tone}`}>
                    <Icon size={20} />
                </div>
            </div>
            {hint && <p className="relative mt-3 truncate text-xs text-ink-muted">{hint}</p>}
        </div>
    );
}

function ActionLink({ to, icon: Icon, title, text, primary }) {
    return (
        <Link
            to={to}
            className={`group flex items-center gap-3 rounded-xl px-4 py-3 transition active:scale-[0.98] ${focusRing} ${primary
                    ? "bg-primary text-on-primary shadow-md shadow-primary/30 hover:bg-primary-hover active:bg-primary-active"
                    : "border border-input-line bg-card text-ink hover:border-lavender-medium hover:bg-lavender-soft"
                }`}
        >
            <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-105 ${primary ? "bg-white/20" : "bg-lavender-light text-lavender-deep"
                    }`}
            >
                <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{title}</span>
                <span className={`block truncate text-xs ${primary ? "text-white/80" : "text-ink-muted"}`}>{text}</span>
            </span>
            <ArrowRight size={15} className="shrink-0 transition group-hover:translate-x-1" />
        </Link>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="h-48 animate-pulse rounded-3xl bg-lavender-light/60" />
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

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function ReceptionistDashboard() {
    const { user } = useAuth();
    const today = todayStr();
    const clock = useClock();

    const [appts, setAppts] = useState(null);
    const [patientCount, setPatientCount] = useState("—");
    const [tab, setTab] = useState("all");

    useEffect(() => {
        api
            .get(ENDPOINTS.appointments.schedule, { params: { date: today } })
            .then(({ data }) => setAppts(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setAppts([]);
            });

        api
            .get(ENDPOINTS.receptionist.patients)
            .then(({ data }) => setPatientCount((Array.isArray(data) ? data : data.patients || []).length))
            .catch(() => { });
    }, [today]);

    const data = useMemo(() => {
        const list = appts || [];
        const active = list
            .filter((a) => a.status !== "cancelled")
            .sort((a, b) => String(a.timeSlot).localeCompare(String(b.timeSlot)));

        const counts = active.reduce((acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }), {});
        const completed = counts.completed || 0;
        const pending = counts.pending || 0;
        const next = active.find((a) => a.status !== "completed");

        // appointments per doctor for today
        const byDoctor = Object.values(
            active.reduce((acc, a) => {
                const name = a.doctor?.name;
                if (!name) return acc;
                acc[name] = acc[name] || { name, count: 0 };
                acc[name].count += 1;
                return acc;
            }, {})
        ).sort((a, b) => b.count - a.count);

        return {
            active,
            counts,
            completed,
            pending,
            next,
            byDoctor,
            progress: active.length ? Math.round((completed / active.length) * 100) : 0,
        };
    }, [appts]);

    if (!appts) return <Skeleton />;

    const { active, counts, completed, pending, next, byDoctor, progress } = data;

    const tabs = [
        { value: "all", label: "All", count: active.length },
        ...["pending", "confirmed", "completed"]
            .filter((s) => counts[s])
            .map((s) => ({ value: s, label: s, count: counts[s] })),
    ];
    const visibleAll = tab === "all" ? active : active.filter((a) => a.status === tab);
    const visible = visibleAll.slice(0, PREVIEW_ROWS);
    const maxDoctor = Math.max(...byDoctor.map((d) => d.count), 1);

    return (
        <div className="mx-auto max-w-6xl">
            {/* ---------- Hero ---------- */}
            <section className="animate-fade-up relative mb-6 overflow-hidden rounded-3xl bg-ai-gradient p-7 text-white shadow-card sm:p-9">
                <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-56 w-56 rounded-full bg-white/20 blur-2xl" />
                <div
                    className="animate-blob pointer-events-none absolute -bottom-16 right-1/3 h-44 w-44 rounded-full bg-lavender-light/30 blur-2xl"
                    style={delay(2500)}
                />

                <div className="animate-float pointer-events-none absolute right-6 top-8 hidden sm:block md:right-12">
                    <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/20 shadow-hover ring-1 ring-white/40 backdrop-blur-sm">
                        <CalendarDays size={36} />
                    </div>
                </div>

                <div className="relative z-10">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-white/85">
                        <span>{formatDay(today)}</span>
                        <span className="h-1 w-1 rounded-full bg-white/60" />
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Clock size={14} /> {clock}
                        </span>
                    </div>

                    <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                        {greeting()}, {user.name}
                    </h1>
                    <p className="mt-2 max-w-xl text-sm text-white/90">
                        {active.length === 0
                            ? "No appointments scheduled for today."
                            : pending > 0
                                ? `${active.length} appointment${active.length > 1 ? "s" : ""} today, ${pending} still waiting for confirmation.`
                                : completed === active.length
                                    ? "All of today's appointments are completed. Great work!"
                                    : `${active.length} appointment${active.length > 1 ? "s" : ""} today, all confirmed.`}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                        <Link
                            to="/appointments/new"
                            className={`group inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-ai-primary shadow-md transition hover:-translate-y-0.5 hover:shadow-hover active:translate-y-0 ${focusRing}`}
                        >
                            <Plus size={16} className="transition group-hover:rotate-90" /> Book appointment
                        </Link>
                        <Link
                            to="/patients/new"
                            className={`inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-white/25 ${focusRing}`}
                        >
                            <UserPlus size={16} /> Register patient
                        </Link>
                    </div>
                </div>
            </section>

            {/* ---------- Stats ---------- */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Today's appointments" value={active.length} icon={CalendarDays} tone="bg-lavender-light text-lavender-deep" delayMs={100} />
                <StatCard label="Pending" value={pending} icon={Clock} tone="bg-warning-bg text-warning" hint="Waiting for confirmation" delayMs={170} />
                <StatCard label="Completed" value={completed} icon={CheckCheck} tone="bg-success-bg text-success" hint={`${progress}% of today`} delayMs={240} />
                <StatCard label="Total patients" value={patientCount} icon={Users} tone="bg-info-bg text-info" delayMs={310} />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                {/* ---------- Today's list ---------- */}
                <div className={`${card} animate-fade-up p-6 transition duration-300 hover:shadow-hover lg:col-span-2`} style={delay(380)}>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-semibold text-ink">Today's appointments</h2>
                            <p className="mt-0.5 text-xs text-ink-muted">Sorted by time</p>
                        </div>
                        <Link to="/appointments" className="group flex items-center gap-1 text-sm font-medium text-lavender-deep hover:underline">
                            View all <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
                        </Link>
                    </div>

                    {active.length > 0 && (
                        <div className="mb-4 flex flex-wrap gap-2">
                            {tabs.map((t) => (
                                <button
                                    key={t.value}
                                    onClick={() => setTab(t.value)}
                                    aria-pressed={tab === t.value}
                                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition active:scale-[0.96] ${focusRing} ${tab === t.value
                                            ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                            : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                        }`}
                                >
                                    {t.label}
                                    <span
                                        className={`rounded-full px-1.5 tabular-nums ${tab === t.value ? "bg-white/25" : "bg-lavender-light text-lavender-deep"
                                            }`}
                                    >
                                        {t.count}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}

                    {active.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 rounded-xl bg-section py-12 text-center">
                            <CalendarDays size={28} className="animate-float text-lavender-dark" />
                            <p className="text-sm text-ink-secondary">There are no appointments today.</p>
                            <Link
                                to="/appointments/new"
                                className={`mt-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover ${focusRing}`}
                            >
                                Book the first one
                            </Link>
                        </div>
                    ) : (
                        <>
                            <ul key={tab} className="divide-y divide-line-light">
                                {visible.map((a, i) => (
                                    <li
                                        key={a._id}
                                        style={delay(i * 50)}
                                        className="animate-fade-up group -mx-2 flex items-center gap-4 rounded-xl px-2 py-3.5 transition hover:bg-lavender-soft/60"
                                    >
                                        <span className="w-20 shrink-0 text-sm font-semibold tabular-nums text-lavender-deep">
                                            {formatTime(a.timeSlot)}
                                        </span>
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm transition group-hover:scale-105">
                                            {initials(a.patient?.user?.name)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-ink">{a.patient?.user?.name || "—"}</p>
                                            <p className="truncate text-xs text-ink-secondary">Dr. {cleanDoctor(a.doctor?.name)}</p>
                                        </div>
                                        <StatusBadge status={a.status} />
                                    </li>
                                ))}
                            </ul>

                            {visibleAll.length > PREVIEW_ROWS && (
                                <Link
                                    to="/appointments"
                                    className={`mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-input-line bg-card py-2.5 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    +{visibleAll.length - PREVIEW_ROWS} more, view all <ArrowRight size={14} />
                                </Link>
                            )}
                        </>
                    )}
                </div>

                {/* ---------- Side column ---------- */}
                <div className="h-fit space-y-6">
                    {next && (
                        <div
                            className="animate-fade-up rounded-2xl border border-lavender-medium bg-gradient-to-br from-lavender-light to-card p-5 shadow-card transition duration-300 hover:shadow-hover"
                            style={delay(440)}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-lavender-deep">
                                    <span className="relative flex h-2 w-2">
                                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                                        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                                    </span>
                                    Next up
                                </span>
                                <StatusBadge status={next.status} />
                            </div>
                            <p className="mt-2 text-xl font-bold text-lavender-deep">{formatTime(next.timeSlot)}</p>
                            <p className="truncate text-sm font-semibold text-ink">{next.patient?.user?.name || "—"}</p>
                            <p className="truncate text-xs text-ink-secondary">Dr. {cleanDoctor(next.doctor?.name)}</p>
                        </div>
                    )}

                    <div className={`${card} animate-fade-up p-6`} style={delay(500)}>
                        <h2 className="mb-4 font-semibold text-ink">Quick actions</h2>
                        <div className="space-y-3">
                            <ActionLink to="/appointments/new" icon={Plus} title="Book appointment" text="Schedule a visit for a patient" primary />
                            <ActionLink to="/patients/new" icon={UserPlus} title="Register patient" text="Add a new patient record" />
                            <ActionLink to="/patients" icon={Users} title="Patient list" text="Browse and search patients" />
                        </div>
                    </div>

                    {byDoctor.length > 0 && (
                        <div className={`${card} animate-fade-up p-6`} style={delay(560)}>
                            <h2 className="mb-4 flex items-center gap-2 font-semibold text-ink">
                                <Stethoscope size={16} className="text-primary" /> Doctors today
                            </h2>
                            <ul className="space-y-3.5">
                                {byDoctor.map((d) => (
                                    <li key={d.name}>
                                        <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                                            <span className="truncate font-medium text-ink">Dr. {cleanDoctor(d.name)}</span>
                                            <span className="shrink-0 rounded-full bg-lavender-light px-2 py-0.5 text-xs font-semibold tabular-nums text-lavender-deep">
                                                {d.count}
                                            </span>
                                        </div>
                                        <div className="h-1.5 overflow-hidden rounded-full bg-lavender-light">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-700"
                                                style={{ width: `${(d.count / maxDoctor) * 100}%` }}
                                            />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {active.length > 0 && completed === active.length && (
                        <p className="flex items-center justify-center gap-2 rounded-xl bg-success-bg px-4 py-3 text-sm font-medium text-success">
                            <CheckCircle2 size={16} /> Everything is done for today
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}