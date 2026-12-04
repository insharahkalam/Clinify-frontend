import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
    ArrowUpDown,
    CalendarDays,
    Check,
    ChevronRight,
    Clock,
    Copy,
    Download,
    FileText,
    Loader2,
    Pill,
    Search,
    Sparkles,
    Stethoscope,
    StickyNote,
    Timer,
    Users,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate } from "../../utils/format";
import { downloadPrescriptionPdf } from "../../utils/pdf";
import ExplainModal from "../../components/ExplainModal";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const PAGE_SIZE = 10;

const btnBase = `inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`;
const btnPrimary = `${btnBase} bg-primary text-on-primary shadow-md shadow-primary/25 hover:bg-primary-hover active:bg-primary-active`;
const btnGhost = `${btnBase} border border-input-line bg-card text-lavender-deep hover:bg-lavender-soft`;

const monthLabel = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", year: "numeric" });

function initialsOf(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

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
function useMediaQuery(query) {
    const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? false);
    useEffect(() => {
        const mq = window.matchMedia(query);
        const onChange = (e) => setMatches(e.matches);
        setMatches(mq.matches);
        mq.addEventListener("change", onChange);
        return () => mq.removeEventListener("change", onChange);
    }, [query]);
    return matches;
}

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

function Chip({ icon: Icon, tone, children }) {
    if (!children) return null;
    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>
            <Icon size={12} />
            {children}
        </span>
    );
}

function DetailPanel({ rx, term, onExplain }) {
    const [downloading, setDownloading] = useState(false);
    const [copied, setCopied] = useState(false);
    const medicines = rx.medicines || [];
    const doctorName = rx.doctor?.name || "—";

    const handleDownload = async () => {
        try {
            setDownloading(true);
            await downloadPrescriptionPdf(rx._id);
        } catch (e) {
            toast.error(errMsg(e));
        } finally {
            setDownloading(false);
        }
    };

    const copyList = async () => {
        const text = medicines
            .map((m, i) => `${i + 1}. ${[m.name, m.dosage, m.frequency, m.duration].filter(Boolean).join(" - ")}`)
            .join("\n");
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            toast.success("Medicine list copied");
            setTimeout(() => setCopied(false), 1600);
        } catch {
            toast.error("Could not copy");
        }
    };

    return (
        <div className={`${card} animate-fade-up overflow-hidden`}>
            {/* header */}
            <div className="relative overflow-hidden bg-ai-gradient p-6 text-white">
                <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/25 blur-2xl" />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-lg font-bold ring-1 ring-white/50 backdrop-blur-sm">
                            {initialsOf(doctorName) || <Stethoscope size={22} />}
                        </div>
                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-bold">Dr. {doctorName}</h2>
                            <p className="truncate text-sm text-white/85">{rx.doctor?.specialization || "General Physician"}</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 ring-1 ring-white/30">
                            <CalendarDays size={13} /> {formatDate(rx.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 ring-1 ring-white/30">
                            <Pill size={13} /> {medicines.length} {medicines.length === 1 ? "medicine" : "medicines"}
                        </span>
                    </div>
                </div>
            </div>

            {/* medicines */}
            <div className="p-6">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Medicines</h3>
                    {medicines.length > 0 && (
                        <button
                            onClick={copyList}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                        >
                            {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
                            {copied ? "Copied" : "Copy list"}
                        </button>
                    )}
                </div>

                {medicines.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-ink-muted">
                        There are no medicines in this prescription.
                    </p>
                ) : (
                    <ol className="space-y-2.5">
                        {medicines.map((m, i) => (
                            <li
                                key={i}
                                className="animate-fade-up group flex items-start gap-3.5 rounded-xl bg-section p-4 transition hover:bg-lavender-light/60"
                                style={delay(60 + i * 60)}
                            >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-sm font-bold text-lavender-deep ring-1 ring-line transition group-hover:scale-105">
                                    {i + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-ink">
                                        {m.name ? <Highlight text={m.name} term={term} /> : "Unnamed medicine"}
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        <Chip icon={Pill} tone="bg-lavender-light text-lavender-deep">{m.dosage}</Chip>
                                        <Chip icon={Clock} tone="bg-info-bg text-info">{m.frequency}</Chip>
                                        <Chip icon={Timer} tone="bg-success-bg text-success">{m.duration}</Chip>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}

                {rx.notes && (
                    <section className="mt-5 flex gap-3 rounded-xl border border-warning/30 bg-warning-bg p-4">
                        <StickyNote size={16} className="mt-0.5 shrink-0 text-warning" />
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-warning">Doctor's notes</p>
                            <p className="mt-1 text-sm leading-relaxed text-ink">{rx.notes}</p>
                        </div>
                    </section>
                )}
            </div>

            {/* actions */}
            <div className="grid gap-2.5 border-t border-line-light bg-section/50 p-4 sm:grid-cols-2">
                <button onClick={handleDownload} disabled={downloading} className={btnGhost}>
                    {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                    {downloading ? "Downloading..." : "Download PDF"}
                </button>
                <button onClick={() => onExplain(rx)} className={btnPrimary}>
                    <Sparkles size={15} /> Explain with AI
                </button>
            </div>
        </div>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <div className="h-10 w-64 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="h-20 animate-pulse rounded-2xl bg-lavender-light/50" />
            <div className="grid gap-6 lg:grid-cols-5">
                <div className="h-96 animate-pulse rounded-2xl bg-lavender-light/50 lg:col-span-2" />
                <div className="hidden h-96 animate-pulse rounded-2xl bg-lavender-light/40 lg:col-span-3 lg:block" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Prescriptions() {
    const wide = useMediaQuery("(min-width: 1024px)");

    const [list, setList] = useState(null);
    const [explain, setExplain] = useState(null);
    const [query, setQuery] = useState("");
    const [doctor, setDoctor] = useState("all");
    const [sort, setSort] = useState("newest");
    const [selectedId, setSelectedId] = useState(null);
    const [visible, setVisible] = useState(PAGE_SIZE);

    useEffect(() => {
        api
            .get(ENDPOINTS.patient.prescriptions)
            .then(({ data }) => setList(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setList([]);
            });
    }, []);

    useEffect(() => setVisible(PAGE_SIZE), [query, doctor, sort]);

    const term = query.trim();

    const doctors = useMemo(
        () => [...new Set((list || []).map((rx) => rx.doctor?.name).filter(Boolean))].sort(),
        [list]
    );

    const stats = useMemo(() => {
        const items = list || [];
        const now = new Date();
        return {
            total: items.length,
            meds: items.reduce((s, rx) => s + (rx.medicines?.length || 0), 0),
            doctors: doctors.length,
            thisMonth: items.filter((rx) => {
                const d = new Date(rx.createdAt);
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            }).length,
        };
    }, [list, doctors]);

    const filtered = useMemo(() => {
        if (!list) return [];
        const s = term.toLowerCase();
        const out = list.filter((rx) => {
            if (doctor !== "all" && rx.doctor?.name !== doctor) return false;
            if (!s) return true;
            return [rx.doctor?.name, rx.doctor?.specialization, rx.notes, ...(rx.medicines || []).map((m) => m.name)]
                .filter(Boolean)
                .some((v) => v.toLowerCase().includes(s));
        });
        out.sort((a, b) => {
            const diff = new Date(a.createdAt) - new Date(b.createdAt);
            return sort === "newest" ? -diff : diff;
        });
        return out;
    }, [list, term, doctor, sort]);

    const shown = filtered.slice(0, visible);

    const groups = useMemo(() => {
        const out = [];
        shown.forEach((rx) => {
            const label = monthLabel(rx.createdAt);
            const last = out[out.length - 1];
            if (last && last.label === label) last.items.push(rx);
            else out.push({ label, items: [rx] });
        });
        return out;
    }, [shown]);

    if (!list) return <Skeleton />;

    // desktop always shows one prescription; mobile only shows the one you opened
    const selected = filtered.find((rx) => rx._id === selectedId) || (wide ? filtered[0] : null);

    const pick = (rx) => setSelectedId(!wide && selectedId === rx._id ? null : rx._id);

    const onListKey = (e) => {
        if (!wide || !selected || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const idx = filtered.findIndex((rx) => rx._id === selected._id);
        const next = filtered[Math.min(Math.max(idx + (e.key === "ArrowDown" ? 1 : -1), 0), filtered.length - 1)];
        setSelectedId(next._id);
        document.getElementById(`rx-${next._id}`)?.scrollIntoView({ block: "nearest" });
    };

    const hasFilters = Boolean(term) || doctor !== "all";
    const resetFilters = () => {
        setQuery("");
        setDoctor("all");
    };

    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <FileText size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">Prescriptions</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">All the prescriptions your doctors have written</p>
                </div>
            </div>

            {list.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <FileText size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No prescriptions yet</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        When a doctor writes a prescription for you, it will appear here.
                    </p>
                </div>
            ) : (
                <>
                    {/* ---------- Stats strip ---------- */}
                    <div
                        className={`${card} animate-fade-up mb-6 grid grid-cols-2 divide-line-light sm:grid-cols-4 sm:divide-x`}
                        style={delay(60)}
                    >
                        <MiniStat icon={FileText} label="Prescriptions" value={stats.total} tone="bg-lavender-light text-lavender-deep" />
                        <MiniStat icon={Pill} label="Medicines" value={stats.meds} tone="bg-warning-bg text-warning" />
                        <MiniStat icon={Users} label="Doctors" value={stats.doctors} tone="bg-success-bg text-success" />
                        <MiniStat icon={CalendarDays} label="This month" value={stats.thisMonth} tone="bg-info-bg text-info" />
                    </div>

                    <div className="grid items-start gap-6 lg:grid-cols-5">
                        {/* ---------- Left: filters + list ---------- */}
                        <div className="animate-fade-up lg:col-span-2" style={delay(120)}>
                            <div className="mb-3 space-y-2.5">
                                <div className="flex items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15">
                                    <Search size={16} className="shrink-0 text-placeholder" />
                                    <input
                                        type="text"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Search doctor or medicine"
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

                                <div className="flex gap-2">
                                    {doctors.length > 1 && (
                                        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3 shadow-card">
                                            <Stethoscope size={14} className="shrink-0 text-placeholder" />
                                            <select
                                                value={doctor}
                                                onChange={(e) => setDoctor(e.target.value)}
                                                aria-label="Filter by doctor"
                                                className="w-full min-w-0 cursor-pointer bg-transparent py-2 text-sm font-medium text-ink-secondary outline-none"
                                            >
                                                <option value="all">All doctors</option>
                                                {doctors.map((d) => (
                                                    <option key={d} value={d}>
                                                        Dr. {d}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3 shadow-card">
                                        <ArrowUpDown size={14} className="shrink-0 text-placeholder" />
                                        <select
                                            value={sort}
                                            onChange={(e) => setSort(e.target.value)}
                                            aria-label="Sort prescriptions"
                                            className="w-full min-w-0 cursor-pointer bg-transparent py-2 text-sm font-medium text-ink-secondary outline-none"
                                        >
                                            <option value="newest">Newest first</option>
                                            <option value="oldest">Oldest first</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {filtered.length === 0 ? (
                                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-12 text-center">
                                    <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                                        <Search size={24} />
                                    </div>
                                    <h3 className="font-semibold text-ink">No prescriptions match</h3>
                                    <p className="max-w-xs text-sm text-ink-secondary">Try a different search or doctor.</p>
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
                                <div className={`${card} overflow-hidden`}>
                                    <ul
                                        key={`${term}-${doctor}-${sort}`}
                                        role="listbox"
                                        tabIndex={wide ? 0 : -1}
                                        aria-label="Prescriptions"
                                        onKeyDown={onListKey}
                                        className="max-h-none overflow-y-auto outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary/20 lg:max-h-[620px]"
                                    >
                                        {groups.map((g) => (
                                            <li key={g.label} role="presentation">
                                                <div className="sticky top-0 z-10 flex items-center justify-between bg-section/95 px-4 py-2 backdrop-blur">
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                                                        {g.label}
                                                    </span>
                                                    <span className="rounded-full bg-lavender-light px-2 py-0.5 text-[11px] font-semibold tabular-nums text-lavender-deep">
                                                        {g.items.length}
                                                    </span>
                                                </div>

                                                <ul className="divide-y divide-line-light">
                                                    {g.items.map((rx, i) => {
                                                        const active = selected?._id === rx._id;
                                                        const count = rx.medicines?.length || 0;
                                                        const name = rx.doctor?.name || "—";
                                                        return (
                                                            <li key={rx._id}>
                                                                <div
                                                                    id={`rx-${rx._id}`}
                                                                    role="option"
                                                                    aria-selected={active}
                                                                    onClick={() => pick(rx)}
                                                                    onKeyDown={(e) => {
                                                                        if (!wide && (e.key === "Enter" || e.key === " ")) {
                                                                            e.preventDefault();
                                                                            pick(rx);
                                                                        }
                                                                    }}
                                                                    tabIndex={wide ? -1 : 0}
                                                                    style={delay(Math.min(i, 8) * 40)}
                                                                    className={`animate-fade-up group relative flex cursor-pointer items-center gap-3 px-4 py-3.5 transition ${focusRing} ${active ? "bg-lavender-soft" : "hover:bg-lavender-soft/60"
                                                                        }`}
                                                                >
                                                                    <span
                                                                        className={`absolute bottom-0 left-0 top-0 w-1 rounded-r-full bg-primary transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"
                                                                            }`}
                                                                    />
                                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm transition group-hover:scale-105">
                                                                        {initialsOf(name) || <Stethoscope size={16} />}
                                                                    </div>
                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="truncate text-sm font-semibold text-ink">
                                                                            Dr. <Highlight text={name} term={term} />
                                                                        </p>
                                                                        <p className="truncate text-xs text-ink-secondary">
                                                                            {formatDate(rx.createdAt)}
                                                                            {rx.doctor?.specialization ? ` • ${rx.doctor.specialization}` : ""}
                                                                        </p>
                                                                    </div>
                                                                    {rx.notes && <StickyNote size={14} className="shrink-0 text-warning" />}
                                                                    <span className="shrink-0 rounded-full bg-lavender-light px-2.5 py-1 text-[11px] font-semibold tabular-nums text-lavender-deep">
                                                                        {count} {count === 1 ? "med" : "meds"}
                                                                    </span>
                                                                    <ChevronRight
                                                                        size={16}
                                                                        className={`shrink-0 transition duration-300 ${active
                                                                                ? "text-lavender-deep lg:translate-x-0.5 max-lg:rotate-90"
                                                                                : "text-placeholder"
                                                                            }`}
                                                                    />
                                                                </div>

                                                                {/* mobile: detail opens right under the row */}
                                                                {!wide && active && (
                                                                    <div className="bg-section/60 p-3">
                                                                        <DetailPanel rx={rx} term={term} onExplain={setExplain} />
                                                                    </div>
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </li>
                                        ))}
                                    </ul>

                                    {filtered.length > visible && (
                                        <div className="border-t border-line-light p-3">
                                            <button
                                                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                                                className={`w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                            >
                                                Show more ({filtered.length - visible} left)
                                            </button>
                                        </div>
                                    )}

                                    <p className="hidden border-t border-line-light bg-section px-4 py-2 text-[11px] text-ink-muted lg:block">
                                        {filtered.length} found • Use ↑ ↓ to browse
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* ---------- Right: detail (desktop) ---------- */}
                        <div className="hidden lg:col-span-3 lg:block lg:sticky lg:top-6">
                            {selected && <DetailPanel key={selected._id} rx={selected} term={term} onExplain={setExplain} />}
                        </div>
                    </div>
                </>
            )}

            {explain && <ExplainModal prescription={explain} onClose={() => setExplain(null)} />}
        </div>
    );
}