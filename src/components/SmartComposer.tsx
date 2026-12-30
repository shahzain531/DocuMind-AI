import { useRef, useEffect } from "react";
import { SendHorizontal, Paperclip, Square, Search, FileText, MessageSquareText } from "lucide-react";
import type { ChatMode } from "../types";

interface SmartComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onAttachClick: () => void;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  onOpenSearch: () => void;
  isStreaming: boolean;
  hasIndexedDocs: boolean;
  scopeSummary: string;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export function SmartComposer({
  value,
  onChange,
  onSend,
  onStop,
  onAttachClick,
  mode,
  onModeChange,
  onOpenSearch,
  isStreaming,
  hasIndexedDocs,
  scopeSummary,
  textareaRef: externalRef,
}: SmartComposerProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const ref = externalRef ?? internalRef;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.max(40, Math.min(el.scrollHeight, 152));
    el.style.height = `${nextHeight}px`;
  }, [value, ref]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isStreaming && value.trim()) {
      onSend();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!isStreaming && value.trim()) {
        onSend();
      }
    }
  };

  const placeholder = !hasIndexedDocs
    ? "Ask anything about your document... (upload a PDF to start)"
    : mode === "summary"
      ? "Ask for an executive summary, outline, or key takeaways..."
      : mode === "search"
        ? "Ask to locate exact clauses, metrics, or passages..."
        : "Ask anything about your document...";

  return (
    <div
      data-testid="chatbot-composer-dock"
      className="fixed bottom-0 left-0 right-0 lg:left-[292px] z-30 pointer-events-none bg-gradient-to-t from-[#F8FAFC] via-[#F8FAFC]/95 to-transparent pt-4 pb-3 sm:pb-4 px-3 sm:px-6"
    >
      <div className="w-full max-w-[880px] mx-auto pointer-events-auto">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#CBD5E1] rounded-2xl shadow-[0_10px_32px_-12px_rgba(15,23,42,0.16),0_2px_8px_-2px_rgba(15,23,42,0.06)] transition-all duration-200 focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-[#4F46E5]/10"
        >
          {/* Main input row: clickable textarea + Send button right beside it */}
          <div className="flex items-end gap-2 px-3 sm:px-4 pt-2.5 pb-1.5">
            <textarea
              ref={ref}
              rows={1}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              aria-label="Ask anything about your document"
              className="w-full min-h-[40px] py-2 resize-none bg-white text-[15px] leading-[1.5] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none max-h-[152px] dm-scroll"
            />

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                data-tooltip="Stop generating"
                aria-label="Stop generating"
                className="dm-tooltip dm-btn-press inline-flex items-center justify-center w-10 h-10 mb-0.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!value.trim()}
                data-tooltip="Send message"
                aria-label="Send message"
                className="dm-tooltip dm-btn-press inline-flex items-center justify-center gap-1.5 h-10 px-3.5 mb-0.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[13.5px] font-semibold disabled:bg-[#E2E8F0] disabled:text-[#64748B] shadow-[0_4px_12px_-3px_rgba(79,70,229,0.5)] disabled:shadow-none shrink-0"
              >
                <SendHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </div>

          {/* Secondary toolbar row: attach PDF, mode selector, scope caption */}
          <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3.5 pb-2 pt-1 border-t border-[#F1F5F9]">
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <button
                type="button"
                onClick={onAttachClick}
                data-tooltip="Upload PDF"
                aria-label="Upload PDF document"
                className="dm-tooltip dm-btn-press inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#475569] hover:text-[#4F46E5] hover:bg-[#EEF2FF] shrink-0"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] shrink-0"
                role="group"
                aria-label="Response mode"
              >
                <button
                  type="button"
                  onClick={() => onModeChange("qa")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                    mode === "qa"
                      ? "bg-white text-[#4F46E5] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Ask</span>
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange("summary")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                    mode === "summary"
                      ? "bg-white text-[#4F46E5] shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Summary</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </div>
            </div>

            <span className="hidden md:inline text-[12px] text-[#64748B] whitespace-nowrap max-w-[220px] truncate">
              {scopeSummary}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
