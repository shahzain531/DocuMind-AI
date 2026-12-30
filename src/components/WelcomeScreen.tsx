import {
  MessageSquareText,
  FileText,
  Search,
  ArrowUpRight,
  Upload,
  RefreshCw,
} from "lucide-react";
import type { ChatMode } from "../types";

interface WelcomeScreenProps {
  hasIndexedDocs: boolean;
  hasPendingDocs: boolean;
  indexedDocCount: number;
  suggestedPrompts: string[];
  loadingSuggestions: boolean;
  onRefreshSuggestions: () => void;
  onSelectFeature: (action: ChatMode) => void;
  onSelectPrompt: (prompt: string) => void;
  onTriggerUpload: () => void;
  onProcessPending: () => void;
}

const DEFAULT_STARTERS = [
  "Summarize the key findings and main takeaways",
  "List every important date, number, or metric mentioned",
  "Explain the core conclusions in simple bullet points",
  "What risks, limitations, or open questions are noted?",
];

export function WelcomeScreen({
  hasIndexedDocs,
  hasPendingDocs,
  indexedDocCount,
  suggestedPrompts,
  loadingSuggestions,
  onRefreshSuggestions,
  onSelectFeature,
  onSelectPrompt,
  onTriggerUpload,
  onProcessPending,
}: WelcomeScreenProps) {
  const promptsToShow =
    suggestedPrompts.length > 0 ? suggestedPrompts : DEFAULT_STARTERS;

  const features: Array<{
    mode: ChatMode;
    title: string;
    description: string;
    cta: string;
    icon: typeof MessageSquareText;
  }> = [
    {
      mode: "qa",
      title: "Ask Anything",
      description:
        "Pose complex questions across your PDFs and receive grounded answers with page citations.",
      cta: "Start a question",
      icon: MessageSquareText,
    },
    {
      mode: "summary",
      title: "Smart Summaries",
      description:
        "Distill lengthy reports, contracts, or research papers into structured executive takeaways.",
      cta: hasIndexedDocs ? "Summarize library" : "Upload to summarize",
      icon: FileText,
    },
    {
      mode: "search",
      title: "Instant Document Search",
      description:
        "Locate exact clauses, figures, and passages across every indexed document in milliseconds.",
      cta: "Open passage search",
      icon: Search,
    },
  ];

  return (
    <div className="w-full max-w-[880px] mx-auto px-4 sm:px-6 pt-8 pb-8 sm:pt-12 flex flex-col justify-center">
      {/* Hero section */}
      <div className="text-center max-w-2xl mx-auto dm-enter">
        <h1
          className="dm-hero-gradient font-extrabold tracking-[-0.03em] leading-[1.08]"
          style={{
            fontSize: "clamp(2.05rem, 4.6vw, 3.55rem)",
            textWrap: "balance",
          }}
        >
          Your documents. Your AI assistant.
        </h1>
        <p className="mt-4 text-[15px] sm:text-[16.5px] text-[#475569] leading-[1.6] max-w-xl mx-auto">
          {hasIndexedDocs
            ? `${indexedDocCount} document${indexedDocCount === 1 ? "" : "s"} indexed and ready. Ask a question, generate a summary, or inspect exact source passages.`
            : "Upload PDF, TXT, or Markdown files to unlock cited Q&A, structured summaries, and instant passage search."}
        </p>

        {/* Quiet inline contextual CTA only when user has no indexed documents */}
        {!hasIndexedDocs && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {hasPendingDocs ? (
              <button
                type="button"
                onClick={onProcessPending}
                className="dm-btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[14px] font-semibold shadow-[0_6px_18px_-6px_rgba(79,70,229,0.6)] whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                Process uploaded documents
              </button>
            ) : (
              <button
                type="button"
                onClick={onTriggerUpload}
                className="dm-btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-[14px] font-semibold shadow-[0_6px_18px_-6px_rgba(79,70,229,0.6)] whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                Upload PDF documents
              </button>
            )}
          </div>
        )}
      </div>

      {/* Three interactive feature cards */}
      <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-3 gap-4 dm-enter-delay-1">
        {features.map((feat) => {
          const Icon = feat.icon;
          return (
            <button
              key={feat.mode}
              type="button"
              onClick={() => onSelectFeature(feat.mode)}
              className="dm-card-interactive group text-left bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between min-h-[158px]"
            >
              <div>
                <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center transition-all duration-200 group-hover:bg-[#4F46E5] group-hover:text-white">
                  <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-[15.5px] font-semibold text-[#0F172A] tracking-[-0.01em]">
                  {feat.title}
                </h2>
                <p className="mt-1.5 text-[13.5px] text-[#475569] leading-[1.55]">
                  {feat.description}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#4F46E5]">
                <span>{feat.cta}</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Suggested prompts */}
      <div className="mt-8 sm:mt-10 dm-enter-delay-2">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <h3 className="text-[13px] font-semibold text-[#475569]">
            {suggestedPrompts.length > 0
              ? "Suggested for your documents"
              : "Try asking once your PDF is indexed"}
          </h3>
          {hasIndexedDocs && (
            <button
              type="button"
              onClick={onRefreshSuggestions}
              disabled={loadingSuggestions}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#475569] hover:text-[#4F46E5] transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingSuggestions ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {promptsToShow.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectPrompt(prompt)}
              className="dm-card-interactive group flex items-center justify-between gap-3 text-left bg-white/90 hover:bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 min-h-[48px]"
            >
              <span className="text-[13.5px] text-[#0F172A] leading-snug group-hover:text-[#3730A3] transition-colors">
                {prompt}
              </span>
              <ArrowUpRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#4F46E5] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
