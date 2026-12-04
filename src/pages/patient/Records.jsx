import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
    ArrowUpDown,
    CalendarClock,
    CalendarDays,
    ClipboardList,
    FolderOpen,
    Pill,
    Search,
    SearchX,
    Stethoscope,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate, formatShortDay, formatTime } from "../../utils/format";
import TimelineList from "../../components/TimelineList";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const doctorLabel = (name = "") => `Dr. ${name.replace(/^\s*dr\.?\s+/i, "").trim()}`;

const time = (d) => new Date(d).getTime() || 0;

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
function MiniStat({ icon: Icon, label, value, tone }) {
    const shown = useCountUp(value);
    return (
        <div className="flex items-center gap-3 px-5 py-4">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                <Icon size={18} />
            </div>
            <div>
                <p className="text-xl font-bold leading-tight tabular-nums text-ink">{shown}</p>
                <p className="text-xs font-medium text-ink-secondary">{label}</p>
            </div>
        </div>
    );
}

function SideCard({ icon: Icon, title, tone, delayMs, children }) {
    return (
        <div className={`${card} animate-fade-up p-5 transition duration-300 hover:shadow-hover`} style={delay(delayMs)}>
            <div className="mb-3 flex items-center gap-2.5">
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
                    <Icon size={15} />
                </span>
                <h3 className="text-sm font-semibold text-ink">{title}</h3>
            </div>
            {children}
        </div>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <div className="h-10 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="h-20 animate-pulse rounded-2xl bg-lavender-light/50" />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-36 animate-pulse rounded-2xl bg-lavender-light/40" />
                    ))}
                </div>
                <div className="h-64 animate-pulse rounded-2xl bg-lavender-light/50" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Records() {
    const [items, setItems] = useState(null);
    const [query, setQuery] = useState("");
    const [sort, setSort] = useState("newest");

    useEffect(() => {
        api
            .get(ENDPOINTS.patient.timeline)
            .then(({ data }) => setItems(Array.isArray(data) ? data : []))
            .catch((e) => {
                toast.error(errMsg(e));
                setItems([]);
            });
    }, []);

    const counts = useMemo(
        () => (items || []).reduce((acc, it) => ({ ...acc, [it.type]: (acc[it.type] || 0) + 1 }), {}),
        [items]
    );

    // newest first, used for the "at a glance" cards
    const byNewest = useMemo(() => [...(items || [])].sort((a, b) => time(b.date) - time(a.date)), [items]);

    const glance = useMemo(() => {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const upcoming = (items || [])
            .filter((it) => it.type === "appointment" && it.data?.date)
            .filter((it) => !["cancelled", "completed"].includes(it.data.status))
            .filter((it) => time(it.data.date) >= startOfToday.getTime())
            .sort((a, b) => time(a.data.date) - time(b.data.date))[0];

        return {
            upcoming,
            diagnosis: byNewest.find((it) => it.type === "diagnosis"),
            prescription: byNewest.find((it) => it.type === "prescription"),
        };
    }, [items, byNewest]);

    const term = query.trim().toLowerCase();

    const visible = useMemo(() => {
        const list = term
            ? byNewest.filter((it) => `${it.type} ${JSON.stringify(it.data || {})}`.toLowerCase().includes(term))
            : byNewest;
        return sort === "newest" ? list : [...list].reverse();
    }, [byNewest, term, sort]);

    if (!items) return <Skeleton />;

    const { upcoming, diagnosis, prescription } = glance;
    const meds = prescription?.data?.medicines || [];
    const hasSidebar = upcoming || diagnosis || prescription;

    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <ClipboardList size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">Medical Records</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">Your complete medical history in one timeline</p>
                </div>
            </div>

            {items.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <ClipboardList size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No records found</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        Your appointments, diagnoses, prescriptions and reports will be collected here.
                    </p>
                </div>
            ) : (
                <>
                    {/* ---------- Stats strip ---------- */}
                    <div
                        className={`${card} animate-fade-up mb-6 grid grid-cols-2 divide-line-light sm:grid-cols-5 sm:divide-x`}
                        style={delay(60)}
                    >
                        <MiniStat icon={ClipboardList} label="Total records" value={items.length} tone="bg-lavender-light text-lavender-deep" />
                        <MiniStat icon={CalendarDays} label="Appointments" value={counts.appointment || 0} tone="bg-info-bg text-info" />
                        <MiniStat icon={Stethoscope} label="Diagnoses" value={counts.diagnosis || 0} tone="bg-lavender-light text-lavender-deep" />
                        <MiniStat icon={Pill} label="Prescriptions" value={counts.prescription || 0} tone="bg-warning-bg text-warning" />
                        <MiniStat icon={FolderOpen} label="Reports" value={counts.report || 0} tone="bg-success-bg text-success" />
                    </div>

                    <div className="grid items-start gap-6 lg:grid-cols-3">
                        {/* ---------- Main: toolbar + timeline ---------- */}
                        <div className={hasSidebar ? "lg:col-span-2" : "lg:col-span-3"}>
                            <div className="animate-fade-up mb-5 flex flex-wrap items-center gap-3" style={delay(120)}>
                                <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15">
                                    <Search size={16} className="shrink-0 text-placeholder" />
                                    <input
                                        type="text"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Search diagnosis, medicine, doctor or report"
                                        className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder"
                                    />
                                    {query && (
                                        <button
                                            onClick={() => setQuery("")}
                                            aria-label="Clear search"
                                            className="rounded-md p-1 text-ink-muted transition hover:bg-lavender-soft hover:text-ink"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 rounded-xl border border-input-line bg-card px-3 shadow-card">
                                    <ArrowUpDown size={14} className="text-placeholder" />
                                    <select
                                        value={sort}
                                        onChange={(e) => setSort(e.target.value)}
                                        aria-label="Sort records"
                                        className="cursor-pointer bg-transparent py-2.5 pr-1 text-sm font-medium text-ink-secondary outline-none"
                                    >
                                        <option value="newest">Newest first</option>
                                        <option value="oldest">Oldest first</option>
                                    </select>
                                </div>
                            </div>

                            {visible.length === 0 ? (
                                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-14 text-center">
                                    <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                                        <SearchX size={24} />
                                    </div>
                                    <h3 className="font-semibold text-ink">No records match "{query.trim()}"</h3>
                                    <button
                                        onClick={() => setQuery("")}
                                        className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                    >
                                        Clear search
                                    </button>
                                </div>
                            ) : (
                                <TimelineList items={visible} />
                            )}
                        </div>

                        {/* ---------- Side: at a glance ---------- */}
                        {hasSidebar && (
                            <aside className="space-y-5 lg:sticky lg:top-6">
                                {upcoming && (
                                    <SideCard icon={CalendarClock} title="Next appointment" tone="bg-info-bg text-info" delayMs={180}>
                                        <p className="text-lg font-bold text-lavender-deep">
                                            {formatShortDay(upcoming.data.date)}
                                        </p>
                                        <p className="mt-0.5 text-sm text-ink-secondary">
                                            {formatTime(upcoming.data.timeSlot)}
                                            {upcoming.data.doctor?.name ? ` • ${doctorLabel(upcoming.data.doctor.name)}` : ""}
                                        </p>
                                        {upcoming.data.reason && (
                                            <p className="mt-2 rounded-lg bg-section px-3 py-2 text-xs text-ink-secondary">
                                                {upcoming.data.reason}
                                            </p>
                                        )}
                                    </SideCard>
                                )}

                                {diagnosis && (
                                    <SideCard icon={Stethoscope} title="Latest diagnosis" tone="bg-lavender-light text-lavender-deep" delayMs={240}>
                                        <p className="text-base font-semibold text-ink">{diagnosis.data.diagnosis}</p>
                                        <p className="mt-1 text-xs text-ink-secondary">
                                            {formatDate(diagnosis.date)}
                                            {diagnosis.data.doctor?.name ? ` • ${doctorLabel(diagnosis.data.doctor.name)}` : ""}
                                        </p>
                                    </SideCard>
                                )}

                                {prescription && meds.length > 0 && (
                                    <SideCard icon={Pill} title="Current medicines" tone="bg-warning-bg text-warning" delayMs={300}>
                                        <ul className="space-y-2">
                                            {meds.slice(0, 5).map((m, i) => (
                                                <li
                                                    key={i}
                                                    className="flex items-center justify-between gap-2 rounded-lg bg-section px-3 py-2 text-sm"
                                                >
                                                    <span className="truncate font-medium text-ink">{m.name}</span>
                                                    {m.dosage && (
                                                        <span className="shrink-0 rounded-full bg-lavender-light px-2 py-0.5 text-[11px] font-semibold text-lavender-deep">
                                                            {m.dosage}
                                                        </span>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="mt-3 text-xs text-ink-muted">
                                            From the prescription on {formatDate(prescription.date)}
                                            {meds.length > 5 ? ` • +${meds.length - 5} more` : ""}
                                        </p>
                                    </SideCard>
                                )}
                            </aside>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}