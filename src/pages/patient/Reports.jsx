import { FileImage, FlaskConical, FolderOpen, ScanLine, ShieldCheck } from "lucide-react";
import ReportsPanel from "../../components/ReportsPanel";

const delay = (ms) => ({ animationDelay: `${ms}ms` });

const TYPES = [
    { icon: FlaskConical, label: "Lab reports", tone: "bg-success-bg text-success" },
    { icon: FileImage, label: "X-rays", tone: "bg-info-bg text-info" },
    { icon: ScanLine, label: "Scans", tone: "bg-lavender-light text-lavender-deep" },
];

export default function Reports() {
    return (
        <div className="mx-auto max-w-6xl pb-10">
            {/* ---------- Header ---------- */}
            <div className="animate-fade-up mb-6 flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-hover">
                    <FolderOpen size={22} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-ink">My Reports</h1>
                    <p className="mt-0.5 text-sm text-ink-secondary">Lab reports, X-rays and scans, all stored safely here</p>
                </div>
            </div>

            {/* ---------- Info strip ---------- */}
            <div
                className="animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line-light bg-card px-5 py-4 shadow-card"
                style={delay(60)}
            >
                <div className="flex flex-wrap items-center gap-2.5">
                    {TYPES.map(({ icon: Icon, label, tone }) => (
                        <span
                            key={label}
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:-translate-y-0.5 ${tone}`}
                        >
                            <Icon size={14} />
                            {label}
                        </span>
                    ))}
                </div>
                <p className="inline-flex items-center gap-2 text-xs text-ink-secondary">
                    <ShieldCheck size={15} className="text-success" />
                    Your reports are private and only visible to you and your doctors.
                </p>
            </div>

            {/* ---------- Panel ---------- */}
            <div className="animate-fade-up" style={delay(120)}>
                <ReportsPanel />
            </div>
        </div>
    );
}