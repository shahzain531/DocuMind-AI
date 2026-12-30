import type {
  ChatMode,
  CitationSource,
  DocRecord,
  HealthStatus,
  PagePreview,
} from "../types";

async function parseSseStream(
  response: Response,
  onEvent: (event: string, data: unknown) => void
): Promise<void> {
  if (!response.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const rawBlock = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of rawBlock.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length > 0) {
        const joined = dataLines.join("\n");
        try {
          onEvent(eventName, JSON.parse(joined));
        } catch {
          onEvent(eventName, joined);
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health");
  if (!res.ok) {
    throw new Error("Could not verify server status.");
  }
  return res.json() as Promise<HealthStatus>;
}

export async function fetchDocuments(): Promise<DocRecord[]> {
  const res = await fetch("/api/documents");
  if (!res.ok) {
    throw new Error("Could not load documents.");
  }
  const data = (await res.json()) as { documents: DocRecord[] };
  return data.documents ?? [];
}

export function uploadDocuments(
  files: File[],
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void
): Promise<{
  uploaded: DocRecord[];
  errors: Array<{ filename: string; error: string }>;
  documents: DocRecord[];
  error?: string;
}> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file, file.name);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/documents/upload", true);
    // Do NOT set Content-Type manually — browser sets multipart/form-data boundary automatically

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct, event.loaded, event.total);
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading file. Please check your connection and try again."));
    };

    xhr.onabort = () => {
      reject(new Error("Upload was cancelled."));
    };

    xhr.onload = () => {
      interface UploadPayload {
        uploaded?: DocRecord[];
        errors?: Array<{ filename: string; error: string }>;
        documents?: DocRecord[];
        error?: string;
      }

      const rawText = xhr.responseText || "";
      let parsed: UploadPayload | null = null;

      try {
        parsed = rawText ? (JSON.parse(rawText) as UploadPayload) : null;
      } catch {
        parsed = null;
      }

      if (!parsed || typeof parsed !== "object") {
        const fallbackMsg = rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220);
        reject(
          new Error(
            fallbackMsg
              ? `Server error (${xhr.status}): ${fallbackMsg}`
              : `Upload failed with HTTP status ${xhr.status}.`
          )
        );
        return;
      }

      const payload: UploadPayload = parsed;
      if (xhr.status >= 400 && !payload.errors?.length) {
        reject(new Error(payload.error || `Upload failed with HTTP status ${xhr.status}.`));
        return;
      }

      resolve({
        uploaded: payload.uploaded ?? [],
        errors: payload.errors ?? [],
        documents: payload.documents ?? [],
        error: payload.error,
      });
    };

    xhr.send(formData);
  });
}

export async function processDocumentsStream(
  docIds: string[] | undefined,
  callbacks: {
    onProgress: (info: {
      docId?: string;
      filename?: string;
      stage: string;
      percent: number;
      message: string;
      document?: DocRecord;
    }) => void;
    onDone: (info: {
      processedCount: number;
      message: string;
      documents: DocRecord[];
    }) => void;
  }
): Promise<void> {
  const res = await fetch("/api/documents/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(docIds && docIds.length > 0 ? { docIds } : {}),
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || "Document processing failed.");
  }

  await parseSseStream(res, (event, data) => {
    if (event === "progress" && typeof data === "object" && data !== null) {
      callbacks.onProgress(
        data as {
          docId?: string;
          filename?: string;
          stage: string;
          percent: number;
          message: string;
          document?: DocRecord;
        }
      );
    } else if (event === "done" && typeof data === "object" && data !== null) {
      callbacks.onDone(
        data as {
          processedCount: number;
          message: string;
          documents: DocRecord[];
        }
      );
    }
  });
}

export async function deleteDocument(docId: string): Promise<DocRecord[]> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Could not delete document.");
  }
  const data = (await res.json()) as { documents: DocRecord[] };
  return data.documents ?? [];
}

export async function clearAllDocuments(): Promise<DocRecord[]> {
  const res = await fetch("/api/documents/clear", { method: "POST" });
  if (!res.ok) {
    throw new Error("Could not clear library.");
  }
  return [];
}

export async function fetchDocumentPreview(
  docId: string,
  pageNumber = 1
): Promise<PagePreview> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/preview?page=${pageNumber}`
  );
  if (!res.ok) {
    throw new Error("Could not load document page preview.");
  }
  return res.json() as Promise<PagePreview>;
}

export async function fetchSuggestedQuestions(docIds?: string[]): Promise<string[]> {
  const res = await fetch("/api/documents/suggest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ docIds: docIds ?? [] }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || "Could not generate suggestions.");
  }
  const data = (await res.json()) as { suggestions?: string[] };
  return data.suggestions ?? [];
}

export async function searchDocuments(
  query: string,
  docIds?: string[]
): Promise<CitationSource[]> {
  const res = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, docIds: docIds ?? [] }),
  });
  if (!res.ok) {
    throw new Error("Document search failed.");
  }
  const data = (await res.json()) as { results?: CitationSource[] };
  return data.results ?? [];
}

export async function streamChat(
  params: {
    question: string;
    mode: ChatMode;
    docIds: string[];
    history: Array<{ role: "user" | "assistant"; content: string }>;
    signal?: AbortSignal;
  },
  callbacks: {
    onSources: (sources: CitationSource[]) => void;
    onDelta: (text: string) => void;
    onDone: (payload: { text: string; sources: CitationSource[] }) => void;
    onError: (message: string) => void;
  }
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: params.question,
      mode: params.mode,
      docIds: params.docIds,
      history: params.history,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    callbacks.onError(errBody.error || "Failed to get a response from Gemini AI.");
    return;
  }

  let errored = false;
  await parseSseStream(res, (event, data) => {
    if (event === "sources" && typeof data === "object" && data !== null) {
      const s = (data as { sources?: CitationSource[] }).sources ?? [];
      callbacks.onSources(s);
    } else if (event === "delta" && typeof data === "object" && data !== null) {
      const text = (data as { text?: string }).text ?? "";
      if (text) callbacks.onDelta(text);
    } else if (event === "done" && typeof data === "object" && data !== null) {
      const payload = data as { text?: string; sources?: CitationSource[] };
      callbacks.onDone({
        text: payload.text ?? "",
        sources: payload.sources ?? [],
      });
    } else if (event === "error" && typeof data === "object" && data !== null) {
      errored = true;
      const errMsg = (data as { error?: string }).error || "Streaming error occurred.";
      callbacks.onError(errMsg);
    }
  });

  if (!errored) {
    // Completed cleanly
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
