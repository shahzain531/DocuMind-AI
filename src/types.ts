export type DocumentStatus = "uploaded" | "processing" | "indexed" | "error";
export type IndexMode = "semantic" | "hybrid" | "lexical" | "pending";
export type ChatMode = "qa" | "summary" | "search";

export interface DocRecord {
  id: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  status: DocumentStatus;
  indexMode: IndexMode;
  error?: string;
  wordCount: number;
}

export interface CitationSource {
  id: string;
  sourceIndex: number;
  docId: string;
  docName: string;
  pageNumber: number;
  chunkIndex: number;
  snippet: string;
  fullText: string;
  score: number;
  matchType: "semantic" | "lexical";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  sources?: CitationSource[];
  isStreaming?: boolean;
  statusLabel?: string;
  error?: string;
  feedback?: "up" | "down" | null;
  mode?: ChatMode;
  questionRef?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface HealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  documentCount: number;
  indexedDocumentCount: number;
  chunkCount: number;
}

export interface ProcessingProgress {
  active: boolean;
  percent: number;
  stage: string;
  message: string;
  filename?: string;
}

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  message?: string;
}

export interface PagePreview {
  id: string;
  filename: string;
  pageCount: number;
  pageNumber: number;
  text: string;
}
