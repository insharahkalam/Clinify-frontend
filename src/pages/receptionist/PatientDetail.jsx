import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
    ArrowLeft,
    CalendarDays,
    CalendarPlus,
    Check,
    Copy,
    Droplet,
    FolderOpen,
    Loader2,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Save,
    ShieldAlert,
    StickyNote,
    UserRound,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDate } from "../../utils/format";
import PatientAppointments from "./PatientAppointments";
import ReportsPanel from "../../components/ReportsPanel";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";
const inputBase =
    "w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-placeholder hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15";

const GENDERS = [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const TABS = [
    { id: "appointments", label: "Appointments", icon: CalendarDays },
    { id: "reports", label: "Reports", icon: FolderOpen },
];

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

/* ------------------------------------------------------------------ */
/*  Small components                                                   */
/* ------------------------------------------------------------------ */
function BackLink() {
    return (
        <Link
            to="/patients"
            className={`group mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-ink-secondary transition hover:text-lavender-deep ${focusRing}`}
        >
            <ArrowLeft size={16} className="transition group-hover:-translate-x-1" /> Back to patients
        </Link>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-6xl">
            <div className="mb-5 h-5 w-36 animate-pulse rounded bg-lavender-light/70" />
            <div className="h-48 animate-pulse rounded-3xl bg-lavender-light/60" />
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
                <div className="space-y-4 lg:col-span-2">
                    <div className="h-12 animate-pulse rounded-xl bg-lavender-light/50" />
                    <div className="h-64 animate-pulse rounded-2xl bg-lavender-light/40" />
                </div>
                <div className="h-64 animate-pulse rounded-2xl bg-lavender-light/50" />
            </div>
        </div>
    );
}

function InfoRow({ icon: Icon, label, value, href, copyable }) {
    const [copied, setCopied] = useState(false);
    const empty = !value;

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
        <div className="group flex items-start gap-3 rounded-xl px-3 py-3 transition hover:bg-lavender-soft/70">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lavender-light text-lavender-deep">
                <Icon size={16} />
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
                {empty ? (
                    <p className="text-sm font-medium text-ink-muted">—</p>
                ) : href ? (
                    <a href={href} className="break-words text-sm font-medium text-ink transition hover:text-lavender-deep hover:underline">
                        {value}
                    </a>
                ) : (
                    <p className="break-words text-sm font-medium text-ink">{value}</p>
                )}
            </div>
            {copyable && !empty && (
                <button
                    onClick={copy}
                    aria-label={`Copy ${label}`}
                    className={`shrink-0 rounded-md p-1.5 text-ink-muted opacity-0 transition hover:bg-lavender-light hover:text-lavender-deep group-hover:opacity-100 focus-visible:opacity-100 ${focusRing}`}
                >
                    {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                </button>
            )}
        </div>
    );
}

function TextInput({ label, ...props }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink/90">{label}</span>
            <input {...props} className={inputBase} />
        </label>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function PatientDetail() {
    const { id } = useParams();
    const [patient, setPatient] = useState(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);
    const [tab, setTab] = useState("appointments");

    const toForm = (p) => ({
        name: p.user?.name || "",
        phone: p.user?.phone || "",
        age: p.age ?? "",
        gender: p.gender || "",
        bloodGroup: p.bloodGroup || "",
        address: p.address || "",
        medicalNotes: p.medicalNotes || "",
    });

    const load = () =>
        api
            .get(ENDPOINTS.receptionist.patient(id))
            .then(({ data }) => {
                // The response can come in different shapes: { patient } or the patient directly
                const p = data.patient || data;
                if (!p.user && data.user) p.user = data.user;
                setPatient(p);
                setForm(toForm(p));
            })
            .catch((e) => {
                toast.error(errMsg(e));
                setFailed(true);
            });

    useEffect(() => {
        setPatient(null);
        setFailed(false);
        setEditing(false);
        setTab("appointments");
        load();
        // eslint-disable-next-line
    }, [id]);

    const dirty = useMemo(() => {
        if (!patient) return false;
        const base = toForm(patient);
        return Object.keys(base).some((k) => String(base[k]) !== String(form[k] ?? ""));
        // eslint-disable-next-line
    }, [patient, form]);

    if (failed) {
        return (
            <div className="mx-auto max-w-3xl">
                <BackLink />
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-bg text-danger">
                        <ShieldAlert size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">Could not open this patient</h3>
                    <p className="max-w-sm text-sm text-ink-secondary">The record may have been removed, or you may not have access to it.</p>
                </div>
            </div>
        );
    }
    if (!patient) return <Skeleton />;

    const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    const cancelEdit = () => {
        setForm(toForm(patient));
        setEditing(false);
    };

    const onSubmit = async (e) => {
        e.preventDefault();
        if (!form.name?.trim()) return toast.error("Full name is required");

        setSaving(true);
        try {
            await api.put(ENDPOINTS.receptionist.patient(id), {
                ...form,
                age: form.age === "" ? undefined : Number(form.age),
            });
            toast.success("Patient updated successfully");
            setEditing(false);
            await load();
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setSaving(false);
        }
    };

    const name = patient.user?.name;
    const chips = [
        { label: "Age", value: patient.age },
        { label: "Gender", value: patient.gender },
        { label: "Blood", value: patient.bloodGroup },
    ];

    return (
        <div className="mx-auto max-w-6xl pb-10">
            <div className="animate-fade-up">
                <BackLink />
            </div>

            {/* ---------- Header ---------- */}
            <section
                className="animate-fade-up relative overflow-hidden rounded-3xl bg-ai-gradient p-6 text-white shadow-card sm:p-8"
                style={delay(60)}
            >
                <div className="animate-blob pointer-events-none absolute -right-10 -top-12 h-52 w-52 rounded-full bg-white/20 blur-2xl" />
                <div
                    className="animate-blob pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-lavender-light/30 blur-2xl"
                    style={delay(2500)}
                />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
                    <div className="flex min-w-0 items-center gap-5">
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold shadow-hover ring-1 ring-white/50 backdrop-blur-sm sm:h-24 sm:w-24 sm:text-3xl">
                            {initials(name)}
                        </div>
                        <div className="min-w-0">
                            <h1 className="truncate text-2xl font-bold sm:text-3xl">{name}</h1>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
                                <span className="rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">Patient</span>
                                {patient.createdAt && (
                                    <span className="rounded-full bg-white/20 px-3 py-1 ring-1 ring-white/30">
                                        Registered {formatDate(patient.createdAt)}
                                    </span>
                                )}
                            </div>
                            <div className="mt-4 flex flex-wrap gap-2.5">
                                {chips.map((c) => (
                                    <div key={c.label} className="min-w-[4.5rem] rounded-xl bg-white/15 px-4 py-2 ring-1 ring-white/30 backdrop-blur-sm">
                                        <p className="text-[11px] font-medium uppercase tracking-wider text-white/75">{c.label}</p>
                                        <p className="text-base font-bold capitalize leading-tight">{c.value || "—"}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            to={`/appointments/new?patient=${id}`}
                            className={`inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-ai-primary shadow-md transition hover:-translate-y-0.5 hover:shadow-hover active:translate-y-0 ${focusRing}`}
                        >
                            <CalendarPlus size={16} /> Book appointment
                        </Link>
                        <button
                            onClick={() => (editing ? cancelEdit() : setEditing(true))}
                            aria-expanded={editing}
                            className={`inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-white/25 ${focusRing}`}
                        >
                            {editing ? (
                                <>
                                    <X size={16} /> Cancel
                                </>
                            ) : (
                                <>
                                    <Pencil size={16} /> Edit
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </section>

            {/* ---------- Edit panel ---------- */}
            <div className={`grid transition-all duration-300 ease-out ${editing ? "mt-6 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                <div className="overflow-hidden">
                    <form onSubmit={onSubmit} className={`${card} p-6 sm:p-7`}>
                        <div className="mb-5 flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lavender-light text-lavender-deep">
                                <Pencil size={16} />
                            </div>
                            <div>
                                <h2 className="font-semibold text-ink">Edit patient</h2>
                                <p className="text-xs text-ink-muted">Changes are saved when you press "Save changes"</p>
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <TextInput label="Full name" name="name" value={form.name ?? ""} onChange={onChange} required tabIndex={editing ? 0 : -1} />
                            <TextInput label="Phone" name="phone" type="tel" value={form.phone ?? ""} onChange={onChange} tabIndex={editing ? 0 : -1} />
                            <TextInput
                                label="Age"
                                name="age"
                                type="number"
                                min="0"
                                max="120"
                                value={form.age ?? ""}
                                onChange={onChange}
                                tabIndex={editing ? 0 : -1}
                            />
                            <TextInput label="Address" name="address" value={form.address ?? ""} onChange={onChange} tabIndex={editing ? 0 : -1} />
                        </div>

                        <div className="mt-5 grid gap-5 sm:grid-cols-2">
                            <div>
                                <span className="mb-1.5 block text-sm font-medium text-ink/90">Gender</span>
                                <div className="grid grid-cols-3 gap-2">
                                    {GENDERS.map((g) => (
                                        <button
                                            key={g.value}
                                            type="button"
                                            tabIndex={editing ? 0 : -1}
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

                            <div>
                                <span className="mb-1.5 block text-sm font-medium text-ink/90">Blood group</span>
                                <div className="grid grid-cols-4 gap-2">
                                    {BLOOD.map((b) => {
                                        const on = form.bloodGroup === b;
                                        return (
                                            <button
                                                key={b}
                                                type="button"
                                                tabIndex={editing ? 0 : -1}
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
                        </div>

                        <label className="mt-5 block">
                            <span className="mb-1.5 block text-sm font-medium text-ink/90">Medical notes</span>
                            <textarea
                                name="medicalNotes"
                                rows={3}
                                tabIndex={editing ? 0 : -1}
                                placeholder="Allergies, chronic conditions, anything doctors should know..."
                                value={form.medicalNotes ?? ""}
                                onChange={onChange}
                                className={`${inputBase} resize-none`}
                            />
                        </label>

                        <div className="mt-6 flex items-center justify-end gap-3">
                            {dirty && <span className="mr-auto text-xs font-medium text-warning">You have unsaved changes</span>}
                            <button
                                type="button"
                                onClick={cancelEdit}
                                tabIndex={editing ? 0 : -1}
                                className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft ${focusRing}`}
                            >
                                Cancel
                            </button>
                            <button
                                disabled={saving || !dirty}
                                tabIndex={editing ? 0 : -1}
                                className={`inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${focusRing}`}
                            >
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                {saving ? "Saving..." : "Save changes"}
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
                {/* ---------- Main: tabs ---------- */}
                <main className="animate-fade-up min-w-0 lg:col-span-2" style={delay(140)}>
                    <div className="mb-5 flex gap-1 border-b border-line" role="tablist">
                        {TABS.map(({ id: tid, label, icon: Icon }) => {
                            const active = tab === tid;
                            return (
                                <button
                                    key={tid}
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setTab(tid)}
                                    className={`-mb-px flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-3 text-sm font-semibold transition ${focusRing} ${active
                                            ? "border-primary text-lavender-deep"
                                            : "border-transparent text-ink-secondary hover:border-lavender-medium hover:text-ink"
                                        }`}
                                >
                                    <Icon size={16} />
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    <div key={tab} className="animate-fade-up" role="tabpanel">
                        {tab === "appointments" && <PatientAppointments patientId={id} />}
                        {tab === "reports" && <ReportsPanel patientId={id} />}
                    </div>
                </main>

                {/* ---------- Side: details ---------- */}
                <aside className="animate-fade-up space-y-5 lg:sticky lg:top-6" style={delay(220)}>
                    <div className={`${card} p-3`}>
                        <h2 className="px-3 pb-1 pt-2 text-sm font-semibold text-ink">Patient details</h2>
                        <InfoRow icon={Mail} label="Email" value={patient.user?.email} href={patient.user?.email ? `mailto:${patient.user.email}` : undefined} copyable />
                        <InfoRow icon={Phone} label="Phone" value={patient.user?.phone} href={patient.user?.phone ? `tel:${patient.user.phone}` : undefined} copyable />
                        <InfoRow icon={MapPin} label="Address" value={patient.address} copyable />
                        <InfoRow icon={UserRound} label="Gender" value={patient.gender ? patient.gender[0].toUpperCase() + patient.gender.slice(1) : ""} />
                        <InfoRow icon={Droplet} label="Blood group" value={patient.bloodGroup} />
                        <InfoRow icon={CalendarDays} label="Registered on" value={patient.createdAt ? formatDate(patient.createdAt) : ""} />
                    </div>

                    {patient.medicalNotes && (
                        <div className="flex gap-3 rounded-2xl border border-warning/30 bg-warning-bg p-4">
                            <StickyNote size={18} className="mt-0.5 shrink-0 text-warning" />
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-warning">Medical notes</p>
                                <p className="mt-1 text-sm text-ink">{patient.medicalNotes}</p>
                            </div>
                        </div>
                    )}
                </aside>
            </div>
        </div>
    );
}