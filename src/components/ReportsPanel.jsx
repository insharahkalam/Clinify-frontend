import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
    AlertTriangle,
    ArrowDownUp,
    Bone,
    CalendarDays,
    Check,
    ChevronDown,
    CloudUpload,
    Download,
    Eye,
    FileText,
    FlaskConical,
    FolderOpen,
    HardDrive,
    Image as ImageIcon,
    LayoutGrid,
    List,
    Loader2,
    RefreshCw,
    ScanLine,
    Search,
    Trash2,
    Upload,
    User,
    X,
} from "lucide-react";
import api from "../api/axios";
import { ENDPOINTS } from "../api/endpoints";
import { useAuth } from "../context/AuthContext";
import { errMsg, formatDate, formatBytes } from "../utils/format";
import { downloadReport } from "../utils/reportFile";
import Modal from "./Modal";
import ReportViewer from "./ReportViewer";

/* ------------------------------------------------------------------ */
/*  Config                                                             */
/* ------------------------------------------------------------------ */
const MAX_MB = 5;
const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf";
const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp", "pdf"];
const NOTES_MAX = 500;
const CATEGORIES = [
    ["lab_report", "Lab report"],
    ["xray", "X-ray"],
    ["scan", "Scan"],
    ["other", "Other"],
];
// icon + colour per category
const CAT = {
    lab_report: { icon: FlaskConical, tone: "bg-success-bg text-success" },
    xray: { icon: Bone, tone: "bg-info-bg text-info" },
    scan: { icon: ScanLine, tone: "bg-lavender-light text-lavender-deep" },
    other: { icon: FileText, tone: "bg-warning-bg text-warning" },
};
const SORTS = [
    ["newest", "Newest first"],
    ["oldest", "Oldest first"],
    ["name", "Name (A–Z)"],
    ["size", "Largest first"],
];
const VIEW_KEY = "reports:view";
const label = (c) => CATEGORIES.find(([k]) => k === c)?.[1] || "Other";
const initial = { title: "", category: "lab_report", notes: "" };

/* ------------------------------------------------------------------ */
/*  Theme helpers (MediSync tokens)                                    */
/* ------------------------------------------------------------------ */
const card = "rounded-2xl border border-line-light bg-card shadow-card";
const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25";
const delay = (ms) => ({ animationDelay: `${ms}ms` });
const iconBtn = `grid h-9 w-9 place-items-center rounded-xl border border-input-line bg-card text-ink-secondary transition hover:border-lavender-medium hover:bg-lavender-soft hover:text-lavender-deep active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`;
const inputCls =
    "w-full rounded-xl border border-input-line bg-card px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-placeholder hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15";

const isTyping = (el) =>
    el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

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
/*  Small pieces                                                       */
/* ------------------------------------------------------------------ */
function MiniStat({ icon: Icon, label: text, value, tone }) {
    const shown = useCountUp(value);
    return (
        <div className="flex items-center gap-3 px-5 py-4">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                <Icon size={18} />
            </div>
            <div className="min-w-0">
                <p className="truncate text-xl font-bold leading-tight tabular-nums text-ink">{shown}</p>
                <p className="truncate text-xs font-medium text-ink-secondary">{text}</p>
            </div>
        </div>
    );
}

function SkeletonList({ layout = "list" }) {
    if (layout === "grid") {
        return (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((i) => (
                    <div key={i} className={`${card} animate-pulse space-y-3 p-4`}>
                        <div className="h-12 w-12 rounded-xl bg-lavender-light/70" />
                        <div className="h-3.5 w-2/3 rounded bg-lavender-light/70" />
                        <div className="h-3 w-1/2 rounded bg-lavender-light/50" />
                        <div className="h-9 w-full rounded-xl bg-lavender-light/50" />
                    </div>
                ))}
            </div>
        );
    }
    return (
        <div className="space-y-3">
            {[0, 1, 2].map((i) => (
                <div key={i} className={`${card} flex animate-pulse items-center gap-4 p-4`}>
                    <div className="h-12 w-12 rounded-xl bg-lavender-light/70" />
                    <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-1/3 rounded bg-lavender-light/70" />
                        <div className="h-3 w-1/2 rounded bg-lavender-light/50" />
                    </div>
                    <div className="h-9 w-24 rounded-xl bg-lavender-light/50" />
                </div>
            ))}
        </div>
    );
}

/** Highlights the part of `text` that matches the search query. */
function Highlight({ text = "", query }) {
    const q = query.trim();
    if (!q) return text;
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i === -1) return text;
    return (
        <>
            {text.slice(0, i)}
            <mark className="rounded bg-lavender-medium/70 px-0.5 text-ink">{text.slice(i, i + q.length)}</mark>
            {text.slice(i + q.length)}
        </>
    );
}

function ReportRow({ r, layout, query, fresh, canDelete, downloading, index, onView, onDownload, onDelete }) {
    const [notesOpen, setNotesOpen] = useState(false);
    const isPdf = r.file?.format === "pdf";
    const Icon = isPdf ? FileText : ImageIcon;
    const cat = CAT[r.category] || CAT.other;
    const longNotes = (r.notes?.length || 0) > 80;
    const grid = layout === "grid";

    const onKeyDown = (e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onView();
        }
        if ((e.key === "Delete" || e.key === "Backspace") && canDelete) {
            e.preventDefault();
            onDelete();
        }
    };

    return (
        <div
            tabIndex={0}
            onKeyDown={onKeyDown}
            onDoubleClick={onView}
            style={delay(Math.min(index, 8) * 50)}
            className={`${card} animate-fade-up group relative transition duration-300 hover:-translate-y-0.5 hover:border-lavender-medium hover:shadow-hover ${focusRing} ${fresh ? "ring-2 ring-primary/50 ring-offset-2" : ""
                } ${grid ? "flex flex-col gap-3 p-4" : "flex flex-wrap items-center gap-x-5 gap-y-3 p-4"}`}
        >
            {fresh && (
                <span className="absolute -top-2.5 right-4 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-primary shadow">
                    New
                </span>
            )}

            <button
                type="button"
                onClick={onView}
                tabIndex={-1}
                className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl transition duration-200 group-hover:-rotate-3 group-hover:scale-105 ${cat.tone}`}
                aria-label={`View ${r.title}`}
            >
                <Icon size={20} />
                <span className="absolute -bottom-1.5 rounded-md bg-card px-1.5 text-[9px] font-bold uppercase tracking-wide text-lavender-deep ring-1 ring-line">
                    {isPdf ? "PDF" : "IMG"}
                </span>
            </button>

            <div className={`min-w-0 ${grid ? "flex-1" : "flex-1 basis-56"}`}>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={onView}
                        tabIndex={-1}
                        className="truncate text-left text-sm font-semibold text-ink transition hover:text-lavender-deep"
                    >
                        <Highlight text={r.title} query={query} />
                    </button>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cat.tone}`}>
                        {label(r.category)}
                    </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-1" title={r.createdAt ? new Date(r.createdAt).toLocaleString() : ""}>
                        <CalendarDays size={12} /> {formatDate(r.createdAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <HardDrive size={12} /> {formatBytes(r.file?.bytes)}
                    </span>
                    {r.uploadedBy?.name && (
                        <span className="inline-flex items-center gap-1">
                            <User size={12} /> <Highlight text={r.uploadedBy.name} query={query} />
                        </span>
                    )}
                </div>

                {r.notes && (
                    <div className="mt-1.5 text-xs italic text-ink-muted">
                        <p className={notesOpen ? "whitespace-pre-line" : "line-clamp-1"}>
                            "<Highlight text={r.notes} query={query} />"
                        </p>
                        {longNotes && (
                            <button
                                type="button"
                                onClick={() => setNotesOpen((o) => !o)}
                                className="mt-0.5 inline-flex items-center gap-0.5 font-medium not-italic text-lavender-deep hover:underline"
                            >
                                {notesOpen ? "Show less" : "Show more"}
                                <ChevronDown size={12} className={`transition-transform ${notesOpen ? "rotate-180" : ""}`} />
                            </button>
                        )}
                    </div>
                )}
            </div>

            <div className={`flex items-center gap-2 ${grid ? "border-t border-line-light pt-3" : ""}`}>
                <button
                    type="button"
                    onClick={onView}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-on-primary shadow-md shadow-primary/25 transition hover:bg-primary-hover active:scale-95 active:bg-primary-active ${grid ? "flex-1" : ""
                        } ${focusRing}`}
                >
                    <Eye size={14} /> View
                </button>
                <button type="button" onClick={onDownload} disabled={downloading} className={iconBtn} aria-label="Download" title="Download">
                    {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                </button>
                {canDelete && (
                    <button
                        type="button"
                        onClick={onDelete}
                        className={`grid h-9 w-9 place-items-center rounded-xl border border-danger/25 bg-card text-danger transition hover:bg-danger-bg active:scale-95 ${focusRing}`}
                        aria-label="Delete"
                        title="Delete"
                    >
                        <Trash2 size={15} />
                    </button>
                )}
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Main                                                               */
/* ------------------------------------------------------------------ */
export default function ReportsPanel({ patientId, readOnly = false }) {
    const { user } = useAuth();
    const fileRef = useRef(null);
    const searchRef = useRef(null);
    const freshTimer = useRef(null);

    const [items, setItems] = useState(null);
    const [form, setForm] = useState(initial);
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [target, setTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [viewing, setViewing] = useState(null);
    const [dragOver, setDragOver] = useState(false);
    const [filter, setFilter] = useState("all");
    const [query, setQuery] = useState("");
    const [sort, setSort] = useState("newest");
    const [layout, setLayout] = useState("list");
    const [formOpen, setFormOpen] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [downloadingId, setDownloadingId] = useState(null);
    const [freshIds, setFreshIds] = useState(() => new Set());

    /* ---------- data ---------- */
    const load = useCallback(
        () =>
            api
                .get(ENDPOINTS.reports.base, { params: patientId ? { patientId } : {} })
                .then(({ data }) => {
                    setItems(data);
                    return data;
                })
                .catch((e) => {
                    toast.error(errMsg(e));
                    setItems((prev) => prev || []);
                    return null;
                }),
        [patientId]
    );

    useEffect(() => {
        setItems(null);
        load();
    }, [load]);

    useEffect(() => () => clearTimeout(freshTimer.current), []);

    const refresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    /* ---------- remembered list / grid choice ---------- */
    useEffect(() => {
        try {
            const saved = localStorage.getItem(VIEW_KEY);
            if (saved === "grid" || saved === "list") setLayout(saved);
        } catch {
            /* storage blocked, ignore */
        }
    }, []);

    const changeLayout = (v) => {
        setLayout(v);
        try {
            localStorage.setItem(VIEW_KEY, v);
        } catch {
            /* ignore */
        }
    };

    /* ---------- file handling ---------- */
    const clearFile = () => {
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
    };

    const acceptFile = (f) => {
        if (!f) return clearFile();
        const ext = f.name.split(".").pop()?.toLowerCase();
        if (!ALLOWED_EXT.includes(ext)) {
            toast.error("Only JPG, PNG, WebP or PDF files are allowed");
            return clearFile();
        }
        if (f.size > MAX_MB * 1024 * 1024) {
            toast.error(`File must be smaller than ${MAX_MB} MB`);
            return clearFile();
        }
        setFile(f);
        setFormOpen(true);
        setForm((p) => (p.title ? p : { ...p, title: f.name.replace(/\.[^.]+$/, "").slice(0, 100) }));
    };

    const pickFile = (e) => acceptFile(e.target.files?.[0]);

    const onDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        acceptFile(e.dataTransfer.files?.[0]);
    };

    const previewUrl = useMemo(
        () => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null),
        [file]
    );
    useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

    /* paste a screenshot / image straight into the form (Ctrl + V) */
    useEffect(() => {
        if (readOnly || uploading) return;
        const onPaste = (e) => {
            const f = e.clipboardData?.files?.[0];
            if (!f) return;
            e.preventDefault();
            acceptFile(f);
            toast.success("File taken from clipboard");
        };
        window.addEventListener("paste", onPaste);
        return () => window.removeEventListener("paste", onPaste);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [readOnly, uploading]);

    /* press "/" anywhere to jump to search */
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "/" && !isTyping(document.activeElement)) {
                e.preventDefault();
                searchRef.current?.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    /* ---------- actions ---------- */
    const resetForm = () => {
        setForm(initial);
        clearFile();
    };

    const upload = async (e) => {
        e.preventDefault();
        if (!file) return toast.error("Pick a file first");
        if (!form.title.trim()) return toast.error("Enter a title for the report");

        const fd = new FormData();
        fd.append("title", form.title.trim());
        fd.append("category", form.category);
        if (form.notes.trim()) fd.append("notes", form.notes.trim());
        if (patientId) fd.append("patientId", patientId);
        fd.append("file", file);

        const before = new Set((items || []).map((r) => r._id));
        setUploading(true);
        setProgress(0);
        try {
            await api.post(ENDPOINTS.reports.base, fd, {
                onUploadProgress: (ev) => {
                    if (ev.total) setProgress(Math.round((ev.loaded * 100) / ev.total));
                },
            });
            toast.success("Report uploaded");
            resetForm();
            const data = await load();
            if (data) {
                setFilter("all");
                setQuery("");
                setFreshIds(new Set(data.filter((r) => !before.has(r._id)).map((r) => r._id)));
                clearTimeout(freshTimer.current);
                freshTimer.current = setTimeout(() => setFreshIds(new Set()), 4000);
            }
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    const download = async (r) => {
        setDownloadingId(r._id);
        try {
            await downloadReport(r._id, r.file?.originalName);
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setDownloadingId(null);
        }
    };

    const remove = async () => {
        setDeleting(true);
        try {
            await api.delete(ENDPOINTS.reports.remove(target._id));
            toast.success("Report deleted");
            setItems((prev) => (prev || []).filter((r) => r._id !== target._id));
            setTarget(null);
            load();
        } catch (err) {
            toast.error(errMsg(err));
        } finally {
            setDeleting(false);
        }
    };

    const canDelete = (r) => user.role === "receptionist" || (r.uploadedBy?._id || r.uploadedBy) === user.id;

    /* ---------- derived ---------- */
    const counts = useMemo(() => {
        const c = { all: items?.length || 0 };
        (items || []).forEach((r) => (c[r.category] = (c[r.category] || 0) + 1));
        return c;
    }, [items]);

    const totalBytes = useMemo(() => (items || []).reduce((s, r) => s + (r.file?.bytes || 0), 0), [items]);

    useEffect(() => {
        if (filter !== "all" && !counts[filter]) setFilter("all");
    }, [counts, filter]);

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        let list = items || [];
        if (filter !== "all") list = list.filter((r) => r.category === filter);
        if (q) {
            list = list.filter((r) =>
                [r.title, r.notes, label(r.category), r.uploadedBy?.name, r.file?.originalName]
                    .filter(Boolean)
                    .some((s) => String(s).toLowerCase().includes(q))
            );
        }
        const time = (r) => new Date(r.createdAt || 0).getTime();
        const sorters = {
            newest: (a, b) => time(b) - time(a),
            oldest: (a, b) => time(a) - time(b),
            name: (a, b) => (a.title || "").localeCompare(b.title || ""),
            size: (a, b) => (b.file?.bytes || 0) - (a.file?.bytes || 0),
        };
        return [...list].sort(sorters[sort]);
    }, [items, filter, query, sort]);

    const FileIcon = file?.type === "application/pdf" ? FileText : ImageIcon;
    const dirty = Boolean(file || form.title || form.notes);
    const notesNearLimit = form.notes.length > NOTES_MAX - 50;
    const filtersActive = filter !== "all" || query.trim();

    return (
        <div className="space-y-6">
            {/* ---------- stats strip ---------- */}
            {items && items.length > 0 && (
                <div
                    className={`${card} animate-fade-up grid grid-cols-2 divide-line-light sm:grid-cols-3 sm:divide-x lg:grid-cols-5`}
                >
                    <MiniStat icon={FolderOpen} label="Total reports" value={items.length} tone="bg-lavender-light text-lavender-deep" />
                    <MiniStat icon={FlaskConical} label="Lab reports" value={counts.lab_report || 0} tone={CAT.lab_report.tone} />
                    <MiniStat icon={Bone} label="X-rays" value={counts.xray || 0} tone={CAT.xray.tone} />
                    <MiniStat icon={ScanLine} label="Scans" value={counts.scan || 0} tone={CAT.scan.tone} />
                    <MiniStat icon={HardDrive} label="Storage used" value={formatBytes(totalBytes)} tone="bg-warning-bg text-warning" />
                </div>
            )}

            {/* ---------- upload form ---------- */}
            {!readOnly && (
                <form onSubmit={upload} className={`${card} animate-fade-up overflow-hidden`} style={delay(60)}>
                    <button
                        type="button"
                        onClick={() => setFormOpen((o) => !o)}
                        aria-expanded={formOpen}
                        className={`flex w-full items-center gap-3 bg-section/60 px-6 py-4 text-left transition hover:bg-section ${formOpen ? "border-b border-line-light" : ""
                            } ${focusRing}`}
                    >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ai-gradient text-white shadow-sm">
                            <Upload size={18} />
                        </div>
                        <div className="flex-1">
                            <h2 className="font-semibold text-ink">Upload a new report</h2>
                            <p className="text-xs text-ink-muted">
                                {formOpen
                                    ? "Drag and drop, browse, or paste with Ctrl + V"
                                    : dirty
                                        ? "You have an unfinished report. Click to open the form"
                                        : "Click to open"}
                            </p>
                        </div>
                        <ChevronDown
                            size={18}
                            className={`text-ink-muted transition-transform duration-300 ${formOpen ? "rotate-180" : ""}`}
                        />
                    </button>

                    <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${formOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                        <div className="overflow-hidden">
                            <div className="grid gap-6 p-6 lg:grid-cols-5">
                                {/* left: dropzone / file */}
                                <div className="lg:col-span-2">
                                    {!file ? (
                                        <label
                                            tabIndex={0}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    fileRef.current?.click();
                                                }
                                            }}
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setDragOver(true);
                                            }}
                                            onDragLeave={() => setDragOver(false)}
                                            onDrop={onDrop}
                                            className={`flex h-full min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${focusRing} ${dragOver
                                                    ? "scale-[1.01] border-primary bg-lavender-light/70"
                                                    : "border-lavender-medium bg-section/60 hover:border-primary/60 hover:bg-section"
                                                }`}
                                        >
                                            <div
                                                className={`grid h-14 w-14 place-items-center rounded-full bg-card text-primary shadow-card ring-1 ring-line transition duration-300 ${dragOver ? "-translate-y-1.5 scale-110" : "animate-float"
                                                    }`}
                                            >
                                                <CloudUpload size={24} />
                                            </div>
                                            <p className="text-sm font-semibold text-ink">
                                                {dragOver ? (
                                                    "Drop it and we will take the file"
                                                ) : (
                                                    <>
                                                        Drop a file here or <span className="text-lavender-deep underline-offset-2 hover:underline">browse</span>
                                                    </>
                                                )}
                                            </p>
                                            <p className="text-xs text-ink-muted">JPG, PNG, WebP or PDF · max {MAX_MB} MB</p>
                                            <input ref={fileRef} type="file" accept={ACCEPT} onChange={pickFile} className="hidden" />
                                        </label>
                                    ) : (
                                        <div className="flex h-full min-h-[220px] flex-col justify-between gap-4 rounded-2xl border border-lavender-medium bg-lavender-light/40 p-4">
                                            <div className="flex items-start gap-3">
                                                {previewUrl ? (
                                                    <a
                                                        href={previewUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        title="View the full image"
                                                        className={`group/preview relative h-20 w-20 shrink-0 overflow-hidden rounded-xl ring-1 ring-line ${focusRing}`}
                                                    >
                                                        <img src={previewUrl} alt="" className="h-full w-full object-cover transition-transform group-hover/preview:scale-110" />
                                                        <span className="absolute inset-0 grid place-items-center bg-ink/40 text-white opacity-0 transition-opacity group-hover/preview:opacity-100">
                                                            <Eye size={16} />
                                                        </span>
                                                    </a>
                                                ) : (
                                                    <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-card text-lavender-deep ring-1 ring-line">
                                                        <FileIcon size={28} />
                                                    </div>
                                                )}
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
                                                    <p className="mt-0.5 text-xs text-ink-secondary">
                                                        {formatBytes(file.size)} · {uploading ? `${progress}% uploaded` : "ready to upload"}
                                                    </p>
                                                </div>
                                                {!uploading && (
                                                    <button type="button" onClick={clearFile} className={iconBtn} aria-label="Remove file" title="Remove file">
                                                        <X size={15} />
                                                    </button>
                                                )}
                                            </div>

                                            {uploading ? (
                                                <div>
                                                    <div className="h-2 overflow-hidden rounded-full bg-card">
                                                        <div
                                                            className="h-full rounded-full bg-gradient-to-r from-ai-start to-primary transition-[width] duration-200"
                                                            style={{ width: `${progress}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => fileRef.current?.click()}
                                                    className={`rounded-xl border border-input-line bg-card px-3 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                                                >
                                                    Choose a different file
                                                </button>
                                            )}
                                            <input ref={fileRef} type="file" accept={ACCEPT} onChange={pickFile} className="hidden" />
                                        </div>
                                    )}
                                </div>

                                {/* right: details */}
                                <div className="space-y-5 lg:col-span-3">
                                    <div>
                                        <span className="mb-2 block text-sm font-medium text-ink/90">Category</span>
                                        <div role="radiogroup" aria-label="Category" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            {CATEGORIES.map(([k, v]) => {
                                                const CatIcon = CAT[k].icon;
                                                const active = form.category === k;
                                                return (
                                                    <button
                                                        key={k}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={active}
                                                        onClick={() => setForm({ ...form, category: k })}
                                                        className={`relative flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition active:scale-[0.98] ${focusRing} ${active
                                                                ? "border-primary bg-lavender-light text-lavender-deep shadow-sm"
                                                                : "border-input-line bg-card text-ink-secondary hover:border-lavender-medium hover:bg-lavender-soft"
                                                            }`}
                                                    >
                                                        <CatIcon size={16} className={active ? "text-primary" : "text-placeholder"} />
                                                        {v}
                                                        {active && (
                                                            <span className="ml-auto grid h-4 w-4 place-items-center rounded-full bg-primary text-white">
                                                                <Check size={10} strokeWidth={3} />
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <label className="block">
                                        <span className="mb-1.5 block text-sm font-medium text-ink/90">Title</span>
                                        <input
                                            className={inputCls}
                                            placeholder="e.g. CBC blood test"
                                            maxLength={100}
                                            value={form.title}
                                            onChange={(e) => setForm({ ...form, title: e.target.value })}
                                        />
                                    </label>

                                    <label className="block">
                                        <span className="mb-1.5 flex items-center justify-between text-sm font-medium text-ink/90">
                                            <span>
                                                Notes <span className="font-normal text-ink-muted">(optional)</span>
                                            </span>
                                            <span className={`text-xs font-normal transition-colors ${notesNearLimit ? "text-warning" : "text-ink-muted"}`}>
                                                {form.notes.length}/{NOTES_MAX}
                                            </span>
                                        </span>
                                        <textarea
                                            rows={2}
                                            maxLength={NOTES_MAX}
                                            placeholder="Anything the doctor should know..."
                                            value={form.notes}
                                            onChange={(e) => {
                                                setForm({ ...form, notes: e.target.value });
                                                e.target.style.height = "auto";
                                                e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
                                            }}
                                            className={`${inputCls} resize-none`}
                                        />
                                    </label>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 border-t border-line-light bg-section/50 px-6 py-4">
                                {dirty && !uploading && (
                                    <button
                                        type="button"
                                        onClick={resetForm}
                                        className={`rounded-xl px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-card hover:text-ink ${focusRing}`}
                                    >
                                        Reset
                                    </button>
                                )}
                                <button
                                    disabled={uploading || !file}
                                    className={`relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary shadow-md shadow-primary/30 transition hover:bg-primary-hover active:scale-[0.98] active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${focusRing}`}
                                >
                                    {uploading && (
                                        <span
                                            className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-200"
                                            style={{ width: `${progress}%` }}
                                        />
                                    )}
                                    <span className="relative inline-flex items-center gap-2">
                                        {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                                        {uploading ? `Uploading... ${progress}%` : "Upload"}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
            )}

            {/* ---------- list ---------- */}
            {!items ? (
                <SkeletonList layout={layout} />
            ) : items.length === 0 ? (
                <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-16 text-center">
                    <div className="animate-float flex h-16 w-16 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                        <FolderOpen size={28} />
                    </div>
                    <h3 className="font-semibold text-ink">No reports yet</h3>
                    <p className="max-w-xs text-sm text-ink-secondary">Uploaded reports will appear here.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* toolbar */}
                    <div className={`${card} animate-fade-up space-y-3 p-3`} style={delay(120)}>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative min-w-0 flex-1 basis-60">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-placeholder" />
                                <input
                                    ref={searchRef}
                                    type="search"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === "Escape" && (setQuery(""), e.currentTarget.blur())}
                                    placeholder="Search by title, notes or name..."
                                    className="h-10 w-full rounded-xl border border-input-line bg-section/60 pl-9 pr-16 text-sm text-ink outline-none transition placeholder:text-placeholder focus:border-focus focus:bg-card focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
                                />
                                {query ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setQuery("");
                                            searchRef.current?.focus();
                                        }}
                                        className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-ink-muted hover:bg-lavender-soft hover:text-ink"
                                        aria-label="Clear search"
                                    >
                                        <X size={14} />
                                    </button>
                                ) : (
                                    <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-line bg-card px-1.5 text-[10px] font-medium text-ink-muted">
                                        /
                                    </kbd>
                                )}
                            </div>

                            <label className="relative">
                                <span className="sr-only">Sort</span>
                                <ArrowDownUp size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-placeholder" />
                                <select
                                    value={sort}
                                    onChange={(e) => setSort(e.target.value)}
                                    className="h-10 cursor-pointer appearance-none rounded-xl border border-input-line bg-card pl-8 pr-8 text-sm text-ink-secondary outline-none transition hover:border-lavender-medium focus:border-focus focus:ring-4 focus:ring-primary/15"
                                >
                                    {SORTS.map(([k, v]) => (
                                        <option key={k} value={k}>
                                            {v}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-placeholder" />
                            </label>

                            <div className="flex rounded-xl bg-section p-1" role="group" aria-label="Layout">
                                {[
                                    ["list", List, "List"],
                                    ["grid", LayoutGrid, "Grid"],
                                ].map(([k, Ico, name]) => (
                                    <button
                                        key={k}
                                        type="button"
                                        onClick={() => changeLayout(k)}
                                        aria-pressed={layout === k}
                                        title={name}
                                        className={`grid h-8 w-8 place-items-center rounded-lg transition ${focusRing} ${layout === k ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:text-ink"
                                            }`}
                                    >
                                        <Ico size={15} />
                                    </button>
                                ))}
                            </div>

                            <button type="button" onClick={refresh} disabled={refreshing} className={iconBtn} aria-label="Refresh" title="Refresh">
                                <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5 rounded-xl bg-section p-1">
                                {[["all", "All"], ...CATEGORIES].map(([k, v]) => {
                                    const active = filter === k;
                                    const n = counts[k] || 0;
                                    if (k !== "all" && n === 0) return null;
                                    return (
                                        <button
                                            key={k}
                                            type="button"
                                            onClick={() => setFilter(k)}
                                            aria-pressed={active}
                                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${focusRing} ${active ? "bg-card text-lavender-deep shadow-sm" : "text-ink-secondary hover:bg-card/60 hover:text-ink"
                                                }`}
                                        >
                                            {v} <span className={active ? "text-primary" : "text-ink-muted"}>{n}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <p className="text-xs text-ink-muted">
                                {visible.length} / {items.length} reports
                                {filtersActive && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFilter("all");
                                            setQuery("");
                                        }}
                                        className="ml-2 font-semibold text-lavender-deep hover:underline"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* results */}
                    {visible.length === 0 ? (
                        <div className="animate-fade-up flex flex-col items-center gap-3 rounded-2xl border border-dashed border-lavender-medium bg-section px-6 py-12 text-center">
                            <div className="animate-float flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-light text-lavender-deep">
                                <Search size={22} />
                            </div>
                            <p className="text-sm font-semibold text-ink">No reports found</p>
                            <p className="text-xs text-ink-secondary">
                                {query.trim() ? <>Nothing matches "{query.trim()}".</> : "There are no reports in this category."}
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setFilter("all");
                                    setQuery("");
                                }}
                                className={`rounded-lg border border-input-line bg-card px-4 py-2 text-xs font-semibold text-lavender-deep transition hover:bg-lavender-soft ${focusRing}`}
                            >
                                Show all reports
                            </button>
                        </div>
                    ) : (
                        <div
                            key={`${filter}-${sort}-${layout}-${query}`}
                            className={layout === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}
                        >
                            {visible.map((r, i) => (
                                <ReportRow
                                    key={r._id}
                                    r={r}
                                    index={i}
                                    layout={layout}
                                    query={query}
                                    fresh={freshIds.has(r._id)}
                                    canDelete={canDelete(r)}
                                    downloading={downloadingId === r._id}
                                    onView={() => setViewing(r)}
                                    onDownload={() => download(r)}
                                    onDelete={() => setTarget(r)}
                                />
                            ))}
                        </div>
                    )}

                    <p className="hidden text-center text-[11px] text-ink-muted sm:block">
                        Tip: press Enter or double-click a report to open it · "/" to search · Ctrl + V to paste a file
                    </p>
                </div>
            )}

            {/* ---------- delete confirm ---------- */}
            {target && (
                <Modal title="Delete this report?" onClose={() => !deleting && setTarget(null)}>
                    <div className="flex gap-4">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
                            <AlertTriangle size={20} />
                        </div>
                        <p className="text-sm leading-relaxed text-ink-secondary">
                            <span className="font-semibold text-ink">{target.title}</span> will be deleted permanently. This cannot be undone.
                        </p>
                    </div>
                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            onClick={() => setTarget(null)}
                            disabled={deleting}
                            className={`rounded-xl border border-input-line bg-card px-5 py-2.5 text-sm font-medium text-ink-secondary transition hover:bg-lavender-soft disabled:opacity-60 ${focusRing}`}
                        >
                            Cancel
                        </button>
                        <button
                            autoFocus
                            onClick={remove}
                            disabled={deleting}
                            className={`inline-flex items-center gap-2 rounded-xl bg-danger px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
                        >
                            {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                            {deleting ? "Deleting..." : "Yes, delete"}
                        </button>
                    </div>
                </Modal>
            )}

            {viewing && <ReportViewer report={viewing} onClose={() => setViewing(null)} />}
        </div>
    );
}