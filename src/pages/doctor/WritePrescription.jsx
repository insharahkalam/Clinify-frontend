import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
    AlertCircle,
    ArrowLeft,
    Check,
    ClipboardList,
    Copy,
    Link2,
    Loader2,
    Pill,
    Plus,
    Stethoscope,
    Trash2,
    UserRound,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDay, todayStr } from "../../utils/format";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";
const inputBase =
    "w-full rounded-xl border bg-card px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-placeholder focus:ring-4";
const inputOk = "border-input-line hover:border-lavender-medium focus:border-focus focus:ring-primary/15";
const inputErr = "border-danger/60 bg-danger-bg/40 focus:border-danger focus:ring-danger/15";

const MED_SUGGESTIONS = [
    "Paracetamol",
    "Ibuprofen",
    "Amoxicillin",
    "Azithromycin",
    "Omeprazole",
    "Cetirizine",
    "Metformin",
    "Amlodipine",
    "Salbutamol",
    "Vitamin D3",
];
const FREQ_CHIPS = ["Once daily", "Twice daily", "3 times a day", "At night"];
const DURATION_CHIPS = ["3 days", "5 days", "7 days", "2 weeks"];

let medCounter = 0;
const makeMed = (base = {}) => ({ id: ++medCounter, name: "", dosage: "", frequency: "", duration: "", ...base });

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function TextInput({ label, error, optional, className = "", ...props }) {
    return (
        <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                {label}
                {optional && <span className="text-xs font-normal text-ink-muted">Optional</span>}
            </span>
            <input {...props} className={`${inputBase} ${error ? inputErr : inputOk} ${className}`} />
            {error && (
                <span className="mt-1 flex items-center gap-1 text-xs text-danger">
                    <AlertCircle size={12} /> {error}
                </span>
            )}
        </label>
    );
}

function Chips({ options, value, onPick }) {
    return (
        <div className="mt-2 flex flex-wrap gap-1.5">
            {options.map((o) => {
                const on = value.trim().toLowerCase() === o.toLowerCase();
                return (
                    <button
                        key={o}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onPick(on ? "" : o)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition active:scale-[0.95] ${focusRing} ${on
                                ? "bg-lavender-light text-lavender-deep ring-1 ring-lavender-medium"
                                : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                            }`}
                    >
                        {o}
                    </button>
                );
            })}
        </div>
    );
}

function Section({ n, title, subtitle, done, delayMs, action, children }) {
    return (
        <section className={`${card} animate-fade-up p-6`} style={delay(delayMs)}>
            <div className="mb-5 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-300 ${done ? "bg-success text-white" : "bg-lavender-light text-lavender-deep"
                            }`}
                    >
                        {done ? <Check size={16} strokeWidth={3} /> : n}
                    </span>
                    <div>
                        <h2 className="font-semibold text-ink">{title}</h2>
                        {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
                    </div>
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-5xl">
            <div className="mb-5 h-5 w-20 animate-pulse rounded bg-lavender-light/70" />
            <div className="mb-6 h-10 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-48 animate-pulse rounded-2xl bg-lavender-light/50" />
                    ))}
                </div>
                <div className="h-72 animate-pulse rounded-2xl bg-lavender-light/40" />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function WritePrescription() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const appointmentId = params.get("appointment") || undefined;

    const [patients, setPatients] = useState(null);
    const [patientId, setPatientId] = useState(params.get("patient") || "");
    const [dx, setDx] = useState({ symptoms: "", diagnosis: "", notes: "" });
    const [meds, setMeds] = useState(() => [makeMed()]);
    const [rxNotes, setRxNotes] = useState("");
    const [saving, setSaving] = useState(false);
    const [attempted, setAttempted] = useState(false);

    useEffect(() => {
        api
            .get(ENDPOINTS.doctor.patients)
            .then(({ data }) => setPatients(data))
            .catch((e) => {
                toast.error(errMsg(e));
                setPatients([]);
            });
    }, []);

    const patient = useMemo(() => (patients || []).find((p) => p._id === patientId), [patients, patientId]);

    // completely empty rows are ignored; half-filled rows are errors
    const filled = useMemo(() => meds.filter((m) => m.name || m.dosage || m.frequency || m.duration), [meds]);
    const incomplete = useMemo(() => filled.filter((m) => !m.name.trim() || !m.dosage.trim()), [filled]);
    const hasDx = dx.diagnosis.trim().length > 0;

    const hasContent = hasDx || filled.length > 0;
    const ready = Boolean(patientId) && hasContent && incomplete.length === 0;

    if (!patients) return <Skeleton />;

    const setMed = (id, patch) => setMeds((m) => m.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    const addMed = () => setMeds((m) => [...m, makeMed()]);
    const removeMed = (id) => setMeds((m) => m.filter((x) => x.id !== id));
    const duplicateMed = (med) =>
        setMeds((m) => {
            const i = m.findIndex((x) => x.id === med.id);
            const copy = makeMed({ name: med.name, dosage: med.dosage, frequency: med.frequency, duration: med.duration });
            return [...m.slice(0, i + 1), copy, ...m.slice(i + 1)];
        });

    const submit = async (e) => {
        e.preventDefault();
        setAttempted(true);

        if (!patientId) return toast.error("Please select a patient");
        if (incomplete.length) return toast.error("Every medicine needs a name and dosage");
        if (!hasContent) return toast.error("Write a diagnosis or at least one medicine");

        setSaving(true);
        try {
            if (hasDx) {
                await api.post(ENDPOINTS.doctor.diagnosis, {
                    patientId,
                    appointmentId,
                    symptoms: dx.symptoms || undefined,
                    diagnosis: dx.diagnosis,
                    notes: dx.notes || undefined,
                });
            }
            if (filled.length) {
                await api.post(ENDPOINTS.doctor.prescriptions, {
                    patientId,
                    appointmentId,
                    medicines: filled.map((m) => ({
                        name: m.name.trim(),
                        dosage: m.dosage.trim(),
                        frequency: m.frequency.trim() || undefined,
                        duration: m.duration.trim() || undefined,
                    })),
                    notes: rxNotes || undefined,
                });
            }
            toast.success("Saved successfully");
            navigate(`/patients/${patientId}`);
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setSaving(false);
        }
    };

    // Ctrl / Cmd + Enter saves from anywhere in the form
    const onFormKey = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
        }
    };

    const checklist = [
        { label: "Patient selected", ok: Boolean(patientId) },
        { label: "Diagnosis written", ok: hasDx, optional: true },
        { label: `Medicines added (${filled.length})`, ok: filled.length > 0 && incomplete.length === 0, optional: true },
    ];
    const progress = Math.round(
        ([Boolean(patientId), hasContent, incomplete.length === 0 && hasContent].filter(Boolean).length / 3) * 100
    );

    return (
        <div className="mx-auto max-w-5xl">
            <div className="animate-fade-up">
                <Link
                    to="/appointments"
                    className={`group mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-ink-secondary transition hover:text-lavender-deep ${focusRing}`}
                >
                    <ArrowLeft size={16} className="transition group-hover:-translate-x-1" /> Back
                </Link>
            </div>

            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4" style={delay(40)}>
                <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                        <ClipboardList size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-ink">Diagnosis and prescription</h1>
                        <p className="mt-0.5 text-sm text-ink-secondary">{formatDay(todayStr())}</p>
                    </div>
                </div>
                {appointmentId && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender-light px-3 py-1.5 text-xs font-semibold text-lavender-deep">
                        <Link2 size={13} /> Linked to an appointment
                    </span>
                )}
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-3">
                {/* ---------- Form ---------- */}
                <form id="rx-form" onSubmit={submit} onKeyDown={onFormKey} className="space-y-6 lg:col-span-2">
                    {/* 1. Patient */}
                    <Section n={1} title="Patient" subtitle="Who is this consultation for?" done={Boolean(patientId)} delayMs={80}>
                        <label className="block">
                            <span className="mb-1.5 block text-sm font-medium text-ink/90">Select patient</span>
                            <div className="relative">
                                <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-placeholder" />
                                <select
                                    value={patientId}
                                    onChange={(e) => setPatientId(e.target.value)}
                                    className={`${inputBase} cursor-pointer pl-10 ${attempted && !patientId ? inputErr : inputOk}`}
                                >
                                    <option value="">Select a patient</option>
                                    {patients.map((p) => (
                                        <option key={p._id} value={p._id}>
                                            {p.user?.name} {p.user?.phone ? `(${p.user.phone})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {attempted && !patientId && (
                                <span className="mt-1 flex items-center gap-1 text-xs text-danger">
                                    <AlertCircle size={12} /> Please select a patient
                                </span>
                            )}
                        </label>

                        {patient && (
                            <div key={patient._id} className="animate-fade-up mt-4 flex items-center gap-3 rounded-xl bg-section px-4 py-3">
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white">
                                    {initials(patient.user?.name)}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-ink">{patient.user?.name}</p>
                                    <p className="truncate text-xs capitalize text-ink-secondary">
                                        {[patient.age != null && `${patient.age} yrs`, patient.gender, patient.user?.phone]
                                            .filter(Boolean)
                                            .join(" • ") || "No details"}
                                    </p>
                                </div>
                                {patient.bloodGroup && (
                                    <span className="rounded-full bg-danger-bg px-2.5 py-1 text-xs font-semibold text-danger">
                                        {patient.bloodGroup}
                                    </span>
                                )}
                            </div>
                        )}
                    </Section>

                    {/* 2. Diagnosis */}
                    <Section n={2} title="Diagnosis" subtitle="What did you find?" done={hasDx} delayMs={140}>
                        <div className="space-y-4">
                            <TextInput
                                label="Symptoms"
                                optional
                                placeholder="e.g. Fever, cough, sore throat"
                                value={dx.symptoms}
                                onChange={(e) => setDx({ ...dx, symptoms: e.target.value })}
                            />
                            <TextInput
                                label="Diagnosis"
                                placeholder="e.g. Viral flu"
                                value={dx.diagnosis}
                                onChange={(e) => setDx({ ...dx, diagnosis: e.target.value })}
                            />
                            <label className="block">
                                <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                                    Notes <span className="text-xs font-normal text-ink-muted">Optional</span>
                                </span>
                                <textarea
                                    rows={3}
                                    className={`${inputBase} ${inputOk} resize-none`}
                                    value={dx.notes}
                                    onChange={(e) => setDx({ ...dx, notes: e.target.value })}
                                />
                            </label>
                        </div>
                    </Section>

                    {/* 3. Medicines */}
                    <Section
                        n={3}
                        title="Medicines"
                        subtitle={`${filled.length} added`}
                        done={filled.length > 0 && incomplete.length === 0}
                        delayMs={200}
                        action={
                            <button
                                type="button"
                                onClick={addMed}
                                className={`inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover active:scale-[0.97] active:bg-primary-active ${focusRing}`}
                            >
                                <Plus size={14} /> Add medicine
                            </button>
                        }
                    >
                        <datalist id="med-suggestions">
                            {MED_SUGGESTIONS.map((s) => (
                                <option key={s} value={s} />
                            ))}
                        </datalist>

                        <div className="space-y-4">
                            {meds.map((m, i) => {
                                const isFilled = Boolean(m.name || m.dosage || m.frequency || m.duration);
                                const showErr = attempted && isFilled;
                                return (
                                    <div
                                        key={m.id}
                                        className="animate-fade-up rounded-xl border border-line bg-section/60 p-4 transition hover:border-lavender-medium"
                                    >
                                        <div className="mb-3 flex items-center justify-between">
                                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-lavender-deep">
                                                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-lavender-light">
                                                    <Pill size={13} />
                                                </span>
                                                Medicine {i + 1}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => duplicateMed(m)}
                                                    aria-label="Duplicate medicine"
                                                    title="Duplicate"
                                                    className={`rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
                                                >
                                                    <Copy size={14} />
                                                </button>
                                                {meds.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeMed(m.id)}
                                                        aria-label="Remove medicine"
                                                        title="Remove"
                                                        className={`rounded-md p-1.5 text-ink-muted transition hover:bg-danger-bg hover:text-danger ${focusRing}`}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <TextInput
                                                label="Name"
                                                list="med-suggestions"
                                                placeholder="Paracetamol"
                                                value={m.name}
                                                error={showErr && !m.name.trim() ? "Name is required" : null}
                                                onChange={(e) => setMed(m.id, { name: e.target.value })}
                                            />
                                            <TextInput
                                                label="Dosage"
                                                placeholder="500mg"
                                                value={m.dosage}
                                                error={showErr && !m.dosage.trim() ? "Dosage is required" : null}
                                                onChange={(e) => setMed(m.id, { dosage: e.target.value })}
                                            />
                                            <div>
                                                <TextInput
                                                    label="Frequency"
                                                    optional
                                                    placeholder="3 times a day"
                                                    value={m.frequency}
                                                    onChange={(e) => setMed(m.id, { frequency: e.target.value })}
                                                />
                                                <Chips options={FREQ_CHIPS} value={m.frequency} onPick={(v) => setMed(m.id, { frequency: v })} />
                                            </div>
                                            <div>
                                                <TextInput
                                                    label="Duration"
                                                    optional
                                                    placeholder="5 days"
                                                    value={m.duration}
                                                    onChange={(e) => setMed(m.id, { duration: e.target.value })}
                                                />
                                                <Chips options={DURATION_CHIPS} value={m.duration} onPick={(v) => setMed(m.id, { duration: v })} />
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <label className="mt-5 block">
                            <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                                Prescription notes <span className="text-xs font-normal text-ink-muted">Optional</span>
                            </span>
                            <textarea
                                rows={3}
                                className={`${inputBase} ${inputOk} resize-none`}
                                placeholder="Take after meals, get plenty of rest..."
                                value={rxNotes}
                                onChange={(e) => setRxNotes(e.target.value)}
                            />
                        </label>
                    </Section>
                </form>

                {/* ---------- Summary ---------- */}
                <aside className="animate-fade-up lg:sticky lg:top-6" style={delay(260)}>
                    <div className={`${card} overflow-hidden`}>
                        <div className="relative overflow-hidden bg-ai-gradient p-5 text-white">
                            <div className="animate-blob pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/25 blur-xl" />
                            <div className="relative z-10 flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/40 backdrop-blur-sm">
                                    <Stethoscope size={18} />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-xs font-medium text-white/80">Consultation for</p>
                                    <p className="truncate font-semibold">{patient?.user?.name || "No patient selected"}</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-5">
                            <div className="mb-1.5 flex items-center justify-between text-xs text-ink-secondary">
                                <span>Progress</span>
                                <span className="font-semibold tabular-nums text-lavender-deep">{progress}%</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-lavender-light">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-500 ease-out"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>

                            <ul className="mt-5 space-y-2.5">
                                {checklist.map((c) => (
                                    <li
                                        key={c.label}
                                        className={`flex items-center gap-2.5 text-sm transition-colors ${c.ok ? "text-ink" : "text-ink-muted"}`}
                                    >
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

                            {attempted && incomplete.length > 0 && (
                                <p className="mt-4 flex items-start gap-2 rounded-xl bg-danger-bg px-3 py-2.5 text-xs text-danger">
                                    <AlertCircle size={14} className="mt-0.5 shrink-0" />
                                    {incomplete.length} medicine{incomplete.length > 1 ? "s need" : " needs"} a name and dosage.
                                </p>
                            )}

                            <div className="mt-5 grid gap-2.5">
                                <button
                                    type="submit"
                                    form="rx-form"
                                    disabled={saving || !ready}
                                    className={`flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0 ${focusRing}`}
                                >
                                    {saving && <Loader2 size={16} className="animate-spin" />}
                                    {saving ? "Saving..." : "Save"}
                                </button>
                                <Link
                                    to="/appointments"
                                    className={`flex items-center justify-center rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    Cancel
                                </Link>
                            </div>

                            <p className="mt-3 hidden text-center text-[11px] text-ink-muted lg:block">
                                Tip: press Ctrl / Cmd + Enter to save
                            </p>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}