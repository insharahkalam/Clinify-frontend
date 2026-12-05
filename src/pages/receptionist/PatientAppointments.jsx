import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CalendarPlus, Clock, Stethoscope } from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { formatShortDay, formatTime } from "../../utils/format";
import StatusBadge from "../../components/StatusBadge";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

const time = (d) => new Date(d).getTime() || 0;

function DateBlock({ date, muted }) {
    const d = new Date(date);
    const valid = !Number.isNaN(d.getTime());
    return (
        <div
            className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl transition group-hover:scale-105 ${muted ? "bg-section text-ink-secondary" : "bg-lavender-light text-lavender-deep"
                }`}
        >
            <span className="text-lg font-bold leading-none tabular-nums">{valid ? d.getDate() : "—"}</span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide">
                {valid ? d.toLocaleDateString("en-US", { month: "short" }) : ""}
            </span>
        </div>
    );
}

function Skeleton() {
    return (
        <div className={`${card} divide-y divide-line-light`}>
            {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-4 p-4">
                    <div className="h-14 w-14 animate-pulse rounded-xl bg-lavender-light/70" />
                    <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-1/3 animate-pulse rounded bg-lavender-light/70" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-lavender-light/50" />
                    </div>
                    <div className="h-6 w-20 animate-pulse rounded-full bg-lavender-light/60" />
                </div>
            ))}
        </div>
    );
}

export default function PatientAppointments({ patientId }) {
    const [items, setItems] = useState(null);
    const [filter, setFilter] = useState("all");

    useEffect(() => {
        setItems(null);
        setFilter("all");
        api
            .get(ENDPOINTS.appointments.byPatient(patientId))
            .then(({ data }) => setItems(data))
            .catch(() => setItems([]));
    }, [patientId]);

    const counts = useMemo(
        () => (items || []).reduce((acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }), {}),
        [items]
    );

    const filters = useMemo(
        () => [
            { value: "all", label: "All", count: items?.length || 0 },
            ...["pending", "confirmed", "completed", "cancelled"]
                .filter((s) => counts[s])
                .map((s) => ({ value: s, label: s, count: counts[s] })),
        ],
        [items, counts]
    );

    // upcoming = today or later and still open; everything else is history
    const { upcoming, history } = useMemo(() => {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const list = (items || []).filter((a) => filter === "all" || a.status === filter);

        const isUpcoming = (a) =>
            time(a.date) >= startOfToday.getTime() && !["cancelled", "completed"].includes(a.status);

        return {
            upcoming: list.filter(isUpcoming).sort((a, b) => time(a.date) - time(b.date)),
            history: list.filter((a) => !isUpcoming(a)).sort((a, b) => time(b.date) - time(a.date)),
        };
    }, [items, filter]);

    const Row = ({ a, i, muted }) => (
        <li
            style={delay(Math.min(i, 8) * 50)}
            className="animate-fade-up group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 transition hover:bg-lavender-soft/60"
        >
            <DateBlock date={a.date} muted={muted} />

            <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-semibold text-ink">{formatShortDay(a.date)}</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-lavender-deep">
                    <Clock size={12} /> {formatTime(a.timeSlot)}
                </p>
            </div>

            <div className="flex min-w-0 flex-1 basis-48 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lavender-light text-lavender-deep">
                    <Stethoscope size={14} />
                </span>
                <div className="min-w-0">
                    <p className="truncate text-sm text-ink">{a.doctor?.name ? `Dr. ${cleanDoctor(a.doctor.name)}` : "—"}</p>
                    {a.reason && <p className="truncate text-xs text-ink-secondary">{a.reason}</p>}
                </div>
            </div>

            <StatusBadge status={a.status} />
        </li>
    );

    const Group = ({ title, list, muted }) =>
        list.length > 0 && (
            <div className={`${card} overflow-hidden`}>
                <div className="flex items-center justify-between border-b border-line-light bg-section/60 px-4 py-2.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{title}</h3>
                    <span className="rounded-full bg-lavender-light px-2 py-0.5 text-[11px] font-semibold tabular-nums text-lavender-deep">
                        {list.length}
                    </span>
                </div>
                <ul className="divide-y divide-line-light">
                    {list.map((a, i) => (
                        <Row key={a._id} a={a} i={i} muted={muted} />
                    ))}
                </ul>
            </div>
        );

    if (!items) return <Skeleton />;

    if (items.length === 0) {
        return (
            <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-14 text-center">
                <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                    <CalendarDays size={28} />
                </div>
                <h3 className="font-semibold text-ink">No appointments yet</h3>
                <p className="max-w-xs text-sm text-ink-secondary">This patient has not booked any appointments so far.</p>
                <Link
                    to={`/appointments/new?patient=${patientId}`}
                    className={`mt-1 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] ${focusRing}`}
                >
                    <CalendarPlus size={16} /> Book the first one
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-ink">Appointment history</h2>
                <div className="flex flex-wrap gap-2">
                    {filters.length > 2 &&
                        filters.map((f) => (
                            <button
                                key={f.value}
                                onClick={() => setFilter(f.value)}
                                aria-pressed={filter === f.value}
                                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition active:scale-[0.96] ${focusRing} ${filter === f.value
                                        ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                        : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                    }`}
                            >
                                {f.label}
                                <span
                                    className={`rounded-full px-1.5 tabular-nums ${filter === f.value ? "bg-white/25" : "bg-lavender-light text-lavender-deep"
                                        }`}
                                >
                                    {f.count}
                                </span>
                            </button>
                        ))}
                </div>
            </div>

            <div key={filter} className="space-y-4">
                <Group title="Upcoming" list={upcoming} />
                <Group title="History" list={history} muted />
                {upcoming.length === 0 && history.length === 0 && (
                    <p className="rounded-xl bg-section py-8 text-center text-sm text-ink-secondary">
                       
                    </p>
                )}
            </div>
        </div>
    );
}