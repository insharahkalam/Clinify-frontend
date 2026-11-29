import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
    AlertTriangle,
    Check,
    Copy,
    FlaskConical,
    Info,
    Loader2,
    Lock,
    RotateCcw,
    Sparkles,
    Stethoscope,
    UserRound,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, isLocked } from "../../utils/format";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";
const inputBox =
    "w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-placeholder hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15";

const QUICK_SYMPTOMS = [
    "Fever",
    "Cough",
    "Headache",
    "Sore throat",
    "Fatigue",
    "Nausea",
    "Body aches",
    "Shortness of breath",
    "Chest pain",
    "Dizziness",
];

const GENDERS = [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
];

// level -> number of active segments, styling, label
const RISK = {
    low: { level: 1, label: "Low risk", badge: "bg-success-bg text-success", bar: "bg-success" },
    medium: { level: 2, label: "Moderate risk", badge: "bg-warning-bg text-warning", bar: "bg-warning" },
    high: { level: 3, label: "High risk", badge: "bg-danger-bg text-danger", bar: "bg-danger" },
};

const LIKELY = {
    high: { label: "High likelihood", width: "88%" },
    medium: { label: "Moderate likelihood", width: "55%" },
    low: { label: "Low likelihood", width: "25%" },
};

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function Label({ children, hint }) {
    return (
        <div className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
            <span>{children}</span>
            {hint && <span className="text-xs font-normal text-ink-muted">{hint}</span>}
        </div>
    );
}

function RiskMeter({ risk }) {
    return (
        <div className="flex items-center gap-1.5" aria-label={risk.label}>
            {[1, 2, 3].map((i) => (
                <div
                    key={i}
                    className={`h-2 flex-1 rounded-full transition-all duration-700 ${i <= risk.level ? risk.bar : "bg-lavender-light"}`}
                />
            ))}
        </div>
    );
}

function ResultSkeleton() {
    return (
        <div className={`${card} animate-fade-up p-6`}>
            <div className="flex flex-col items-center gap-3 py-4 text-center">
                <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <Sparkles size={24} />
                </div>
                <p className="font-semibold text-ink">Analyzing symptoms...</p>
                <p className="text-xs text-ink-muted">This usually takes a few seconds</p>
            </div>
            <div className="mt-4 space-y-3">
                {[100, 85, 92, 60].map((w, i) => (
                    <div
                        key={i}
                        className="h-4 animate-pulse rounded-lg bg-lavender-light/70"
                        style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }}
                    />
                ))}
            </div>
        </div>
    );
}

function EmptyResult() {
    const steps = ["Describe the symptoms", "Add age, gender and history for better context", "Get possible conditions and suggested tests"];
    return (
        <div className="animate-fade-up rounded-2xl border border-dashed border-lavender-medium bg-section p-6">
            <div className="flex flex-col items-center gap-3 text-center">
                <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                    <Stethoscope size={26} />
                </div>
                <h3 className="font-semibold text-ink">Results will appear here</h3>
            </div>
            <ol className="mt-5 space-y-3">
                {steps.map((s, i) => (
                    <li key={s} className="flex items-start gap-3 text-sm text-ink-secondary">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-xs font-bold text-lavender-deep ring-1 ring-line">
                            {i + 1}
                        </span>
                        {s}
                    </li>
                ))}
            </ol>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function SymptomChecker() {
    const [patients, setPatients] = useState([]);
    const [patientId, setPatientId] = useState("");
    const [locked, setLocked] = useState(false);
    const [form, setForm] = useState({ age: "", gender: "", symptoms: "", history: "" });
    const [loading, setLoading] = useState(false);
    const [res, setRes] = useState(null);
    const [copied, setCopied] = useState(false);
    const resultRef = useRef(null);

    useEffect(() => {
        api
            .get(ENDPOINTS.doctor.patients)
            .then(({ data }) => setPatients(data))
            .catch(() => { });
        api
            .get(ENDPOINTS.subscription.features)
            .then(({ data }) => setLocked(!data.features?.ai))
            .catch(() => { });
    }, []);

    // on small screens the result sits below the form, so bring it into view
    useEffect(() => {
        if (res && !window.matchMedia?.("(min-width: 1024px)").matches) {
            resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }, [res]);

    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    // Only age and gender are filled in. The patient's name is never sent to the AI.
    const fillFrom = (id) => {
        setPatientId(id);
        const p = patients.find((x) => x._id === id);
        if (p) set({ age: p.age ?? "", gender: (p.gender || "").toLowerCase() });
    };

    const hasSymptom = (label) => form.symptoms.toLowerCase().includes(label.toLowerCase());

    const toggleSymptom = (label) => {
        if (hasSymptom(label)) {
            const cleaned = form.symptoms
                .replace(new RegExp(`\\s*,?\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), "")
                .replace(/^\s*,\s*/, "")
                .trim();
            set({ symptoms: cleaned });
        } else {
            const base = form.symptoms.trim().replace(/,$/, "");
            const next = base ? `${base}, ${label.toLowerCase()}` : label;
            if (next.length <= 1000) set({ symptoms: next });
        }
    };

    const reset = () => {
        setForm({ age: "", gender: "", symptoms: "", history: "" });
        setPatientId("");
        setRes(null);
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!form.symptoms.trim()) return toast.error("Please describe the symptoms");

        setLoading(true);
        setRes(null);
        try {
            const { data } = await api.post(ENDPOINTS.ai.symptom, {
                symptoms: form.symptoms.trim(),
                age: form.age !== "" ? Number(form.age) : undefined,
                gender: form.gender || undefined,
                history: form.history.trim() || undefined,
            });
            setRes(data);
        } catch (err) {
            if (isLocked(err)) setLocked(true);
            else toast.error(errMsg(err));
        } finally {
            setLoading(false);
        }
    };

    const r = res?.result;
    const risk = RISK[r?.riskLevel] || RISK.medium;

    const copySummary = async () => {
        if (!r) return;
        const lines = [
            `Risk level: ${risk.label}`,
            r.possibleConditions.length
                ? `Possible conditions:\n${r.possibleConditions.map((c) => `- ${c.name} (${LIKELY[c.likelihood]?.label || c.likelihood})`).join("\n")}`
                : "",
            r.suggestedTests.length ? `Suggested tests:\n${r.suggestedTests.map((t) => `- ${t}`).join("\n")}` : "",
            r.advice ? `Advice: ${r.advice}` : "",
        ].filter(Boolean);
        try {
            await navigator.clipboard.writeText(lines.join("\n\n"));
            setCopied(true);
            toast.success("Summary copied");
            setTimeout(() => setCopied(false), 1600);
        } catch {
            toast.error("Could not copy");
        }
    };

    /* ---------- locked ---------- */
    if (locked) {
        return (
            <div className="mx-auto max-w-xl">
                <div className="animate-fade-up relative overflow-hidden rounded-3xl bg-ai-gradient p-8 text-center text-white shadow-card">
                    <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-white/25 blur-2xl" />
                    <div className="relative z-10 flex flex-col items-center gap-3">
                        <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/40 backdrop-blur-sm">
                            <Lock size={28} />
                        </div>
                        <h1 className="text-xl font-bold">AI symptom checker is part of the Pro plan</h1>
                        <p className="max-w-sm text-sm text-white/90">
                            Upgrade your plan to get decision support with possible conditions, suggested tests and risk levels.
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-6xl">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                        <Sparkles size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-ink">AI symptom checker</h1>
                        <p className="mt-0.5 text-sm text-ink-secondary">Decision support for possible conditions and tests</p>
                    </div>
                </div>
            </div>

            <div className="animate-fade-up mb-6 flex items-start gap-3 rounded-xl border border-info/30 bg-info-bg px-4 py-3 text-sm text-ink" style={delay(60)}>
                <Info size={17} className="mt-0.5 shrink-0 text-info" />
                This tool only supports your clinical judgement. The final decision always rests with the doctor.
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-5">
                {/* ---------- Form ---------- */}
                <form onSubmit={submit} className={`${card} animate-fade-up space-y-6 p-6 sm:p-7 lg:col-span-3`} style={delay(120)}>
                    {/* patient + demographics */}
                    <section className="space-y-4">
                        <div>
                            <Label hint="Optional">Fill age and gender from a patient</Label>
                            <div className="relative">
                                <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-placeholder" />
                                <select
                                    value={patientId}
                                    onChange={(e) => fillFrom(e.target.value)}
                                    className={`${inputBox} cursor-pointer pl-10`}
                                >
                                    <option value="">Select a patient</option>
                                    {patients.map((p) => (
                                        <option key={p._id} value={p._id}>
                                            {p.user?.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <Label>Age</Label>
                                <input
                                    type="number"
                                    min="0"
                                    max="120"
                                    placeholder="e.g. 35"
                                    value={form.age}
                                    onChange={(e) => set({ age: e.target.value })}
                                    className={inputBox}
                                />
                            </div>
                            <div>
                                <Label>Gender</Label>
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
                    </section>

                    <div className="h-px bg-line-light" />

                    {/* symptoms */}
                    <section>
                        <Label hint={`${form.symptoms.length}/1000`}>Symptoms</Label>

                        <div className="mb-3 flex flex-wrap gap-2">
                            {QUICK_SYMPTOMS.map((s) => {
                                const on = hasSymptom(s);
                                return (
                                    <button
                                        key={s}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => toggleSymptom(s)}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-[0.95] ${focusRing} ${on
                                                ? "bg-lavender-light text-lavender-deep ring-1 ring-lavender-medium"
                                                : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                            }`}
                                    >
                                        {on && <Check size={12} />}
                                        {s}
                                    </button>
                                );
                            })}
                        </div>

                        <textarea
                            rows={4}
                            maxLength={1000}
                            className={`${inputBox} resize-none`}
                            placeholder="e.g. Fever for 3 days, cough and a sore throat"
                            value={form.symptoms}
                            onChange={(e) => set({ symptoms: e.target.value })}
                        />
                    </section>

                    <section>
                        <Label hint="Optional">Medical history</Label>
                        <textarea
                            rows={2}
                            maxLength={1000}
                            className={`${inputBox} resize-none`}
                            placeholder="e.g. Diabetes, previous history of asthma"
                            value={form.history}
                            onChange={(e) => set({ history: e.target.value })}
                        />
                    </section>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                            <Lock size={12} /> The patient's name is never sent to the AI.
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={reset}
                                disabled={loading}
                                className={`inline-flex items-center gap-1.5 rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-50 ${focusRing}`}
                            >
                                <RotateCcw size={14} /> Clear
                            </button>
                            <button
                                type="submit"
                                disabled={loading || !form.symptoms.trim()}
                                className={`inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0 ${focusRing}`}
                            >
                                {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                                {loading ? "Analyzing..." : "Check symptoms"}
                            </button>
                        </div>
                    </div>
                </form>

                {/* ---------- Result ---------- */}
                <div ref={resultRef} className="scroll-mt-6 space-y-4 lg:col-span-2 lg:sticky lg:top-6">
                    {loading ? (
                        <ResultSkeleton />
                    ) : !r ? (
                        <EmptyResult />
                    ) : (
                        <>
                            {res.source === "fallback" && (
                                <div className="animate-fade-up flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-sm text-ink">
                                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" />
                                    {res.message}
                                </div>
                            )}

                            <div className={`${card} animate-fade-up overflow-hidden`}>
                                {/* risk */}
                                <div className="border-b border-line-light bg-section/70 p-5">
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <h2 className="font-semibold text-ink">Result</h2>
                                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${risk.badge}`}>{risk.label}</span>
                                    </div>
                                    <RiskMeter risk={risk} />
                                </div>

                                <div className="space-y-6 p-5">
                                    {r.possibleConditions.length > 0 && (
                                        <div>
                                            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                                                Possible conditions
                                            </p>
                                            <ul className="space-y-2.5">
                                                {r.possibleConditions.map((c, i) => {
                                                    const l = LIKELY[c.likelihood];
                                                    return (
                                                        <li
                                                            key={i}
                                                            className="animate-fade-up rounded-xl bg-section px-4 py-3 transition hover:bg-lavender-light/60"
                                                            style={delay(100 + i * 80)}
                                                        >
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <p className="text-sm font-semibold capitalize text-ink">{c.name}</p>
                                                                <span className="text-xs font-medium text-lavender-deep">
                                                                    {l?.label || c.likelihood}
                                                                </span>
                                                            </div>
                                                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-lavender-light">
                                                                <div
                                                                    className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-700"
                                                                    style={{ width: l?.width || "50%" }}
                                                                />
                                                            </div>
                                                            {c.reason && <p className="mt-2 text-sm text-ink-secondary">{c.reason}</p>}
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    )}

                                    {r.suggestedTests.length > 0 && (
                                        <div>
                                            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                                                Suggested tests
                                            </p>
                                            <ul className="space-y-2">
                                                {r.suggestedTests.map((t, i) => (
                                                    <li
                                                        key={i}
                                                        className="animate-fade-up flex items-start gap-2.5 text-sm text-ink"
                                                        style={delay(200 + i * 60)}
                                                    >
                                                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-info-bg text-info">
                                                            <FlaskConical size={13} />
                                                        </span>
                                                        <span className="pt-0.5">{t}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    {r.advice && (
                                        <p className="rounded-xl border border-lavender-medium bg-lavender-light/60 px-4 py-3 text-sm text-ink">
                                            {r.advice}
                                        </p>
                                    )}

                                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-light pt-4">
                                        <p className="max-w-[16rem] text-xs text-ink-muted">{r.disclaimer}</p>
                                        <button
                                            onClick={copySummary}
                                            className={`inline-flex items-center gap-1.5 rounded-lg border border-input-line bg-card px-3 py-1.5 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft active:scale-[0.97] ${focusRing}`}
                                        >
                                            {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
                                            {copied ? "Copied" : "Copy summary"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}