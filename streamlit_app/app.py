"""
DocuMind AI — Premium PDF Chatbot
Streamlit + LangChain + Gemini AI + FAISS
Ready for Streamlit Community Cloud deployment.
"""

from __future__ import annotations

import ast
import hashlib
import json
import os
import time
from datetime import datetime
from typing import Any

import streamlit as st
import streamlit.components.v1 as components
from dotenv import load_dotenv
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

load_dotenv()

# ---------------------------------------------------------------------------
# Page configuration
# ---------------------------------------------------------------------------
st.set_page_config(
    page_title="DocuMind AI — Your documents. Your AI assistant.",
    page_icon="D",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ---------------------------------------------------------------------------
# Design system & safe, responsive Streamlit CSS
# ---------------------------------------------------------------------------
CUSTOM_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');

:root {
    --dm-bg: #F8FAFC;
    --dm-surface: #FFFFFF;
    --dm-primary: #4F46E5;
    --dm-primary-hover: #4338CA;
    --dm-soft: #EEF2FF;
    --dm-text: #0F172A;
    --dm-secondary: #475569;
    --dm-muted: #94A3B8;
    --dm-border: #E2E8F0;
    --dm-success: #16A34A;
    --dm-error: #DC2626;
}

/* Main animated workspace canvas */
.stApp {
    font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    color: var(--dm-text);
    background:
        radial-gradient(600px circle at 24% 8%, rgba(79, 70, 229, 0.06), transparent 65%),
        radial-gradient(520px circle at 88% 82%, rgba(99, 102, 241, 0.055), transparent 65%),
        linear-gradient(125deg, #F8FAFC 0%, #F4F6FD 50%, #F8FAFC 100%);
    background-size: 200% 200%;
    animation: dm-bg-shift 22s ease-in-out infinite;
}

@keyframes dm-bg-shift {
    0%, 100% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
}

@keyframes dm-fade-up {
    from { opacity: 0; transform: translate3d(0, 12px, 0); }
    to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@keyframes dm-grad-text {
    0%, 100% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
}

@keyframes dm-typing {
    0%, 60%, 100% { transform: translateY(0); opacity: 0.35; }
    30% { transform: translateY(-4px); opacity: 1; }
}

/* Keep main area clean, centered, and clear of fixed header & bottom input */
.block-container {
    max-width: 920px;
    padding-top: 4.5rem;
    padding-bottom: 7.5rem;
}

/* Sidebar styling */
[data-testid="stSidebar"] {
    background-color: var(--dm-surface);
    border-right: 1px solid var(--dm-border);
    z-index: 950;
}

[data-testid="stSidebar"] [data-testid="stVerticalBlock"] {
    gap: 0.65rem;
}

/* Permanently fixed top header staying above scrolling content */
header[data-testid="stHeader"] {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    z-index: 999 !important;
    background: rgba(255, 255, 255, 0.92);
    border-bottom: 1px solid var(--dm-border);
    backdrop-filter: blur(10px);
}

/* Typography */
h1, h2, h3 {
    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    color: var(--dm-text);
    letter-spacing: -0.02em;
}

/* Brand mark */
.dm-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 2px 10px 2px;
    border-bottom: 1px solid var(--dm-border);
    margin-bottom: 6px;
}

.dm-brand-icon {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    background: linear-gradient(135deg, #4F46E5, #6366F1);
    color: #FFFFFF;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-weight: 800;
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 12px -3px rgba(79, 70, 229, 0.45);
    transition: transform 180ms ease;
}

.dm-brand:hover .dm-brand-icon {
    transform: scale(1.06) rotate(-3deg);
}

.dm-brand-text {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-weight: 700;
    font-size: 17px;
    color: var(--dm-text);
}

/* Welcome hero */
.dm-hero {
    text-align: center;
    padding: 2.2rem 0.5rem 1.6rem 0.5rem;
    animation: dm-fade-up 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.dm-hero-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: clamp(2rem, 4.4vw, 3.35rem);
    font-weight: 800;
    line-height: 1.08;
    letter-spacing: -0.03em;
    margin: 0;
    background: linear-gradient(105deg, #0F172A 0%, #3730A3 42%, #4F46E5 68%, #6366F1 100%);
    background-size: 220% 220%;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: dm-grad-text 10s ease-in-out infinite;
}

.dm-hero-sub {
    margin: 14px auto 0 auto;
    max-width: 560px;
    font-size: 15.5px;
    line-height: 1.6;
    color: var(--dm-secondary);
}

/* Feature cards */
.dm-feature-card {
    background: var(--dm-surface);
    border: 1px solid var(--dm-border);
    border-radius: 16px;
    padding: 18px;
    height: 100%;
    transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    animation: dm-fade-up 0.46s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.dm-feature-card:hover {
    transform: translateY(-2px);
    border-color: #C7D2FE;
    box-shadow: 0 10px 28px -12px rgba(79, 70, 229, 0.16);
}

.dm-feature-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-weight: 700;
    font-size: 15px;
    color: var(--dm-text);
    margin: 10px 0 6px 0;
}

.dm-feature-desc {
    font-size: 13.5px;
    line-height: 1.55;
    color: var(--dm-secondary);
    margin: 0;
}

.dm-feature-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--dm-soft);
    color: var(--dm-primary);
    font-weight: 700;
    font-size: 14px;
}

/* Document item cards inside sidebar */
.dm-doc-row {
    background: var(--dm-bg);
    border: 1px solid var(--dm-border);
    border-radius: 12px;
    padding: 10px 12px;
    margin-bottom: 6px;
    transition: border-color 160ms ease, background-color 160ms ease;
}

.dm-doc-row:hover {
    border-color: #C7D2FE;
    background: #FFFFFF;
}

.dm-doc-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--dm-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.dm-doc-meta {
    font-size: 11.5px;
    color: var(--dm-muted);
    margin-top: 2px;
}

.dm-status-ok { color: var(--dm-success); font-size: 12px; font-weight: 600; }
.dm-status-err { color: var(--dm-error); font-size: 12px; font-weight: 600; }

/* Buttons */
.stButton > button {
    border-radius: 11px;
    border: 1px solid var(--dm-border);
    background-color: var(--dm-surface);
    color: var(--dm-text);
    font-weight: 600;
    font-size: 13.5px;
    min-height: 40px;
    transition: transform 120ms ease, background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.stButton > button:hover {
    border-color: #C7D2FE;
    background-color: var(--dm-soft);
    color: #3730A3;
    transform: translateY(-1px);
}

.stButton > button:active {
    transform: scale(0.98);
}

.stButton > button:focus-visible {
    outline: 2px solid var(--dm-primary);
    outline-offset: 2px;
}

.stButton > button[kind="primary"] {
    background-color: var(--dm-primary);
    border-color: var(--dm-primary);
    color: #FFFFFF;
    box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.55);
}

.stButton > button[kind="primary"]:hover {
    background-color: var(--dm-primary-hover);
    border-color: var(--dm-primary-hover);
    color: #FFFFFF;
}

/* File uploader */
[data-testid="stFileUploaderDropzone"] {
    background: var(--dm-bg);
    border: 1.5px dashed #CBD5E1;
    border-radius: 12px;
    transition: border-color 180ms ease, background-color 180ms ease;
}

[data-testid="stFileUploaderDropzone"]:hover {
    border-color: var(--dm-primary);
    background: var(--dm-soft);
}

/* Chat messages */
[data-testid="stChatMessage"] {
    background: var(--dm-surface);
    border: 1px solid var(--dm-border);
    border-radius: 16px;
    padding: 1rem 1.2rem;
    margin-bottom: 0.85rem;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
    animation: dm-fade-up 0.28s cubic-bezier(0.16, 1, 0.3, 1) both;
}

[data-testid="stChatMessage"]:has([data-testid="stChatMessageAvatarUser"]) {
    background: var(--dm-soft);
    border-color: #E0E7FF;
}

[data-testid="stChatMessage"] p,
[data-testid="stChatMessage"] li {
    font-size: 15px;
    line-height: 1.65;
    color: var(--dm-text);
}

/* Smart bottom white chat input (always pinned, never black or hidden) */
[data-testid="stBottom"],
[data-testid="stBottom"] > div {
    background: linear-gradient(to top, #F8FAFC 70%, transparent) !important;
    z-index: 900 !important;
}

[data-testid="stChatInput"] {
    background: transparent !important;
    opacity: 1 !important;
    visibility: visible !important;
}

[data-testid="stChatInput"] > div {
    background-color: var(--dm-surface) !important;
    border: 1px solid #CBD5E1 !important;
    border-radius: 16px !important;
    box-shadow: 0 10px 30px -12px rgba(15, 23, 42, 0.16) !important;
    transition: border-color 180ms ease, box-shadow 180ms ease;
}

[data-testid="stChatInput"] > div:focus-within {
    border-color: var(--dm-primary) !important;
    box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.12), 0 12px 32px -12px rgba(79, 70, 229, 0.2) !important;
}

[data-testid="stChatInput"] textarea {
    color: var(--dm-text) !important;
    background-color: var(--dm-surface) !important;
    font-size: 15px !important;
}

[data-testid="stChatInput"] textarea::placeholder {
    color: var(--dm-muted) !important;
}

[data-testid="stChatInputSubmitButton"] {
    background-color: var(--dm-primary) !important;
    color: #FFFFFF !important;
    border-radius: 10px !important;
}

[data-testid="stChatInputSubmitButton"]:hover {
    background-color: var(--dm-primary-hover) !important;
}

/* Expanders & source panels */
[data-testid="stExpander"] {
    background: var(--dm-bg);
    border: 1px solid var(--dm-border);
    border-radius: 12px;
    transition: border-color 160ms ease;
}

[data-testid="stExpander"]:hover {
    border-color: #C7D2FE;
}

/* Progress bar */
.stProgress > div > div > div > div {
    background-color: var(--dm-primary);
}

/* Typing indicator */
.dm-typing {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 0;
}

.dm-typing span {
    width: 7px;
    height: 7px;
    border-radius: 9999px;
    background: var(--dm-primary);
    animation: dm-typing 1.2s ease-in-out infinite;
}

.dm-typing span:nth-child(2) { animation-delay: 0.15s; }
.dm-typing span:nth-child(3) { animation-delay: 0.3s; }

/* Responsive adjustments */
@media (max-width: 768px) {
    .block-container {
        padding-left: 0.9rem;
        padding-right: 0.9rem;
        padding-top: 1.4rem;
        padding-bottom: 6rem;
    }

    .stButton > button {
        min-height: 44px;
    }

    [data-testid="stChatMessage"] {
        padding: 0.85rem 0.95rem;
    }
}

/* Respect reduced-motion accessibility settings */
@media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
    }
    .dm-hero-title {
        color: #3730A3;
        background: none;
    }
}
</style>
"""

st.markdown(CUSTOM_CSS, unsafe_allow_html=True)

# ---------------------------------------------------------------------------
# Environment / API key helper (Streamlit secrets or env var)
# ---------------------------------------------------------------------------
def get_api_key() -> str:
    try:
        secret_key = st.secrets.get("GEMINI_API_KEY", "")
        if secret_key:
            return str(secret_key).strip()
    except Exception:
        pass
    return os.getenv("GEMINI_API_KEY", "").strip()


API_KEY = get_api_key()
GEMINI_READY = bool(API_KEY)
CHAT_MODEL = "gemini-3.5-flash-lite"
EMBEDDING_MODEL = "models/gemini-embedding-001"


def get_embeddings() -> GoogleGenerativeAIEmbeddings:
    """Create the shared Gemini embedding client for both documents and queries."""
    return GoogleGenerativeAIEmbeddings(
        model=EMBEDDING_MODEL,
        google_api_key=API_KEY,
    )


# ---------------------------------------------------------------------------
# Session state initialization
# ---------------------------------------------------------------------------
def init_state() -> None:
    defaults: dict[str, Any] = {
        "messages": [],
        "vector_store": None,
        "document_chunks": [],
        "embedding_model": None,
        "documents_meta": [],
        "processed_hashes": set(),
        "pending_prompt": None,
        "copy_target_idx": None,
    }
    for key, val in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = val


init_state()

# ---------------------------------------------------------------------------
# Backend: PDF extraction, chunking, FAISS indexing, Gemini RAG chain
# ---------------------------------------------------------------------------
def _file_digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()[:16]


def _ensure_compatible_vector_store() -> FAISS | None:
    """Rebuild FAISS index if existing vectors were created with a different embedding model."""
    store: FAISS | None = st.session_state.vector_store
    stored_model = st.session_state.embedding_model
    saved_chunks: list[Document] = st.session_state.document_chunks

    if store is not None and stored_model == EMBEDDING_MODEL:
        return store

    if saved_chunks and GEMINI_READY:
        rebuilt = FAISS.from_documents(saved_chunks, embedding=get_embeddings())
        st.session_state.vector_store = rebuilt
        st.session_state.embedding_model = EMBEDDING_MODEL
        return rebuilt

    if store is not None and stored_model != EMBEDDING_MODEL:
        # Incompatible vectors without saved chunks — reset so files can be re-embedded cleanly
        st.session_state.vector_store = None
        st.session_state.embedding_model = None
        st.session_state.processed_hashes = set()
        st.session_state.documents_meta = []

    return None


def process_uploaded_pdfs(uploaded_files: list[Any]) -> tuple[int, list[str]]:
    """Extract PDF pages, split into overlapping chunks, embed, and store in FAISS."""
    if not GEMINI_READY:
        return 0, ["GEMINI_API_KEY is missing. Add it to Streamlit Secrets or environment variables."]

    # Ensure we never mix vectors from an older embedding model into the new index
    if (
        st.session_state.vector_store is not None
        and st.session_state.embedding_model != EMBEDDING_MODEL
    ):
        _ensure_compatible_vector_store()

    errors: list[str] = []
    new_docs: list[Document] = []
    new_meta: list[dict[str, Any]] = []
    new_hashes: list[str] = []

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1100,
        chunk_overlap=200,
        separators=["\n\n", "\n", ". ", " ", ""],
    )

    progress_bar = st.progress(0, text="Preparing documents…")
    total_files = len(uploaded_files)

    for idx, file in enumerate(uploaded_files):
        raw_bytes = file.getvalue()
        digest = _file_digest(raw_bytes)
        if digest in st.session_state.processed_hashes:
            continue

        pct = int(((idx + 0.25) / total_files) * 70)
        progress_bar.progress(pct, text=f"Reading {file.name}…")

        try:
            if not raw_bytes:
                errors.append(f"{file.name}: This PDF file is empty (0 bytes).")
                continue

            if b"%PDF-" not in raw_bytes[:1024]:
                errors.append(f"{file.name}: This file does not appear to be a valid PDF.")
                continue

            file.seek(0)
            reader = PdfReader(file)
            if reader.is_encrypted:
                try:
                    decrypted = reader.decrypt("")
                except Exception:
                    decrypted = 0
                if not decrypted:
                    errors.append(f"{file.name}: This PDF is password-protected. Please unlock it and try again.")
                    continue

            page_docs: list[Document] = []
            for p_idx, page in enumerate(reader.pages):
                text = (page.extract_text() or "").strip()
                if text:
                    page_docs.append(
                        Document(
                            page_content=text,
                            metadata={"source": file.name, "page": p_idx + 1},
                        )
                    )

            if not page_docs:
                errors.append(f"{file.name}: No extractable text found (may be a scanned image PDF).")
                continue

            chunks = splitter.split_documents(page_docs)
            new_docs.extend(chunks)
            new_meta.append(
                {
                    "name": file.name,
                    "pages": len(page_docs),
                    "chunks": len(chunks),
                    "size_kb": round(len(raw_bytes) / 1024, 1),
                    "hash": digest,
                }
            )
            new_hashes.append(digest)
        except Exception as exc:
            errors.append(f"{file.name}: {exc}")

    if not new_docs:
        progress_bar.empty()
        return 0, errors

    try:
        progress_bar.progress(82, text="Generating embeddings and updating FAISS index…")
        embeddings = get_embeddings()
        batch_store = FAISS.from_documents(new_docs, embedding=embeddings)
        if (
            st.session_state.vector_store is None
            or st.session_state.embedding_model != EMBEDDING_MODEL
        ):
            st.session_state.vector_store = batch_store
        else:
            st.session_state.vector_store.merge_from(batch_store)

        st.session_state.embedding_model = EMBEDDING_MODEL
        st.session_state.document_chunks.extend(new_docs)
        st.session_state.documents_meta.extend(new_meta)
        st.session_state.processed_hashes.update(new_hashes)
        progress_bar.progress(100, text="Indexing complete.")
        time.sleep(0.35)
        progress_bar.empty()
        return len(new_meta), errors
    except Exception as exc:
        progress_bar.empty()
        errors.append(f"Embedding error ({EMBEDDING_MODEL}): {exc}")
        return 0, errors


_SKIP_BLOCK_TYPES = frozenset({"thought", "thinking", "reasoning", "signature", "metadata"})


def _extract_text_parts(value: Any) -> list[str]:
    """Recursively collect only human-readable text strings from Gemini/LangChain structures."""
    if value is None:
        return []

    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return []
        # Handle legacy history entries that were accidentally saved via str(list_of_blocks)
        if (stripped.startswith("[") and stripped.endswith("]")) or (
            stripped.startswith("{") and stripped.endswith("}")
        ):
            parsed: Any = None
            try:
                parsed = json.loads(stripped)
            except Exception:
                try:
                    parsed = ast.literal_eval(stripped)
                except Exception:
                    parsed = None
            if isinstance(parsed, (list, tuple, dict)):
                nested = _extract_text_parts(parsed)
                if nested:
                    return nested
                # Never fall back to raw metadata/signature-only serialized blocks
                if isinstance(parsed, dict) and any(
                    k in parsed for k in ("type", "extras", "signature", "metadata", "text", "parts", "content")
                ):
                    return []
                if isinstance(parsed, (list, tuple)) and any(
                    isinstance(item, dict)
                    and any(k in item for k in ("type", "extras", "signature", "metadata", "text", "parts", "content"))
                    for item in parsed
                ):
                    return []
        return [value]

    if isinstance(value, (list, tuple)):
        parts: list[str] = []
        for item in value:
            parts.extend(_extract_text_parts(item))
        return parts

    if isinstance(value, dict):
        block_type = str(value.get("type", "")).lower().strip()
        if block_type in _SKIP_BLOCK_TYPES:
            return []

        if "text" in value and isinstance(value["text"], str):
            text_val = value["text"].strip()
            return [value["text"]] if text_val else []

        # Recurse only into known container keys — never stringify metadata/extras/signatures
        for key in ("content", "parts", "output_text"):
            if key in value and value[key] is not None:
                found = _extract_text_parts(value[key])
                if found:
                    return found
        return []

    # LangChain AIMessage / BaseMessage objects expose .content
    if hasattr(value, "content"):
        found = _extract_text_parts(getattr(value, "content"))
        if found:
            return found

    # Google GenAI SDK response objects expose .output_text or .text
    for attr in ("output_text", "text"):
        if hasattr(value, attr):
            raw_attr = getattr(value, attr)
            if callable(raw_attr):
                continue
            found = _extract_text_parts(raw_attr)
            if found:
                return found

    return []


def extract_clean_response(response: Any) -> str:
    """
    Extract only clean, readable Markdown answer text from any Gemini or LangChain response.
    Never returns raw lists, dicts, `type`, `extras`, `signature`, or internal API objects.
    """
    parts = [p for p in _extract_text_parts(response) if p and p.strip()]
    if not parts:
        return "I could not extract a readable answer from the response. Please try asking again."

    # Preserve exact Markdown formatting when combining multiple text blocks
    cleaned = "\n\n".join(p.strip() for p in parts)
    return cleaned


def render_copy_button(text: str, button_id: str) -> None:
    """Render a single styled one-click Copy button that copies only clean answer text."""
    safe_json_text = json.dumps(text).replace("</", "<\\/")
    safe_btn_id = f"dm_copy_{button_id}"
    html = f"""
    <!doctype html>
    <html>
    <head>
    <meta charset="utf-8" />
    <style>
      * {{ box-sizing: border-box; margin: 0; padding: 0; }}
      body {{
        background: transparent;
        font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        overflow: hidden;
      }}
      .copy-btn {{
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 40px;
        min-width: 92px;
        padding: 0 14px;
        border-radius: 11px;
        border: 1px solid #E2E8F0;
        background: #FFFFFF;
        color: #0F172A;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        transition: transform 120ms ease, background-color 160ms ease, border-color 160ms ease, color 160ms ease;
      }}
      .copy-btn:hover {{
        border-color: #C7D2FE;
        background: #EEF2FF;
        color: #3730A3;
      }}
      .copy-btn:active {{
        transform: scale(0.98);
      }}
      .copy-btn.copied {{
        border-color: #BBF7D0;
        background: #F0FDF4;
        color: #16A34A;
      }}
      .copy-btn.error {{
        border-color: #FECACA;
        background: #FEF2F2;
        color: #DC2626;
      }}
      .copy-btn:focus-visible {{
        outline: 2px solid #4F46E5;
        outline-offset: 2px;
      }}
      @media (max-width: 768px) {{
        .copy-btn {{ height: 42px; width: 100%; }}
      }}
    </style>
    </head>
    <body>
      <button id="{safe_btn_id}" type="button" class="copy-btn" aria-label="Copy answer to clipboard">
        <span id="{safe_btn_id}_label">Copy</span>
      </button>
      <script>
        (function() {{
          const textToCopy = {safe_json_text};
          const btn = document.getElementById({json.dumps(safe_btn_id)});
          const label = document.getElementById({json.dumps(safe_btn_id + "_label")});
          let resetTimer = null;

          function setState(text, cls) {{
            if (resetTimer) clearTimeout(resetTimer);
            label.textContent = text;
            btn.classList.remove("copied", "error");
            if (cls) btn.classList.add(cls);
            resetTimer = setTimeout(function() {{
              label.textContent = "Copy";
              btn.classList.remove("copied", "error");
            }}, 2000);
          }}

          function fallbackCopy(str) {{
            const ta = document.createElement("textarea");
            ta.value = str;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.top = "-9999px";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            ta.setSelectionRange(0, str.length);
            let ok = false;
            try {{
              ok = document.execCommand("copy");
            }} catch (e) {{
              ok = false;
            }}
            document.body.removeChild(ta);
            return ok;
          }}

          btn.addEventListener("click", async function() {{
            try {{
              if (navigator.clipboard && window.isSecureContext) {{
                await navigator.clipboard.writeText(textToCopy);
                setState("Copied!", "copied");
              }} else if (fallbackCopy(textToCopy)) {{
                setState("Copied!", "copied");
              }} else {{
                setState("Copy failed", "error");
              }}
            }} catch (err) {{
              if (fallbackCopy(textToCopy)) {{
                setState("Copied!", "copied");
              }} else {{
                setState("Copy failed", "error");
              }}
            }}
          }});
        }})();
      </script>
    </body>
    </html>
    """
    components.html(html, height=44, scrolling=False)


def format_gemini_error(exc: Exception) -> str:
    """Translate Gemini API exceptions into clear, actionable user-facing messages."""
    raw = str(exc).strip()
    lower = raw.lower()
    if any(tok in lower for tok in ("429", "resource_exhausted", "quota", "rate limit")):
        return (
            "Gemini API quota or rate limit exceeded. "
            "Please wait a moment and retry, or check your billing quota."
        )
    if any(tok in lower for tok in ("404", "not_found", "is not found", "no longer available")):
        return (
            f"The configured Gemini model ({CHAT_MODEL}) is unavailable or unsupported "
            f"for this API version. Details: {raw}"
        )
    if any(tok in lower for tok in ("403", "401", "api_key_invalid", "permission_denied", "invalid api key")):
        return (
            "Gemini API key was rejected or lacks permission. "
            "Please verify GEMINI_API_KEY in Streamlit Secrets."
        )
    if any(tok in lower for tok in ("timeout", "timed out", "connection", "network", "unreachable", "dns")):
        return (
            "Could not reach Gemini AI due to a network or timeout error. "
            "Please check your connection and try again."
        )
    return raw or "An unexpected error occurred while contacting Gemini AI."


def ask_documind(question: str, k: int = 5) -> tuple[str, list[dict[str, Any]]]:
    """Retrieve top passages from FAISS using the exact same embedding model and generate a cited Gemini answer."""
    store = _ensure_compatible_vector_store()
    if store is None:
        raise ValueError("Please upload and process at least one PDF first.")

    try:
        query_vector = get_embeddings().embed_query(question)
        docs = store.similarity_search_by_vector(query_vector, k=k)
    except Exception as exc:
        raise RuntimeError(f"Document retrieval failed: {format_gemini_error(exc)}") from exc

    sources: list[dict[str, Any]] = []
    context_parts: list[str] = []

    for idx, doc in enumerate(docs, start=1):
        src_name = str(doc.metadata.get("source", "Document"))
        page_num = int(doc.metadata.get("page", 1))
        snippet = doc.page_content.replace("\n", " ").strip()
        sources.append(
            {
                "index": idx,
                "source": src_name,
                "page": page_num,
                "text": snippet,
            }
        )
        context_parts.append(f"[Source {idx}: {src_name}, Page {page_num}]\n{doc.page_content}")

    history_lines: list[str] = []
    for msg in st.session_state.messages[-6:]:
        label = "User" if msg["role"] == "user" else "Assistant"
        clean_hist = (
            extract_clean_response(msg["content"])
            if msg["role"] == "assistant"
            else str(msg["content"])
        )
        history_lines.append(f"{label}: {clean_hist[:800]}")

    prompt = (
        "You are DocuMind AI, an expert document research assistant.\n"
        "Answer strictly from the provided Document Context.\n"
        "Cite sources inline using bracketed numbers like [1] or [2].\n"
        "Format clearly with Markdown headings, bullets, bold key terms, or tables when useful.\n"
        "If the context lacks the answer, state clearly what is missing.\n\n"
        f"Recent Conversation:\n{chr(10).join(history_lines)}\n\n"
        f"Document Context:\n{chr(10).join(context_parts)}\n\n"
        f"Question: {question}"
    )

    try:
        llm = ChatGoogleGenerativeAI(
            model=CHAT_MODEL,
            google_api_key=API_KEY,
        )
        response = llm.invoke(prompt)
    except Exception as exc:
        raise RuntimeError(format_gemini_error(exc)) from exc

    answer = extract_clean_response(response)
    return answer, sources


# ---------------------------------------------------------------------------
# Sidebar workspace
# ---------------------------------------------------------------------------
with st.sidebar:
    st.markdown(
        """
        <div class="dm-brand">
            <div class="dm-brand-icon">D</div>
            <div class="dm-brand-text">DocuMind AI</div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    if st.button("New Chat", use_container_width=True, type="primary"):
        st.session_state.messages = []
        st.session_state.copy_target_idx = None
        st.rerun()

    st.markdown("**Upload Documents**")
    uploaded_files = st.file_uploader(
        "Upload PDF files",
        type=["pdf"],
        accept_multiple_files=True,
        label_visibility="collapsed",
        help="Upload one or more text-based PDF documents.",
    )

    if st.button(
        "Process Documents",
        use_container_width=True,
        disabled=not uploaded_files,
    ):
        count, errs = process_uploaded_pdfs(uploaded_files)
        if count > 0:
            st.toast(f"Indexed {count} document(s) successfully.", icon="✅")
        for err in errs:
            st.error(err)

    if st.session_state.documents_meta:
        st.markdown("**Indexed Library**")
        for doc_info in st.session_state.documents_meta:
            st.markdown(
                f"""
                <div class="dm-doc-row">
                    <div class="dm-doc-name" title="{doc_info['name']}">{doc_info['name']}</div>
                    <div class="dm-doc-meta">{doc_info['pages']} pages · {doc_info['chunks']} chunks · {doc_info['size_kb']} KB</div>
                </div>
                """,
                unsafe_allow_html=True,
            )

        if st.button("Clear Library & Chat", use_container_width=True):
            st.session_state.vector_store = None
            st.session_state.document_chunks = []
            st.session_state.embedding_model = None
            st.session_state.documents_meta = []
            st.session_state.processed_hashes = set()
            st.session_state.messages = []
            st.toast("Document library cleared.")
            st.rerun()

    st.divider()
    if GEMINI_READY:
        st.markdown('<span class="dm-status-ok">Gemini connected</span>', unsafe_allow_html=True)
    else:
        st.markdown(
            '<span class="dm-status-err">GEMINI_API_KEY missing</span>',
            unsafe_allow_html=True,
        )
        st.caption("Add GEMINI_API_KEY to Streamlit Secrets or your environment.")

# ---------------------------------------------------------------------------
# Main workspace: Welcome screen OR Conversation view
# ---------------------------------------------------------------------------
def enqueue_prompt(text: str) -> None:
    st.session_state.pending_prompt = text


if not st.session_state.messages:
    st.markdown(
        """
        <div class="dm-hero">
            <h1 class="dm-hero-title">Your documents. Your AI assistant.</h1>
            <p class="dm-hero-sub">
                Upload your PDFs in the sidebar to ask complex questions, generate structured
                summaries, and inspect exact cited passages powered by Gemini AI and FAISS.
            </p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    col1, col2, col3 = st.columns(3, gap="medium")
    with col1:
        st.markdown(
            """
            <div class="dm-feature-card">
                <div class="dm-feature-badge">?</div>
                <h3 class="dm-feature-title">Ask Anything</h3>
                <p class="dm-feature-desc">Get accurate, grounded answers across multiple PDFs with inline page citations.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with col2:
        st.markdown(
            """
            <div class="dm-feature-card">
                <div class="dm-feature-badge">S</div>
                <h3 class="dm-feature-title">Smart Summaries</h3>
                <p class="dm-feature-desc">Distill long reports and research papers into clear executive takeaways.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with col3:
        st.markdown(
            """
            <div class="dm-feature-card">
                <div class="dm-feature-badge">/</div>
                <h3 class="dm-feature-title">Instant Document Search</h3>
                <p class="dm-feature-desc">Retrieve exact clauses, figures, and passages using FAISS semantic search.</p>
            </div>
            """,
            unsafe_allow_html=True,
        )

    st.markdown("")
    st.markdown("**Suggested prompts**")
    suggestions = [
        "Summarize the main findings and executive takeaways",
        "List every key metric, date, or milestone mentioned",
        "What risks, limitations, or recommendations are highlighted?",
        "Create a concise section-by-section outline of these documents",
    ]
    s_cols = st.columns(2, gap="small")
    for idx, suggestion in enumerate(suggestions):
        with s_cols[idx % 2]:
            if st.button(suggestion, key=f"sug_{idx}", use_container_width=True):
                if st.session_state.vector_store is None:
                    st.toast("Upload and process a PDF first to ask questions.")
                else:
                    enqueue_prompt(suggestion)
                    st.rerun()
else:
    for idx, msg in enumerate(st.session_state.messages):
        avatar = "👤" if msg["role"] == "user" else "🤖"
        display_text = (
            extract_clean_response(msg["content"])
            if msg["role"] == "assistant"
            else str(msg["content"])
        )
        if msg["role"] == "assistant" and display_text != msg["content"]:
            st.session_state.messages[idx]["content"] = display_text

        with st.chat_message(msg["role"], avatar=avatar):
            st.markdown(display_text)

            if msg["role"] == "assistant":
                sources = msg.get("sources", [])
                if sources:
                    with st.expander(f"View sources ({len(sources)})"):
                        for src in sources:
                            st.markdown(
                                f"**[{src['index']}] {src['source']}** · Page {src['page']}\n\n"
                                f"> {src['text'][:420]}{'…' if len(src['text']) > 420 else ''}"
                            )

                action_cols = st.columns([1.4, 1.5, 0.8, 0.8, 4.5])
                with action_cols[0]:
                    render_copy_button(display_text, button_id=f"{idx}")
                with action_cols[1]:
                    is_last = idx == len(st.session_state.messages) - 1
                    if is_last and st.button("Regenerate", key=f"regen_{idx}", help="Regenerate answer"):
                        prev_q = st.session_state.messages[idx - 1]["content"] if idx > 0 else ""
                        if prev_q:
                            st.session_state.messages.pop()
                            enqueue_prompt(prev_q)
                            st.rerun()
                with action_cols[2]:
                    up_active = msg.get("feedback") == "up"
                    if st.button("+" if up_active else "Good", key=f"up_{idx}", help="Helpful"):
                        st.session_state.messages[idx]["feedback"] = "up"
                        st.toast("Marked helpful.")
                with action_cols[3]:
                    dn_active = msg.get("feedback") == "down"
                    if st.button("-" if dn_active else "Poor", key=f"dn_{idx}", help="Not helpful"):
                        st.session_state.messages[idx]["feedback"] = "down"
                        st.toast("Feedback saved.")

# ---------------------------------------------------------------------------
# Smart chat input & response generation
# ---------------------------------------------------------------------------
user_input = st.chat_input("Ask anything about your documents…")
active_question = user_input or st.session_state.pending_prompt
if st.session_state.pending_prompt:
    st.session_state.pending_prompt = None

if active_question:
    if not GEMINI_READY:
        st.error("GEMINI_API_KEY is not configured. Add it in Streamlit Secrets and rerun.")
    elif st.session_state.vector_store is None:
        st.warning("Please upload and click Process Documents on at least one PDF before asking questions.")
    else:
        already_logged = (
            len(st.session_state.messages) > 0
            and st.session_state.messages[-1]["role"] == "user"
            and st.session_state.messages[-1]["content"] == active_question
        )
        if not already_logged:
            st.session_state.messages.append(
                {
                    "role": "user",
                    "content": active_question,
                    "timestamp": datetime.now().isoformat(),
                }
            )
            with st.chat_message("user", avatar="👤"):
                st.markdown(active_question)

        with st.chat_message("assistant", avatar="🤖"):
            placeholder = st.empty()
            placeholder.markdown(
                '<div class="dm-typing"><span></span><span></span><span></span></div>',
                unsafe_allow_html=True,
            )
            try:
                raw_answer, sources = ask_documind(active_question)
                clean_answer = extract_clean_response(raw_answer)
                placeholder.markdown(clean_answer)
                st.session_state.messages.append(
                    {
                        "role": "assistant",
                        "content": clean_answer,
                        "sources": sources,
                        "feedback": None,
                        "timestamp": datetime.now().isoformat(),
                    }
                )
                st.rerun()
            except Exception as exc:
                placeholder.empty()
                st.error(f"Could not generate answer: {exc}")
