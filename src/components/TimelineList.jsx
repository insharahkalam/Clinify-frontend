import { useMemo, useState } from "react";
import { CalendarDays, Clock, Eye, FolderOpen, Pill, SearchX, Stethoscope, StickyNote, Timer } from "lucide-react";
import { formatBytes, formatDate, formatShortDay, formatTime } from "../utils/format";
import StatusBadge from "./StatusBadge";
import ReportViewer from "./ReportViewer";

/* ------------------------------------------------------------------ */
/*  Config (MediSync tokens)                                           */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });

// per-type title, icon and colour
const META = {
    appointment: { title: "Appointment", plural: "Appointments", icon: CalendarDays, tone: "bg-info-bg text-info", dot: "bg-info" },
    diagnosis: { title: "Diagnosis", plural: "Diagnoses", icon: Stethoscope, tone: "bg-lavender-light text-lavender-deep", dot: "bg-primary" },
    prescription: { title: "Prescription", plural: "Prescriptions", icon: Pill, tone: "bg-warning-bg text-warning", dot: "bg-warning" },
    report: { title: "Report", plural: "Reports", icon: FolderOpen, tone: "bg-success-bg text-success", dot: "bg-success" },
};
const CATEGORY = { lab_report: "Lab report", xray: "X-ray", scan: "Scan", other: "Other" };

const MEDS_PREVIEW = 3;

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const doctorLabel = (name = "") => `Dr. ${name.replace(/^\s*dr\.?\s+/i, "").trim()}`;

const monthLabel = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", year: "numeric" });

const toList = (v) =>
    Array.isArray(v)
        ? v.filter(Boolean)
        : String(v || "")
            .split(/[,;\n]/)
            .map((s) => s.trim())
            .filter(Boolean);

function Chip({ icon: Icon, tone, children }) {
    if (!children) return null;
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>
            {Icon && <Icon size={11} />}
            {children}
        </span>
    );
}

function Note({ children }) {
    return (
        <p className="flex gap-2 rounded-lg border-l-4 border-lavender-medium bg-section px-3 py-2 text-sm text-ink-secondary">
            <StickyNote size={14} className="mt-0.5 shrink-0 text-lavender-dark" />
            <span>{children}</span>
        </p>
    );
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export default function TimelineList({ items }) {
    const [viewing, setViewing] = useState(null);
    const [filter, setFilter] = useState("all");
    const [openMeds, setOpenMeds] = useState(() => new Set());

    const counts = useMemo(
        () => items.reduce((acc, it) => ({ ...acc, [it.type]: (acc[it.type] || 0) + 1 }), {}),
        [items]
    );

    // only offer filters for types that actually exist
    const filters = useMemo(
        () => [
            { value: "all", label: "All", count: items.length },
            ...Object.keys(META)
                .filter((t) => counts[t])
                .map((t) => ({ value: t, label: META[t].plural, count: counts[t] })),
        ],
        [items, counts]
    );

    const visible = useMemo(() => (filter === "all" ? items : items.filter((it) => it.type === filter)), [items, filter]);

    const groups = useMemo(() => {
        const out = [];
        visible.forEach((it) => {
            const label = it.date ? monthLabel(it.date) : "Undated";
            const last = out[out.length - 1];
            if (last && last.label === label) last.items.push(it);
            else out.push({ label, items: [it] });
        });
        return out;
    }, [visible]);

    const toggleMeds = (key) =>
        setOpenMeds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    let index = 0;

    return (
        <>
            {/* ---------- Filters ---------- */}
            {filters.length > 2 && (
                <div className="mb-6 flex flex-wrap gap-2">
                    {filters.map((f) => {
                        const active = filter === f.value;
                        return (
                            <button
                                key={f.value}
                                type="button"
                                onClick={() => setFilter(f.value)}
                                aria-pressed={active}
                                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${active
                                        ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                        : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                    }`}
                            >
                                {f.label}
                                <span
                                    className={`rounded-full px-1.5 tabular-nums ${active ? "bg-white/25" : "bg-lavender-light text-lavender-deep"
                                        }`}
                                >
                                    {f.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            {visible.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-12 text-center">
                    <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <SearchX size={24} />
                    </div>
                    <p className="text-sm text-ink-secondary">Nothing to show for this filter.</p>
                </div>
            ) : (
                <div key={filter} className="space-y-8">
                    {groups.map((g) => (
                        <section key={g.label}>
                            <div className="mb-4 flex items-center gap-3">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{g.label}</h3>
                                <span className="h-px flex-1 bg-line" />
                            </div>

                            <div className="relative">
                                {/* vertical line */}
                                <div className="absolute bottom-2 left-4 top-2 w-0.5 rounded-full bg-gradient-to-b from-lavender-medium via-lavender-medium/60 to-transparent" />

                                <div className="space-y-5">
                                    {g.items.map((it) => {
                                        const m = META[it.type] || {
                                            title: it.type,
                                            icon: Stethoscope,
                                            tone: "bg-lavender-light text-lavender-deep",
                                        };
                                        const Icon = m.icon;
                                        const d = it.data || {};
                                        const key = d._id || `${it.type}-${index}`;
                                        const i = index++;

                                        const meds = d.medicines || [];
                                        const medsOpen = openMeds.has(key);
                                        const medsShown = medsOpen ? meds : meds.slice(0, MEDS_PREVIEW);
                                        const medsHidden = meds.length - medsShown.length;

                                        return (
                                            <div
                                                key={key}
                                                className="animate-fade-up relative pl-12"
                                                style={delay(Math.min(i, 8) * 70)}
                                            >
                                                {/* icon sits on the line */}
                                                <span
                                                    className={`absolute left-0 top-4 flex h-8 w-8 items-center justify-center rounded-full ring-4 ring-page ${m.tone}`}
                                                >
                                                    <Icon size={15} />
                                                </span>

                                                <div className="rounded-2xl border border-line-light bg-card p-5 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-hover">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2.5">
                                                            <h4 className="font-semibold text-ink">{m.title}</h4>
                                                            {it.type === "appointment" && d.status && <StatusBadge status={d.status} />}
                                                        </div>
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-section px-2.5 py-1 text-xs font-medium text-ink-secondary">
                                                            <CalendarDays size={12} className="text-primary" />
                                                            {formatDate(it.date)}
                                                        </span>
                                                    </div>

                                                    {d.doctor?.name && (
                                                        <p className="mt-1.5 text-xs font-medium text-lavender-deep">{doctorLabel(d.doctor.name)}</p>
                                                    )}

                                                    <div className="mt-3 space-y-3 text-sm text-ink">
                                                        {/* appointment */}
                                                        {it.type === "appointment" && (
                                                            <>
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    <Chip icon={CalendarDays} tone="bg-info-bg text-info">
                                                                        {d.date ? formatShortDay(d.date) : "—"}
                                                                    </Chip>
                                                                    <Chip icon={Clock} tone="bg-lavender-light text-lavender-deep">
                                                                        {formatTime(d.timeSlot)}
                                                                    </Chip>
                                                                </div>
                                                                {d.reason && <p className="text-ink-secondary">{d.reason}</p>}
                                                            </>
                                                        )}

                                                        {/* diagnosis */}
                                                        {it.type === "diagnosis" && (
                                                            <>
                                                                <p className="text-base font-semibold text-ink">{d.diagnosis}</p>
                                                                {toList(d.symptoms).length > 0 && (
                                                                    <div>
                                                                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                                                                            Symptoms
                                                                        </p>
                                                                        <div className="flex flex-wrap gap-1.5">
                                                                            {toList(d.symptoms).map((s, j) => (
                                                                                <Chip key={j} tone="bg-section text-ink-secondary ring-1 ring-line">
                                                                                    {s}
                                                                                </Chip>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                                {d.notes && <Note>{d.notes}</Note>}
                                                            </>
                                                        )}

                                                        {/* prescription */}
                                                        {it.type === "prescription" && (
                                                            <>
                                                                <ul className="space-y-2">
                                                                    {medsShown.map((med, j) => (
                                                                        <li
                                                                            key={j}
                                                                            className="flex items-start gap-3 rounded-xl bg-section px-3.5 py-2.5 transition hover:bg-lavender-light/60"
                                                                        >
                                                                            <Pill size={15} className="mt-0.5 shrink-0 text-primary" />
                                                                            <div className="min-w-0 flex-1">
                                                                                <p className="truncate text-sm font-semibold text-ink">{med.name}</p>
                                                                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                                                                    <Chip icon={Pill} tone="bg-lavender-light text-lavender-deep">
                                                                                        {med.dosage}
                                                                                    </Chip>
                                                                                    <Chip icon={Clock} tone="bg-info-bg text-info">
                                                                                        {med.frequency}
                                                                                    </Chip>
                                                                                    <Chip icon={Timer} tone="bg-success-bg text-success">
                                                                                        {med.duration}
                                                                                    </Chip>
                                                                                </div>
                                                                            </div>
                                                                        </li>
                                                                    ))}
                                                                </ul>

                                                                {meds.length > MEDS_PREVIEW && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleMeds(key)}
                                                                        className={`rounded-md px-1 text-xs font-semibold text-lavender-deep transition hover:underline ${focusRing}`}
                                                                    >
                                                                        {medsOpen ? "Show less" : `+ ${medsHidden} more`}
                                                                    </button>
                                                                )}
                                                                {d.notes && <Note>{d.notes}</Note>}
                                                            </>
                                                        )}

                                                        {/* report */}
                                                        {it.type === "report" && (
                                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                                <div className="min-w-0">
                                                                    <p className="truncate font-semibold text-ink">{d.title}</p>
                                                                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                                                                        <Chip tone="bg-success-bg text-success">
                                                                            {CATEGORY[d.category] || "Other"}
                                                                        </Chip>
                                                                        <span>{formatBytes(d.file?.bytes)}</span>
                                                                        {d.uploadedBy?.name && <span>• {d.uploadedBy.name}</span>}
                                                                    </p>
                                                                    {d.notes && <p className="mt-2 text-ink-secondary">{d.notes}</p>}
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewing(d)}
                                                                    className={`inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover active:scale-[0.97] active:bg-primary-active ${focusRing}`}
                                                                >
                                                                    <Eye size={14} /> View
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>
                    ))}
                </div>
            )}

            {viewing && <ReportViewer report={viewing} onClose={() => setViewing(null)} />}
        </>
    );
}