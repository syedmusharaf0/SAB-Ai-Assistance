import type { Language } from "./i18n";

// All-in-one deployment: frontend and API share one origin, so the API
// base is empty (relative /health, /query, ...). Set NEXT_PUBLIC_API_URL
// only when the API runs on a different origin.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export interface Citation {
  title: string;
  url: string;
  snippet?: string;
  score?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
  citations?: Citation[];
  message_id?: string;
  grounded?: boolean;
  cached?: boolean;
  latency_ms?: number;
  streaming?: boolean;
}

export interface SessionInfo {
  session_id: string;
  access_token: string;
  user_id?: string;
  language: Language;
}

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data?.detail || data?.message || `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

export async function checkHealth(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { signal, cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function createSession(language: Language): Promise<SessionInfo> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language }),
    });
  } catch {
    throw new ApiError("Network error: backend unreachable");
  }
  if (!res.ok) throw new ApiError(await readError(res), res.status);
  const data = await res.json();
  return {
    session_id: data.session_id,
    access_token: data.access_token,
    user_id: data.user_id,
    language: data.language || language,
  };
}

export async function getHistory(sessionId: string, token: string): Promise<ChatMessage[]> {
  const res = await fetch(`${API_URL}/history/${encodeURIComponent(sessionId)}`, {
    headers: authHeaders(token),
    cache: "no-store",
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
  const data = await res.json();
  const messages = Array.isArray(data?.messages) ? data.messages : [];
  return messages.map((m: any, i: number) => ({
    id: m.message_id || `${sessionId}-${i}`,
    message_id: m.message_id,
    role: m.role === "user" ? "user" : "assistant",
    content: m.content || "",
    created_at: m.created_at,
    citations: m.citations || undefined,
  }));
}

export async function deleteSession(sessionId: string, token: string): Promise<void> {
  const res = await fetch(`${API_URL}/session/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok && res.status !== 404) throw new ApiError(await readError(res), res.status);
}

export async function sendFeedback(
  sessionId: string,
  token: string,
  messageId: string,
  rating: 1 | -1,
  comment?: string
): Promise<void> {
  const res = await fetch(`${API_URL}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ session_id: sessionId, message_id: messageId, rating, comment }),
  });
  if (!res.ok) throw new ApiError(await readError(res), res.status);
}

export interface QueryCallbacks {
  onToken: (text: string) => void;
  onCitations: (citations: Citation[]) => void;
  onDone: (meta: { answer?: string; grounded?: boolean; cached?: boolean; latency_ms?: number; message_id?: string }) => void;
}

/**
 * POST /query with stream:true. Parses Server-Sent Events:
 *   event: token     data: {"text": "..."}
 *   event: citations data: {"citations": [...]}
 *   event: done      data: {"answer": "...", "grounded": true, ...}
 *   event: error     data: {"message": "..."}
 * Falls back to a plain JSON response if the backend does not stream.
 */
export async function queryStream(
  sessionId: string,
  token: string,
  query: string,
  language: Language,
  callbacks: QueryCallbacks,
  signal?: AbortSignal,
  segment?: string
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream", ...authHeaders(token) },
      body: JSON.stringify({ session_id: sessionId, query, language, stream: true, ...(segment ? { segment } : {}) }),
      signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") throw err;
    throw new ApiError("Network error: backend unreachable");
  }
  if (!res.ok) throw new ApiError(await readError(res), res.status);

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream") || !res.body) {
    const data = await res.json();
    if (data?.citations) callbacks.onCitations(data.citations);
    if (data?.answer) callbacks.onToken(data.answer);
    callbacks.onDone({
      answer: data?.answer,
      grounded: data?.grounded,
      cached: data?.cached,
      latency_ms: data?.latency_ms,
      message_id: data?.message_id,
    });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;

  const handleEvent = (raw: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    const payload = dataLines.join("\n");
    if (payload === "[DONE]") return;
    let data: any;
    try {
      data = JSON.parse(payload);
    } catch {
      if (event === "token") callbacks.onToken(payload);
      return;
    }
    // Tolerate backends that put the type inside the JSON payload.
    const type = data.type || data.event || event;
    if (type === "token" && typeof (data.text ?? data.token) === "string") callbacks.onToken(data.text ?? data.token);
    else if (type === "citations" && Array.isArray(data.citations)) callbacks.onCitations(data.citations);
    else if (type === "done") {
      sawDone = true;
      if (Array.isArray(data.citations)) callbacks.onCitations(data.citations);
      callbacks.onDone(data);
    } else if (type === "error") {
      throw new ApiError(data.message || "Streaming error");
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, idx).replace(/\r/g, "");
      buffer = buffer.slice(idx + 2);
      if (raw.trim()) handleEvent(raw);
    }
  }
  if (buffer.trim()) handleEvent(buffer.replace(/\r/g, ""));
  if (!sawDone) callbacks.onDone({});
}
