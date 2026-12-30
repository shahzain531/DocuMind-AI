import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Menu, Search, Download, Upload } from "lucide-react";
import { DocuMindLogo } from "./components/DocuMindLogo";
import { Sidebar } from "./components/Sidebar";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { SmartComposer } from "./components/SmartComposer";
import { ChatMessageItem } from "./components/ChatMessageItem";
import { SearchModal } from "./components/SearchModal";
import { SourceDrawer } from "./components/SourceDrawer";
import type { SourceInspectorState } from "./components/SourceDrawer";
import { ToastContainer } from "./components/ToastContainer";
import {
  clearAllDocuments,
  deleteDocument,
  fetchDocuments,
  fetchHealth,
  fetchSuggestedQuestions,
  processDocumentsStream,
  streamChat,
  uploadDocuments,
} from "./lib/api";
import type {
  ChatMessage,
  ChatMode,
  ChatSession,
  CitationSource,
  DocRecord,
  HealthStatus,
  ProcessingProgress,
  ToastItem,
} from "./types";

const SESSIONS_STORAGE_KEY = "documind_ai_sessions_v1";

function makeSession(): ChatSession {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "New chat",
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadInitialSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [makeSession()];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((s) => ({
        ...s,
        messages: (s.messages ?? []).map((m) => ({
          ...m,
          isStreaming: false,
        })),
      }));
    }
  } catch {
    // Fallback cleanly
  }
  return [makeSession()];
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(loadInitialSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => loadInitialSessions()[0].id
  );
  const [documents, setDocuments] = useState<DocRecord[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const [composerValue, setComposerValue] = useState("");
  const [mode, setMode] = useState<ChatMode>("qa");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress>({
    active: false,
    percent: 0,
    stage: "",
    message: "",
  });

  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [inspector, setInspector] = useState<SourceInspectorState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [canvasDragOver, setCanvasDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const pushToast = useCallback(
    (type: ToastItem["type"], title: string, message?: string) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Ensure activeSessionId always points to an existing session
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // Ignore quota errors
    }
  }, [sessions]);

  // Initial load: health + existing server documents
  useEffect(() => {
    fetchHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth({ ok: false, geminiConfigured: false, documentCount: 0, indexedDocumentCount: 0, chunkCount: 0 }));

    fetchDocuments()
      .then((docs) => setDocuments(docs))
      .catch(() => {});
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K search, Cmd/Ctrl+Shift+O new chat)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Smooth auto-scroll on new messages / streaming deltas
  useEffect(() => {
    if (activeSession.messages.length === 0) return;
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeSession.messages.length, activeSession.messages[activeSession.messages.length - 1]?.content]);

  const indexedDocs = useMemo(
    () => documents.filter((d) => d.status === "indexed"),
    [documents]
  );
  const pendingDocs = useMemo(
    () => documents.filter((d) => d.status === "uploaded" || d.status === "error"),
    [documents]
  );
  const hasIndexedDocs = indexedDocs.length > 0;

  const activeScopeDocIds = useMemo(() => {
    return selectedDocIds.filter((id) =>
      indexedDocs.some((d) => d.id === id)
    );
  }, [selectedDocIds, indexedDocs]);

  const scopeSummary = useMemo(() => {
    if (!hasIndexedDocs) return "No documents indexed";
    if (activeScopeDocIds.length === 0) {
      return `All ${indexedDocs.length} document${indexedDocs.length === 1 ? "" : "s"}`;
    }
    if (activeScopeDocIds.length === 1) {
      const d = indexedDocs.find((doc) => doc.id === activeScopeDocIds[0]);
      return d ? d.filename : "1 document";
    }
    return `${activeScopeDocIds.length} selected documents`;
  }, [hasIndexedDocs, activeScopeDocIds, indexedDocs]);

  const refreshSuggestions = useCallback(async (overrideIds?: string[]) => {
    setLoadingSuggestions(true);
    try {
      const list = await fetchSuggestedQuestions(overrideIds ?? activeScopeDocIds);
      setSuggestedPrompts(list);
    } catch {
      // Quietly keep defaults on suggestion failure
    } finally {
      setLoadingSuggestions(false);
    }
  }, [activeScopeDocIds]);

  // Auto-generate contextual suggested questions when first document gets indexed
  useEffect(() => {
    if (indexedDocs.length > 0 && suggestedPrompts.length === 0 && !loadingSuggestions) {
      refreshSuggestions(activeScopeDocIds);
    }
    if (indexedDocs.length === 0 && suggestedPrompts.length > 0) {
      setSuggestedPrompts([]);
    }
  }, [indexedDocs.length]);

  const handleNewChat = () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    const existingEmpty = sessions.find((s) => s.messages.length === 0);
    if (existingEmpty) {
      setActiveSessionId(existingEmpty.id);
      composerRef.current?.focus();
      return;
    }
    const created = makeSession();
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
    setComposerValue("");
    composerRef.current?.focus();
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== sessionId);
      if (remaining.length === 0) {
        const fresh = makeSession();
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (sessionId === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const triggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleProcessDocuments = async (explicitDocIds?: string[]) => {
    const targetIds =
      explicitDocIds && explicitDocIds.length > 0
        ? explicitDocIds
        : pendingDocs.map((d) => d.id);

    if (progress.active || targetIds.length === 0) return;

    setProgress({
      active: true,
      percent: 12,
      stage: "starting",
      message: "Preparing documents…",
    });

    try {
      await processDocumentsStream(targetIds, {
        onProgress: (info) => {
          setProgress({
            active: true,
            percent: Math.max(12, info.percent),
            stage: info.stage,
            message: info.message,
            filename: info.filename,
          });
          if (info.document) {
            setDocuments((prev) =>
              prev.map((d) => (d.id === info.document!.id ? info.document! : d))
            );
          }
        },
        onDone: (info) => {
          setDocuments(info.documents);
          setProgress({
            active: false,
            percent: 100,
            stage: "done",
            message: info.message,
          });
          if (info.processedCount > 0) {
            pushToast(
              "success",
              "Documents ready",
              `${info.message} Ask anything about your document below.`
            );
            refreshSuggestions([]);
          }
          fetchHealth().then(setHealth).catch(() => {});
        },
      });
    } catch (err) {
      setProgress({ active: false, percent: 0, stage: "", message: "" });
      pushToast(
        "error",
        "Processing failed",
        err instanceof Error ? err.message : "Could not index uploaded documents."
      );
    }
  };

  const handleUploadFiles = async (files: File[]) => {
    if (files.length === 0 || isUploading) return;
    setIsUploading(true);
    setProgress({
      active: true,
      percent: 5,
      stage: "uploading",
      message:
        files.length === 1
          ? `Uploading ${files[0].name}…`
          : `Uploading ${files.length} files…`,
    });

    let uploadedIds: string[] = [];
    try {
      const result = await uploadDocuments(files, (pct) => {
        // Map upload phase cleanly across 5%–35% before indexing takes 35%–100%
        const scaled = Math.max(5, Math.round(5 + pct * 0.3));
        setProgress({
          active: true,
          percent: scaled,
          stage: "uploading",
          message:
            pct >= 100
              ? "Extracting text from PDF…"
              : files.length === 1
                ? `Uploading ${files[0].name}… (${pct}%)`
                : `Uploading ${files.length} files… (${pct}%)`,
        });
      });

      setDocuments(result.documents);

      for (const err of result.errors) {
        pushToast("error", `Could not upload ${err.filename}`, err.error);
      }

      if (result.uploaded.length > 0) {
        uploadedIds = result.uploaded.map((d) => d.id);
      } else {
        setProgress({ active: false, percent: 0, stage: "", message: "" });
      }
    } catch (err) {
      setProgress({ active: false, percent: 0, stage: "", message: "" });
      pushToast(
        "error",
        "Upload failed",
        err instanceof Error ? err.message : "Could not upload selected files."
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }

    // Immediately auto-process uploaded documents so they are ready for chat right away
    if (uploadedIds.length > 0) {
      setProgress({ active: false, percent: 35, stage: "uploaded", message: "Indexing…" });
      await handleProcessDocuments(uploadedIds);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      const updated = await deleteDocument(docId);
      setDocuments(updated);
      setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
      pushToast("info", "Document removed", "The document and its index were cleared.");
      fetchHealth().then(setHealth).catch(() => {});
    } catch (err) {
      pushToast(
        "error",
        "Delete failed",
        err instanceof Error ? err.message : "Could not remove document."
      );
    }
  };

  const handleClearLibrary = async () => {
    try {
      const updated = await clearAllDocuments();
      setDocuments(updated);
      setSelectedDocIds([]);
      setSuggestedPrompts([]);
      pushToast("info", "Library cleared", "All documents and indexed passages were removed.");
      fetchHealth().then(setHealth).catch(() => {});
    } catch (err) {
      pushToast(
        "error",
        "Clear failed",
        err instanceof Error ? err.message : "Could not clear document library."
      );
    }
  };

  const updateSessionMessages = (
    sessionId: string,
    updater: (messages: ChatMessage[]) => ChatMessage[],
    newTitle?: string
  ) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          title: newTitle ?? s.title,
          updatedAt: new Date().toISOString(),
          messages: updater(s.messages),
        };
      })
    );
  };

  const sendQuestion = async (
    rawText: string,
    options?: {
      modeOverride?: ChatMode;
      replaceAssistantId?: string;
      skipUserBubble?: boolean;
    }
  ) => {
    const question = rawText.trim();
    if (!question || isStreaming) return;

    if (!hasIndexedDocs) {
      if (pendingDocs.length > 0) {
        pushToast(
          "info",
          "Process documents first",
          "Click Process Documents in the sidebar to index your uploaded PDFs."
        );
      } else {
        pushToast(
          "info",
          "Upload a document first",
          "Add a PDF, TXT, or Markdown file to ask grounded questions."
        );
        triggerFilePicker();
      }
      return;
    }

    const sessionId = activeSession.id;
    const effectiveMode = options?.modeOverride ?? mode;
    const assistantId = options?.replaceAssistantId ?? crypto.randomUUID();
    const now = new Date().toISOString();

    const priorHistory = activeSession.messages
      .filter((m) => !m.error && m.content.trim() && m.id !== options?.replaceAssistantId)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextTitle =
      activeSession.messages.length === 0
        ? question.slice(0, 44) + (question.length > 44 ? "…" : "")
        : undefined;

    if (options?.replaceAssistantId) {
      updateSessionMessages(sessionId, (msgs) =>
        msgs.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: "",
                sources: [],
                error: undefined,
                isStreaming: true,
                statusLabel: "Searching your documents…",
                feedback: null,
              }
            : m
        )
      );
    } else {
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
        createdAt: now,
        mode: effectiveMode,
      };
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        createdAt: now,
        isStreaming: true,
        statusLabel: "Searching your documents…",
        sources: [],
        feedback: null,
        mode: effectiveMode,
        questionRef: question,
      };

      updateSessionMessages(
        sessionId,
        (msgs) => (options?.skipUserBubble ? [...msgs, assistantMsg] : [...msgs, userMsg, assistantMsg]),
        nextTitle
      );
    }

    if (!options?.replaceAssistantId) {
      setComposerValue("");
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      let accumulated = "";
      let retrievedSources: CitationSource[] = [];

      await streamChat(
        {
          question,
          mode: effectiveMode,
          docIds: activeScopeDocIds,
          history: priorHistory,
          signal: controller.signal,
        },
        {
          onSources: (sources) => {
            retrievedSources = sources;
            updateSessionMessages(sessionId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      sources,
                      statusLabel: `Found ${sources.length} relevant passages. Writing answer…`,
                    }
                  : m
              )
            );
          },
          onDelta: (delta) => {
            accumulated += delta;
            updateSessionMessages(sessionId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? { ...m, content: accumulated, isStreaming: true }
                  : m
              )
            );
          },
          onDone: (payload) => {
            updateSessionMessages(sessionId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: payload.text || accumulated,
                      sources:
                        payload.sources.length > 0
                          ? payload.sources
                          : retrievedSources,
                      isStreaming: false,
                      statusLabel: undefined,
                    }
                  : m
              )
            );
          },
          onError: (errMsg) => {
            updateSessionMessages(sessionId, (msgs) =>
              msgs.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      isStreaming: false,
                      error: errMsg,
                      statusLabel: undefined,
                    }
                  : m
              )
            );
          },
        }
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        updateSessionMessages(sessionId, (msgs) =>
          msgs.map((m) =>
            m.id === assistantId
              ? { ...m, isStreaming: false, statusLabel: undefined }
              : m
          )
        );
      } else {
        updateSessionMessages(sessionId, (msgs) =>
          msgs.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  isStreaming: false,
                  error: err instanceof Error ? err.message : "Network error.",
                  statusLabel: undefined,
                }
              : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleCopyAnswer = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast("success", "Copied to clipboard");
    } catch {
      pushToast("error", "Could not copy", "Select the text manually to copy.");
    }
  };

  const handleFeedback = (msgId: string, feedback: "up" | "down") => {
    updateSessionMessages(activeSession.id, (msgs) =>
      msgs.map((m) => {
        if (m.id !== msgId) return m;
        const next = m.feedback === feedback ? null : feedback;
        if (next) {
          pushToast(
            "success",
            next === "up" ? "Marked helpful" : "Feedback saved",
            "Thank you for rating this response."
          );
        }
        return { ...m, feedback: next };
      })
    );
  };

  const handleExportChat = () => {
    if (activeSession.messages.length === 0) return;
    const md = activeSession.messages
      .map((m) => {
        const heading = m.role === "user" ? "### You" : "### DocuMind AI";
        const citations =
          m.sources && m.sources.length > 0
            ? "\n\n**Sources:**\n" +
              m.sources
                .map((s) => `- [${s.sourceIndex}] ${s.docName} (Page ${s.pageNumber})`)
                .join("\n")
            : "";
        return `${heading}\n\n${m.content}${citations}`;
      })
      .join("\n\n---\n\n");

    const blob = new Blob([`# ${activeSession.title}\n\n${md}`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSession.title.replace(/[^\w\-]+/g, "_").slice(0, 48) || "documind_chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("success", "Chat exported", "Saved as a Markdown transcript.");
  };

  const handleSelectFeature = (selectedMode: ChatMode) => {
    if (selectedMode === "search") {
      setSearchOpen(true);
      return;
    }
    if (selectedMode === "summary") {
      setMode("summary");
      if (hasIndexedDocs) {
        sendQuestion(
          "Provide a clear executive summary of my indexed documents, highlighting key sections, findings, and takeaways.",
          { modeOverride: "summary" }
        );
      } else {
        triggerFilePicker();
      }
      return;
    }
    setMode("qa");
    composerRef.current?.focus();
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setCanvasDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      handleUploadFiles(files);
    }
  };

  return (
    <div
      className="min-h-[100dvh] w-full dm-ambient-canvas relative overflow-x-clip"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setCanvasDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setCanvasDragOver(false);
        }
      }}
      onDrop={handleCanvasDrop}
    >
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) handleUploadFiles(files);
        }}
      />

      {/* Subtle ambient decorative glow shapes */}
      <div
        className="dm-blob-a pointer-events-none fixed -top-24 left-[22%] w-[460px] h-[460px] rounded-full bg-[#4F46E5]/[0.055] blur-[90px]"
        aria-hidden="true"
      />
      <div
        className="dm-blob-b pointer-events-none fixed bottom-0 right-[8%] w-[420px] h-[420px] rounded-full bg-[#6366F1]/[0.05] blur-[95px]"
        aria-hidden="true"
      />

      {/* Full-canvas drag overlay */}
      {canvasDragOver && (
        <div className="dm-fade-in fixed inset-0 z-50 bg-[#EEF2FF]/75 backdrop-blur-[3px] flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white border-2 border-dashed border-[#4F46E5] rounded-3xl px-10 py-10 text-center shadow-2xl max-w-sm">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <p className="mt-4 text-[17px] font-bold text-[#0F172A]">
              Drop your PDFs here
            </p>
            <p className="mt-1 text-[13.5px] text-[#475569]">
              Supports PDF, TXT, and Markdown files up to 50 MB each.
            </p>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <Sidebar
        documents={documents}
        selectedDocIds={activeScopeDocIds}
        onToggleDocSelection={(docId) =>
          setSelectedDocIds((prev) =>
            prev.includes(docId)
              ? prev.filter((id) => id !== docId)
              : [...prev, docId]
          )
        }
        onSelectAllDocs={() => setSelectedDocIds([])}
        onNewChat={handleNewChat}
        onUploadFiles={handleUploadFiles}
        isUploading={isUploading}
        onProcessDocuments={() => handleProcessDocuments()}
        progress={progress}
        onDeleteDoc={handleDeleteDoc}
        onPreviewDoc={(doc) =>
          setInspector({
            docId: doc.id,
            docName: doc.filename,
            pageNumber: 1,
          })
        }
        onClearLibrary={handleClearLibrary}
        sessions={sessions}
        activeSessionId={activeSession.id}
        onSelectSession={(id) => {
          if (isStreaming) handleStopStreaming();
          setActiveSessionId(id);
        }}
        onDeleteSession={handleDeleteSession}
        health={health}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onTriggerFilePicker={triggerFilePicker}
      />

      {/* Permanently fixed top navbar spanning full viewport width */}
      <header className="fixed top-0 left-0 right-0 z-40 h-[60px] border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center min-w-0 flex-1 h-full">
          {/* Brand zone aligned with desktop sidebar */}
          <div className="h-full flex items-center gap-2 pl-3 sm:pl-4 pr-3 lg:w-[292px] lg:border-r lg:border-[#E2E8F0] shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <DocuMindLogo size="sm" />
          </div>

          {/* Active workspace / conversation title */}
          <div className="hidden sm:flex items-center gap-2 px-4 sm:px-6 min-w-0 flex-1">
            <h1 className="text-[14.5px] font-semibold text-[#0F172A] truncate">
              {activeSession.messages.length === 0
                ? "Workspace"
                : activeSession.title}
            </h1>
            <span className="text-[#CBD5E1] shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="text-[13px] text-[#475569] truncate max-w-[260px]">
              {scopeSummary}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 pr-3 sm:pr-6 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search documents"
            className="dm-btn-press inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#C7D2FE] text-[13px] font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-[#4F46E5]" />
            <span className="hidden sm:inline">Search</span>
          </button>

          {activeSession.messages.length > 0 && (
            <button
              type="button"
              onClick={handleExportChat}
              data-tooltip="Export transcript"
              aria-label="Export conversation as Markdown"
              className="dm-tooltip dm-btn-press inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#C7D2FE] text-[#475569] hover:text-[#0F172A] shrink-0"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main content area padded cleanly beneath fixed navbar and above fixed composer */}
      <main className="relative z-10 min-h-[100dvh] pt-[60px] pb-[152px] sm:pb-[160px] lg:pl-[292px] flex flex-col">
        {/* Chat / welcome canvas */}
        <div className="flex-1 w-full">
          {activeSession.messages.length === 0 ? (
            <WelcomeScreen
              hasIndexedDocs={hasIndexedDocs}
              hasPendingDocs={pendingDocs.length > 0}
              indexedDocCount={indexedDocs.length}
              suggestedPrompts={suggestedPrompts}
              loadingSuggestions={loadingSuggestions}
              onRefreshSuggestions={() => refreshSuggestions(activeScopeDocIds)}
              onSelectFeature={handleSelectFeature}
              onSelectPrompt={(prompt) => sendQuestion(prompt)}
              onTriggerUpload={triggerFilePicker}
              onProcessPending={() => handleProcessDocuments()}
            />
          ) : (
            <div className="w-full max-w-[880px] mx-auto px-3.5 sm:px-6 py-6 space-y-5">
              {activeSession.messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === "assistant" &&
                  idx === activeSession.messages.length - 1;
                const previousUserMsg =
                  msg.role === "assistant" && idx > 0
                    ? activeSession.messages[idx - 1]
                    : undefined;
                const regenQuestion =
                  msg.questionRef || previousUserMsg?.content || "";

                return (
                  <ChatMessageItem
                    key={msg.id}
                    message={msg}
                    canRegenerate={Boolean(
                      isLastAssistant && !isStreaming && regenQuestion
                    )}
                    onCopy={handleCopyAnswer}
                    onRegenerate={() =>
                      sendQuestion(regenQuestion, {
                        modeOverride: msg.mode ?? mode,
                        replaceAssistantId: msg.id,
                      })
                    }
                    onFeedback={(fb) => handleFeedback(msg.id, fb)}
                    onInspectSource={(src, all) =>
                      setInspector({
                        docId: src.docId,
                        docName: src.docName,
                        pageNumber: src.pageNumber,
                        highlightSnippet: src.fullText,
                        sources: all,
                      })
                    }
                  />
                );
              })}
              <div ref={scrollAnchorRef} className="h-4 scroll-mb-[168px]" />
            </div>
          )}
        </div>
      </main>

      {/* Permanently fixed bottom chatbot input dock */}
      <SmartComposer
        value={composerValue}
        onChange={setComposerValue}
        onSend={() => sendQuestion(composerValue)}
        onStop={handleStopStreaming}
        onAttachClick={triggerFilePicker}
        mode={mode}
        onModeChange={setMode}
        onOpenSearch={() => setSearchOpen(true)}
        isStreaming={isStreaming}
        hasIndexedDocs={hasIndexedDocs}
        scopeSummary={scopeSummary}
        textareaRef={composerRef}
      />

      {/* Instant document search modal */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        selectedDocIds={activeScopeDocIds}
        hasIndexedDocs={hasIndexedDocs}
        onSelectResult={(src) =>
          setInspector({
            docId: src.docId,
            docName: src.docName,
            pageNumber: src.pageNumber,
            highlightSnippet: src.fullText,
          })
        }
        onAskAboutResult={(src, q) => {
          sendQuestion(
            `Based on ${src.docName} (Page ${src.pageNumber}), explain what the document says about: "${q}"`,
            { modeOverride: "search" }
          );
        }}
      />

      {/* Source document inspector drawer */}
      <SourceDrawer
        inspector={inspector}
        onClose={() => setInspector(null)}
        onSelectSource={(src) =>
          setInspector((prev) =>
            prev
              ? {
                  ...prev,
                  docId: src.docId,
                  docName: src.docName,
                  pageNumber: src.pageNumber,
                  highlightSnippet: src.fullText,
                }
              : null
          )
        }
        onAskAboutPage={(docName, pageNumber) => {
          setComposerValue(
            `Summarize the key details from ${docName} on Page ${pageNumber}.`
          );
          composerRef.current?.focus();
        }}
      />

      {/* Toast notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
