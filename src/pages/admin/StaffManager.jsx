import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
    AlertCircle,
    AlertTriangle,
    ArrowUpDown,
    CalendarDays,
    Check,
    Copy,
    Eye,
    EyeOff,
    KeyRound,
    LayoutGrid,
    List,
    Loader2,
    Lock,
    Mail,
    Pencil,
    Phone,
    Plus,
    RefreshCw,
    Search,
    Stethoscope,
    Trash2,
    UserRound,
    Users,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate } from "../../utils/format";
import Modal from "../../components/Modal";
import ResetPasswordModal from "./ResetPasswordModal";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const empty = { name: "", email: "", password: "", phone: "", specialization: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SORTS = [
    { value: "name-asc", label: "Name (A–Z)" },
    { value: "name-desc", label: "Name (Z–A)" },
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
];

const SPECIALTY_SUGGESTIONS = [
    "General Physician",
    "Cardiologist",
    "Dermatologist",
    "Pediatrician",
    "Gynecologist",
    "Orthopedic Surgeon",
    "Neurologist",
    "ENT Specialist",
    "Psychiatrist",
    "Dentist",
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

// readable random password (no look-alike characters)
function generatePassword(length = 10) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = new Uint32Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join("");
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

function IconAction({ label, onClick, tone = "default", children }) {
    const tones = {
        default: "border-input-line text-ink-secondary hover:bg-lavender-soft hover:text-lavender-deep",
        danger: "border-danger/25 text-danger hover:bg-danger-bg",
    };
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className={`grid h-9 w-9 place-items-center rounded-lg border bg-card transition active:scale-90 ${tones[tone]} ${focusRing}`}
        >
            {children}
        </button>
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

function FormInput({ label, icon: Icon, error, optional, right, ...props }) {
    return (
        <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                {label}
                {optional && <span className="text-xs font-normal text-ink-muted">Optional</span>}
            </span>
            <span
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 transition focus-within:ring-4 ${error
                        ? "border-danger/60 bg-danger-bg/40 focus-within:border-danger focus-within:ring-danger/15"
                        : props.disabled
                            ? "border-line bg-section"
                            : "border-input-line bg-card hover:border-lavender-medium focus-within:border-focus focus-within:ring-primary/15"
                    }`}
            >
                {Icon && <Icon size={16} className="shrink-0 text-placeholder" />}
                <input
                    {...props}
                    className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder disabled:cursor-not-allowed disabled:text-ink-muted"
                />
                {right}
            </span>
            {error && (
                <span className="mt-1 flex items-center gap-1 text-xs text-danger">
                    <AlertCircle size={12} /> {error}
                </span>
            )}
        </label>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl space-y-5">
            <div className="h-12 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 animate-pulse rounded-2xl bg-lavender-light/50" />
                ))}
            </div>
            <div className="h-12 animate-pulse rounded-xl bg-lavender-light/40" />
            <div className={`${card} overflow-hidden`}>
                {[0, 1, 2, 3].map((i) => (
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
export default function StaffManager({ role, title, subtitle, noun, addLabel, icon: Icon }) {
    const isDoctor = role === "doctor";
    const nounLower = noun.toLowerCase();
    const VIEW_KEY = `ms_staff_view_${role}`;

    const [items, setItems] = useState(null);
    const [q, setQ] = useState("");
    const [sort, setSort] = useState("name-asc");
    const [specialty, setSpecialty] = useState("all");
    const [view, setView] = useState(() => {
        try {
            return localStorage.getItem(`ms_staff_view_${role}`) === "grid" ? "grid" : "list";
        } catch {
            return "list";
        }
    });
    const [refreshing, setRefreshing] = useState(false);

    const [modal, setModal] = useState(null); // { mode: "create" | "edit", staff? }
    const [form, setForm] = useState(empty);
    const [touched, setTouched] = useState({});
    const [attempted, setAttempted] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [copied, setCopied] = useState(false);
    const [saving, setSaving] = useState(false);
    const [target, setTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [resetting, setResetting] = useState(null);

    const load = useCallback(
        () =>
            api
                .get(ENDPOINTS.admin.staff, { params: { role } })
                .then(({ data }) => setItems(data))
                .catch((e) => {
                    toast.error(errMsg(e));
                    setItems((prev) => prev || []);
                }),
        [role]
    );

    useEffect(() => {
        setItems(null);
        setSpecialty("all");
        load();
    }, [load]);

    const refresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    const changeView = (v) => {
        setView(v);
        try {
            localStorage.setItem(VIEW_KEY, v);
        } catch {
            /* storage unavailable, ignore */
        }
    };

    const term = q.trim();

    const specialties = useMemo(
        () => [...new Set((items || []).map((x) => x.specialization).filter(Boolean))].sort(),
        [items]
    );

    const stats = useMemo(() => {
        const list = items || [];
        const now = new Date();
        return {
            total: list.length,
            thisMonth: list.filter((x) => {
                const d = new Date(x.createdAt);
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            }).length,
            withPhone: list.filter((x) => x.phone).length,
            specialties: specialties.length,
        };
    }, [items, specialties]);

    const filtered = useMemo(() => {
        if (!items) return [];
        const s = term.toLowerCase();
        const list = items.filter((x) => {
            if (isDoctor && specialty !== "all" && x.specialization !== specialty) return false;
            if (!s) return true;
            return [x.name, x.email, x.phone, x.specialization].some((v) => v?.toLowerCase().includes(s));
        });
        const time = (x) => new Date(x.createdAt || 0).getTime();
        const byName = (a, b) => (a.name || "").localeCompare(b.name || "");
        return [...list].sort((a, b) => {
            switch (sort) {
                case "name-desc":
                    return -byName(a, b);
                case "newest":
                    return time(b) - time(a);
                case "oldest":
                    return time(a) - time(b);
                default:
                    return byName(a, b);
            }
        });
    }, [items, term, sort, specialty, isDoctor]);

    /* ---------- form ---------- */
    const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    const blur = (name) => () => setTouched((t) => ({ ...t, [name]: true }));

    const creating = modal?.mode === "create";
    const errors = {
        name: !form.name.trim() ? "Full name is required" : null,
        email: creating
            ? !form.email.trim()
                ? "Email is required"
                : !EMAIL_RE.test(form.email)
                    ? "Enter a valid email address"
                    : null
            : null,
        password: creating ? (!form.password ? "A temporary password is required" : form.password.length < 6 ? "Use at least 6 characters" : null) : null,
    };
    const showErr = (name) => (touched[name] || attempted) && errors[name];
    const formValid = !errors.name && !errors.email && !errors.password;

    const resetFormState = () => {
        setTouched({});
        setAttempted(false);
        setShowPw(false);
        setCopied(false);
    };

    const openCreate = () => {
        setForm(empty);
        resetFormState();
        setModal({ mode: "create" });
    };
    const openEdit = (s) => {
        setForm({ ...empty, name: s.name || "", email: s.email || "", phone: s.phone || "", specialization: s.specialization || "" });
        resetFormState();
        setModal({ mode: "edit", staff: s });
    };

    const generate = () => {
        setForm((f) => ({ ...f, password: generatePassword() }));
        setShowPw(true);
        setTouched((t) => ({ ...t, password: true }));
    };

    const copyPassword = async () => {
        try {
            await navigator.clipboard.writeText(form.password);
            setCopied(true);
            toast.success("Password copied");
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy");
        }
    };

    const save = async (e) => {
        e.preventDefault();
        setAttempted(true);
        if (!formValid) return toast.error("Please fix the highlighted fields");

        setSaving(true);
        try {
            if (modal.mode === "create") {
                await api.post(ENDPOINTS.admin.staff, {
                    name: form.name.trim(),
                    email: form.email.trim(),
                    password: form.password,
                    phone: form.phone.trim() || undefined,
                    role,
                    specialization: isDoctor ? form.specialization.trim() || undefined : undefined,
                });
                toast.success(`${noun} created successfully`);
            } else {
                await api.put(ENDPOINTS.admin.staffOne(modal.staff._id), {
                    name: form.name.trim(),
                    phone: form.phone.trim(),
                    specialization: isDoctor ? form.specialization.trim() : undefined,
                });
                toast.success("Updated successfully");
            }
            setModal(null);
            await load();
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        setDeleting(true);
        try {
            await api.delete(ENDPOINTS.admin.staffOne(target._id));
            toast.success(`${noun} removed`);
            setTarget(null);
            await load();
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setDeleting(false);
        }
    };

    if (!items) return <Skeleton />;

    const hasFilters = Boolean(term) || specialty !== "all";
    const actions = (s) => (
        <div className="flex items-center justify-end gap-2">
            <IconAction label="Reset password" onClick={() => setResetting(s)}>
                <KeyRound size={15} />
            </IconAction>
            <IconAction label="Edit" onClick={() => openEdit(s)}>
                <Pencil size={15} />
            </IconAction>
            <IconAction label="Delete" tone="danger" onClick={() => setTarget(s)}>
                <Trash2 size={15} />
            </IconAction>
        </div>
    );

    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                        <Icon size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-ink">{title}</h1>
                        <p className="mt-0.5 text-sm text-ink-secondary">
                            {items.length} {subtitle}
                        </p>
                    </div>
                </div>

                <button
                    onClick={openCreate}
                    className={`group inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active ${focusRing}`}
                >
                    <Plus size={16} className="transition group-hover:rotate-90" /> {addLabel}
                </button>
            </div>

            {/* ---------- Stats ---------- */}
            {items.length > 0 && (
                <div className={`mb-6 grid gap-5 sm:grid-cols-2 ${isDoctor ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                    <StatBox icon={Users} label={`Total ${nounLower}s`} value={stats.total} tone="bg-lavender-light text-lavender-deep" delayMs={60} />
                    <StatBox icon={CalendarDays} label="Joined this month" value={stats.thisMonth} tone="bg-info-bg text-info" delayMs={130} />
                    <StatBox icon={Phone} label="With a phone number" value={stats.withPhone} tone="bg-success-bg text-success" delayMs={200} />
                    {isDoctor && (
                        <StatBox icon={Stethoscope} label="Specializations" value={stats.specialties} tone="bg-warning-bg text-warning" delayMs={270} />
                    )}
                </div>
            )}

            {/* ---------- Toolbar ---------- */}
            <div className="animate-fade-up mb-4 flex flex-wrap items-center gap-3" style={delay(300)}>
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
                        aria-label="Sort"
                        className="cursor-pointer bg-transparent py-2.5 pr-1 text-sm font-medium text-ink-secondary outline-none"
                    >
                        {SORTS.map((s) => (
                            <option key={s.value} value={s.value}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="ml-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={refresh}
                        disabled={refreshing}
                        aria-label="Refresh"
                        title="Refresh"
                        className={`grid h-10 w-10 place-items-center rounded-xl border border-input-line bg-card text-ink-secondary shadow-card transition hover:bg-lavender-soft hover:text-lavender-deep disabled:opacity-60 ${focusRing}`}
                    >
                        <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
                    </button>
                    <div className="inline-flex rounded-xl bg-section p-1">
                        {[
                            { v: "list", icon: List, label: "List view" },
                            { v: "grid", icon: LayoutGrid, label: "Card view" },
                        ].map(({ v, icon: ViewIcon, label }) => (
                            <button
                                key={v}
                                onClick={() => changeView(v)}
                                aria-label={label}
                                aria-pressed={view === v}
                                title={label}
                                className={`rounded-lg p-2 transition ${focusRing} ${view === v ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:text-ink"
                                    }`}
                            >
                                <ViewIcon size={16} />
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {isDoctor && specialties.length > 0 && (
                <div className="animate-fade-up mb-5 flex flex-wrap items-center gap-2" style={delay(340)}>
                    <span className="mr-1 text-xs font-medium uppercase tracking-wide text-ink-muted">Specialization</span>
                    {["all", ...specialties].map((sp) => (
                        <button
                            key={sp}
                            onClick={() => setSpecialty(sp)}
                            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${specialty === sp
                                    ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                    : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                }`}
                        >
                            {sp === "all" ? "All" : sp}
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
                        <Icon size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No {nounLower} found</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">
                        {hasFilters ? "Nothing matches your search or filters." : `Use the button above to add a new ${nounLower}.`}
                    </p>
                    {hasFilters ? (
                        <button
                            onClick={() => {
                                setQ("");
                                setSpecialty("all");
                            }}
                            className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                        >
                            Clear filters
                        </button>
                    ) : (
                        <button
                            onClick={openCreate}
                            className={`rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover ${focusRing}`}
                        >
                            {addLabel}
                        </button>
                    )}
                </div>
            ) : view === "list" ? (
                <div className={`${card} overflow-hidden`}>
                    <div className="hidden items-center gap-4 bg-section px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted sm:flex">
                        <span className="flex-1">{noun}</span>
                        <span className="w-36">Phone</span>
                        {isDoctor && <span className="hidden w-44 md:block">Specialization</span>}
                        <span className="hidden w-28 lg:block">Joined</span>
                        <span className="w-[8.5rem] text-right">Actions</span>
                    </div>

                    <ul key={`${term}-${sort}-${specialty}`} className="divide-y divide-line-light">
                        {filtered.map((s, i) => (
                            <li
                                key={s._id}
                                style={delay(Math.min(i, 10) * 45)}
                                className="animate-fade-up group relative flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5 transition hover:bg-lavender-soft/60"
                            >
                                <span className="absolute bottom-3 left-0 top-3 w-1 origin-center scale-y-50 rounded-r-full bg-primary opacity-0 transition duration-200 group-hover:scale-y-100 group-hover:opacity-100" />

                                <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                                    <Avatar name={s.name} />
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-ink">
                                            <Highlight text={s.name} term={term} />
                                        </p>
                                        <p className="truncate text-xs text-ink-secondary">
                                            <Highlight text={s.email} term={term} />
                                        </p>
                                    </div>
                                </div>

                                <span className="w-36 truncate text-sm">
                                    {s.phone ? (
                                        <a
                                            href={`tel:${s.phone}`}
                                            className="inline-flex items-center gap-1.5 text-ink-secondary transition hover:text-lavender-deep hover:underline"
                                        >
                                            <Phone size={13} className="shrink-0" />
                                            <Highlight text={s.phone} term={term} />
                                        </a>
                                    ) : (
                                        <span className="text-ink-muted">—</span>
                                    )}
                                </span>

                                {isDoctor && (
                                    <span className="hidden w-44 md:block">
                                        {s.specialization ? (
                                            <span className="inline-block max-w-full truncate rounded-full bg-lavender-light px-2.5 py-1 text-xs font-semibold text-lavender-deep">
                                                <Highlight text={s.specialization} term={term} />
                                            </span>
                                        ) : (
                                            <span className="text-ink-muted">—</span>
                                        )}
                                    </span>
                                )}

                                <span className="hidden w-28 text-sm text-ink-secondary lg:block">{formatDate(s.createdAt)}</span>

                                <div className="w-[8.5rem]">{actions(s)}</div>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <div key={`${term}-${sort}-${specialty}`} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((s, i) => (
                        <div
                            key={s._id}
                            style={delay(Math.min(i, 9) * 60)}
                            className={`${card} animate-fade-up group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1 hover:shadow-hover`}
                        >
                            <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-lavender-soft transition-transform duration-500 group-hover:scale-150" />

                            <div className="relative flex items-center gap-3">
                                <Avatar name={s.name} size="h-12 w-12 text-base" />
                                <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">
                                        <Highlight text={s.name} term={term} />
                                    </p>
                                    {isDoctor && (
                                        <p className="truncate text-xs text-lavender-deep">{s.specialization || "No specialization"}</p>
                                    )}
                                </div>
                            </div>

                            <div className="relative mt-4 space-y-1.5 text-xs text-ink-secondary">
                                <p className="flex items-center gap-2 truncate">
                                    <Mail size={13} className="shrink-0 text-placeholder" />
                                    <Highlight text={s.email} term={term} />
                                </p>
                                <p className="flex items-center gap-2 truncate">
                                    <Phone size={13} className="shrink-0 text-placeholder" />
                                    {s.phone ? (
                                        <a href={`tel:${s.phone}`} className="transition hover:text-lavender-deep hover:underline">
                                            <Highlight text={s.phone} term={term} />
                                        </a>
                                    ) : (
                                        "No phone"
                                    )}
                                </p>
                                <p className="flex items-center gap-2 truncate">
                                    <CalendarDays size={13} className="shrink-0 text-placeholder" />
                                    Joined {formatDate(s.createdAt)}
                                </p>
                            </div>

                            <div className="relative mt-4 border-t border-line-light pt-3">{actions(s)}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* ---------- Create / edit modal ---------- */}
            {modal && (
                <Modal title={modal.mode === "create" ? addLabel : `Edit ${nounLower}`} onClose={() => !saving && setModal(null)}>
                    <form onSubmit={save} noValidate className="animate-fade-up space-y-4">
                        <FormInput
                            label="Full name"
                            icon={UserRound}
                            name="name"
                            autoComplete="off"
                            placeholder="e.g. Ayesha Malik"
                            value={form.name}
                            onChange={onChange}
                            onBlur={blur("name")}
                            error={showErr("name")}
                        />

                        <FormInput
                            label="Email"
                            icon={Mail}
                            type="email"
                            name="email"
                            autoComplete="off"
                            placeholder="name@example.com"
                            value={form.email}
                            onChange={onChange}
                            onBlur={blur("email")}
                            error={showErr("email")}
                            disabled={modal.mode === "edit"}
                        />

                        {creating && (
                            <div>
                                <FormInput
                                    label="Temporary password"
                                    icon={Lock}
                                    type={showPw ? "text" : "password"}
                                    name="password"
                                    autoComplete="new-password"
                                    placeholder="Min 6 characters"
                                    value={form.password}
                                    onChange={onChange}
                                    onBlur={blur("password")}
                                    error={showErr("password")}
                                    right={
                                        <span className="flex items-center">
                                            {form.password && (
                                                <button
                                                    type="button"
                                                    onClick={copyPassword}
                                                    aria-label="Copy password"
                                                    className={`rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
                                                >
                                                    {copied ? <Check size={15} className="text-success" /> : <Copy size={15} />}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setShowPw((v) => !v)}
                                                aria-label={showPw ? "Hide password" : "Show password"}
                                                className={`rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
                                            >
                                                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                                            </button>
                                        </span>
                                    }
                                />
                                <button
                                    type="button"
                                    onClick={generate}
                                    className={`mt-2 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-lavender-deep transition hover:underline ${focusRing}`}
                                >
                                    <RefreshCw size={12} /> Generate a password
                                </button>
                            </div>
                        )}

                        <FormInput
                            label="Phone"
                            optional
                            icon={Phone}
                            type="tel"
                            name="phone"
                            placeholder="03xx xxxxxxx"
                            value={form.phone}
                            onChange={onChange}
                        />

                        {isDoctor && (
                            <div>
                                <FormInput
                                    label="Specialization"
                                    optional
                                    icon={Stethoscope}
                                    name="specialization"
                                    list="specialty-suggestions"
                                    placeholder="e.g. General Physician"
                                    value={form.specialization}
                                    onChange={onChange}
                                />
                                <datalist id="specialty-suggestions">
                                    {SPECIALTY_SUGGESTIONS.map((sp) => (
                                        <option key={sp} value={sp} />
                                    ))}
                                </datalist>
                            </div>
                        )}

                        {modal.mode === "edit" && (
                            <p className="rounded-lg bg-section px-3.5 py-2.5 text-xs text-ink-secondary">
                                Email and password cannot be changed here. Use the key icon in the list to reset a password.
                            </p>
                        )}

                        <div className="flex justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setModal(null)}
                                disabled={saving}
                                className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                            >
                                Cancel
                            </button>
                            <button
                                disabled={saving}
                                className={`inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
                            >
                                {saving && <Loader2 size={16} className="animate-spin" />}
                                {saving ? "Saving..." : "Save"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* ---------- Delete modal ---------- */}
            {target && (
                <Modal title={`Remove this ${nounLower}?`} onClose={() => !deleting && setTarget(null)}>
                    <div className="flex gap-4">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
                            <AlertTriangle size={20} />
                        </div>
                        <p className="text-sm leading-relaxed text-ink-secondary">
                            <span className="font-semibold text-ink">{target.name}</span>'s account will be deleted permanently.
                            {isDoctor && " The name may appear blank on this doctor's past appointments."}
                        </p>
                    </div>
                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            onClick={() => setTarget(null)}
                            disabled={deleting}
                            className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                        >
                            Go back
                        </button>
                        <button
                            autoFocus
                            onClick={remove}
                            disabled={deleting}
                            className={`inline-flex items-center gap-2 rounded-xl bg-danger px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
                        >
                            {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                            {deleting ? "Removing..." : "Yes, remove"}
                        </button>
                    </div>
                </Modal>
            )}

            {resetting && <ResetPasswordModal staff={resetting} onClose={() => setResetting(null)} />}
        </div>
    );
}