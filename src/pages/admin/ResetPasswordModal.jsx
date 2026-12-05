import { useState } from "react";
import toast from "react-hot-toast";
import { AlertCircle, Check, Copy, Eye, EyeOff, Info, KeyRound, Loader2, Lock, RefreshCw } from "lucide-react";
import api from "../../api/axios";
import { ENDPOINTS } from "../../api/endpoints";
import { errMsg } from "../../utils/format";
import Modal from "../../components/Modal";

const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const MIN_LENGTH = 8;

const generate = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    const bytes = new Uint32Array(10);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (n) => chars[n % chars.length]).join("");
};

function initials(name = "") {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
}

function strengthOf(pw) {
    if (!pw) return null;
    if (pw.length < MIN_LENGTH) return { label: "Too short", bar: "bg-danger", text: "text-danger", level: 1 };
    const mixed = /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw);
    if (pw.length >= 10 && mixed) return { label: "Strong", bar: "bg-success", text: "text-success", level: 3 };
    return { label: "Okay", bar: "bg-warning", text: "text-warning", level: 2 };
}

export default function ResetPasswordModal({ staff, onClose }) {
    const [password, setPassword] = useState("");
    const [show, setShow] = useState(false);
    const [copied, setCopied] = useState(false);
    const [touched, setTouched] = useState(false);
    const [saving, setSaving] = useState(false);

    const tooShort = password.length < MIN_LENGTH;
    const error = (touched || password.length > 0) && tooShort ? `Use at least ${MIN_LENGTH} characters` : null;
    const strength = strengthOf(password);

    const fillRandom = () => {
        setPassword(generate());
        setShow(true);
        setTouched(true);
        setCopied(false);
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(password);
            setCopied(true);
            toast.success("Password copied");
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy");
        }
    };

    const submit = async (e) => {
        e.preventDefault();
        setTouched(true);
        if (tooShort) return toast.error(`Password must be at least ${MIN_LENGTH} characters`);
        setSaving(true);
        try {
            const { data } = await api.put(ENDPOINTS.admin.staffPassword(staff._id), { password });
            toast.success(data.message);
            onClose();
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal title="Reset password" onClose={() => !saving && onClose()}>
            <form onSubmit={submit} noValidate className="animate-fade-up space-y-4">
                {/* who */}
                <div className="flex items-center gap-3 rounded-xl bg-section p-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-sm font-bold text-white shadow-sm">
                        {initials(staff.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{staff.name}</p>
                        <p className="truncate text-xs text-ink-secondary">{staff.email}</p>
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lavender-light text-lavender-deep">
                        <KeyRound size={16} />
                    </span>
                </div>

                {/* field */}
                <div>
                    <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-ink/90">
                        New password
                    </label>
                    <div
                        className={`flex items-center gap-2.5 rounded-xl border bg-card px-3.5 transition focus-within:ring-4 ${error
                                ? "border-danger/60 bg-danger-bg/40 focus-within:border-danger focus-within:ring-danger/15"
                                : "border-input-line hover:border-lavender-medium focus-within:border-focus focus-within:ring-primary/15"
                            }`}
                    >
                        <Lock size={16} className="shrink-0 text-placeholder" />
                        <input
                            id="new-password"
                            type={show ? "text" : "password"}
                            autoComplete="new-password"
                            autoFocus
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                setCopied(false);
                            }}
                            onBlur={() => setTouched(true)}
                            placeholder={`At least ${MIN_LENGTH} characters`}
                            className="w-full bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-placeholder"
                        />
                        {password && (
                            <button
                                type="button"
                                onClick={copy}
                                aria-label="Copy password"
                                title="Copy password"
                                className={`shrink-0 rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
                            >
                                {copied ? <Check size={15} className="text-success" /> : <Copy size={15} />}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShow((v) => !v)}
                            aria-label={show ? "Hide password" : "Show password"}
                            title={show ? "Hide password" : "Show password"}
                            className={`shrink-0 rounded-md p-1.5 text-ink-muted transition hover:bg-lavender-light hover:text-lavender-deep ${focusRing}`}
                        >
                            {show ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                    </div>

                    {error && (
                        <p className="mt-1.5 flex items-center gap-1 text-xs text-danger">
                            <AlertCircle size={12} /> {error}
                        </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={fillRandom}
                            className={`inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-lavender-deep transition hover:underline ${focusRing}`}
                        >
                            <RefreshCw size={12} /> Generate a random password
                        </button>
                        {strength && <span className={`text-xs font-semibold ${strength.text}`}>{strength.label}</span>}
                    </div>

                    {strength && (
                        <div className="mt-1.5 flex gap-1.5">
                            {[1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i <= strength.level ? strength.bar : "bg-lavender-light"}`}
                                />
                            ))}
                        </div>
                    )}
                </div>

                <p className="flex items-start gap-2.5 rounded-xl border border-info/30 bg-info-bg px-3.5 py-3 text-xs text-ink">
                    <Info size={15} className="mt-0.5 shrink-0 text-info" />
                    You will need to tell {staff.name} this password yourself. It is not sent to them automatically.
                </p>

                <div className="flex justify-end gap-3 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-semibold text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                    >
                        Cancel
                    </button>
                    <button
                        disabled={saving || tooShort}
                        className={`inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${focusRing}`}
                    >
                        {saving ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                        {saving ? "Resetting..." : "Reset password"}
                    </button>
                </div>
            </form>
        </Modal>
    );
}