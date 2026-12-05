import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
    AlertTriangle,
    CalendarClock,
    CalendarDays,
    Check,
    CheckCheck,
    ChevronLeft,
    ChevronRight,
    Clock,
    Layers,
    Loader2,
    Phone,
    Plus,
    Search,
    Stethoscope,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDay, formatTime, formatWeekday, shiftDate, todayStr } from "../../utils/format";
import StatusBadge from "../../components/StatusBadge";
import Modal from "../../components/Modal";
import RescheduleModal from "./RescheduleModal";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const FILTERS = ["all", "pending", "confirmed", "completed", "cancelled"];

const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });

// accent per status: left bar, filter dot
const STATUS_TONE = {
    pending: { bar: "bg-warning", dot: "bg-warning" },
    confirmed: { bar: "bg-info", dot: "bg-info" },
    completed: { bar: "bg-success", dot: "bg-success" },
    cancelled: { bar: "bg-danger", dot: "bg-danger" },
    all: { bar: "bg-primary", dot: "bg-primary" },
};

const ACTION = {
    base: `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`,
    success: "bg-success-bg text-success hover:bg-success hover:text-white",
    info: "bg-info-bg text-info hover:bg-info hover:text-white",
    ghost: "border border-input-line bg-card text-ink-secondary hover:bg-lavender-soft hover:text-lavender-deep",
    danger: "border border-danger/25 bg-card text-danger hover:bg-danger-bg",
};

const dayNumber = (d) => new Date(`${d}T00:00:00`).getDate();

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function ActionBtn({ icon: Icon, label, onClick, disabled, variant = "ghost" }) {
    return (
        <button onClick={onClick} disabled={disabled} className={`${ACTION.base} ${ACTION[variant]}`}>
            <Icon size={14} /> {label}
        </button>
    );
}

function RowSkeleton() {
    return (
        <div className="flex items-center gap-4 px-5 py-4">
            <div className="h-4 w-16 animate-pulse rounded bg-lavender-light/80" />
            <div className="h-10 w-10 animate-pulse rounded-full bg-lavender-light/80" />
            <div className="flex-1 space-y-2">
                <div className="h-3.5 w-40 animate-pulse rounded bg-lavender-light/80" />
                <div className="h-3 w-28 animate-pulse rounded bg-lavender-light/60" />
            </div>
            <div className="h-6 w-20 animate-pulse rounded-full bg-lavender-light/80" />
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Appointments() {
    const [params, setParams] = useSearchParams();
    const date = params.get("date") || todayStr();
    const today = todayStr();
    const setDate = (d) => d && setParams({ date: d }, { replace: true });

    const [doctors, setDoctors] = useState([]);
    const [doctorId, setDoctorId] = useState("");
    const [status, setStatus] = useState("all");
    const [q, setQ] = useState("");
    const [groupBy, setGroupBy] = useState("time");
    const [items, setItems] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [resched, setResched] = useState(null);

    useEffect(() => {
        api
            .get(ENDPOINTS.appointments.doctors)
            .then(({ data }) => setDoctors(data))
            .catch(() => { });
    }, []);

    const load = useCallback(
        () =>
            api
                .get(ENDPOINTS.appointments.schedule, { params: { date, doctorId: doctorId || undefined } })
                .then(({ data }) => setItems(data))
                .catch((e) => {
                    toast.error(errMsg(e));
                    setItems([]);
                }),
        [date, doctorId]
    );

    useEffect(() => {
        setItems(null);
        load();
    }, [load]);

    const changeStatus = async (id, next) => {
        setBusyId(id);
        try {
            await api.put(ENDPOINTS.appointments.status(id), { status: next });
            toast.success("Status updated");
            await load();
        } catch (e) {
            toast.error(errMsg(e));
        } finally {
            setBusyId(null);
        }
    };

    const confirmCancel = async () => {
        const id = cancelTarget._id;
        setBusyId(id);
        try {
            await api.put(ENDPOINTS.appointments.cancel(id));
            toast.success("Appointment cancelled");
            setCancelTarget(null);
            await load();
        } catch (e) {
            toast.error(errMsg(e));
        } finally {
            setBusyId(null);
        }
    };

    const counts = useMemo(
        () => (items || []).reduce((acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }), {}),
        [items]
    );

    const visible = useMemo(() => {
        const term = q.trim().toLowerCase();
        return (items || []).filter((a) => {
            if (status !== "all" && a.status !== status) return false;
            if (!term) return true;
            const name = (a.patient?.user?.name || "").toLowerCase();
            const phone = (a.patient?.user?.phone || "").toLowerCase();
            return name.includes(term) || phone.includes(term);
        });
    }, [items, status, q]);

    // sections: one flat list, or one section per doctor
    const sections = useMemo(() => {
        const byTime = [...visible].sort((a, b) => String(a.timeSlot).localeCompare(String(b.timeSlot)));
        if (groupBy === "time") return [{ key: "all", title: null, items: byTime }];

        const map = new Map();
        byTime.forEach((a) => {
            const key = a.doctor?._id || a.doctor?.name || "unknown";
            if (!map.has(key)) map.set(key, { key, title: a.doctor?.name ? `Dr. ${cleanDoctor(a.doctor.name)}` : "Unassigned", items: [] });
            map.get(key).items.push(a);
        });
        return [...map.values()];
    }, [visible, groupBy]);

    const week = useMemo(() => [-3, -2, -1, 0, 1, 2, 3].map((n) => shiftDate(date, n)), [date]);
    const isToday = date === today;
    const hasFilters = status !== "all" || Boolean(q.trim());
    let rowIndex = 0;

    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-ink">Appointments</h1>
                    <p className="mt-1 text-sm text-ink-secondary">{formatDay(date)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-line bg-card p-1 shadow-card">
                        <button
                            onClick={() => setDate(shiftDate(date, -1))}
                            className={`rounded-lg p-2 text-ink-secondary transition hover:bg-lavender-soft hover:text-lavender-deep ${focusRing}`}
                            aria-label="Previous day"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="bg-transparent px-2 text-sm font-medium text-ink outline-none"
                        />
                        <button
                            onClick={() => setDate(shiftDate(date, 1))}
                            className={`rounded-lg p-2 text-ink-secondary transition hover:bg-lavender-soft hover:text-lavender-deep ${focusRing}`}
                            aria-label="Next day"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    {!isToday && (
                        <button
                            onClick={() => setDate(today)}
                            className={`animate-fade-up rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft active:scale-[0.97] ${focusRing}`}
                        >
                            Today
                        </button>
                    )}

                    <Link
                        to="/appointments/new"
                        className={`group inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active ${focusRing}`}
                    >
                        <Plus size={16} className="transition group-hover:rotate-90" /> Book appointment
                    </Link>
                </div>
            </div>

            {/* ---------- Week strip ---------- */}
            <div className="animate-fade-up mb-5 grid grid-cols-7 gap-2" style={delay(60)}>
                {week.map((d) => {
                    const selected = d === date;
                    const isTodayCell = d === today;
                    return (
                        <button
                            key={d}
                            onClick={() => setDate(d)}
                            className={`group flex flex-col items-center gap-0.5 rounded-2xl border px-1 py-3 transition duration-200 ${focusRing} ${selected
                                    ? "border-primary bg-primary text-on-primary shadow-md shadow-primary/30"
                                    : "border-line-light bg-card text-ink-secondary shadow-card hover:-translate-y-0.5 hover:border-lavender-medium hover:shadow-hover"
                                }`}
                        >
                            <span className={`text-[11px] font-medium uppercase tracking-wide ${selected ? "text-white/80" : "text-ink-muted"}`}>
                                {formatWeekday(d)}
                            </span>
                            <span className={`text-lg font-bold tabular-nums ${selected ? "" : "text-ink"}`}>{dayNumber(d)}</span>
                            <span className={`h-1 w-1 rounded-full ${isTodayCell ? (selected ? "bg-white" : "bg-primary") : "bg-transparent"}`} />
                        </button>
                    );
                })}
            </div>

            {/* ---------- Filters ---------- */}
            <div className="animate-fade-up mb-4 flex flex-wrap items-center gap-3" style={delay(120)}>
                <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15 sm:max-w-xs">
                    <Search size={15} className="shrink-0 text-placeholder" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search patient name or phone"
                        className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder"
                    />
                    {q && (
                        <button
                            onClick={() => setQ("")}
                            aria-label="Clear search"
                            className="rounded-md p-1 text-ink-muted transition hover:bg-lavender-soft hover:text-ink"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-input-line bg-card px-3 shadow-card">
                    <Stethoscope size={14} className="text-placeholder" />
                    <select
                        value={doctorId}
                        onChange={(e) => setDoctorId(e.target.value)}
                        aria-label="Filter by doctor"
                        className="max-w-[12rem] cursor-pointer bg-transparent py-2.5 pr-1 text-sm font-medium text-ink-secondary outline-none"
                    >
                        <option value="">All doctors</option>
                        {doctors.map((d) => (
                            <option key={d._id} value={d._id}>
                                Dr. {cleanDoctor(d.name)}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="ml-auto inline-flex rounded-xl bg-section p-1">
                    {[
                        { v: "time", icon: Clock, label: "By time" },
                        { v: "doctor", icon: Layers, label: "By doctor" },
                    ].map(({ v, icon: Icon, label }) => (
                        <button
                            key={v}
                            onClick={() => setGroupBy(v)}
                            aria-pressed={groupBy === v}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${focusRing} ${groupBy === v ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:text-ink"
                                }`}
                        >
                            <Icon size={13} /> {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="animate-fade-up mb-5 flex flex-wrap gap-2" style={delay(180)}>
                {FILTERS.map((f) => {
                    const count = f === "all" ? (items || []).length : counts[f] || 0;
                    const active = status === f;
                    return (
                        <button
                            key={f}
                            onClick={() => setStatus(f)}
                            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium capitalize transition active:scale-[0.97] ${focusRing} ${active
                                    ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                    : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                }`}
                        >
                            {!active && <span className={`h-1.5 w-1.5 rounded-full ${STATUS_TONE[f].dot}`} />}
                            {f}
                            <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? "bg-white/25" : "bg-lavender-light text-lavender-deep"}`}>
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* ---------- List ---------- */}
            {!items ? (
                <div className="overflow-hidden rounded-2xl border border-line-light bg-card shadow-card">
                    <div className="divide-y divide-line-light">
                        {[0, 1, 2, 3].map((i) => (
                            <RowSkeleton key={i} />
                        ))}
                    </div>
                </div>
            ) : visible.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <CalendarDays size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No appointments found</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        {hasFilters
                            ? "Nothing matches your current filter or search."
                            : "There are no appointments scheduled for this day."}
                    </p>
                    {hasFilters ? (
                        <button
                            onClick={() => {
                                setStatus("all");
                                setQ("");
                            }}
                            className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                        >
                            Clear filters
                        </button>
                    ) : (
                        <Link
                            to="/appointments/new"
                            className={`rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover ${focusRing}`}
                        >
                            Book an appointment
                        </Link>
                    )}
                </div>
            ) : (
                <div key={`${date}-${doctorId}-${status}-${q}-${groupBy}`} className="space-y-5">
                    {sections.map((s) => (
                        <div key={s.key} className="overflow-hidden rounded-2xl border border-line-light bg-card shadow-card">
                            {s.title && (
                                <div className="flex items-center justify-between border-b border-line-light bg-section/70 px-5 py-3">
                                    <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-lavender-light text-lavender-deep">
                                            <Stethoscope size={14} />
                                        </span>
                                        {s.title}
                                    </h3>
                                    <span className="rounded-full bg-lavender-light px-2 py-0.5 text-xs font-semibold tabular-nums text-lavender-deep">
                                        {s.items.length}
                                    </span>
                                </div>
                            )}

                            <ul className="divide-y divide-line-light">
                                {s.items.map((a) => {
                                    const busy = busyId === a._id;
                                    const open = a.status === "pending" || a.status === "confirmed";
                                    const name = a.patient?.user?.name || "—";
                                    const tone = STATUS_TONE[a.status] || STATUS_TONE.all;
                                    const i = rowIndex++;

                                    return (
                                        <li
                                            key={a._id}
                                            style={delay(Math.min(i, 10) * 55)}
                                            className={`animate-fade-up group relative flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 transition hover:bg-lavender-soft/60 ${busy ? "opacity-70" : ""
                                                }`}
                                        >
                                            <span
                                                className={`absolute bottom-3 left-0 top-3 w-1 origin-center scale-y-50 rounded-r-full opacity-0 transition duration-200 group-hover:scale-y-100 group-hover:opacity-100 ${tone.bar}`}
                                            />

                                            <p className="w-20 shrink-0 text-sm font-semibold tabular-nums text-lavender-deep">
                                                {formatTime(a.timeSlot)}
                                            </p>

                                            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm transition group-hover:scale-105">
                                                    {initials(name)}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-ink">{name}</p>
                                                    <p className="flex flex-wrap items-center gap-x-2 truncate text-xs text-ink-secondary">
                                                        {a.patient?.user?.phone ? (
                                                            <a
                                                                href={`tel:${a.patient.user.phone}`}
                                                                className="inline-flex items-center gap-1 transition hover:text-lavender-deep hover:underline"
                                                            >
                                                                <Phone size={11} /> {a.patient.user.phone}
                                                            </a>
                                                        ) : (
                                                            <span>No phone</span>
                                                        )}
                                                        {groupBy === "time" && a.doctor?.name && <span>· Dr. {cleanDoctor(a.doctor.name)}</span>}
                                                    </p>
                                                    {a.reason && <p className="mt-0.5 truncate text-xs text-ink-muted">{a.reason}</p>}
                                                </div>
                                            </div>

                                            <StatusBadge status={a.status} />

                                            {open && (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {busy && <Loader2 size={16} className="animate-spin text-primary" />}
                                                    {a.status === "pending" && (
                                                        <ActionBtn icon={Check} label="Confirm" variant="success" disabled={busy} onClick={() => changeStatus(a._id, "confirmed")} />
                                                    )}
                                                    {a.status === "confirmed" && (
                                                        <ActionBtn icon={CheckCheck} label="Complete" variant="info" disabled={busy} onClick={() => changeStatus(a._id, "completed")} />
                                                    )}
                                                    <ActionBtn icon={CalendarClock} label="Reschedule" disabled={busy} onClick={() => setResched(a)} />
                                                    <ActionBtn icon={X} label="Cancel" variant="danger" disabled={busy} onClick={() => setCancelTarget(a)} />
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            )}

            {/* ---------- Cancel confirm ---------- */}
            {cancelTarget && (
                <Modal title="Cancel this appointment?" onClose={() => busyId !== cancelTarget._id && setCancelTarget(null)}>
                    <div className="flex gap-4">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
                            <AlertTriangle size={20} />
                        </div>
                        <p className="text-sm leading-relaxed text-ink-secondary">
                            The {formatTime(cancelTarget.timeSlot)} appointment for{" "}
                            <span className="font-semibold text-ink">{cancelTarget.patient?.user?.name}</span> will be cancelled.
                        </p>
                    </div>
                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            onClick={() => setCancelTarget(null)}
                            disabled={busyId === cancelTarget._id}
                            className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                        >
                            Go back
                        </button>
                        <button
                            autoFocus
                            onClick={confirmCancel}
                            disabled={busyId === cancelTarget._id}
                            className={`inline-flex items-center gap-2 rounded-xl bg-danger px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
                        >
                            {busyId === cancelTarget._id && <Loader2 size={16} className="animate-spin" />}
                            Yes, cancel it
                        </button>
                    </div>
                </Modal>
            )}

            {/* ---------- Reschedule ---------- */}
            {resched && (
                <RescheduleModal
                    appointment={resched}
                    onClose={() => setResched(null)}
                    onDone={() => {
                        setResched(null);
                        load();
                    }}
                />
            )}
        </div>
    );
}