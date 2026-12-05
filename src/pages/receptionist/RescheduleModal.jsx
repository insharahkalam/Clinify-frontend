import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowRight, CalendarClock, CalendarDays, Clock, Loader2, Stethoscope } from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg, formatDay, formatTime, shiftDate, todayStr } from "../../utils/format";
import Modal from "../../components/Modal";
import SlotPicker from "../../components/SlotPicker";

const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";

// Some doctor names are saved with "Dr." already, so strip it before adding our own prefix
const cleanDoctor = (name = "") => name.replace(/^\s*dr\.?\s+/i, "").trim();

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

export default function RescheduleModal({ appointment, onClose, onDone }) {
    const [date, setDate] = useState(appointment.date);
    const [slot, setSlot] = useState("");
    const [saving, setSaving] = useState(false);

    const today = todayStr();
    const patientName = appointment.patient?.user?.name;
    const unchanged = date === appointment.date && slot === appointment.timeSlot;

    const dateChips = [
        { label: "Today", value: today },
        { label: "Tomorrow", value: shiftDate(today, 1) },
        { label: "In 2 days", value: shiftDate(today, 2) },
        { label: "Next week", value: shiftDate(today, 7) },
    ];

    const submit = async () => {
        if (!slot) return toast.error("Please select a new time slot");
        setSaving(true);
        try {
            await api.put(ENDPOINTS.appointments.reschedule(appointment._id), { date, timeSlot: slot });
            toast.success("Appointment rescheduled");
            onDone();
        } catch (e) {
            toast.error(errMsg(e));
        } finally {
            setSaving(false);
        }
    };

    const pickDate = (value) => {
        setDate(value);
        setSlot("");
    };

    // Ctrl / Cmd + Enter saves from anywhere in the modal
    const onKey = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && slot && !saving) {
            e.preventDefault();
            submit();
        }
    };

    return (
        <Modal title="Reschedule appointment" onClose={() => !saving && onClose()}>
            <div onKeyDown={onKey} className="flex max-h-[calc(100dvh-10rem)] flex-col animate-fade-up">
                <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1">
                    {/* who and what */}
                    <div className="flex items-center gap-3 rounded-xl bg-section p-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm">
                            {initials(patientName)}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{patientName || "—"}</p>
                            <p className="flex items-center gap-1.5 truncate text-xs text-ink-secondary">
                                <Stethoscope size={12} className="shrink-0" />
                                {appointment.doctor?.name ? `Dr. ${cleanDoctor(appointment.doctor.name)}` : "—"}
                            </p>
                        </div>
                    </div>

                    {/* from -> to */}
                    <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                        <div className="rounded-xl border border-line bg-card px-3.5 py-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Current</p>
                            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
                                <CalendarDays size={14} className="shrink-0 text-ink-muted" />
                                {formatDay(appointment.date)}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-secondary">
                                <Clock size={12} className="shrink-0" />
                                {formatTime(appointment.timeSlot)}
                            </p>
                        </div>

                        <ArrowRight size={18} className={`shrink-0 transition ${slot ? "text-primary" : "text-placeholder"}`} />

                        <div
                            className={`rounded-xl border px-3.5 py-3 transition ${slot ? "border-primary bg-lavender-light" : "border-dashed border-lavender-medium bg-card"
                                }`}
                        >
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-lavender-deep">New</p>
                            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
                                <CalendarDays size={14} className="shrink-0 text-lavender-dark" />
                                {formatDay(date)}
                            </p>
                            <p className={`mt-0.5 flex items-center gap-1.5 text-xs ${slot ? "font-medium text-lavender-deep" : "text-ink-muted"}`}>
                                <Clock size={12} className="shrink-0" />
                                {slot ? formatTime(slot) : "Pick a time"}
                            </p>
                        </div>
                    </div>

                    {/* date */}
                    <div className="mt-5">
                        <span className="mb-2 block text-sm font-medium text-ink/90">New date</span>
                        <div className="mb-3 flex flex-wrap gap-2">
                            {dateChips.map((c) => {
                                const on = date === c.value;
                                return (
                                    <button
                                        key={c.label}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => pickDate(c.value)}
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
                            value={date}
                            onChange={(e) => pickDate(e.target.value)}
                            className="w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm text-ink outline-none transition hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15 sm:max-w-xs"
                        />
                    </div>

                    {/* time */}
                    <p className="mb-2 mt-5 text-sm font-medium text-ink/90">New time</p>
                    <SlotPicker
                        doctorId={appointment.doctor?._id}
                        date={date}
                        value={slot}
                        onChange={setSlot}
                        ignoreId={appointment._id}
                    />

                    {slot && unchanged && (
                        <p className="mt-3 rounded-lg bg-warning-bg px-3.5 py-2 text-xs font-medium text-warning">
                            This is the same date and time as the current appointment.
                        </p>
                    )}
                </div>
                {/* actions */}
                <div className="flex shrink-0 items-center justify-end gap-3 border-t border-line pt-4">
                    <button
                        onClick={onClose}
                        disabled={saving}
                        className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={submit}
                        disabled={saving || !slot}
                        className={`inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${focusRing}`}
                    >
                        {saving ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} />}
                        {saving ? "Saving..." : "Reschedule"}
                    </button>
                </div>
            </div>
        </Modal>
    );
}