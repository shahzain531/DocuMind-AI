import { useEffect, useState } from "react";
import { Search, X, FileText, ArrowRight, Loader2 } from "lucide-react";
import { searchDocuments } from "../lib/api";
import type { CitationSource } from "../types";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  selectedDocIds: string[];
  hasIndexedDocs: boolean;
  onSelectResult: (source: CitationSource) => void;
  onAskAboutResult: (source: CitationSource, query: string) => void;
}

export function SearchModal({
  open,
  onClose,
  selectedDocIds,
  hasIndexedDocs,
  onSelectResult,
  onAskAboutResult,
}: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CitationSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed || !hasIndexedDocs) {
      setResults([]);
      setSearched(false);
      return;
    }

    const handle = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchDocuments(trimmed, selectedDocIds);
        setResults(res);
        setSearched(true);
      } catch {
        setResults([]);
        setSearched(true);
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => window.clearTimeout(handle);
  }, [query, open, selectedDocIds, hasIndexedDocs]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Instant document search"
    >
      <div
        className="dm-fade-in fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="dm-modal-in relative z-10 w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] overflow-hidden">
        {/* Search input header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E2E8F0]">
          {loading ? (
            <Loader2 className="w-5 h-5 text-[#4F46E5] animate-spin shrink-0" />
          ) : (
            <Search className="w-5 h-5 text-[#4F46E5] shrink-0" />
          )}
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              hasIndexedDocs
                ? "Search phrases, clauses, figures, or concepts across PDFs…"
                : "Upload and process a PDF first to search passages…"
            }
            className="w-full bg-transparent text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search results body */}
        <div className="max-h-[58vh] overflow-y-auto dm-scroll p-3">
          {!hasIndexedDocs ? (
            <div className="py-10 px-4 text-center">
              <p className="text-[14px] font-medium text-[#0F172A]">
                No indexed documents yet
              </p>
              <p className="mt-1 text-[13px] text-[#475569]">
                Upload a PDF in the sidebar and click Process Documents to enable instant passage search.
              </p>
            </div>
          ) : !query.trim() ? (
            <div className="py-10 px-4 text-center">
              <p className="text-[14px] font-medium text-[#0F172A]">
                Instant Document Search
              </p>
              <p className="mt-1 text-[13px] text-[#475569]">
                Type any keyword or question to jump directly to matching passages and page numbers.
              </p>
            </div>
          ) : searched && results.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <p className="text-[14px] font-medium text-[#0F172A]">
                No matching passages found
              </p>
              <p className="mt-1 text-[13px] text-[#475569]">
                Try broader terms or clear document selection filters in the sidebar.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {results.map((item) => (
                <div
                  key={item.id}
                  className="group rounded-xl border border-[#E2E8F0] hover:border-[#C7D2FE] bg-white hover:bg-[#F8FAFC] p-3.5 transition-all duration-150"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#4F46E5] shrink-0" />
                      <p className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                        {item.docName}
                      </p>
                      <span className="text-[12px] text-[#94A3B8] whitespace-nowrap tabular-nums">
                        · Page {item.pageNumber}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-[#94A3B8] whitespace-nowrap tabular-nums">
                      {Math.round(item.score * 100)}% match
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#475569] leading-relaxed line-clamp-3">
                    {item.snippet}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectResult(item);
                        onClose();
                      }}
                      className="text-[12px] font-semibold text-[#4F46E5] hover:text-[#4338CA] transition-colors"
                    >
                      Open page
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAskAboutResult(item, query.trim());
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#475569] hover:text-[#0F172A] transition-colors"
                    >
                      Ask AI about this
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
