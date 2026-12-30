import { GoogleGenAI } from "@google/genai";

export interface StoredPage {
  pageNumber: number;
  text: string;
}

export interface DocumentChunk {
  id: string;
  docId: string;
  docName: string;
  pageNumber: number;
  chunkIndex: number;
  text: string;
  embedding?: number[];
  tokens: string[];
}

export interface StoredDocument {
  id: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  status: "uploaded" | "processing" | "indexed" | "error";
  indexMode: "semantic" | "hybrid" | "lexical" | "pending";
  error?: string;
  pages: StoredPage[];
  wordCount: number;
}

export interface PublicDocument {
  id: string;
  filename: string;
  sizeBytes: number;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  status: "uploaded" | "processing" | "indexed" | "error";
  indexMode: "semantic" | "hybrid" | "lexical" | "pending";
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

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have",
  "he", "in", "is", "it", "its", "of", "on", "that", "the", "to", "was", "were",
  "will", "with", "what", "which", "who", "whom", "this", "these", "those", "or",
  "but", "if", "then", "else", "when", "where", "why", "how", "can", "could",
  "should", "would", "do", "does", "did", "about", "into", "over", "after",
  "before", "between", "through", "during", "without", "within", "under", "again",
  "further", "once", "here", "there", "all", "any", "both", "each", "few", "more",
  "most", "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so",
  "than", "too", "very", "just", "also", "tell", "me", "please", "give", "show",
]);

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

export function sanitizeFilename(rawName: string): string {
  const base = rawName
    .replace(/[/\\]/g, "_")
    .replace(/[\u0000-\u001f<>:"|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const safe = base.replace(/^\.+/, "").slice(0, 180);
  return safe || "document.pdf";
}

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function chunkDocumentPages(
  doc: StoredDocument,
  chunkSize = 1100,
  chunkOverlap = 200
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let globalIndex = 0;

  for (const page of doc.pages) {
    const cleaned = normalizeText(page.text);
    if (!cleaned) continue;

    if (cleaned.length <= chunkSize) {
      chunks.push({
        id: `${doc.id}-c${globalIndex}`,
        docId: doc.id,
        docName: doc.filename,
        pageNumber: page.pageNumber,
        chunkIndex: globalIndex,
        text: cleaned,
        tokens: tokenizeForSearch(cleaned),
      });
      globalIndex += 1;
      continue;
    }

    let start = 0;
    while (start < cleaned.length) {
      let end = Math.min(start + chunkSize, cleaned.length);
      if (end < cleaned.length) {
        const window = cleaned.slice(start, end);
        const lastParagraph = window.lastIndexOf("\n\n");
        const lastSentence = Math.max(
          window.lastIndexOf(". "),
          window.lastIndexOf("? "),
          window.lastIndexOf("! ")
        );
        const lastSpace = window.lastIndexOf(" ");
        if (lastParagraph > chunkSize * 0.55) {
          end = start + lastParagraph + 2;
        } else if (lastSentence > chunkSize * 0.55) {
          end = start + lastSentence + 2;
        } else if (lastSpace > chunkSize * 0.7) {
          end = start + lastSpace + 1;
        }
      }

      const slice = cleaned.slice(start, end).trim();
      if (slice.length > 24) {
        chunks.push({
          id: `${doc.id}-c${globalIndex}`,
          docId: doc.id,
          docName: doc.filename,
          pageNumber: page.pageNumber,
          chunkIndex: globalIndex,
          text: slice,
          tokens: tokenizeForSearch(slice),
        });
        globalIndex += 1;
      }

      if (end >= cleaned.length) break;
      const nextStart = end - chunkOverlap;
      start = nextStart > start ? nextStart : end;
    }
  }

  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function computeBm25Scores(queryTokens: string[], chunks: DocumentChunk[]): number[] {
  const n = chunks.length;
  if (n === 0 || queryTokens.length === 0) return chunks.map(() => 0);

  const avgLen =
    chunks.reduce((sum, c) => sum + c.tokens.length, 0) / Math.max(1, n);
  const k1 = 1.4;
  const b = 0.75;

  const docFreq = new Map<string, number>();
  const uniqueQuery = Array.from(new Set(queryTokens));
  for (const term of uniqueQuery) {
    let count = 0;
    for (const c of chunks) {
      if (c.tokens.includes(term)) count += 1;
    }
    docFreq.set(term, count);
  }

  const rawScores = chunks.map((chunk) => {
    const tfMap = new Map<string, number>();
    for (const tok of chunk.tokens) {
      tfMap.set(tok, (tfMap.get(tok) ?? 0) + 1);
    }

    let score = 0;
    const dl = chunk.tokens.length || 1;
    for (const term of uniqueQuery) {
      const df = docFreq.get(term) ?? 0;
      if (df === 0) continue;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      const tf = tfMap.get(term) ?? 0;
      if (tf === 0) continue;
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgLen))));
    }
    return score;
  });

  const maxScore = Math.max(...rawScores, 0);
  if (maxScore === 0) return rawScores;
  return rawScores.map((s) => s / maxScore);
}

export async function embedTextsBatch(
  ai: GoogleGenAI,
  texts: string[]
): Promise<Array<number[] | undefined>> {
  const results: Array<number[] | undefined> = [];
  const batchSize = 16;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const response = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: batch,
    });
    const embeddings = response.embeddings ?? [];
    for (let j = 0; j < batch.length; j++) {
      results.push(embeddings[j]?.values);
    }
  }
  return results;
}

export async function retrieveRelevantChunks(
  ai: GoogleGenAI | null,
  query: string,
  allChunks: DocumentChunk[],
  options: { docIds?: string[]; topK?: number } = {}
): Promise<CitationSource[]> {
  const topK = options.topK ?? 6;
  const filtered =
    options.docIds && options.docIds.length > 0
      ? allChunks.filter((c) => options.docIds?.includes(c.docId))
      : allChunks;

  if (filtered.length === 0) return [];

  const queryTokens = tokenizeForSearch(query);
  const lexicalScores = computeBm25Scores(queryTokens, filtered);

  let queryEmbedding: number[] | undefined;
  const hasAnyEmbeddings = filtered.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);

  if (ai && hasAnyEmbeddings) {
    try {
      const embRes = await ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: [query],
      });
      queryEmbedding = embRes.embeddings?.[0]?.values;
    } catch {
      queryEmbedding = undefined;
    }
  }

  const scored = filtered.map((chunk, idx) => {
    const lex = lexicalScores[idx] ?? 0;
    let sem = 0;
    let matchType: "semantic" | "lexical" = "lexical";

    if (queryEmbedding && chunk.embedding && chunk.embedding.length > 0) {
      sem = Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding));
      matchType = sem >= lex * 0.8 ? "semantic" : "lexical";
    }

    const combined = queryEmbedding && chunk.embedding?.length
      ? sem * 0.72 + lex * 0.28
      : lex;

    return {
      chunk,
      score: combined,
      matchType,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected = scored.slice(0, topK);
  // If user asked a broad summary/overview query and scores are near zero, evenly sample across pages
  const allZero = selected.every((item) => item.score <= 0.01);
  const finalSelection = allZero
    ? sampleEvenly(filtered, topK).map((chunk) => ({
        chunk,
        score: 0.5,
        matchType: "lexical" as const,
      }))
    : selected;

  return finalSelection.map((item, idx) => ({
    id: item.chunk.id,
    sourceIndex: idx + 1,
    docId: item.chunk.docId,
    docName: item.chunk.docName,
    pageNumber: item.chunk.pageNumber,
    chunkIndex: item.chunk.chunkIndex,
    snippet: buildSnippet(item.chunk.text, 240),
    fullText: item.chunk.text,
    score: Math.round(Math.min(0.99, Math.max(0.12, item.score)) * 100) / 100,
    matchType: item.matchType,
  }));
}

function sampleEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  const result: T[] = [];
  const step = (items.length - 1) / Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    result.push(items[Math.round(i * step)]);
  }
  return result;
}

function buildSnippet(text: string, maxLen: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLen) return flat;
  const cut = flat.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.7 ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

export function toPublicDocument(doc: StoredDocument): PublicDocument {
  return {
    id: doc.id,
    filename: doc.filename,
    sizeBytes: doc.sizeBytes,
    pageCount: doc.pageCount,
    chunkCount: doc.chunkCount,
    uploadedAt: doc.uploadedAt,
    status: doc.status,
    indexMode: doc.indexMode,
    error: doc.error,
    wordCount: doc.wordCount,
  };
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key was rejected or lacks permission. Please verify your key in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Wait a moment and try again, or select a higher-quota key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: "The requested Gemini model was not found. Please check your configuration.",
    };
  }
  return {
    status: 500,
    message: raw || "An unexpected error occurred while contacting Gemini AI.",
  };
}
