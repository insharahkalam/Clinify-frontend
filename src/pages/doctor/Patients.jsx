import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
    ArrowRight,
    ArrowUpDown,
    CalendarDays,
    Check,
    ChevronRight,
    Copy,
    Droplet,
    FilePlus2,
    LayoutGrid,
    Mail,
    MapPin,
    PanelRight,
    Phone,
    Search,
    Star,
    UserRound,
    Users,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg } from "../../utils/format";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const PIN_KEY = "ms_pinned_patients";

const SORTS = [
    { value: "name-asc", label: "Name (A–Z)" },
    { value: "name-desc", label: "Name (Z–A)" },
    { value: "age-asc", label: "Age (youngest)" },
    { value: "age-desc", label: "Age (oldest)" },
];

function loadPins() {
    try {
        return new Set(JSON.parse(localStorage.getItem(PIN_KEY) || "[]"));
    } catch {
        return new Set();
    }
}

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
function Highlight({ text, term }) {
    if (!text) return null;
    if (!term) return text;
    const parts = text.split(new RegExp(`(${escapeRe(term)})`, "ig"));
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

function Avatar({ name, size = "h-10 w-10 text-sm" }) {
    return (
        <div
            className={`flex shrink-0 items-center justify-center rounded-full bg-ai-gradient font-bold text-white shadow-sm transition duration-300 group-hover:scale-105 ${size}`}
        >
            {initials(name)}
        </div>
    );
}

function BloodBadge({ group }) {
    if (!group) return <span className="text-ink-muted">—</span>;
    return (
        <span className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2.5 py-1 text-xs font-semibold text-danger">
            <Droplet size={11} /> {group}
        </span>
    );
}

function PinButton({ pinned, onClick, className = "" }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={pinned ? "Unpin patient" : "Pin patient"}
            aria-pressed={pinned}
            className={`rounded-md p-1.5 transition active:scale-90 ${focusRing} ${pinned
                ? "text-warning hover:bg-warning-bg"
                : "text-placeholder opacity-0 hover:bg-lavender-light hover:text-lavender-deep group-hover:opacity-100 focus-visible:opacity-100"
                } ${className}`}
        >
            <Star size={16} className={pinned ? "fill-warning" : ""} />
        </button>
    );
}

function StatBox({ icon: Icon, label, value, hint, tone, delayMs, children }) {
    const shown = useCountUp(value);
    return (
        <div
            className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
            style={delay(delayMs)}
        >
            <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />
            <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-secondary">{label}</p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{shown}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition group-hover:rotate-6 ${tone}`}>
                    <Icon size={18} />
                </div>
            </div>
            {children}
            {hint && <p className="relative mt-2 truncate text-xs text-ink-muted">{hint}</p>}
        </div>
    );
}

function CopyRow({ icon: Icon, label, value }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(String(value));
            setCopied(true);
            toast.success(`${label} copied`);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy");
        }
    };
    return (
        <div className="group/row flex items-center gap-3 rounded-xl px-2.5 py-2 transition hover:bg-lavender-soft/70">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lavender-light text-lavender-deep">
                <Icon size={14} />
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
                <p className="truncate text-sm font-medium text-ink">{value || "—"}</p>
            </div>
            {value && (
                <button
                    onClick={copy}
                    aria-label={`Copy ${label}`}
                    className={`rounded-md p-1.5 text-ink-muted opacity-0 transition hover:bg-lavender-light hover:text-lavender-deep group-hover/row:opacity-100 focus-visible:opacity-100 ${focusRing}`}
                >
                    {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                </button>
            )}
        </div>
    );
}

function PreviewPanel({ p, pinned, onPin, onOpen }) {
    return (
        <div key={p._id} className={`${card} animate-fade-up overflow-hidden`}>
            <div className="relative overflow-hidden bg-ai-gradient px-6 pb-6 pt-6 text-white">
                <div className="animate-blob pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/25 blur-xl" />
                <button
                    onClick={onPin}
                    aria-label={pinned ? "Unpin patient" : "Pin patient"}
                    className={`absolute right-4 top-4 z-10 rounded-lg bg-white/20 p-2 ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-white/30 active:scale-90 ${focusRing}`}
                >
                    <Star size={16} className={pinned ? "fill-white" : ""} />
                </button>

                <div className="relative z-10 flex items-center gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-bold ring-1 ring-white/50 backdrop-blur-sm">
                        {initials(p.user?.name)}
                    </div>
                    <div className="min-w-0 pr-8">
                        <h3 className="truncate text-lg font-bold">{p.user?.name}</h3>
                        <p className="text-xs text-white/85">Patient</p>
                    </div>
                </div>

                <div className="relative z-10 mt-5 grid grid-cols-3 gap-2">
                    {[
                        { label: "Age", value: p.age },
                        { label: "Gender", value: p.gender },
                        { label: "Blood", value: p.bloodGroup },
                    ].map((c) => (
                        <div key={c.label} className="rounded-xl bg-white/15 px-3 py-2 text-center ring-1 ring-white/30 backdrop-blur-sm">
                            <p className="text-[10px] font-medium uppercase tracking-wider text-white/75">{c.label}</p>
                            <p className="truncate text-sm font-bold capitalize">{c.value ?? "—"}</p>
                        </div>
                    ))}
                </div>
            </div>

            <div className="space-y-1 p-4">
                <CopyRow icon={Mail} label="Email" value={p.user?.email} />
                <CopyRow icon={Phone} label="Phone" value={p.user?.phone} />
                {p.address && <CopyRow icon={MapPin} label="Address" value={p.address} />}
            </div>

            <div className="grid gap-2.5 border-t border-line-light p-4">
                <button
                    onClick={onOpen}
                    className={`flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active ${focusRing}`}
                >
                    Open full profile <ArrowRight size={15} />
                </button>
                <Link
                    to={`/prescriptions/new?patient=${p._id}`}
                    className={`flex items-center justify-center gap-2 rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                >
                    <FilePlus2 size={15} /> New prescription
                </Link>
            </div>
        </div>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <div className="h-10 w-64 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-28 animate-pulse rounded-2xl bg-lavender-light/50" />
                ))}
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-lavender-light/40" />
            <div className="grid gap-6 lg:grid-cols-5">
                <div className="h-96 animate-pulse rounded-2xl bg-lavender-light/50 lg:col-span-3" />
                <div className="hidden h-96 animate-pulse rounded-2xl bg-lavender-light/40 lg:col-span-2 lg:block" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function DoctorPatients() {
    const navigate = useNavigate();
    const [patients, setPatients] = useState(null);
    const [q, setQ] = useState("");
    const [blood, setBlood] = useState("all");
    const [sort, setSort] = useState("name-asc");
    const [view, setView] = useState("split");
    const [selectedId, setSelectedId] = useState(null);
    const [pins, setPins] = useState(loadPins);

    useEffect(() => {
        api
            .get(ENDPOINTS.doctor.patients)
            .then(({ data }) => setPatients(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setPatients([]);
            });
    }, []);

    const togglePin = (id) =>
        setPins((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            try {
                localStorage.setItem(PIN_KEY, JSON.stringify([...next]));
            } catch {
                /* storage unavailable, keep in memory only */
            }
            return next;
        });

    const bloodGroups = useMemo(
        () => [...new Set((patients || []).map((p) => p.bloodGroup).filter(Boolean))].sort(),
        [patients]
    );

    const stats = useMemo(() => {
        const list = patients || [];
        const ages = list.map((p) => p.age).filter((a) => typeof a === "number");
        const g = { male: 0, female: 0, other: 0 };
        list.forEach((p) => {
            const key = (p.gender || "").toLowerCase();
            if (key === "male") g.male++;
            else if (key === "female") g.female++;
            else g.other++;
        });
        const bloodCount = {};
        list.forEach((p) => p.bloodGroup && (bloodCount[p.bloodGroup] = (bloodCount[p.bloodGroup] || 0) + 1));
        const top = Object.entries(bloodCount).sort((a, b) => b[1] - a[1])[0];
        return {
            total: list.length,
            avgAge: ages.length ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length) : "—",
            gender: g,
            topBlood: top ? top[0] : "—",
            topBloodCount: top ? top[1] : 0,
        };
    }, [patients]);

    const term = q.trim();

    const filtered = useMemo(() => {
        if (!patients) return [];
        const s = term.toLowerCase();

        const list = patients.filter((p) => {
            if (blood !== "all" && p.bloodGroup !== blood) return false;
            if (!s) return true;
            return [p.user?.name, p.user?.email, p.user?.phone].some((v) => v?.toLowerCase().includes(s));
        });

        const byName = (a, b) => (a.user?.name || "").localeCompare(b.user?.name || "");
        const byAge = (a, b, dir) => {
            if (a.age == null && b.age == null) return 0;
            if (a.age == null) return 1;
            if (b.age == null) return -1;
            return dir * (a.age - b.age);
        };

        const sorted = [...list].sort((a, b) => {
            switch (sort) {
                case "name-desc":
                    return -byName(a, b);
                case "age-asc":
                    return byAge(a, b, 1);
                case "age-desc":
                    return byAge(a, b, -1);
                default:
                    return byName(a, b);
            }
        });

        // pinned patients always on top
        return [...sorted.filter((p) => pins.has(p._id)), ...sorted.filter((p) => !pins.has(p._id))];
    }, [patients, term, blood, sort, pins]);

    if (!patients) return <Skeleton />;

    const selected = filtered.find((p) => p._id === selectedId) || filtered[0];
    const go = (id) => navigate(`/patients/${id}`);
    const hasFilters = Boolean(term) || blood !== "all";
    const resetFilters = () => {
        setQ("");
        setBlood("all");
    };

    const pickRow = (p) => {
        const wide = window.matchMedia?.("(min-width: 1024px)").matches;
        if (view === "split" && wide) setSelectedId(p._id);
        else go(p._id);
    };

    const onListKey = (e) => {
        if (!selected || !["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
        e.preventDefault();
        if (e.key === "Enter") return go(selected._id);
        const idx = filtered.findIndex((p) => p._id === selected._id);
        const next = filtered[Math.min(Math.max(idx + (e.key === "ArrowDown" ? 1 : -1), 0), filtered.length - 1)];
        setSelectedId(next._id);
        document.getElementById(`pt-${next._id}`)?.scrollIntoView({ block: "nearest" });
    };

    const { male, female, other } = stats.gender;
    const gTotal = Math.max(stats.total, 1);

    return (
        <div className="mx-auto max-w-6xl">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6">
                <h1 className="text-2xl font-bold text-ink">My Patients</h1>
                <p className="mt-1 text-sm text-ink-secondary">
                    Everyone who has booked an appointment with you, in one place
                </p>
            </div>

            {/* ---------- Stats ---------- */}
            <div className="mb-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <StatBox icon={Users} label="Total patients" value={stats.total} tone="bg-lavender-light text-lavender-deep" delayMs={60} />
                <StatBox
                    icon={CalendarDays}
                    label="Average age"
                    value={stats.avgAge}
                    hint="Across patients with a known age"
                    tone="bg-info-bg text-info"
                    delayMs={130}
                />
                <StatBox
                    icon={Droplet}
                    label="Most common blood group"
                    value={stats.topBlood}
                    hint={stats.topBloodCount ? `${stats.topBloodCount} patient${stats.topBloodCount > 1 ? "s" : ""}` : undefined}
                    tone="bg-danger-bg text-danger"
                    delayMs={200}
                />
                <StatBox icon={UserRound} label="Gender split" value={`${male} M • ${female} F`} tone="bg-success-bg text-success" delayMs={270}>
                    <div className="relative mt-3 flex h-2 overflow-hidden rounded-full bg-lavender-light">
                        <div className="bg-info transition-all duration-700" style={{ width: `${(male / gTotal) * 100}%` }} />
                        <div className="bg-primary transition-all duration-700" style={{ width: `${(female / gTotal) * 100}%` }} />
                        <div className="bg-warning transition-all duration-700" style={{ width: `${(other / gTotal) * 100}%` }} />
                    </div>
                </StatBox>
            </div>

            {/* ---------- Toolbar ---------- */}
            <div className="animate-fade-up mb-4 flex flex-wrap items-center gap-3" style={delay(330)}>
                <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 shadow-card transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15 sm:max-w-sm">
                    <Search size={16} className="shrink-0 text-placeholder" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search by name, email or phone"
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
                        aria-label="Sort patients"
                        className="cursor-pointer bg-transparent py-2.5 pr-1 text-sm font-medium text-ink-secondary outline-none"
                    >
                        {SORTS.map((s) => (
                            <option key={s.value} value={s.value}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="ml-auto inline-flex rounded-xl bg-section p-1">
                    {[
                        { v: "split", icon: PanelRight, label: "List with preview" },
                        { v: "grid", icon: LayoutGrid, label: "Card view" },
                    ].map(({ v, icon: Icon, label }) => (
                        <button
                            key={v}
                            onClick={() => setView(v)}
                            aria-label={label}
                            aria-pressed={view === v}
                            title={label}
                            className={`rounded-lg p-2 transition ${focusRing} ${view === v ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:text-ink"
                                }`}
                        >
                            <Icon size={16} />
                        </button>
                    ))}
                </div>
            </div>

            {bloodGroups.length > 0 && (
                <div className="animate-fade-up mb-5 flex flex-wrap items-center gap-2" style={delay(380)}>
                    <span className="mr-1 text-xs font-medium uppercase tracking-wide text-ink-muted">Blood group</span>
                    {["all", ...bloodGroups].map((b) => (
                        <button
                            key={b}
                            onClick={() => setBlood(b)}
                            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${blood === b
                                ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                }`}
                        >
                            {b === "all" ? "All" : b}
                        </button>
                    ))}
                    <span className="ml-auto text-xs text-ink-muted">
                        <span className="font-semibold tabular-nums text-lavender-deep">{filtered.length}</span> shown
                    </span>
                </div>
            )}

            {/* ---------- Content ---------- */}
            {filtered.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <Users size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No patients found</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        {hasFilters
                            ? "Nothing matches your search or filters."
                            : "Patients who book an appointment with you will appear here."}
                    </p>
                    {hasFilters && (
                        <button
                            onClick={resetFilters}
                            className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                        >
                            Clear filters
                        </button>
                    )}
                </div>
            ) : view === "split" ? (
                <div className="grid items-start gap-6 lg:grid-cols-5">
                    {/* list */}
                    <div className={`${card} overflow-hidden lg:col-span-3`}>
                        <ul
                            key={`${term}-${blood}-${sort}`}
                            role="listbox"
                            tabIndex={0}
                            aria-label="Patients"
                            onKeyDown={onListKey}
                            className={`max-h-[640px] divide-y divide-line-light overflow-y-auto outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary/20`}
                        >
                            {filtered.map((p, i) => {
                                const active = selected?._id === p._id;
                                const pinned = pins.has(p._id);
                                return (
                                    <li
                                        key={p._id}
                                        id={`pt-${p._id}`}
                                        role="option"
                                        aria-selected={active}
                                        onClick={() => pickRow(p)}
                                        onDoubleClick={() => go(p._id)}
                                        style={delay(Math.min(i, 10) * 40)}
                                        className={`animate-fade-up group relative flex cursor-pointer items-center gap-3 px-4 py-3.5 transition ${active ? "bg-lavender-soft" : "hover:bg-lavender-soft/60"
                                            }`}
                                    >
                                        <span
                                            className={`absolute bottom-0 left-0 top-0 w-1 rounded-r-full bg-primary transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"
                                                }`}
                                        />
                                        <Avatar name={p.user?.name} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold text-ink">
                                                <Highlight text={p.user?.name} term={term} />
                                            </p>
                                            <p className="truncate text-xs text-ink-secondary">
                                                <Highlight text={p.user?.email} term={term} />
                                            </p>
                                        </div>
                                        <span className="hidden text-xs capitalize text-ink-secondary sm:block">
                                            {p.age ?? "—"}
                                            {p.gender ? ` • ${p.gender}` : ""}
                                        </span>
                                        <span className="hidden sm:block">
                                            <BloodBadge group={p.bloodGroup} />
                                        </span>
                                        <PinButton
                                            pinned={pinned}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                togglePin(p._id);
                                            }}
                                        />
                                        <ChevronRight
                                            size={16}
                                            className={`shrink-0 transition ${active ? "translate-x-0.5 text-lavender-deep" : "text-placeholder"
                                                }`}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                        <p className="hidden border-t border-line-light bg-section px-4 py-2 text-[11px] text-ink-muted lg:block">
                            Use ↑ ↓ to browse, Enter to open, double-click to open a profile, ★ to pin
                        </p>
                    </div>

                    {/* preview (desktop only) */}
                    <div className="hidden lg:col-span-2 lg:block lg:sticky lg:top-6">
                        {selected && (
                            <PreviewPanel
                                p={selected}
                                pinned={pins.has(selected._id)}
                                onPin={() => togglePin(selected._id)}
                                onOpen={() => go(selected._id)}
                            />
                        )}
                    </div>
                </div>
            ) : (
                <div key={`${term}-${blood}-${sort}`} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((p, i) => (
                        <div
                            key={p._id}
                            role="link"
                            tabIndex={0}
                            onClick={() => go(p._id)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    go(p._id);
                                }
                            }}
                            style={delay(Math.min(i, 9) * 60)}
                            className={`animate-fade-up group relative cursor-pointer overflow-hidden rounded-2xl border border-line-light bg-card p-5 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-hover ${focusRing}`}
                        >
                            <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />

                            <div className="relative flex items-start justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                    <Avatar name={p.user?.name} size="h-12 w-12 text-base" />
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-ink">
                                            <Highlight text={p.user?.name} term={term} />
                                        </p>
                                        <p className="text-xs capitalize text-ink-secondary">
                                            {p.age ?? "—"} yrs {p.gender ? `• ${p.gender}` : ""}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    <BloodBadge group={p.bloodGroup} />
                                    <PinButton
                                        pinned={pins.has(p._id)}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            togglePin(p._id);
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="relative mt-4 space-y-1.5 text-xs text-ink-secondary">
                                <p className="flex items-center gap-2 truncate">
                                    <Mail size={13} className="shrink-0 text-placeholder" />
                                    <Highlight text={p.user?.email} term={term} />
                                </p>
                                <p className="flex items-center gap-2 truncate">
                                    <Phone size={13} className="shrink-0 text-placeholder" />
                                    {p.user?.phone ? <Highlight text={p.user.phone} term={term} /> : "No phone"}
                                </p>
                            </div>

                            <div className="relative mt-4 flex items-center justify-end gap-1 text-xs font-semibold text-lavender-deep">
                                View profile
                                <ChevronRight size={14} className="transition group-hover:translate-x-1" />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}