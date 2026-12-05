import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
    ArrowUpDown,
    CalendarDays,
    Droplet,
    LayoutGrid,
    List,
    Lock,
    Mail,
    Phone,
    Search,
    UserRound,
    Users,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate } from "../../utils/format";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const PAGE_SIZE = 12;
const VIEW_KEY = "ms_admin_patients_view";

const SORTS = [
    { value: "name-asc", label: "Name (A–Z)" },
    { value: "name-desc", label: "Name (Z–A)" },
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
    { value: "age-asc", label: "Age (youngest)" },
    { value: "age-desc", label: "Age (oldest)" },
];

const GENDERS = [
    { value: "all", label: "All" },
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
];

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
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

const genderKey = (p) => {
    const g = (p.gender || "").toLowerCase();
    return g === "male" || g === "female" ? g : "other";
};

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

function StatBox({ icon: Icon, label, value, tone, hint, delayMs, children }) {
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

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <div className="h-12 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-5 lg:grid-cols-3">
                <div className="grid gap-5 sm:grid-cols-2 lg:col-span-2">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-28 animate-pulse rounded-2xl bg-lavender-light/50" />
                    ))}
                </div>
                <div className="h-60 animate-pulse rounded-2xl bg-lavender-light/40" />
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-lavender-light/40" />
            <div className={`${card} overflow-hidden`}>
                {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-4 border-b border-line-light px-5 py-4 last:border-0">
                        <div className="h-10 w-10 animate-pulse rounded-full bg-lavender-light/80" />
                        <div className="flex-1 space-y-2">
                            <div className="h-3.5 w-40 animate-pulse rounded bg-lavender-light/80" />
                            <div className="h-3 w-52 animate-pulse rounded bg-lavender-light/60" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function AdminPatients() {
    const [patients, setPatients] = useState(null);
    const [q, setQ] = useState("");
    const [gender, setGender] = useState("all");
    const [blood, setBlood] = useState("all");
    const [sort, setSort] = useState("name-asc");
    const [view, setView] = useState(() => {
        try {
            return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list";
        } catch {
            return "list";
        }
    });
    const [visible, setVisible] = useState(PAGE_SIZE);

    useEffect(() => {
        api
            .get(ENDPOINTS.admin.patients)
            .then(({ data }) => setPatients(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setPatients([]);
            });
    }, []);

    useEffect(() => setVisible(PAGE_SIZE), [q, gender, blood, sort]);

    const changeView = (v) => {
        setView(v);
        try {
            localStorage.setItem(VIEW_KEY, v);
        } catch {
            /* storage unavailable, ignore */
        }
    };

    const term = q.trim();

    const bloodGroups = useMemo(
        () => [...new Set((patients || []).map((p) => p.bloodGroup).filter(Boolean))].sort(),
        [patients]
    );

    const stats = useMemo(() => {
        const list = patients || [];
        const now = new Date();
        const ages = list.map((p) => p.age).filter((a) => typeof a === "number");
        const g = { male: 0, female: 0, other: 0 };
        list.forEach((p) => (g[genderKey(p)] += 1));

        // registrations per month for the last 6 months
        const months = Array.from({ length: 6 }, (_, i) => {
            const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
            return { y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString("en-US", { month: "short" }), count: 0 };
        });
        list.forEach((p) => {
            const d = new Date(p.createdAt);
            const slot = months.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
            if (slot) slot.count += 1;
        });

        return {
            total: list.length,
            thisMonth: months[5].count,
            avgAge: ages.length ? Math.round(ages.reduce((s, a) => s + a, 0) / ages.length) : "—",
            gender: g,
            months,
        };
    }, [patients]);

    const filtered = useMemo(() => {
        if (!patients) return [];
        const s = term.toLowerCase();

        const list = patients.filter((p) => {
            if (gender !== "all" && genderKey(p) !== gender) return false;
            if (blood !== "all" && p.bloodGroup !== blood) return false;
            if (!s) return true;
            return [p.user?.name, p.user?.email, p.user?.phone].some((v) => v?.toLowerCase().includes(s));
        });

        const time = (p) => new Date(p.createdAt || 0).getTime();
        const byName = (a, b) => (a.user?.name || "").localeCompare(b.user?.name || "");
        const byAge = (a, b, dir) => {
            if (a.age == null && b.age == null) return 0;
            if (a.age == null) return 1;
            if (b.age == null) return -1;
            return dir * (a.age - b.age);
        };

        return [...list].sort((a, b) => {
            switch (sort) {
                case "name-desc":
                    return -byName(a, b);
                case "newest":
                    return time(b) - time(a);
                case "oldest":
                    return time(a) - time(b);
                case "age-asc":
                    return byAge(a, b, 1);
                case "age-desc":
                    return byAge(a, b, -1);
                default:
                    return byName(a, b);
            }
        });
    }, [patients, term, gender, blood, sort]);

    if (!patients) return <Skeleton />;

    const shown = filtered.slice(0, visible);
    const hasFilters = Boolean(term) || gender !== "all" || blood !== "all";
    const resetFilters = () => {
        setQ("");
        setGender("all");
        setBlood("all");
    };

    const { male, female, other } = stats.gender;
    const gTotal = Math.max(stats.total, 1);
    const maxMonth = Math.max(...stats.months.map((m) => m.count), 1);

    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                        <Users size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-ink">Patients</h1>
                        <p className="mt-0.5 text-sm text-ink-secondary">
                            {patients.length} registered patient{patients.length === 1 ? "" : "s"}
                        </p>
                    </div>
                </div>

                <p className="inline-flex items-center gap-2 rounded-xl bg-lavender-light px-4 py-2 text-xs font-medium text-lavender-deep">
                    <Lock size={13} /> Medical records are hidden from admins for privacy
                </p>
            </div>

            {/* ---------- Stats + registrations ---------- */}
            {patients.length > 0 && (
                <div className="mb-6 grid gap-5 lg:grid-cols-3">
                    <div className="grid gap-5 sm:grid-cols-2 lg:col-span-2">
                        <StatBox icon={Users} label="Total patients" value={stats.total} tone="bg-lavender-light text-lavender-deep" delayMs={60} />
                        <StatBox icon={CalendarDays} label="Registered this month" value={stats.thisMonth} tone="bg-info-bg text-info" delayMs={130} />
                        <StatBox
                            icon={UserRound}
                            label="Average age"
                            value={stats.avgAge}
                            hint="Across patients with a known age"
                            tone="bg-warning-bg text-warning"
                            delayMs={200}
                        />
                        <StatBox icon={Users} label="Gender split" value={`${male} M • ${female} F`} tone="bg-success-bg text-success" delayMs={270}>
                            <div className="relative mt-3 flex h-2 overflow-hidden rounded-full bg-lavender-light">
                                <div className="bg-info transition-all duration-700" style={{ width: `${(male / gTotal) * 100}%` }} />
                                <div className="bg-primary transition-all duration-700" style={{ width: `${(female / gTotal) * 100}%` }} />
                                <div className="bg-warning transition-all duration-700" style={{ width: `${(other / gTotal) * 100}%` }} />
                            </div>
                        </StatBox>
                    </div>

                    <div className={`${card} animate-fade-up p-5 transition duration-300 hover:shadow-hover`} style={delay(200)}>
                        <h2 className="text-sm font-semibold text-ink">New registrations</h2>
                        <p className="text-xs text-ink-muted">Last 6 months</p>
                        <div className="mt-4 flex h-36 items-end gap-2.5">
                            {stats.months.map((m, i) => (
                                <div key={m.label + i} className="group flex flex-1 flex-col items-center gap-1.5">
                                    <span className="text-[11px] font-semibold tabular-nums text-lavender-deep opacity-0 transition group-hover:opacity-100">
                                        {m.count}
                                    </span>
                                    <div className="flex w-full flex-1 items-end">
                                        <div
                                            className={`w-full rounded-t-lg transition-all duration-700 ${i === stats.months.length - 1 ? "bg-primary" : "bg-lavender-medium group-hover:bg-primary/70"
                                                }`}
                                            style={{ height: `${Math.max((m.count / maxMonth) * 100, m.count ? 6 : 2)}%` }}
                                        />
                                    </div>
                                    <span className="text-[11px] font-medium text-ink-muted">{m.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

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

                <div className="inline-flex rounded-xl bg-section p-1">
                    {GENDERS.map((g) => (
                        <button
                            key={g.value}
                            onClick={() => setGender(g.value)}
                            aria-pressed={gender === g.value}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${focusRing} ${gender === g.value ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:text-ink"
                                }`}
                        >
                            {g.label}
                        </button>
                    ))}
                </div>

                <div className="ml-auto inline-flex rounded-xl bg-section p-1">
                    {[
                        { v: "list", icon: List, label: "List view" },
                        { v: "grid", icon: LayoutGrid, label: "Card view" },
                    ].map(({ v, icon: Icon, label }) => (
                        <button
                            key={v}
                            onClick={() => changeView(v)}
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
                        {hasFilters ? "Nothing matches your search or filters." : "Registered patients will appear here."}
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
            ) : (
                <>
                    {view === "list" ? (
                        <div className={`${card} overflow-hidden`}>
                            <div className="hidden items-center gap-4 bg-section px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted sm:flex">
                                <span className="flex-1">Patient</span>
                                <span className="w-36">Phone</span>
                                <span className="hidden w-32 md:block">Age / Gender</span>
                                <span className="hidden w-20 md:block">Blood</span>
                                <span className="hidden w-28 lg:block">Registered</span>
                            </div>

                            <ul key={`${term}-${gender}-${blood}-${sort}`} className="divide-y divide-line-light">
                                {shown.map((p, i) => (
                                    <li
                                        key={p._id}
                                        style={delay(Math.min(i, 10) * 45)}
                                        className="animate-fade-up group flex items-center gap-4 px-5 py-3.5 transition hover:bg-lavender-soft/60"
                                    >
                                        <div className="flex min-w-0 flex-1 items-center gap-3">
                                            <Avatar name={p.user?.name} />
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-ink">
                                                    <Highlight text={p.user?.name} term={term} />
                                                </p>
                                                <p className="truncate text-xs text-ink-secondary">
                                                    <Highlight text={p.user?.email} term={term} />
                                                </p>
                                            </div>
                                        </div>

                                        <span className="hidden w-36 truncate text-sm sm:block">
                                            {p.user?.phone ? (
                                                <a
                                                    href={`tel:${p.user.phone}`}
                                                    className="inline-flex items-center gap-1.5 text-ink-secondary transition hover:text-lavender-deep hover:underline"
                                                >
                                                    <Phone size={13} className="shrink-0" />
                                                    <Highlight text={p.user.phone} term={term} />
                                                </a>
                                            ) : (
                                                <span className="text-ink-muted">—</span>
                                            )}
                                        </span>
                                        <span className="hidden w-32 text-sm capitalize text-ink-secondary md:block">
                                            {p.age ?? "—"} {p.gender ? `• ${p.gender}` : ""}
                                        </span>
                                        <span className="hidden w-20 md:block">
                                            <BloodBadge group={p.bloodGroup} />
                                        </span>
                                        <span className="hidden w-28 text-sm text-ink-secondary lg:block">{formatDate(p.createdAt)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : (
                        <div key={`${term}-${gender}-${blood}-${sort}`} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            {shown.map((p, i) => (
                                <div
                                    key={p._id}
                                    style={delay(Math.min(i, 9) * 60)}
                                    className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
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
                                        <BloodBadge group={p.bloodGroup} />
                                    </div>

                                    <div className="relative mt-4 space-y-1.5 text-xs text-ink-secondary">
                                        <p className="flex items-center gap-2 truncate">
                                            <Mail size={13} className="shrink-0 text-placeholder" />
                                            <Highlight text={p.user?.email} term={term} />
                                        </p>
                                        <p className="flex items-center gap-2 truncate">
                                            <Phone size={13} className="shrink-0 text-placeholder" />
                                            {p.user?.phone ? (
                                                <a href={`tel:${p.user.phone}`} className="transition hover:text-lavender-deep hover:underline">
                                                    <Highlight text={p.user.phone} term={term} />
                                                </a>
                                            ) : (
                                                "No phone"
                                            )}
                                        </p>
                                        <p className="flex items-center gap-2 truncate">
                                            <CalendarDays size={13} className="shrink-0 text-placeholder" />
                                            Registered {formatDate(p.createdAt)}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {filtered.length > visible && (
                        <div className="mt-6 flex justify-center">
                            <button
                                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                                className={`rounded-xl border border-input-line bg-card px-6 py-2.5 text-sm font-semibold text-lavender-deep shadow-card transition hover:-translate-y-0.5 hover:bg-lavender-soft hover:shadow-hover active:translate-y-0 ${focusRing}`}
                            >
                                Show more ({filtered.length - visible} left)
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}