import { useEffect, useState } from "react";
import {
  X,
  FileText,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquarePlus,
} from "lucide-react";
import { fetchDocumentPreview } from "../lib/api";
import type { CitationSource, PagePreview } from "../types";

export interface SourceInspectorState {
  docId: string;
  docName: string;
  pageNumber: number;
  highlightSnippet?: string;
  sources?: CitationSource[];
}

interface SourceDrawerProps {
  inspector: SourceInspectorState | null;
  onClose: () => void;
  onAskAboutPage: (docName: string, pageNumber: number) => void;
  onSelectSource: (source: CitationSource) => void;
}

export function SourceDrawer({
  inspector,
  onClose,
  onAskAboutPage,
  onSelectSource,
}: SourceDrawerProps) {
  const [preview, setPreview] = useState<PagePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!inspector) return;
    setCurrentPage(inspector.pageNumber);
  }, [inspector?.docId, inspector?.pageNumber]);

  useEffect(() => {
    if (!inspector) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetchDocumentPreview(inspector.docId, currentPage)
      .then((data) => {
        if (active) setPreview(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load page.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [inspector?.docId, currentPage]);

  useEffect(() => {
    if (!inspector) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspector, onClose]);

  if (!inspector) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Source document inspector"
    >
      <div
        className="dm-fade-in fixed inset-0 bg-[#0F172A]/20 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="dm-drawer-right relative z-10 w-full max-w-xl bg-white border-l border-[#E2E8F0] h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14.5px] font-semibold text-[#0F172A] truncate">
                {inspector.docName}
              </h2>
              <p className="text-[12px] text-[#94A3B8] tabular-nums">
                Page {currentPage}
                {preview ? ` of ${preview.pageCount}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close source preview"
            className="p-2 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Cited snippets quick selector */}
        {inspector.sources && inspector.sources.length > 1 && (
          <div className="px-5 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC]/80 flex items-center gap-1.5 overflow-x-auto dm-scroll shrink-0">
            {inspector.sources.map((src) => {
              const isCurrent =
                src.docId === inspector.docId && src.pageNumber === currentPage;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => onSelectSource(src)}
                  className={`px-2.5 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors shrink-0 tabular-nums ${
                    isCurrent
                      ? "bg-[#4F46E5] text-white"
                      : "bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#C7D2FE] hover:text-[#0F172A]"
                  }`}
                >
                  [{src.sourceIndex}] p.{src.pageNumber}
                </button>
              );
            })}
          </div>
        )}

        {/* Highlighted matched passage */}
        {inspector.highlightSnippet && (
          <div className="px-5 py-3.5 bg-[#EEF2FF]/60 border-b border-[#E0E7FF] shrink-0">
            <p className="text-[11.5px] font-semibold text-[#4F46E5] mb-1">
              Cited excerpt
            </p>
            <p className="text-[13px] text-[#0F172A] leading-relaxed">
              {inspector.highlightSnippet}
            </p>
          </div>
        )}

        {/* Full extracted page text */}
        <div className="flex-1 overflow-y-auto dm-scroll px-5 py-5">
          {loading ? (
            <div className="h-full flex items-center justify-center gap-2.5 text-[#475569] text-[14px]">
              <Loader2 className="w-4.5 h-4.5 animate-spin text-[#4F46E5]" />
              Loading page text…
            </div>
          ) : error ? (
            <div className="py-12 text-center text-[14px] text-[#DC2626]">
              {error}
            </div>
          ) : (
            <div className="text-[14px] leading-[1.75] text-[#0F172A] whitespace-pre-wrap break-words font-normal">
              {preview?.text || "No readable text available on this page."}
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!preview || currentPage <= 1 || loading}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="dm-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[12.5px] font-medium text-[#0F172A] hover:border-[#C7D2FE] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={!preview || currentPage >= preview.pageCount || loading}
              onClick={() =>
                setCurrentPage((p) =>
                  preview ? Math.min(preview.pageCount, p + 1) : p + 1
                )
              }
              className="dm-btn-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[12.5px] font-medium text-[#0F172A] hover:border-[#C7D2FE] disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onAskAboutPage(inspector.docName, currentPage);
              onClose();
            }}
            className="dm-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[12.5px] font-semibold whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Ask about page
          </button>
        </div>
      </div>
    </div>
  );
}
