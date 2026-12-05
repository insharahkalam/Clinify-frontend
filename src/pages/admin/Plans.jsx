import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
    Activity,
    AlertTriangle,
    CalendarDays,
    Check,
    Crown,
    FileText,
    Loader2,
    Lock,
    RefreshCw,
    ShieldCheck,
    Sparkles,
    Stethoscope,
    UserPlus,
    Users,
    Zap,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate, planLimit, planUsed } from "../../utils/format";
import Modal from "../../components/Modal";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";

const FEATURE_LABELS = {
    ai: "AI symptom checker and prescription explanation",
    riskFlags: "Patient risk flags",
    advancedAnalytics: "Advanced analytics and predictions",
};
const USAGE_LABELS = {
    symptom_check: "Symptom checker",
    prescription_explain: "Prescription explain",
    risk_flags: "Risk flags",
    pdf_download: "PDF download",
};
const MONTH_OPTIONS = [1, 3, 6, 12];

const humanize = (k) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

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
function StatBox({ icon: Icon, label, value, tone, hint, delayMs }) {
    const num = typeof value === "number" ? value : Number(value) || 0;
    const shown = useCountUp(num);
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
            {hint && <p className="relative mt-2 truncate text-xs text-ink-muted">{hint}</p>}
        </div>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-5xl space-y-6">
            <div className="h-10 w-64 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="h-52 animate-pulse rounded-3xl bg-lavender-light/60" />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="h-72 animate-pulse rounded-2xl bg-lavender-light/40 lg:col-span-2" />
                <div className="h-72 animate-pulse rounded-2xl bg-lavender-light/50" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function Plans() {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [months, setMonths] = useState(1);
    const [busy, setBusy] = useState(false);
    const [confirmFree, setConfirmFree] = useState(false);
    const [ai, setAi] = useState({ loading: false, data: null });

    const load = useCallback(async () => {
        try {
            const [f, u, s] = await Promise.all([
                api.get(ENDPOINTS.subscription.features),
                api.get(ENDPOINTS.subscription.usage),
                api.get(ENDPOINTS.subscription.base).catch(() => ({ data: null })),
            ]);
            setData({ features: f.data, usage: u.data, sub: s.data });
            setFailed(false);
        } catch (e) {
            toast.error(errMsg(e));
            setFailed(true);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const change = async (plan) => {
        setBusy(true);
        try {
            const { data: res } = await api.put(ENDPOINTS.subscription.base, { plan, months: plan === "pro" ? months : undefined });
            toast.success(res.message || "Plan updated");
            setConfirmFree(false);
            setAi({ loading: false, data: null });
            await load();
        } catch (e) {
            toast.error(errMsg(e));
        } finally {
            setBusy(false);
        }
    };

    const checkAi = async () => {
        setAi({ loading: true, data: null });
        try {
            const { data: res } = await api.get(ENDPOINTS.ai.status);
            setAi({ loading: false, data: res });
        } catch (e) {
            toast.error(errMsg(e));
            setAi({ loading: false, data: null });
        }
    };

    if (failed) {
        return (
            <div className="mx-auto max-w-lg">
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-bg text-danger">
                        <AlertTriangle size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">Could not load plan details</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">Check your connection and try again.</p>
                    <button
                        onClick={() => {
                            setFailed(false);
                            load();
                        }}
                        className={`inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover ${focusRing}`}
                    >
                        <RefreshCw size={15} /> Try again
                    </button>
                </div>
            </div>
        );
    }
    if (!data) return <Skeleton />;

    const { features, usage, sub } = data;
    const isPro = features.plan === "pro";
    const expiresAt = sub?.expiresAt;
    const expired = Boolean(sub?.expired);
    const month = usage.featureUsage?.thisMonth || {};
    const tm = usage.thisMonth || {};

    // patient limit
    const used = Number(planUsed(usage.patientLimit)) || 0;
    const rawLimit = planLimit(usage.patientLimit);
    const limitNum = Number(rawLimit);
    const unlimited = rawLimit == null || !Number.isFinite(limitNum) || limitNum <= 0;
    const pct = unlimited ? 0 : Math.min(100, Math.round((used / limitNum) * 100));
    const nearLimit = !unlimited && pct >= 90;

    // days until Pro runs out
    const daysLeft = expiresAt ? Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000) : null;
    const expiringSoon = isPro && daysLeft !== null && daysLeft <= 7 && daysLeft >= 0;

    const featureEntries = Object.entries(features.features || {});

    return (
        <div className="mx-auto max-w-5xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <Crown size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">Plan and Billing</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">Your clinic's plan, limits and usage</p>
                </div>
            </div>

            {expired && (
                <div className="animate-fade-up mb-5 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-ink">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warning" />
                    Your Pro plan has expired. The Free plan is active right now.
                </div>
            )}

            {/* ---------- Current plan hero ---------- */}
            <section
                className="animate-fade-up relative mb-6 overflow-hidden rounded-3xl bg-ai-gradient p-6 text-white shadow-card sm:p-8"
                style={delay(60)}
            >
                <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-52 w-52 rounded-full bg-white/20 blur-2xl" />
                <div className="animate-blob pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-lavender-light/30 blur-2xl" style={delay(2500)} />

                <div className="relative z-10 flex flex-wrap items-start justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="animate-float flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/50 backdrop-blur-sm">
                            {isPro ? <Crown size={30} /> : <ShieldCheck size={30} />}
                        </div>
                        <div>
                            <p className="text-sm font-medium text-white/85">Current plan</p>
                            <p className="text-3xl font-bold capitalize">{features.plan}</p>
                            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">
                                    <span className={`h-1.5 w-1.5 rounded-full ${expired ? "bg-warning" : "animate-pulse bg-white"}`} />
                                    {expired ? "Expired" : "Active"}
                                </span>
                                {isPro && expiresAt && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">
                                        <CalendarDays size={12} /> Until {formatDate(expiresAt)}
                                        {daysLeft !== null && daysLeft >= 0 && ` (${daysLeft} day${daysLeft === 1 ? "" : "s"} left)`}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* patient limit */}
                    <div className="w-full rounded-2xl bg-white/15 p-4 ring-1 ring-white/30 backdrop-blur-sm sm:w-72">
                        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-white/85">
                            <span className="inline-flex items-center gap-1.5">
                                <Users size={13} /> Patients
                            </span>
                            <span className="tabular-nums">
                                {used}
                                {unlimited ? " / Unlimited" : ` / ${limitNum}`}
                            </span>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25">
                            <div
                                className="h-full rounded-full bg-white transition-all duration-700 ease-out"
                                style={{ width: unlimited ? "100%" : `${pct}%`, opacity: unlimited ? 0.45 : 1 }}
                            />
                        </div>
                        <p className="mt-2 text-xs text-white/85">
                            {unlimited
                                ? "No limit on registered patients."
                                : nearLimit
                                ? "You are close to the patient limit. Upgrade to add more."
                                : `${limitNum - used} more patient${limitNum - used === 1 ? "" : "s"} can be added.`}
                        </p>
                    </div>
                </div>
            </section>

            <div className="grid items-start gap-6 lg:grid-cols-3">
                {/* ---------- Left ---------- */}
                <div className="space-y-6 lg:col-span-2">
                    {/* features */}
                    <div className={`${card} animate-fade-up p-6`} style={delay(120)}>
                        <h2 className="font-semibold text-ink">What is included</h2>
                        <p className="mt-0.5 text-xs text-ink-muted">Features available on your current plan</p>
                        <ul className="mt-4 grid gap-2.5 sm:grid-cols-1">
                            {featureEntries.map(([key, on], i) => (
                                <li
                                    key={key}
                                    style={delay(160 + i * 60)}
                                    className={`animate-fade-up flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                                        on ? "bg-section" : "bg-section/50"
                                    }`}
                                >
                                    <span
                                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                                            on ? "bg-success text-white" : "bg-lavender-light text-placeholder"
                                        }`}
                                    >
                                        {on ? <Check size={14} strokeWidth={3} /> : <Lock size={12} />}
                                    </span>
                                    <span className={`flex-1 ${on ? "font-medium text-ink" : "text-ink-muted"}`}>
                                        {FEATURE_LABELS[key] || humanize(key)}
                                    </span>
                                    {!on && (
                                        <span className="rounded-full bg-lavender-light px-2 py-0.5 text-[11px] font-semibold text-lavender-deep">Pro</span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* usage this month */}
                    <div>
                        <h2 className="mb-3 font-semibold text-ink">This month's activity</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <StatBox icon={UserPlus} label="New patients" value={tm.newPatients ?? 0} tone="bg-lavender-light text-lavender-deep" delayMs={180} />
                            <StatBox icon={CalendarDays} label="Appointments" value={tm.appointments ?? 0} tone="bg-info-bg text-info" delayMs={240} />
                            <StatBox icon={Stethoscope} label="Diagnoses" value={tm.diagnoses ?? 0} tone="bg-success-bg text-success" delayMs={300} />
                            <StatBox icon={FileText} label="Prescriptions" value={tm.prescriptions ?? 0} tone="bg-warning-bg text-warning" delayMs={360} />
                        </div>
                    </div>

                    <div>
                        <h2 className="mb-3 font-semibold text-ink">Feature usage</h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {Object.entries(USAGE_LABELS).map(([key, label], i) => {
                                const u = month[key] || { total: 0, ai: 0, fallback: 0 };
                                return (
                                    <StatBox
                                        key={key}
                                        icon={Activity}
                                        label={label}
                                        value={u.total}
                                        hint={u.ai > 0 || u.fallback > 0 ? `AI: ${u.ai} • Fallback: ${u.fallback}` : undefined}
                                        tone="bg-lavender-light text-lavender-deep"
                                        delayMs={400 + i * 60}
                                    />
                                );
                            })}
                        </div>
                    </div>

                    {/* AI status */}
                    {features.features?.ai && (
                        <div className={`${card} animate-fade-up p-6`} style={delay(600)}>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ai-gradient text-white shadow-sm">
                                        <Sparkles size={18} />
                                    </div>
                                    <div>
                                        <h2 className="font-semibold text-ink">AI status</h2>
                                        <p className="text-xs text-ink-muted">Checking sends one small request to Gemini.</p>
                                    </div>
                                </div>
                                <button
                                    onClick={checkAi}
                                    disabled={ai.loading}
                                    className={`inline-flex items-center gap-2 rounded-xl border border-input-line bg-card px-4 py-2 text-sm font-semibold text-lavender-deep transition hover:bg-lavender-soft active:scale-[0.97] disabled:opacity-60 ${focusRing}`}
                                >
                                    {ai.loading ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />}
                                    {ai.loading ? "Checking..." : "Check AI"}
                                </button>
                            </div>

                            {ai.data && (
                                <p
                                    className={`animate-fade-up mt-4 flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm ${
                                        ai.data.working ? "bg-success-bg text-success" : "bg-danger-bg text-danger"
                                    }`}
                                >
                                    {ai.data.working ? <Check size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
                                    {ai.data.working
                                        ? `AI is working (model: ${ai.data.model})`
                                        : `AI is not working: ${ai.data.error || "unknown reason"}`}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {/* ---------- Upgrade ---------- */}
                <div className={`${card} animate-fade-up overflow-hidden lg:sticky lg:top-6`} style={delay(180)}>
                    <div className="border-b border-line-light bg-section/70 p-5">
                        <h2 className="flex items-center gap-2 font-semibold text-ink">
                            <Crown size={16} className="text-primary" />
                            {isPro ? "Renew Pro" : "Upgrade to Pro"}
                        </h2>
                        <p className="mt-1 text-sm text-ink-secondary">Unlimited patients, AI, risk flags and advanced analytics.</p>
                    </div>

                    <div className="p-5">
                        <span className="mb-2 block text-sm font-medium text-ink/90">Duration</span>
                        <div role="radiogroup" aria-label="Duration" className="grid grid-cols-2 gap-2">
                            {MONTH_OPTIONS.map((m) => {
                                const on = months === m;
                                return (
                                    <button
                                        key={m}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        onClick={() => setMonths(m)}
                                        className={`relative rounded-xl border px-3 py-3 text-sm font-semibold transition active:scale-[0.97] ${focusRing} ${
                                            on
                                                ? "border-primary bg-lavender-light text-lavender-deep shadow-sm"
                                                : "border-input-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                        }`}
                                    >
                                        {m} month{m > 1 ? "s" : ""}
                                        {on && (
                                            <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-primary text-white">
                                                <Check size={10} strokeWidth={3} />
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={() => change("pro")}
                            disabled={busy}
                            className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${focusRing}`}
                        >
                            {busy ? <Loader2 size={16} className="animate-spin" /> : <Crown size={16} />}
                            {isPro ? "Extend duration" : "Activate Pro"}
                        </button>

                        {expiringSoon && (
                            <p className="mt-3 rounded-lg bg-warning-bg px-3 py-2 text-xs font-medium text-warning">
                                Your Pro plan ends in {daysLeft} day{daysLeft === 1 ? "" : "s"}.
                            </p>
                        )}

                        <p className="mt-3 text-xs text-ink-muted">Payment is simulated. No real money is charged.</p>

                        {isPro && (
                            <button
                                onClick={() => setConfirmFree(true)}
                                className={`mt-4 w-full rounded-xl border border-input-line bg-card py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft ${focusRing}`}
                            >
                                Go back to the Free plan
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* ---------- Downgrade confirm ---------- */}
            {confirmFree && (
                <Modal title="Switch to the Free plan?" onClose={() => !busy && setConfirmFree(false)}>
                    <div className="flex gap-4">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
                            <AlertTriangle size={20} />
                        </div>
                        <p className="text-sm leading-relaxed text-ink-secondary">
                            AI, risk flags and advanced analytics will stop working, and a patient limit will apply. Your existing patients will stay.
                        </p>
                    </div>
                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            onClick={() => setConfirmFree(false)}
                            disabled={busy}
                            className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                        >
                            Go back
                        </button>
                        <button
                            autoFocus
                            onClick={() => change("free")}
                            disabled={busy}
                            className={`inline-flex items-center gap-2 rounded-xl bg-danger px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
                        >
                            {busy && <Loader2 size={16} className="animate-spin" />}
                            Yes, switch to Free
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}