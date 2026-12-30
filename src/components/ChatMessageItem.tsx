import { useState, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Copy,
  Check,
  BookOpen,
  RotateCw,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
  FileText,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import type { ChatMessage, CitationSource } from "../types";

interface ChatMessageItemProps {
  message: ChatMessage;
  canRegenerate: boolean;
  onCopy: (text: string) => void;
  onRegenerate: () => void;
  onFeedback: (feedback: "up" | "down") => void;
  onInspectSource: (source: CitationSource, allSources: CitationSource[]) => void;
}

export function ChatMessageItem({
  message,
  canRegenerate,
  onCopy,
  onRegenerate,
  onFeedback,
  onInspectSource,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const handleCopy = () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  // Turn inline [1] / [2] citation markers into interactive markdown links (#cite-1)
  const markdownContent = useMemo(() => {
    if (!message.sources || message.sources.length === 0) return message.content;
    const valid = new Set(message.sources.map((s) => s.sourceIndex));
    return message.content.replace(/\[(\d+)\](?!\()/g, (match, numStr: string) => {
      const n = Number(numStr);
      if (valid.has(n)) {
        return `[${n}](#dm-cite-${n})`;
      }
      return match;
    });
  }, [message.content, message.sources]);

  if (message.role === "user") {
    return (
      <div className="dm-message-in flex justify-end">
        <div className="max-w-[88%] sm:max-w-[74%] bg-[#EEF2FF] text-[#0F172A] border border-[#E0E7FF] rounded-2xl rounded-br-md px-4 py-3 text-[15px] leading-[1.6] whitespace-pre-wrap break-words">
          {message.content}
        </div>
      </div>
    );
  }

  const sourceList = message.sources ?? [];

  return (
    <div className="dm-message-in flex items-start gap-3">
      {/* Assistant mark */}
      <div className="w-7 h-7 mt-1 rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#6366F1] flex items-center justify-center shrink-0 shadow-[0_3px_10px_-3px_rgba(79,70,229,0.45)]">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6.5 4.75C6.5 3.7835 7.2835 3 8.25 3H14.5L19.25 7.75V19.25C19.25 20.2165 18.4665 21 17.5 21H8.25C7.2835 21 6.5 20.2165 6.5 19.25V4.75Z"
            fill="white"
          />
          <path
            d="M9.75 12H15.75M9.75 15.25H13.5"
            stroke="#4F46E5"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Assistant card */}
      <div className="min-w-0 flex-1">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl rounded-tl-md px-4 sm:px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {/* Error state */}
          {message.error ? (
            <div className="flex items-start gap-2.5 text-[#DC2626] text-[14px] leading-relaxed">
              <AlertCircle className="w-4.5 h-4.5 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Unable to complete response</p>
                <p className="text-[#475569] mt-0.5">{message.error}</p>
              </div>
            </div>
          ) : message.isStreaming && !message.content ? (
            /* Typing / loading animation */
            <div className="flex items-center gap-3 py-1">
              <div className="flex items-center gap-1" aria-label="AI is thinking">
                <span className="dm-typing-dot w-2 h-2 rounded-full bg-[#4F46E5]" />
                <span className="dm-typing-dot w-2 h-2 rounded-full bg-[#4F46E5]" />
                <span className="dm-typing-dot w-2 h-2 rounded-full bg-[#4F46E5]" />
              </div>
              <span className="text-[13.5px] text-[#475569]">
                {message.statusLabel || "Searching your documents…"}
              </span>
            </div>
          ) : (
            <div className="dm-prose">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  a: ({ href, children }) => {
                    if (href?.startsWith("#dm-cite-")) {
                      const num = Number(href.replace("#dm-cite-", ""));
                      const match = sourceList.find((s) => s.sourceIndex === num);
                      if (match) {
                        return (
                          <button
                            type="button"
                            onClick={() => onInspectSource(match, sourceList)}
                            title={`${match.docName}, Page ${match.pageNumber}`}
                            className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 mx-0.5 -translate-y-0.5 text-[10.5px] font-semibold leading-none rounded bg-[#EEF2FF] text-[#4F46E5] hover:bg-[#4F46E5] hover:text-white transition-colors tabular-nums"
                          >
                            {num}
                          </button>
                        );
                      }
                    }
                    return (
                      <a href={href} target="_blank" rel="noreferrer noopener">
                        {children}
                      </a>
                    );
                  },
                  code: ({ className, children, ...props }) => {
                    const isBlock = Boolean(className?.includes("language-"));
                    if (isBlock) {
                      return (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    }
                    return <code {...props}>{children}</code>;
                  },
                }}
              >
                {markdownContent}
              </ReactMarkdown>

              {message.isStreaming && (
                <span
                  className="inline-block w-[2px] h-4 ml-1 bg-[#4F46E5] align-middle animate-pulse"
                  aria-hidden="true"
                />
              )}
            </div>
          )}

          {/* Expandable inline sources panel */}
          {sourceList.length > 0 && !message.error && (
            <div className="mt-4 pt-3 border-t border-[#E2E8F0]">
              <div className="dm-accordion-content" data-open={sourcesOpen ? "true" : "false"}>
                <div className="dm-accordion-inner">
                  <div className="pb-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sourceList.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onInspectSource(src, sourceList)}
                        className="group text-left bg-[#F8FAFC] hover:bg-[#EEF2FF]/60 border border-[#E2E8F0] hover:border-[#C7D2FE] rounded-xl p-3 transition-all duration-150"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                            <span className="text-[12.5px] font-semibold text-[#0F172A] truncate">
                              [{src.sourceIndex}] {src.docName}
                            </span>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#4F46E5] shrink-0 transition-colors" />
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#94A3B8] tabular-nums">
                          Page {src.pageNumber} · {Math.round(src.score * 100)}% relevance
                        </p>
                        <p className="mt-1.5 text-[12.5px] text-[#475569] line-clamp-2 leading-relaxed">
                          {src.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Subtle action toolbar */}
          {!message.isStreaming && (message.content || message.error) && (
            <div className="mt-2 pt-1 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {message.content && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    data-tooltip={copied ? "Copied" : "Copy answer"}
                    aria-label="Copy answer"
                    className={`dm-tooltip dm-btn-press inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                      copied
                        ? "text-[#16A34A] bg-[#F0FDF4]"
                        : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
                  </button>
                )}

                {sourceList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSourcesOpen((prev) => !prev)}
                    aria-expanded={sourcesOpen}
                    data-tooltip={sourcesOpen ? "Hide sources" : "View sources"}
                    className={`dm-tooltip dm-btn-press inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
                      sourcesOpen
                        ? "text-[#4F46E5] bg-[#EEF2FF]"
                        : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span className="tabular-nums">Sources ({sourceList.length})</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        sourcesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                )}

                {canRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    data-tooltip="Regenerate answer"
                    aria-label="Regenerate answer"
                    className="dm-tooltip dm-btn-press inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Regenerate</span>
                  </button>
                )}
              </div>

              {message.content && !message.error && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onFeedback("up")}
                    data-tooltip="Helpful"
                    aria-label="Mark response as helpful"
                    aria-pressed={message.feedback === "up"}
                    className={`dm-tooltip dm-btn-press inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
                      message.feedback === "up"
                        ? "text-[#16A34A] bg-[#F0FDF4]"
                        : "text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedback("down")}
                    data-tooltip="Not helpful"
                    aria-label="Mark response as not helpful"
                    aria-pressed={message.feedback === "down"}
                    className={`dm-tooltip dm-btn-press inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors ${
                      message.feedback === "down"
                        ? "text-[#DC2626] bg-[#FEF2F2]"
                        : "text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
