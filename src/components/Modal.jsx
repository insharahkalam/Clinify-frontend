import { X } from "lucide-react";

export default function Modal({ title, onClose, children }) {
    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-3 sm:p-4 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_20px_60px_rgba(69,64,82,0.20)]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Fixed Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4 sm:px-6">
                    <h3 className="text-lg font-semibold text-ink">
                        {title}
                    </h3>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-ink/50 transition hover:bg-page hover:text-ink"
                        aria-label="Close"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Scrollable Content */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
                    {children}
                </div>
            </div>
        </div>
    );
}
