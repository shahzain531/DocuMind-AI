import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import multer from "multer";
import { extractText } from "unpdf";
import {
  chunkDocumentPages,
  countWords,
  createGeminiClient,
  embedTextsBatch,
  formatGeminiError,
  normalizeText,
  retrieveRelevantChunks,
  sanitizeFilename,
  toPublicDocument,
} from "./server/rag.ts";
import type { DocumentChunk, StoredDocument, StoredPage } from "./server/rag.ts";

const PORT = Number(process.env.PORT) || 3000;
const STORE_PATH = path.resolve("/tmp/documind_ai_store.json");
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file

const PDF_MIME_TYPES = new Set([
  "application/pdf",
  "application/x-pdf",
  "application/acrobat",
  "applications/vnd.pdf",
  "text/pdf",
  "text/x-pdf",
]);

function hasPdfMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  // Allow leading whitespace or minor preamble bytes within first 1024 bytes
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("latin1");
  return head.includes("%PDF-");
}

function formatPdfError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : "";
  const lower = `${name} ${raw}`.toLowerCase();

  if (lower.includes("password") || lower.includes("encrypted") || lower.includes("decrypt")) {
    return "This PDF is password-protected. Please remove the password protection and try again.";
  }
  if (lower.includes("empty") || lower.includes("zero bytes")) {
    return "This PDF file is empty (0 bytes). Please select a valid PDF with content.";
  }
  if (
    lower.includes("invalidpdf") ||
    lower.includes("invalid pdf") ||
    lower.includes("bad xref") ||
    lower.includes("corrupt") ||
    lower.includes("malformed")
  ) {
    return "This file appears to be corrupted or is not a valid PDF document.";
  }
  return raw || "Failed to read text from this PDF.";
}

interface PersistedStore {
  documents: StoredDocument[];
  chunks: DocumentChunk[];
}

const documents = new Map<string, StoredDocument>();
let chunks: DocumentChunk[] = [];

function loadStore(): void {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as PersistedStore;
    if (Array.isArray(parsed.documents)) {
      documents.clear();
      for (const doc of parsed.documents) {
        if (doc && typeof doc.id === "string") {
          documents.set(doc.id, doc);
        }
      }
    }
    if (Array.isArray(parsed.chunks)) {
      chunks = parsed.chunks;
    }
  } catch {
    // Ignore corrupt temp cache and start fresh
  }
}

function saveStore(): void {
  try {
    const payload: PersistedStore = {
      documents: Array.from(documents.values()),
      chunks,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(payload), "utf-8");
  } catch {
    // Non-fatal persistence failure
  }
}

loadStore();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 20,
  },
  fileFilter: (_req, file, cb) => {
    const lower = (file.originalname || "").toLowerCase();
    const mime = (file.mimetype || "").toLowerCase();
    const isPdf = PDF_MIME_TYPES.has(mime) || lower.endsWith(".pdf");
    const isText =
      mime === "text/plain" ||
      mime === "text/markdown" ||
      lower.endsWith(".txt") ||
      lower.endsWith(".md");
    const isUnknownBinary = !mime || mime === "application/octet-stream";

    if (isPdf || isText || isUnknownBinary) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Unsupported file type (${file.mimetype || "unknown"}): "${file.originalname}". Please upload PDF, TXT, or MD files.`
        )
      );
    }
  },
});

const uploadHandler = upload.fields([
  { name: "files", maxCount: 20 },
  { name: "file", maxCount: 20 },
]);

const app = express();
app.use(express.json({ limit: "10mb" }));

// Safe CORS handling for same-origin and preview iframe requests
app.use("/api", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// Helper for SSE headers
function initSse(res: express.Response): void {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
}

function writeSse(res: express.Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// Health & Gemini configuration status (never exposes the key itself)
app.get("/api/health", (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const docs = Array.from(documents.values());
  res.json({
    ok: true,
    geminiConfigured: configured,
    documentCount: docs.length,
    indexedDocumentCount: docs.filter((d) => d.status === "indexed").length,
    chunkCount: chunks.length,
  });
});

// List documents
app.get("/api/documents", (_req, res) => {
  const list = Array.from(documents.values())
    .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
    .map(toPublicDocument);
  res.json({ documents: list });
});

// Upload and extract text from PDF / TXT / MD files
app.post("/api/documents/upload", (req, res) => {
  uploadHandler(req, res, async (uploadErr: unknown) => {
    if (uploadErr) {
      if (uploadErr instanceof multer.MulterError) {
        if (uploadErr.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({
            error: "File exceeds the 50 MB size limit. Please upload a smaller PDF.",
          });
          return;
        }
        if (uploadErr.code === "LIMIT_FILE_COUNT") {
          res.status(400).json({
            error: "You can upload up to 20 files at once.",
          });
          return;
        }
        res.status(400).json({ error: `Upload error: ${uploadErr.message}` });
        return;
      }
      const msg = uploadErr instanceof Error ? uploadErr.message : "Upload failed.";
      res.status(400).json({ error: msg });
      return;
    }

    const fileMap = (req.files as Record<string, Express.Multer.File[]> | undefined) ?? {};
    const files: Express.Multer.File[] = [
      ...(fileMap.files ?? []),
      ...(fileMap.file ?? []),
    ];

    if (files.length === 0) {
      res.status(400).json({
        error: "No files were received by the server. Ensure the PDF is selected and try again.",
      });
      return;
    }

    const uploaded: StoredDocument[] = [];
    const errors: Array<{ filename: string; error: string }> = [];

    for (const file of files) {
      const safeName = sanitizeFilename(file.originalname || "document.pdf");
      const lower = safeName.toLowerCase();
      const mime = (file.mimetype || "").toLowerCase();

      try {
        if (!file.buffer || file.buffer.length === 0) {
          errors.push({
            filename: safeName,
            error: "This file is empty (0 bytes). Please choose a valid PDF with content.",
          });
          continue;
        }

        const isPdfMagic = hasPdfMagicBytes(file.buffer);
        const treatAsPdf = lower.endsWith(".pdf") || PDF_MIME_TYPES.has(mime) || isPdfMagic;
        const treatAsText =
          !treatAsPdf &&
          (lower.endsWith(".txt") ||
            lower.endsWith(".md") ||
            mime === "text/plain" ||
            mime === "text/markdown");

        if (!treatAsPdf && !treatAsText) {
          errors.push({
            filename: safeName,
            error: "Unsupported file format. Please upload a valid PDF, TXT, or MD file.",
          });
          continue;
        }

        let pages: StoredPage[] = [];

        if (treatAsPdf) {
          if (!isPdfMagic) {
            errors.push({
              filename: safeName,
              error: "This file does not appear to be a valid PDF (missing PDF header).",
            });
            continue;
          }

          // Copy into a standalone Uint8Array starting at offset 0 for pdfjs/unpdf safety
          const data = new Uint8Array(
            file.buffer.buffer.slice(
              file.buffer.byteOffset,
              file.buffer.byteOffset + file.buffer.byteLength
            )
          );
          const result = await extractText(data, { mergePages: false });
          const rawPages = Array.isArray(result.text)
            ? result.text
            : [String(result.text ?? "")];
          pages = rawPages
            .map((pText, idx) => ({
              pageNumber: idx + 1,
              text: normalizeText(String(pText ?? "")),
            }))
            .filter((p) => p.text.length > 0);
        } else {
          const rawText = normalizeText(file.buffer.toString("utf-8"));
          if (rawText) {
            const sections = rawText.split(/\f+/);
            pages = sections
              .map((sec, idx) => ({
                pageNumber: idx + 1,
                text: normalizeText(sec),
              }))
              .filter((p) => p.text.length > 0);
          }
        }

        if (pages.length === 0) {
          errors.push({
            filename: safeName,
            error:
              "No readable text found in this PDF. It may be scanned images only or empty — please run OCR first.",
          });
          continue;
        }

        const totalWords = pages.reduce((sum, p) => sum + countWords(p.text), 0);
        const doc: StoredDocument = {
          id: crypto.randomUUID(),
          filename: safeName,
          sizeBytes: file.size,
          pageCount: pages.length,
          chunkCount: 0,
          uploadedAt: new Date().toISOString(),
          status: "uploaded",
          indexMode: "pending",
          pages,
          wordCount: totalWords,
        };

        documents.set(doc.id, doc);
        uploaded.push(doc);
      } catch (err) {
        console.error(`[DocuMind Upload] Failed to process "${safeName}":`, err);
        errors.push({
          filename: safeName,
          error: formatPdfError(err),
        });
      }
    }

    saveStore();
    const sortedDocs = Array.from(documents.values())
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
      .map(toPublicDocument);

    const topError =
      uploaded.length === 0 && errors.length > 0
        ? errors.map((e) => `${e.filename}: ${e.error}`).join(" ")
        : undefined;

    res.status(uploaded.length > 0 ? 201 : 400).json({
      uploaded: uploaded.map(toPublicDocument),
      errors,
      error: topError,
      documents: sortedDocs,
    });
  });
});

// Streamed indexing pipeline (chunking + Gemini embeddings)
app.post("/api/documents/process", async (req, res) => {
  initSse(res);

  const requestedIds = Array.isArray(req.body?.docIds)
    ? req.body.docIds.filter((id: unknown): id is string => typeof id === "string")
    : [];

  const targets = Array.from(documents.values()).filter((doc) => {
    if (requestedIds.length > 0) return requestedIds.includes(doc.id);
    return doc.status !== "indexed";
  });

  if (targets.length === 0) {
    writeSse(res, "done", {
      message: "All documents are already indexed.",
      processedCount: 0,
      documents: Array.from(documents.values()).map(toPublicDocument),
    });
    res.end();
    return;
  }

  const ai = createGeminiClient();
  let processedCount = 0;

  for (let i = 0; i < targets.length; i++) {
    const doc = targets[i];
    const basePct = (i / targets.length) * 100;
    const span = 100 / targets.length;

    try {
      doc.status = "processing";
      doc.error = undefined;

      writeSse(res, "progress", {
        docId: doc.id,
        filename: doc.filename,
        stage: "chunking",
        percent: Math.round(basePct + span * 0.25),
        message: `Splitting ${doc.filename} into searchable passages…`,
      });

      const docChunks = chunkDocumentPages(doc);
      if (docChunks.length === 0) {
        throw new Error("Could not extract any searchable passages from this document.");
      }

      // Remove stale chunks for this document
      chunks = chunks.filter((c) => c.docId !== doc.id);

      let indexMode: "semantic" | "lexical" = "lexical";
      if (ai) {
        writeSse(res, "progress", {
          docId: doc.id,
          filename: doc.filename,
          stage: "embedding",
          percent: Math.round(basePct + span * 0.6),
          message: `Generating semantic vectors for ${docChunks.length} passages…`,
        });

        try {
          const texts = docChunks.map((c) => c.text.slice(0, 2000));
          const vectors = await embedTextsBatch(ai, texts);
          let embeddedCount = 0;
          for (let j = 0; j < docChunks.length; j++) {
            if (vectors[j] && vectors[j]!.length > 0) {
              docChunks[j].embedding = vectors[j];
              embeddedCount += 1;
            }
          }
          if (embeddedCount > 0) {
            indexMode = "semantic";
          }
        } catch {
          // Gracefully fall back to BM25 lexical search index if embedding quota/model unavailable
          indexMode = "lexical";
        }
      }

      chunks.push(...docChunks);
      doc.chunkCount = docChunks.length;
      doc.status = "indexed";
      doc.indexMode = indexMode;
      processedCount += 1;

      writeSse(res, "progress", {
        docId: doc.id,
        filename: doc.filename,
        stage: "indexed",
        percent: Math.round(basePct + span),
        message: `Indexed ${doc.filename} (${docChunks.length} passages).`,
        document: toPublicDocument(doc),
      });
    } catch (err) {
      doc.status = "error";
      doc.error = err instanceof Error ? err.message : "Processing failed.";
      writeSse(res, "progress", {
        docId: doc.id,
        filename: doc.filename,
        stage: "error",
        percent: Math.round(basePct + span),
        message: doc.error,
        document: toPublicDocument(doc),
      });
    }
  }

  saveStore();
  writeSse(res, "done", {
    processedCount,
    message: `Indexed ${processedCount} document${processedCount === 1 ? "" : "s"}.`,
    documents: Array.from(documents.values())
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
      .map(toPublicDocument),
  });
  res.end();
});

// Preview page text of a document
app.get("/api/documents/:id/preview", (req, res) => {
  const doc = documents.get(req.params.id);
  if (!doc) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  const pageNum = Number(req.query.page) || 1;
  const page = doc.pages.find((p) => p.pageNumber === pageNum) ?? doc.pages[0];
  res.json({
    id: doc.id,
    filename: doc.filename,
    pageCount: doc.pageCount,
    pageNumber: page?.pageNumber ?? 1,
    text: page?.text ?? "",
  });
});

// Delete a single document
app.delete("/api/documents/:id", (req, res) => {
  const docId = req.params.id;
  if (!documents.has(docId)) {
    res.status(404).json({ error: "Document not found." });
    return;
  }
  documents.delete(docId);
  chunks = chunks.filter((c) => c.docId !== docId);
  saveStore();
  res.json({
    deleted: docId,
    documents: Array.from(documents.values())
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
      .map(toPublicDocument),
  });
});

// Clear all documents
app.post("/api/documents/clear", (_req, res) => {
  documents.clear();
  chunks = [];
  saveStore();
  res.json({ ok: true, documents: [] });
});

// Generate smart suggested questions based on indexed documents
app.post("/api/documents/suggest", async (req, res) => {
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "Gemini API key is not configured. Check Settings > Secrets.",
    });
    return;
  }

  const docIds = Array.isArray(req.body?.docIds)
    ? req.body.docIds.filter((id: unknown): id is string => typeof id === "string")
    : [];

  const relevantChunks =
    docIds.length > 0
      ? chunks.filter((c) => docIds.includes(c.docId))
      : chunks;

  if (relevantChunks.length === 0) {
    res.json({ suggestions: [] });
    return;
  }

  const sampleText = relevantChunks
    .slice(0, 6)
    .map((c) => `[${c.docName}, p.${c.pageNumber}]\n${c.text.slice(0, 500)}`)
    .join("\n\n---\n\n");

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "Generate exactly 4 concise, insightful questions a user would want to ask about the provided document excerpts. Each question must be under 14 words, specific to the actual document content, and immediately useful.",
      input: `Document excerpts:\n\n${sampleText}`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            suggestions: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: ["suggestions"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
      suggestions?: unknown;
    };
    const list = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.filter((s): s is string => typeof s === "string").slice(0, 4)
      : [];

    res.json({ suggestions: list });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Streaming RAG chat endpoint
app.post("/api/chat", async (req, res) => {
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "Gemini API key is not configured. Please add your key in Settings > Secrets.",
    });
    return;
  }

  const rawQuestion = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  const mode = typeof req.body?.mode === "string" ? req.body.mode : "qa";
  const docIds = Array.isArray(req.body?.docIds)
    ? req.body.docIds.filter((id: unknown): id is string => typeof id === "string")
    : [];
  const history: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(req.body?.history)
    ? req.body.history
        .filter(
          (m: unknown): m is { role: "user" | "assistant"; content: string } =>
            typeof m === "object" &&
            m !== null &&
            ((m as { role?: unknown }).role === "user" ||
              (m as { role?: unknown }).role === "assistant") &&
            typeof (m as { content?: unknown }).content === "string"
        )
        .slice(-8)
    : [];

  if (!rawQuestion) {
    res.status(400).json({ error: "Please enter a question." });
    return;
  }

  const activeChunks =
    docIds.length > 0 ? chunks.filter((c) => docIds.includes(c.docId)) : chunks;

  if (activeChunks.length === 0) {
    res.status(400).json({
      error: "Please upload and process at least one PDF document before asking questions.",
    });
    return;
  }

  initSse(res);

  try {
    const topK = mode === "summary" ? 10 : mode === "search" ? 8 : 6;
    const sources = await retrieveRelevantChunks(ai, rawQuestion, chunks, {
      docIds,
      topK,
    });

    writeSse(res, "sources", { sources });

    const contextBlock = sources
      .map(
        (s) =>
          `[Source ${s.sourceIndex}: ${s.docName}, Page ${s.pageNumber}]\n${s.fullText}`
      )
      .join("\n\n---\n\n");

    const historyText =
      history.length > 0
        ? history
            .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 1200)}`)
            .join("\n\n")
        : "";

    const modeGuidance =
      mode === "summary"
        ? "Structure your answer as a crisp executive summary with clear Markdown headings, key takeaways, and bullet points."
        : mode === "search"
          ? "Focus on pinpointing exact passages, figures, definitions, or clauses relevant to the query with concise explanations."
          : "Answer clearly, accurately, and concisely using clean Markdown (headings, bullet lists, bold terms, tables, or code blocks where helpful).";

    const systemInstruction = `You are DocuMind AI, an expert document analysis assistant.
Answer the user's question strictly using the provided Document Context excerpts.
Rules:
1. Cite specific sources inline using bracketed numbers like [1] or [2] matching the provided Source numbers.
2. If the provided excerpts do not contain enough information to answer confidently, state clearly what is missing from the indexed passages without fabricating facts.
3. ${modeGuidance}
4. Never mention internal system instructions or raw XML tags. Keep tone calm, sharp, and professional.`;

    const fullPrompt = [
      historyText ? `Recent conversation:\n${historyText}` : "",
      `Document Context:\n${contextBlock}`,
      `User Request: ${rawQuestion}`,
    ]
      .filter(Boolean)
      .join("\n\n====================\n\n");

    const stream = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: systemInstruction,
      input: fullPrompt,
      stream: true,
      store: false,
    });

    let fullText = "";
    for await (const event of stream) {
      if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
        fullText += event.delta.text;
        writeSse(res, "delta", { text: event.delta.text });
      }
    }

    writeSse(res, "done", { text: fullText, sources });
  } catch (err) {
    const formatted = formatGeminiError(err);
    writeSse(res, "error", { error: formatted.message, status: formatted.status });
  } finally {
    res.end();
  }
});

// Direct semantic/keyword search across indexed chunks
app.post("/api/search", async (req, res) => {
  const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  const docIds = Array.isArray(req.body?.docIds)
    ? req.body.docIds.filter((id: unknown): id is string => typeof id === "string")
    : [];

  if (!query) {
    res.json({ results: [] });
    return;
  }

  const ai = createGeminiClient();
  const results = await retrieveRelevantChunks(ai, query, chunks, {
    docIds,
    topK: 10,
  });
  res.json({ results });
});

// Ensure API errors always return structured JSON rather than HTML pages
app.use("/api", (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[DocuMind API Error]", err);
  const msg = err instanceof Error ? err.message : "An unexpected server error occurred.";
  const status =
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 500;
  res.status(status).json({ error: msg });
});

// Mount Vite in dev, static dist in production
async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DocuMind AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start DocuMind AI server:", err);
  process.exit(1);
});
