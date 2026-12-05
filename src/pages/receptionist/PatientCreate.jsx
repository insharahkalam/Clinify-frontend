import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
    AlertCircle,
    ArrowLeft,
    Check,
    Copy,
    Droplet,
    Eye,
    EyeOff,
    Loader2,
    Lock,
    Mail,
    MapPin,
    Phone,
    RefreshCw,
    UserPlus,
    UserRound,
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

const initial = {
    name: "",
    email: "",
    password: "",
    phone: "",
    age: "",
    gender: "",
    bloodGroup: "",
    address: "",
};

const GENDERS = [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

// readable random password (no look-alike characters)
function generatePassword(length = 10) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = new Uint32Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function strengthOf(pw) {
    if (!pw) return null;
    if (pw.length < 6) return { label: "Too short", bar: "bg-danger", text: "text-danger", level: 1 };
    const mixed = /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
    if (pw.length >= 10 && mixed) return { label: "Strong", bar: "bg-success", text: "text-success", level: 3 };
    return { label: "Okay", bar: "bg-warning", text: "text-warning", level: 2 };
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function Section({ n, title, subtitle, done, delayMs, children }) {
    return (
        <section className={`${card} animate-fade-up p-6`} style={delay(delayMs)}>
            <div className="mb-5 flex items-center gap-3">
                <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-300 ${done ? "bg-success text-white" : "bg-lavender-light text-lavender-deep"
                        }`}
                >
                    {done ? <Check size={16} strokeWidth={3} /> : n}
                </span>
                <div>
                    <h2 className="font-semibold text-ink">{title}</h2>
                    <p className="text-xs text-ink-muted">{subtitle}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function TextInput({ label, icon: Icon, error, optional, right, className = "", ...props }) {
    return (
        <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                {label}
                {optional && <span className="text-xs font-normal text-ink-muted">Optional</span>}
            </span>
            <span
                className={`flex items-center gap-2.5 rounded-xl border bg-card px-3.5 transition focus-within:ring-4 ${error
                        ? "border-danger/60 bg-danger-bg/40 focus-within:border-danger focus-within:ring-danger/15"
                        : "border-input-line hover:border-lavender-medium focus-within:border-focus focus-within:ring-primary/15"
                    }`}
            >
                {Icon && <Icon size={16} className="shrink-0 text-placeholder" />}
                <input
                    {...props}
                    className={`w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder ${className}`}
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

function IconButton({ label, onClick, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={label}
            title={label}
            className={`shrink-0 rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
        >
            {children}
        </button>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function PatientCreate() {
    const navigate = useNavigate();
    const [form, setForm] = useState(initial);
    const [loading, setLoading] = useState(false);
    const [touched, setTouched] = useState({});
    const [attempted, setAttempted] = useState(false);
    const [showPw, setShowPw] = useState(false);
    const [copied, setCopied] = useState(false);

    const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));
    const blur = (name) => () => setTouched((t) => ({ ...t, [name]: true }));

    const errors = useMemo(
        () => ({
            name: !form.name.trim() ? "Full name is required" : null,
            email: !form.email.trim() ? "Email is required" : !EMAIL_RE.test(form.email) ? "Enter a valid email address" : null,
            password: !form.password ? "A temporary password is required" : form.password.length < 6 ? "Use at least 6 characters" : null,
        }),
        [form.name, form.email, form.password]
    );
    const show = (name) => (touched[name] || attempted) && errors[name];

    const accountDone = !errors.name && !errors.email && !errors.password;
    const profileDone = Boolean(form.age || form.gender || form.bloodGroup || form.address || form.phone);
    const strength = strengthOf(form.password);

    const missing = Object.entries({ "full name": errors.name, email: errors.email, password: errors.password })
        .filter(([, e]) => e)
        .map(([k]) => k);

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

    const generate = () => {
        set({ password: generatePassword() });
        setShowPw(true);
        setTouched((t) => ({ ...t, password: true }));
    };

    const onSubmit = async (e) => {
        e.preventDefault();
        setAttempted(true);
        if (missing.length) return toast.error("Please fix the highlighted fields");

        setLoading(true);
        try {
            await api.post(ENDPOINTS.receptionist.patients, {
                ...form,
                age: form.age ? Number(form.age) : undefined,
            });
            toast.success("Patient registered successfully");
            navigate("/patients");
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setLoading(false);
        }
    };

    // Ctrl / Cmd + Enter submits from anywhere in the form
    const onFormKey = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
        }
    };

    const checklist = [
        { label: "Full name", ok: !errors.name },
        { label: "Valid email", ok: !errors.email },
        { label: "Temporary password", ok: !errors.password },
    ];
    const progress = Math.round((checklist.filter((c) => c.ok).length / checklist.length) * 100);

    return (
        <div className="mx-auto max-w-5xl pb-10">
            <div className="animate-fade-up">
                <Link
                    to="/patients"
                    className={`group mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-ink-secondary transition hover:text-lavender-deep ${focusRing}`}
                >
                    <ArrowLeft size={16} className="transition group-hover:-translate-x-1" /> Back to patients
                </Link>
            </div>

            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4" style={delay(40)}>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <UserPlus size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">Add new patient</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">Create the patient's account and medical profile</p>
                </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-3">
                {/* ---------- Form ---------- */}
                <form id="patient-form" onSubmit={onSubmit} onKeyDown={onFormKey} noValidate className="space-y-6 lg:col-span-2">
                    <Section n={1} title="Account details" subtitle="Used by the patient to sign in" done={accountDone} delayMs={80}>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <TextInput
                                label="Full name"
                                icon={UserRound}
                                name="name"
                                autoComplete="off"
                                placeholder="e.g. Ali Raza"
                                value={form.name}
                                onChange={onChange}
                                onBlur={blur("name")}
                                error={show("name")}
                            />
                            <TextInput
                                label="Phone"
                                optional
                                icon={Phone}
                                name="phone"
                                type="tel"
                                placeholder="03xx xxxxxxx"
                                value={form.phone}
                                onChange={onChange}
                            />
                            <TextInput
                                label="Email"
                                icon={Mail}
                                type="email"
                                name="email"
                                autoComplete="off"
                                placeholder="patient@example.com"
                                value={form.email}
                                onChange={onChange}
                                onBlur={blur("email")}
                                error={show("email")}
                            />

                            <div>
                                <TextInput
                                    label="Temporary password"
                                    icon={Lock}
                                    type={showPw ? "text" : "password"}
                                    name="password"
                                    autoComplete="new-password"
                                    placeholder="Min 6 characters"
                                    value={form.password}
                                    onChange={onChange}
                                    onBlur={blur("password")}
                                    error={show("password")}
                                    right={
                                        <span className="flex items-center">
                                            {form.password && (
                                                <IconButton label="Copy password" onClick={copyPassword}>
                                                    {copied ? <Check size={15} className="text-success" /> : <Copy size={15} />}
                                                </IconButton>
                                            )}
                                            <IconButton label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw((v) => !v)}>
                                                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                                            </IconButton>
                                        </span>
                                    }
                                />
                                <div className="mt-2 flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={generate}
                                        className={`inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-lavender-deep transition hover:underline ${focusRing}`}
                                    >
                                        <RefreshCw size={12} /> Generate a password
                                    </button>
                                    {strength && <span className={`text-xs font-semibold ${strength.text}`}>{strength.label}</span>}
                                </div>
                                {strength && (
                                    <div className="mt-1.5 flex gap-1.5">
                                        {[1, 2, 3].map((i) => (
                                            <div
                                                key={i}
                                                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= strength.level ? strength.bar : "bg-lavender-light"
                                                    }`}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </Section>

                    <Section n={2} title="Medical profile" subtitle="Helps doctors treat the patient better" done={profileDone} delayMs={140}>
                        <div className="space-y-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <TextInput
                                    label="Age"
                                    optional
                                    type="number"
                                    name="age"
                                    min="0"
                                    max="120"
                                    placeholder="e.g. 35"
                                    value={form.age}
                                    onChange={onChange}
                                />
                                <div>
                                    <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                                        Gender <span className="text-xs font-normal text-ink-muted">Optional</span>
                                    </span>
                                    <div className="grid grid-cols-3 gap-2">
                                        {GENDERS.map((g) => (
                                            <button
                                                key={g.value}
                                                type="button"
                                                aria-pressed={form.gender === g.value}
                                                onClick={() => set({ gender: form.gender === g.value ? "" : g.value })}
                                                className={`rounded-xl border px-2 py-2.5 text-sm font-medium transition active:scale-[0.97] ${focusRing} ${form.gender === g.value
                                                        ? "border-primary bg-primary text-on-primary shadow-md shadow-primary/25"
                                                        : "border-input-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                                    }`}
                                            >
                                                {g.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <span className="mb-2 flex items-center justify-between text-sm font-medium text-ink/90">
                                    Blood group <span className="text-xs font-normal text-ink-muted">Optional</span>
                                </span>
                                <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                                    {BLOOD.map((b) => {
                                        const on = form.bloodGroup === b;
                                        return (
                                            <button
                                                key={b}
                                                type="button"
                                                aria-pressed={on}
                                                onClick={() => set({ bloodGroup: on ? "" : b })}
                                                className={`rounded-xl border py-2 text-sm font-semibold transition active:scale-[0.95] ${focusRing} ${on
                                                        ? "border-danger/40 bg-danger-bg text-danger shadow-sm"
                                                        : "border-input-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                                    }`}
                                            >
                                                {b}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <TextInput
                                label="Address"
                                optional
                                icon={MapPin}
                                name="address"
                                placeholder="House, street, city"
                                value={form.address}
                                onChange={onChange}
                            />
                        </div>
                    </Section>
                </form>

                {/* ---------- Preview + submit ---------- */}
                <aside className="animate-fade-up lg:sticky lg:top-6" style={delay(200)}>
                    <div className={`${card} overflow-hidden`}>
                        <div className="relative overflow-hidden bg-ai-gradient p-5 text-white">
                            <div className="animate-blob pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/25 blur-xl" />
                            <div className="relative z-10 flex items-center gap-3">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-lg font-bold ring-1 ring-white/50 backdrop-blur-sm">
                                    {form.name.trim() ? initials(form.name) : <UserRound size={22} />}
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{form.name.trim() || "New patient"}</p>
                                    <p className="truncate text-xs text-white/85">{form.email.trim() || "email will appear here"}</p>
                                </div>
                            </div>

                            <div className="relative z-10 mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                                {form.age && <span className="rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">{form.age} yrs</span>}
                                {form.gender && <span className="rounded-full bg-white/20 px-3 py-1 capitalize ring-1 ring-white/30">{form.gender}</span>}
                                {form.bloodGroup && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">
                                        <Droplet size={11} /> {form.bloodGroup}
                                    </span>
                                )}
                                {!form.age && !form.gender && !form.bloodGroup && (
                                    <span className="text-white/75">Details appear as you type</span>
                                )}
                            </div>
                        </div>

                        <div className="p-5">
                            <div className="mb-1.5 flex items-center justify-between text-xs text-ink-secondary">
                                <span>Required fields</span>
                                <span className="font-semibold tabular-nums text-lavender-deep">{progress}%</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-lavender-light">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-500 ease-out"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>

                            <ul className="mt-4 space-y-2.5">
                                {checklist.map((c) => (
                                    <li key={c.label} className={`flex items-center gap-2.5 text-sm transition-colors ${c.ok ? "text-ink" : "text-ink-muted"}`}>
                                        <span
                                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${c.ok ? "bg-success text-white" : "bg-lavender-light text-transparent"
                                                }`}
                                        >
                                            <Check size={12} strokeWidth={3} />
                                        </span>
                                        {c.label}
                                    </li>
                                ))}
                            </ul>

                            <div className="mt-5 grid gap-2.5">
                                <button
                                    type="submit"
                                    form="patient-form"
                                    disabled={loading || missing.length > 0}
                                    className={`flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0 ${focusRing}`}
                                >
                                    {loading ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                                    {loading ? "Registering..." : "Register patient"}
                                </button>
                                <Link
                                    to="/patients"
                                    className={`flex items-center justify-center rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    Cancel
                                </Link>
                            </div>

                            <p className="mt-3 hidden text-center text-[11px] text-ink-muted lg:block">
                                Tip: press Ctrl / Cmd + Enter to register
                            </p>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}