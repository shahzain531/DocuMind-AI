import { useState } from "react";
import {
  Plus,
  Upload,
  FileText,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  MessageSquare,
  X,
  Layers,
  ChevronDown,
} from "lucide-react";
import { DocuMindLogo } from "./DocuMindLogo";
import { formatBytes, formatRelativeTime } from "../lib/api";
import type {
  ChatSession,
  DocRecord,
  HealthStatus,
  ProcessingProgress,
} from "../types";

interface SidebarProps {
  documents: DocRecord[];
  selectedDocIds: string[];
  onToggleDocSelection: (docId: string) => void;
  onSelectAllDocs: () => void;
  onNewChat: () => void;
  onUploadFiles: (files: File[]) => void;
  isUploading: boolean;
  onProcessDocuments: () => void;
  progress: ProcessingProgress;
  onDeleteDoc: (docId: string) => void;
  onPreviewDoc: (doc: DocRecord) => void;
  onClearLibrary: () => void;
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  health: HealthStatus | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onTriggerFilePicker: () => void;
}

export function Sidebar({
  documents,
  selectedDocIds,
  onToggleDocSelection,
  onSelectAllDocs,
  onNewChat,
  onUploadFiles,
  isUploading,
  onProcessDocuments,
  progress,
  onDeleteDoc,
  onPreviewDoc,
  onClearLibrary,
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  health,
  mobileOpen,
  onCloseMobile,
  onTriggerFilePicker,
}: SidebarProps) {
  const [dragActive, setDragActive] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);

  const pendingCount = documents.filter(
    (d) => d.status === "uploaded" || d.status === "error"
  ).length;
  const indexedCount = documents.filter((d) => d.status === "indexed").length;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onUploadFiles(files);
    }
  };

  const renderStatus = (doc: DocRecord) => {
    if (doc.status === "indexed") {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#16A34A]">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          Indexed
        </span>
      );
    }
    if (doc.status === "processing") {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#4F46E5]">
          <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
          Processing
        </span>
      );
    }
    if (doc.status === "error") {
      return (
        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#DC2626]">
          <AlertCircle className="w-3 h-3 shrink-0" />
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#475569]">
        <Clock className="w-3 h-3 shrink-0" />
        Ready to index
      </span>
    );
  };

  const sidebarInner = (
    <aside
      aria-label="Workspace sidebar"
      className="h-full w-[292px] max-w-[86vw] bg-white border-r border-[#E2E8F0] flex flex-col shrink-0 select-none"
    >
      {/* Top brand row (mobile/tablet drawer only; desktop logo lives in fixed top navbar) */}
      <div className="lg:hidden px-4 h-[60px] flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
        <DocuMindLogo />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="p-2 -mr-1 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Primary action */}
      <div className="px-3.5 pt-3.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="dm-btn-press w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[13.5px] font-semibold shadow-[0_4px_12px_-4px_rgba(79,70,229,0.55)]"
        >
          <Plus className="w-4 h-4" strokeWidth={2.3} />
          New Chat
        </button>
      </div>

      {/* Scrollable workspace middle */}
      <div className="flex-1 overflow-y-auto dm-scroll px-3.5 py-2 space-y-5">
        {/* Upload dropzone */}
        <section aria-label="Document upload">
          <div className="flex items-center justify-between mb-2 px-0.5">
            <h2 className="text-[12.5px] font-semibold text-[#475569]">
              Documents
            </h2>
            {documents.length > 0 && (
              <span className="text-[11.5px] text-[#94A3B8] tabular-nums">
                {indexedCount}/{documents.length} indexed
              </span>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={onTriggerFilePicker}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onTriggerFilePicker();
              }
            }}
            aria-label="Upload PDF, TXT, or Markdown documents"
            className={`group relative rounded-xl border border-dashed p-3.5 text-center transition-all duration-200 cursor-pointer ${
              dragActive
                ? "border-[#4F46E5] bg-[#EEF2FF] shadow-[0_0_0_4px_rgba(79,70,229,0.1)]"
                : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#4F46E5] hover:bg-[#EEF2FF]/60"
            }`}
          >
            <div
              className={`w-9 h-9 mx-auto rounded-xl flex items-center justify-center transition-all duration-200 ${
                dragActive
                  ? "bg-[#4F46E5] text-white scale-105"
                  : "bg-white text-[#4F46E5] border border-[#E2E8F0] group-hover:-translate-y-0.5 group-hover:border-[#C7D2FE]"
              }`}
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </div>
            <p className="mt-2 text-[13px] font-semibold text-[#0F172A]">
              {isUploading
                ? "Reading uploaded files…"
                : dragActive
                  ? "Drop files to upload"
                  : "Upload PDF files"}
            </p>
            <p className="mt-0.5 text-[11.5px] text-[#94A3B8]">
              Drag & drop or click · PDF, TXT, MD (up to 50 MB)
            </p>
          </div>

          {/* Process Documents Button & Animated Progress */}
          {(pendingCount > 0 || progress.active) && (
            <div className="mt-2.5">
              {progress.active ? (
                <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3 dm-fade-in">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[12px] font-semibold text-[#3730A3] truncate">
                      {progress.message || "Indexing documents…"}
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#4F46E5] tabular-nums shrink-0">
                      {progress.percent}%
                    </span>
                  </div>
                  <div className="relative h-2 w-full rounded-full bg-white overflow-hidden border border-[#E0E7FF]">
                    <div
                      className="relative h-full bg-[#4F46E5] rounded-full transition-all duration-300 ease-out dm-progress-sheen overflow-hidden"
                      style={{ width: `${Math.max(8, progress.percent)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onProcessDocuments}
                  disabled={isUploading}
                  className="dm-btn-press w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-xl bg-[#EEF2FF] hover:bg-[#4F46E5] text-[#4F46E5] hover:text-white border border-[#C7D2FE] hover:border-[#4F46E5] text-[13px] font-semibold disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Process Documents ({pendingCount})
                </button>
              )}
            </div>
          )}

          {/* Document List */}
          {documents.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {indexedCount > 1 && (
                <div className="flex items-center justify-between px-1 pb-0.5">
                  <span className="text-[11.5px] text-[#94A3B8]">
                    {selectedDocIds.length === 0
                      ? "Searching all indexed"
                      : `${selectedDocIds.length} selected for chat`}
                  </span>
                  {selectedDocIds.length > 0 && (
                    <button
                      type="button"
                      onClick={onSelectAllDocs}
                      className="text-[11.5px] font-medium text-[#4F46E5] hover:underline"
                    >
                      Use all
                    </button>
                  )}
                </div>
              )}

              {documents.map((doc) => {
                const isSelected = selectedDocIds.includes(doc.id);
                const canToggle = doc.status === "indexed";

                return (
                  <div
                    key={doc.id}
                    className={`group relative rounded-xl border px-2.5 py-2.5 transition-all duration-150 ${
                      isSelected
                        ? "border-[#C7D2FE] bg-[#EEF2FF]/65"
                        : "border-transparent bg-[#F8FAFC]/80 hover:border-[#E2E8F0] hover:bg-white"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {canToggle ? (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleDocSelection(doc.id)}
                          aria-label={`Include ${doc.filename} in chat scope`}
                          className="mt-1 w-3.5 h-3.5 accent-[#4F46E5] rounded cursor-pointer shrink-0"
                        />
                      ) : (
                        <FileText className="w-4 h-4 mt-0.5 text-[#94A3B8] shrink-0" />
                      )}

                      <div className="min-w-0 flex-1">
                        <p
                          className="text-[13px] font-medium text-[#0F172A] truncate"
                          title={doc.filename}
                        >
                          {doc.filename}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[#94A3B8] tabular-nums">
                          <span>{doc.pageCount}p</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(doc.sizeBytes)}</span>
                          {doc.chunkCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{doc.chunkCount} chunks</span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          {renderStatus(doc)}
                          <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onPreviewDoc(doc)}
                              aria-label={`Preview ${doc.filename}`}
                              title="Preview text"
                              className="p-1 rounded-md text-[#475569] hover:text-[#4F46E5] hover:bg-[#EEF2FF] transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteDoc(doc.id)}
                              aria-label={`Delete ${doc.filename}`}
                              title="Remove document"
                              className="p-1 rounded-md text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {doc.error && (
                          <p className="mt-1 text-[11.5px] text-[#DC2626] leading-snug">
                            {doc.error}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Quiet clear library control */}
              <div className="pt-1 flex justify-end">
                {confirmClear ? (
                  <div className="flex items-center gap-2 text-[11.5px]">
                    <span className="text-[#475569]">Clear all?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearLibrary();
                        setConfirmClear(false);
                      }}
                      className="font-semibold text-[#DC2626] hover:underline"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="text-[#475569] hover:text-[#0F172A]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-[11.5px] text-[#94A3B8] hover:text-[#DC2626] transition-colors"
                  >
                    Clear library
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Chat history */}
        <section aria-label="Recent conversations">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-0.5 mb-2 text-[12.5px] font-semibold text-[#475569] hover:text-[#0F172A] transition-colors"
          >
            <span>Conversations</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                historyOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          <div className="dm-accordion-content" data-open={historyOpen ? "true" : "false"}>
            <div className="dm-accordion-inner space-y-1">
              {sessions.map((session) => {
                const isActive = session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                      isActive
                        ? "bg-[#EEF2FF] text-[#3730A3]"
                        : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        onCloseMobile();
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <MessageSquare
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-[#4F46E5]" : "text-[#94A3B8]"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium truncate">
                          {session.title}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] tabular-nums">
                          {session.messages.length} msg · {formatRelativeTime(session.updatedAt)}
                        </p>
                      </div>
                    </button>
                    {sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        aria-label={`Delete conversation ${session.title}`}
                        className="p-1 rounded-md opacity-100 lg:opacity-0 lg:group-hover:opacity-100 text-[#94A3B8] hover:text-[#DC2626] hover:bg-white transition-all shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Footer: real Gemini connection status */}
      <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC]/60 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                health === null
                  ? "bg-[#94A3B8]"
                  : health.geminiConfigured
                    ? "bg-[#16A34A]"
                    : "bg-[#DC2626]"
              }`}
              aria-hidden="true"
            />
            <span className="text-[12.5px] font-medium text-[#475569] truncate">
              {health === null
                ? "Checking Gemini…"
                : health.geminiConfigured
                  ? "Gemini connected"
                  : "Gemini unavailable"}
            </span>
          </div>
          <span className="text-[11.5px] text-[#94A3B8] tabular-nums whitespace-nowrap">
            {documents.reduce((sum, d) => sum + d.chunkCount, 0)} passages
          </span>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent fixed sidebar under the fixed top navbar */}
      <div className="hidden lg:block fixed top-[60px] left-0 bottom-0 z-30 w-[292px]">
        {sidebarInner}
      </div>

      {/* Mobile / tablet slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="dm-fade-in fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="dm-drawer-left relative z-10 h-full shadow-2xl">
            {sidebarInner}
          </div>
        </div>
      )}
    </>
  );
}
