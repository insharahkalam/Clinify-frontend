import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
    ArrowLeft,
    CalendarCheck,
    CalendarDays,
    Check,
    Clock,
    Loader2,
    Search,
    Stethoscope,
    UserPlus,
    UserRound,
    X,
} from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDay, formatTime, shiftDate, todayStr } from "../../utils/format";
import SlotPicker from "../../components/SlotPicker";

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const card = "rounded-2xl border border-line-light bg-card shadow-card";
const inputBase =
    "w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-placeholder hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15";

const REASONS = ["Check-up", "Follow-up", "Fever", "Cough and cold", "Consultation", "Test results"];

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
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
                    {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
                </div>
            </div>
            {children}
        </section>
    );
}

function Skeleton() {
    return (
        <div className="mx-auto max-w-5xl">
            <div className="mb-5 h-5 w-44 animate-pulse rounded bg-lavender-light/70" />
            <div className="mb-6 h-10 w-72 animate-pulse rounded-xl bg-lavender-light/70" />
            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="h-40 animate-pulse rounded-2xl bg-lavender-light/50" />
                    ))}
                </div>
                <div className="h-72 animate-pulse rounded-2xl bg-lavender-light/40" />
            </div>
        </div>
    );
}

function SummaryRow({ icon: Icon, label, value, placeholder }) {
    return (
        <li className="flex items-start gap-3">
            <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-300 ${value ? "bg-lavender-light text-lavender-deep" : "bg-section text-placeholder"
                    }`}
            >
                <Icon size={15} />
            </span>
            <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{label}</p>
                <p className={`break-words text-sm font-medium ${value ? "text-ink" : "text-ink-muted"}`}>{value || placeholder}</p>
            </div>
        </li>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */
export default function BookAppointment() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const searchRef = useRef(null);

    const [patients, setPatients] = useState(null);
    const [doctors, setDoctors] = useState(null);
    const [patientId, setPatientId] = useState(params.get("patient") || "");
    const [q, setQ] = useState("");
    const [active, setActive] = useState(0);
    const [form, setForm] = useState({ doctorId: "", date: todayStr(), timeSlot: "", reason: "" });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        Promise.all([api.get(ENDPOINTS.receptionist.patients), api.get(ENDPOINTS.appointments.doctors)])
            .then(([p, d]) => {
                setPatients(Array.isArray(p.data) ? p.data : p.data.patients || []);
                setDoctors(d.data);
            })
            .catch((e) => {
                toast.error(errMsg(e));
                setPatients([]);
                setDoctors([]);
            });
    }, []);

    const selected = useMemo(() => patients?.find((p) => p._id === patientId), [patients, patientId]);
    const doctor = useMemo(() => doctors?.find((d) => d._id === form.doctorId), [doctors, form.doctorId]);

    const matches = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!patients || !s) return [];
        return patients
            .filter((p) => [p.user?.name, p.user?.email, p.user?.phone].some((v) => v?.toLowerCase().includes(s)))
            .slice(0, 5);
    }, [patients, q]);

    useEffect(() => setActive(0), [q]);

    if (!patients || !doctors) return <Skeleton />;

    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    const pickPatient = (p) => {
        setPatientId(p._id);
        setQ("");
    };

    // arrow keys + Enter inside the patient search
    const onSearchKey = (e) => {
        if (!matches.length) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, matches.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            pickPatient(matches[active]);
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!patientId) return toast.error("Please select a patient");
        if (!form.doctorId) return toast.error("Please select a doctor");
        if (!form.timeSlot) return toast.error("Please select a time slot");

        setSaving(true);
        try {
            await api.post(ENDPOINTS.appointments.book, {
                patientId,
                doctorId: form.doctorId,
                date: form.date,
                timeSlot: form.timeSlot,
                reason: form.reason || undefined,
            });
            toast.success("Appointment booked successfully");
            navigate(`/appointments?date=${form.date}`);
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setSaving(false);
        }
    };

    // Ctrl / Cmd + Enter books from anywhere in the form
    const onFormKey = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
        }
    };

    const today = todayStr();
    const dateChips = [
        { label: "Today", value: today },
        { label: "Tomorrow", value: shiftDate(today, 1) },
        { label: "In 2 days", value: shiftDate(today, 2) },
        { label: "Next week", value: shiftDate(today, 7) },
    ];

    const checklist = [
        { label: "Patient selected", ok: Boolean(patientId) },
        { label: "Doctor selected", ok: Boolean(form.doctorId) },
        { label: "Time slot selected", ok: Boolean(form.timeSlot) },
    ];
    const done = checklist.filter((c) => c.ok).length;
    const ready = done === checklist.length;

    return (
        <div className="mx-auto max-w-5xl pb-10">
            <div className="animate-fade-up">
                <Link
                    to="/appointments"
                    className={`group mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-ink-secondary transition hover:text-lavender-deep ${focusRing}`}
                >
                    <ArrowLeft size={16} className="transition group-hover:-translate-x-1" /> Back to appointments
                </Link>
            </div>

            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4" style={delay(40)}>
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <CalendarCheck size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">Book appointment</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">Choose the patient, doctor and time</p>
                </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-3">
                {/* ---------- Form ---------- */}
                <form id="book-form" onSubmit={submit} onKeyDown={onFormKey} className="space-y-6 lg:col-span-2">
                    {/* 1. Patient */}
                    <Section n={1} title="Patient" subtitle="Who is the appointment for?" done={Boolean(selected)} delayMs={80}>
                        {selected ? (
                            <div key={selected._id} className="animate-fade-up flex items-center justify-between gap-3 rounded-xl bg-section p-3.5">
                                <div className="flex min-w-0 items-center gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white">
                                        {initials(selected.user?.name)}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-ink">{selected.user?.name}</p>
                                        <p className="truncate text-xs text-ink-secondary">{selected.user?.phone || selected.user?.email}</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPatientId("");
                                        setTimeout(() => searchRef.current?.focus(), 0);
                                    }}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border border-input-line bg-card px-3 py-1.5 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    <X size={13} /> Change
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center gap-2 rounded-xl border border-input-line bg-card px-3.5 transition focus-within:border-focus focus-within:ring-4 focus-within:ring-primary/15">
                                    <Search size={16} className="shrink-0 text-placeholder" />
                                    <input
                                        ref={searchRef}
                                        value={q}
                                        onChange={(e) => setQ(e.target.value)}
                                        onKeyDown={onSearchKey}
                                        placeholder="Search a patient by name, email or phone"
                                        className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder"
                                    />
                                    {q && (
                                        <button
                                            type="button"
                                            onClick={() => setQ("")}
                                            aria-label="Clear search"
                                            className="rounded-md p-1 text-ink-muted transition hover:bg-lavender-soft hover:text-ink"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                {matches.length > 0 && (
                                    <ul role="listbox" className="animate-fade-up mt-2 overflow-hidden rounded-xl border border-line bg-card shadow-card">
                                        {matches.map((p, i) => (
                                            <li key={p._id} role="option" aria-selected={i === active}>
                                                <button
                                                    type="button"
                                                    onClick={() => pickPatient(p)}
                                                    onMouseEnter={() => setActive(i)}
                                                    className={`flex w-full items-center gap-3 border-b border-line-light px-4 py-3 text-left transition last:border-b-0 ${i === active ? "bg-lavender-soft" : "hover:bg-lavender-soft/60"
                                                        }`}
                                                >
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-xs font-bold text-white">
                                                        {initials(p.user?.name)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-semibold text-ink">{p.user?.name}</p>
                                                        <p className="truncate text-xs text-ink-secondary">{p.user?.phone || p.user?.email}</p>
                                                    </div>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {q.trim() && matches.length === 0 && (
                                    <div className="animate-fade-up mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-section px-4 py-3">
                                        <p className="text-sm text-ink-secondary">No patient found.</p>
                                        <Link
                                            to="/patients/new"
                                            className={`inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover ${focusRing}`}
                                        >
                                            <UserPlus size={14} /> Register a new patient
                                        </Link>
                                    </div>
                                )}

                                {!q.trim() && <p className="mt-2 text-xs text-ink-muted">Type to search. Use ↑ ↓ and Enter to pick quickly.</p>}
                            </>
                        )}
                    </Section>

                    {/* 2. Doctor + date */}
                    <Section n={2} title="Doctor and date" subtitle="Who will see the patient, and when?" done={Boolean(form.doctorId)} delayMs={140}>
                        <div>
                            <span className="mb-2 block text-sm font-medium text-ink/90">Doctor</span>
                            {doctors.length === 0 ? (
                                <p className="rounded-xl bg-section px-4 py-3 text-sm text-ink-secondary">No doctors available.</p>
                            ) : (
                                <div role="radiogroup" aria-label="Doctor" className="grid gap-2.5 sm:grid-cols-2">
                                    {doctors.map((d) => {
                                        const on = form.doctorId === d._id;
                                        return (
                                            <button
                                                key={d._id}
                                                type="button"
                                                role="radio"
                                                aria-checked={on}
                                                onClick={() => set({ doctorId: d._id, timeSlot: "" })}
                                                className={`group flex items-center gap-3 rounded-xl border p-3 text-left transition active:scale-[0.98] ${focusRing} ${on
                                                        ? "border-primary bg-lavender-light shadow-sm"
                                                        : "border-input-line bg-card hover:border-lavender-medium hover:bg-lavender-soft"
                                                    }`}
                                            >
                                                <span
                                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition group-hover:scale-105 ${on ? "bg-ai-gradient text-white" : "bg-lavender-light text-lavender-deep"
                                                        }`}
                                                >
                                                    {initials(cleanDoctor(d.name))}
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-semibold text-ink">Dr. {cleanDoctor(d.name)}</span>
                                                    <span className="block truncate text-xs text-ink-secondary">
                                                        {d.specialization || "General Physician"}
                                                    </span>
                                                </span>
                                                {on && (
                                                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-white">
                                                        <Check size={12} strokeWidth={3} />
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="mt-5">
                            <span className="mb-2 block text-sm font-medium text-ink/90">Date</span>
                            <div className="mb-3 flex flex-wrap gap-2">
                                {dateChips.map((c) => {
                                    const on = form.date === c.value;
                                    return (
                                        <button
                                            key={c.label}
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => set({ date: c.value, timeSlot: "" })}
                                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${on
                                                    ? "bg-primary text-on-primary shadow-md shadow-primary/30"
                                                    : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                                }`}
                                        >
                                            {c.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <input
                                type="date"
                                min={today}
                                value={form.date}
                                onChange={(e) => set({ date: e.target.value, timeSlot: "" })}
                                className={`${inputBase} sm:max-w-xs`}
                            />
                        </div>
                    </Section>

                    {/* 3. Slot */}
                    <Section n={3} title="Time slot" subtitle={form.doctorId ? formatDay(form.date) : "Select a doctor first"} done={Boolean(form.timeSlot)} delayMs={200}>
                        <SlotPicker
                            doctorId={form.doctorId}
                            date={form.date}
                            value={form.timeSlot}
                            onChange={(timeSlot) => set({ timeSlot })}
                        />
                    </Section>

                    {/* 4. Reason */}
                    <Section n={4} title="Reason" subtitle="Optional" done={Boolean(form.reason.trim())} delayMs={260}>
                        <div className="mb-3 flex flex-wrap gap-2">
                            {REASONS.map((r) => {
                                const on = form.reason.trim().toLowerCase() === r.toLowerCase();
                                return (
                                    <button
                                        key={r}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => set({ reason: on ? "" : r })}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition active:scale-[0.96] ${focusRing} ${on
                                                ? "bg-lavender-light text-lavender-deep ring-1 ring-lavender-medium"
                                                : "border border-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                            }`}
                                    >
                                        {r}
                                    </button>
                                );
                            })}
                        </div>
                        <textarea
                            rows={3}
                            value={form.reason}
                            onChange={(e) => set({ reason: e.target.value })}
                            placeholder="e.g. Fever and cough"
                            className={`${inputBase} resize-none`}
                        />
                    </Section>
                </form>

                {/* ---------- Summary ---------- */}
                <aside className="animate-fade-up lg:sticky lg:top-6" style={delay(200)}>
                    <div className={`${card} overflow-hidden`}>
                        <div className="relative overflow-hidden bg-ai-gradient p-5 text-white">
                            <div className="animate-blob pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/25 blur-xl" />
                            <div className="relative z-10">
                                <p className="text-xs font-medium text-white/80">Booking summary</p>
                                <p className="mt-1 text-lg font-bold">{form.timeSlot ? formatTime(form.timeSlot) : "Pick a time"}</p>
                                <p className="text-sm text-white/90">{formatDay(form.date)}</p>
                            </div>
                        </div>

                        <div className="p-5">
                            <ul className="space-y-4">
                                <SummaryRow icon={UserRound} label="Patient" value={selected?.user?.name} placeholder="Not selected" />
                                <SummaryRow
                                    icon={Stethoscope}
                                    label="Doctor"
                                    value={doctor ? `Dr. ${cleanDoctor(doctor.name)}` : ""}
                                    placeholder="Not selected"
                                />
                                <SummaryRow icon={CalendarDays} label="Date" value={formatDay(form.date)} />
                                <SummaryRow icon={Clock} label="Time" value={form.timeSlot ? formatTime(form.timeSlot) : ""} placeholder="Not selected" />
                            </ul>

                            <div className="mt-5">
                                <div className="mb-1.5 flex items-center justify-between text-xs text-ink-secondary">
                                    <span>Progress</span>
                                    <span className="font-semibold tabular-nums text-lavender-deep">
                                        {done}/{checklist.length}
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-lavender-light">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-all duration-500 ease-out"
                                        style={{ width: `${(done / checklist.length) * 100}%` }}
                                    />
                                </div>
                            </div>

                            <div className="mt-5 grid gap-2.5">
                                <button
                                    type="submit"
                                    form="book-form"
                                    disabled={saving || !ready}
                                    className={`flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-hover active:translate-y-0 active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0 ${focusRing}`}
                                >
                                    {saving ? <Loader2 size={16} className="animate-spin" /> : <CalendarCheck size={16} />}
                                    {saving ? "Booking..." : "Book appointment"}
                                </button>
                                <Link
                                    to="/appointments"
                                    className={`flex items-center justify-center rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft ${focusRing}`}
                                >
                                    Cancel
                                </Link>
                            </div>

                            <p className="mt-3 hidden text-center text-[11px] text-ink-muted lg:block">
                                Tip: press Ctrl / Cmd + Enter to book
                            </p>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}