import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
    ArrowUpDown,
    CalendarDays,
    ChevronDown,
    Download,
    FilePlus2,
    FileText,
    Loader2,
    Pill,
    Search,
    Users,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate } from "../../utils/format";
import { downloadPrescriptionPdf } from "../../utils/pdf";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const PAGE_SIZE = 8;
const PREVIEW_MEDS = 2;

const RANGES = [
    { value: "all", label: "All time" },
    { value: "week", label: "Last 7 days" },
    { value: "month", label: "This month" },
];

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

const monthLabel = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", year: "numeric" });

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Highlight({ text, term }) {
    if (!text) return null;
    if (!term) return text;
    const parts = String(text).split(new RegExp(`(${escapeRe(term)})`, "ig"));
    return parts.map((part, i) =>
        part.toLowerCase() === term.toLowerCase() ? (
            <mark key={i} className="rounded bg-lavender-medium/70 px-0.5 text-ink">
                {part}
            </mark>
        ) : (
            part
        )
    );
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

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function StatBox({ icon: Icon, label, value, tone, delayMs }) {
    const shown = useCountUp(value);
    return (
        <div
            className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
            style={delay(delayMs)}
        >
            <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />
            <div className="relative flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-medium text-ink-secondary">{label}</p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{shown}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition group-hover:rotate-6 ${tone}`}>
                    <Icon size={18} />
                </div>
            </div>
        </div>
    );
}

function MedRow({ m, term }) {
    const chips = [m.dosage, m.frequency, m.duration].filter(Boolean);
    return (
        <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-section px-3.5 py-2.5 transition hover:bg-lavender-light/60">
            <span className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-ink">
                <Pill size={15} className="shrink-0 text-primary" />
                <span className="truncate">
                    <Highlight text={m.name} term={term} />
                </span>
            </span>
            {chips.length > 0 && (
                <span className="flex flex-wrap gap-1.5">
                    {chips.map((c, i) => (
                        <span key={i} className="rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-lavender-deep ring-1 ring-line">
                            {c}
                        </span>
                    ))}
                </span>
            )}
        </li>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-4xl space-y-5">
            <div className="h-10 w-64 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 animate-pulse rounded-2xl bg-lavender-light/50" />
                ))}
            </div>
            {[0, 1, 2].map((i) => (
                <div key={i} className="h-40 animate-pulse rounded-2xl bg-lavender-light/40" />
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function DoctorPrescriptions() {
    const [list, setList] = useState(null);
    const [q, setQ] = useState("");
    const [range, setRange] = useState("all");
    const [sort, setSort] = useState("newest");
    const [expanded, setExpanded] = useState(() => new Set());
    const [visible, setVisible] = useState(PAGE_SIZE);
    const [busyId, setBusyId] = useState(null);

    useEffect(() => {
        api
            .get(ENDPOINTS.doctor.prescriptions)
            .then(({ data }) => setList(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setList([]);
            });
    }, []);

    // back to the first page whenever the filters change
    useEffect(() => setVisible(PAGE_SIZE), [q, range, sort]);

    const stats = useMemo(() => {
        const items = list || [];
        const now = new Date();
        const thisMonth = items.filter((rx) => {
            const d = new Date(rx.createdAt);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }).length;
        const patients = new Set(items.map((rx) => rx.patient?._id).filter(Boolean)).size;
        const meds = items.reduce((s, rx) => s + (rx.medicines?.length || 0), 0);
        return { total: items.length, thisMonth, patients, meds };
    }, [list]);

    const term = q.trim();

    const filtered = useMemo(() => {
        if (!list) return [];
        const s = term.toLowerCase();
        const now = new Date();
        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

        const out = list.filter((rx) => {
            const d = new Date(rx.createdAt);
            if (range === "week" && d.getTime() < weekAgo) return false;
            if (range === "month" && (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
            if (!s) return true;
            const patient = (rx.patient?.user?.name || "").toLowerCase();
            const meds = (rx.medicines || []).some((m) => (m.name || "").toLowerCase().includes(s));
            return patient.includes(s) || meds;
        });

        out.sort((a, b) => {
            const diff = new Date(a.createdAt) - new Date(b.createdAt);
            return sort === "newest" ? -diff : diff;
        });
        return out;
    }, [list, term, range, sort]);

    // slice for "show more", then group by month
    const shown = filtered.slice(0, visible);
    const groups = useMemo(() => {
        const map = [];
        shown.forEach((rx) => {
            const label = monthLabel(rx.createdAt);
            const last = map[map.length - 1];
            if (last && last.label === label) last.items.push(rx);
            else map.push({ label, items: [rx] });
        });
        return map;
    }, [shown]);

    if (!list) return <Skeleton />;

    const toggle = (id) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const allOpen = shown.length > 0 && shown.every((rx) => expanded.has(rx._id));
    const toggleAll = () => setExpanded(allOpen ? new Set() : new Set(shown.map((rx) => rx._id)));

    const download = async (e, id) => {
        e.stopPropagation();
        setBusyId(id);
        try {
            await downloadPrescriptionPdf(id);
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setBusyId(null);
        }
    };

    const hasFilters = Boolean(term) || range !== "all";
    const resetFilters = () => {
        setQ("");
        setRange("all");
    };
    let rowIndex = 0;

    return (
        <div className="mx-auto max-w-4xl">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-ink">Prescriptions</h1>
                    <p className="mt-1 text-sm text-ink-secondary">All the prescriptions you have written</p>
                </div>
                <Link
                    to="/prescriptions/new"
                    className={`group inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active ${focusRing}`}
                >
                    <FilePlus2 size={16} className="transition group-hover:rotate-6" /> New prescription
                </Link>
            </div>

            {/* ---------- Stats ---------- */}
            <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <StatBox icon={FileText} label="Total prescriptions" value={stats.total} tone="bg-lavender-light text-lavender-deep" delayMs={60} />
                <StatBox icon={CalendarDays} label="This month" value={stats.thisMonth} tone="bg-info-bg text-info" delayMs={130} />
                <StatBox icon={Users} label="Patients" value={stats.patients} tone="bg-success-bg text-success" delayMs={200} />
                <StatBox icon={Pill} label="Medicines prescribed" value={stats.meds} tone="bg-warning-bg text-warning" delayMs={270} />
            </div>

            {list.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <FileText size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No prescriptions yet</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        Prescriptions written after a consultation will be collected here.
                    </p>
                </div>
            ) : (
                <>
                    {/* ---------- Toolbar ---------- */}
                    <div className="animate-fade-up mb-4 flex flex-wrap items-center gap-3" style={delay(330)}>
                        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15 sm:max-w-sm">
                            <Search size={16} className="shrink-0 text-placeholder" />
                            <input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="Search patient or medicine"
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
                            <ArrowUpDown size={14} className="text-placeholder" />
                            <select
                                value={sort}
                                onChange={(e) => setSort(e.target.value)}
                                aria-label="Sort prescriptions"
                                className="cursor-pointer bg-transparent py-2.5 pr-1 text-sm font-medium text-ink-secondary outline-none"
                            >
                                <option value="newest">Newest first</option>
                                <option value="oldest">Oldest first</option>
                            </select>
                        </div>

                        <button
                            onClick={toggleAll}
                            className={`ml-auto rounded-xl border border-input-line bg-card px-4 py-2.5 text-xs font-semibold text-lavender-deep shadow-card transition hover:bg-lavender-soft ${focusRing}`}
                        >
                            {allOpen ? "Collapse all" : "Expand all"}
                        </button>
                    </div>

                    <div className="animate-fade-up mb-6 flex flex-wrap items-center gap-2" style={delay(380)}>
                        {RANGES.map((r) => (
                            <button
                                key={r.value}
                                onClick={() => setRange(r.value)}
                                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${range === r.value
                                        ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                        : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                    }`}
                            >
                                {r.label}
                            </button>
                        ))}
                        <span className="ml-auto text-xs text-ink-muted">
                            <span className="font-semibold tabular-nums text-lavender-deep">{filtered.length}</span> found
                        </span>
                    </div>

                    {/* ---------- List ---------- */}
                    {filtered.length === 0 ? (
                        <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-14 text-center">
                            <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                                <Search size={26} />
                            </div>
                            <h3 className="font-semibold text-ink">No prescriptions match</h3>
                            <p className="max-w-xs text-sm text-ink-secondary">Try a different search or time range.</p>
                            {hasFilters && (
                                <button
                                    onClick={resetFilters}
                                    className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                    ) : (
                        <div key={`${term}-${range}-${sort}`} className="space-y-8">
                            {groups.map((g) => (
                                <section key={g.label}>
                                    <div className="mb-3 flex items-center gap-3">
                                        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{g.label}</h2>
                                        <span className="h-px flex-1 bg-line" />
                                        <span className="rounded-full bg-lavender-light px-2 py-0.5 text-xs font-semibold tabular-nums text-lavender-deep">
                                            {g.items.length}
                                        </span>
                                    </div>

                                    <div className="space-y-4">
                                        {g.items.map((rx) => {
                                            const open = expanded.has(rx._id);
                                            const meds = rx.medicines || [];
                                            const medsShown = open ? meds : meds.slice(0, PREVIEW_MEDS);
                                            const hidden = meds.length - medsShown.length;
                                            const busy = busyId === rx._id;
                                            const name = rx.patient?.user?.name || "—";
                                            const i = rowIndex++;

                                            return (
                                                <article
                                                    key={rx._id}
                                                    style={delay(Math.min(i, 8) * 60)}
                                                    className={`${card} animate-fade-up overflow-hidden transition duration-300 hover:shadow-hover`}
                                                >
                                                    <div
                                                        role="button"
                                                        tabIndex={0}
                                                        aria-expanded={open}
                                                        onClick={() => toggle(rx._id)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === "Enter" || e.key === " ") {
                                                                e.preventDefault();
                                                                toggle(rx._id);
                                                            }
                                                        }}
                                                        className={`group flex cursor-pointer flex-wrap items-center justify-between gap-3 p-5 transition hover:bg-lavender-soft/50 ${focusRing}`}
                                                    >
                                                        <div className="flex min-w-0 items-center gap-3">
                                                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm transition group-hover:scale-105">
                                                                {initials(rx.patient?.user?.name)}
                                                            </div>
                                                            <div className="min-w-0">
                                                                {rx.patient?._id ? (
                                                                    <Link
                                                                        to={`/patients/${rx.patient._id}`}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="block truncate font-semibold text-ink transition hover:text-lavender-deep hover:underline"
                                                                    >
                                                                        <Highlight text={name} term={term} />
                                                                    </Link>
                                                                ) : (
                                                                    <p className="font-semibold text-ink">—</p>
                                                                )}
                                                                <p className="text-xs text-ink-secondary">
                                                                    {formatDate(rx.createdAt)} •{" "}
                                                                    <span className="font-medium text-lavender-deep">
                                                                        {meds.length} medicine{meds.length === 1 ? "" : "s"}
                                                                    </span>
                                                                </p>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                onClick={(e) => download(e, rx._id)}
                                                                disabled={busy}
                                                                className={`inline-flex items-center gap-1.5 rounded-lg border border-input-line bg-card px-3 py-1.5 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
                                                            >
                                                                {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                                                PDF
                                                            </button>
                                                            <ChevronDown
                                                                size={18}
                                                                className={`text-placeholder transition duration-300 group-hover:text-lavender-deep ${open ? "rotate-180" : ""
                                                                    }`}
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="px-5 pb-5">
                                                        {meds.length === 0 ? (
                                                            <p className="rounded-xl bg-section px-3.5 py-2.5 text-sm text-ink-muted">
                                                                No medicines listed.
                                                            </p>
                                                        ) : (
                                                            <ul className="space-y-2">
                                                                {medsShown.map((m, idx) => (
                                                                    <MedRow key={idx} m={m} term={term} />
                                                                ))}
                                                            </ul>
                                                        )}

                                                        {hidden > 0 && (
                                                            <button
                                                                onClick={() => toggle(rx._id)}
                                                                className={`mt-2 rounded-md px-1 text-xs font-semibold text-lavender-deep transition hover:underline ${focusRing}`}
                                                            >
                                                                + {hidden} more
                                                            </button>
                                                        )}

                                                        {rx.notes && (
                                                            <div
                                                                className={`grid transition-all duration-300 ease-out ${open ? "mt-4 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                                                                    }`}
                                                            >
                                                                <div className="overflow-hidden">
                                                                    <p className="rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-3 text-sm text-ink">
                                                                        <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-wider text-warning">
                                                                            Notes
                                                                        </span>
                                                                        {rx.notes}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </section>
                            ))}

                            {filtered.length > visible && (
                                <div className="flex justify-center">
                                    <button
                                        onClick={() => setVisible((v) => v + PAGE_SIZE)}
                                        className={`rounded-xl border border-input-line bg-card px-6 py-2.5 text-sm font-semibold text-lavender-deep shadow-card transition hover:-translate-y-0.5 hover:bg-lavender-soft hover:shadow-hover active:translate-y-0 ${focusRing}`}
                                    >
                                        Show more ({filtered.length - visible} left)
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}