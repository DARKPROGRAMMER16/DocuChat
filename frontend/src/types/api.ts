// TRD §7.2. Mirrors backend/app/schemas.py: change both together.

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentOut {
  id: string;
  title: string;
  original_filename: string;
  status: DocumentStatus;
  page_count: number; // 0 until known
  chunk_count: number;
  file_size_bytes: number;
  error_code: string | null; // e.g. "NO_TEXT"
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentListOut {
  items: DocumentOut[];
}

export interface DocumentUpdateIn {
  title: string;
}

export interface SignedUrlOut {
  url: string;
  expires_in: number;
}

export interface Citation {
  page: number; // 1-based
  snippet: string; // ≤ 300 chars, ends with "…" if cut
  score: number; // cosine similarity 0..1, 3 decimals
  chunk_id: number;
}

export interface MessageOut {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[]; // [] for user messages
  status: "complete" | "stopped" | "error";
  created_at: string;
}

export interface MessageListOut {
  items: MessageOut[];
  has_more: boolean;
}

export interface UsageOut {
  documents_used: number;
  documents_limit: number;
  messages_today: number;
  messages_limit: number;
  resets_at: string; // next 00:00 UTC
}

/** FRD §7 codes the client reacts to; the server may send others. */
export type ErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FILE_TOO_LARGE"
  | "NOT_A_PDF"
  | "PDF_ENCRYPTED"
  | "PDF_CORRUPT"
  | "TOO_MANY_PAGES"
  | "EMPTY_PDF"
  | "DOC_LIMIT_REACHED"
  | "DOCUMENT_NOT_READY"
  | "QUESTION_TOO_LONG"
  | "VALIDATION_ERROR"
  | "DAILY_LIMIT_REACHED"
  | "RATE_LIMITED"
  | "LLM_UNAVAILABLE"
  | "STORAGE_ERROR"
  | "INTERNAL_ERROR";

export interface ErrorBody {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export interface ErrorResponse {
  error: ErrorBody;
}

export interface MessageIn {
  content: string;
  retry_of: string | null;
}
