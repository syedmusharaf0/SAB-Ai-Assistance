"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Composer from "@/components/Composer";
import FloatingChat from "@/components/FloatingChat";
import Header from "@/components/Header";
import SegmentPage from "@/components/SegmentPage";
import { segmentById, type Product, type Segment, type View } from "@/lib/content";
import MessageBubble from "@/components/MessageBubble";
import Sidebar, { type SessionSummary } from "@/components/Sidebar";
import Welcome from "@/components/Welcome";
import {
  ApiError,
  checkHealth,
  createSession,
  deleteSession,
  getHistory,
  queryStream,
  sendFeedback,
  type ChatMessage,
} from "@/lib/api";
import { STRINGS, type Language } from "@/lib/i18n";

const SESSIONS_KEY = "sab.sessions.v1";
const LANG_KEY = "sab.lang.v1";
const messagesKey = (id: string) => `sab.messages.${id}`;

function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function loadSessions(): SessionSummary[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => s?.session_id && s?.access_token) : [];
  } catch {
    return [];
  }
}

function loadCachedMessages(id: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(messagesKey(id));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function HomePage() {
  const [language, setLanguage] = useState<Language>("en");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [active, setActive] = useState<SessionSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [error, setError] = useState<{ message: string; retryQuery?: string } | null>(null);
  const [feedback, setFeedback] = useState<Record<string, 1 | -1>>({});
  const [view, setView] = useState<View>("personal");
  const [segment, setSegment] = useState<Segment>("personal");
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hydratedRef = useRef(false);

  const t = STRINGS[language];

  /* ---------- hydration: language + stored sessions ---------- */
  useEffect(() => {
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang === "ar" || savedLang === "en") setLanguage(savedLang);
    const stored = loadSessions();
    setSessions(stored);
    if (stored.length) {
      setActive(stored[0]);
      setMessages(loadCachedMessages(stored[0].session_id));
      getHistory(stored[0].session_id, stored[0].access_token)
        .then((history) => {
          if (history.length) setMessages(history);
        })
        .catch(() => {
          /* keep local cache; health indicator shows service state */
        });
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "ar" ? "ar" : "en";
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    if (hydratedRef.current) localStorage.setItem(LANG_KEY, language);
  }, [language]);

  useEffect(() => {
    if (hydratedRef.current) localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  }, [sessions]);

  /* Cache finished messages locally so history survives reloads/API downtime. */
  useEffect(() => {
    if (!active || busy) return;
    try {
      localStorage.setItem(
        messagesKey(active.session_id),
        JSON.stringify(messages.map(({ streaming, ...rest }) => rest))
      );
    } catch {
      /* storage full/unavailable */
    }
  }, [messages, active, busy]);

  /* ---------- health polling ---------- */
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const ok = await checkHealth();
      if (!cancelled) setHealthy(ok);
    };
    poll();
    const timer = setInterval(poll, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  /* ---------- auto-scroll ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (el && messages.length > 0) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const upsertSession = useCallback((summary: SessionSummary) => {
    setSessions((prev) => [summary, ...prev.filter((s) => s.session_id !== summary.session_id)]);
    setActive(summary);
  }, []);

  const ensureSession = useCallback(async (): Promise<SessionSummary> => {
    if (active) return active;
    const created = await createSession(language);
    const summary: SessionSummary = {
      session_id: created.session_id,
      access_token: created.access_token,
      title: t.untitled,
      language,
      updated_at: Date.now(),
    };
    upsertSession(summary);
    return summary;
  }, [active, language, t.untitled, upsertSession]);

  const runQuery = useCallback(
    async (query: string, appendUser: boolean, segOverride?: Segment) => {
      const assistantId = uid();
      setBusy(true);
      setError(null);
      setMessages((prev) => [
        ...prev,
        ...(appendUser ? [{ id: uid(), role: "user" as const, content: query }] : []),
        { id: assistantId, role: "assistant" as const, content: "", streaming: true },
      ]);
      const controller = new AbortController();
      abortRef.current = controller;
      const attempt = async (session: SessionSummary) => {
        await queryStream(
          session.session_id,
          session.access_token,
          query,
          language,
          {
            onToken: (text) =>
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + text } : m))
              ),
            onCitations: (citations) =>
              setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, citations } : m))),
            onDone: (meta) =>
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: meta.answer || m.content,
                        streaming: false,
                        grounded: meta.grounded,
                        cached: meta.cached,
                        latency_ms: meta.latency_ms,
                        message_id: meta.message_id,
                      }
                    : m
                )
              ),
          },
          controller.signal,
          segOverride ?? segment
        );
      };
      try {
        let session = await ensureSession();
        try {
          await attempt(session);
        } catch (err: any) {
          // Stale session (server restarted / Redis cleared): drop it,
          // create a fresh session and retry once transparently.
          const stale = err instanceof ApiError &&
            (err.status === 404 || err.status === 401 || /session not found/i.test(err.message));
          if (!stale) throw err;
          setSessions((prev) => prev.filter((x) => x.session_id !== session.session_id));
          localStorage.removeItem(messagesKey(session.session_id));
          setActive(null);
          const created = await createSession(language);
          session = { session_id: created.session_id, access_token: created.access_token,
                      title: t.untitled, language, updated_at: Date.now() };
          upsertSession(session);
          await attempt(session);
        }
        setHealthy(true);
        // Title the conversation after its first question.
        setSessions((prev) =>
          prev.map((s) =>
            s.session_id === session.session_id
              ? {
                  ...s,
                  title: s.title === STRINGS.en.untitled || s.title === STRINGS.ar.untitled ? query.slice(0, 52) : s.title,
                  updated_at: Date.now(),
                }
              : s
          )
        );
      } catch (err: any) {
        if (err?.name === "AbortError") {
          setMessages((prev) =>
            prev
              .map((m) => (m.id === assistantId ? { ...m, streaming: false } : m))
              .filter((m) => !(m.id === assistantId && !m.content))
          );
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
          const unreachable = err instanceof ApiError && /unreachable|network/i.test(err.message);
          if (unreachable) setHealthy(false);
          setError({ message: unreachable ? t.apiDown : err?.message || t.apiDown, retryQuery: query });
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [ensureSession, language, segment, t, upsertSession]
  );

  const handleSend = useCallback(() => {
    const query = input.trim();
    if (!query || busy) return;
    setInput("");
    void runQuery(query, true);
  }, [input, busy, runQuery]);


  const handleNew = useCallback(() => {
    abortRef.current?.abort();
    setActive(null);
    setMessages([]);
    setInput("");
    setError(null);
    setSidebarOpen(false);
  }, []);

  const handleSelect = useCallback(async (summary: SessionSummary) => {
    abortRef.current?.abort();
    setActive(summary);
    setSidebarOpen(false);
    setError(null);
    setMessages(loadCachedMessages(summary.session_id));
    try {
      const history = await getHistory(summary.session_id, summary.access_token);
      if (history.length) setMessages(history);
    } catch {
      /* local cache already shown */
    }
  }, []);

  const handleDelete = useCallback(
    async (summary: SessionSummary) => {
      setSessions((prev) => prev.filter((s) => s.session_id !== summary.session_id));
      localStorage.removeItem(messagesKey(summary.session_id));
      if (active?.session_id === summary.session_id) {
        setActive(null);
        setMessages([]);
      }
      try {
        await deleteSession(summary.session_id, summary.access_token);
      } catch {
        /* already removed locally */
      }
    },
    [active]
  );

  const handleClearAll = useCallback(async () => {
    const all = sessions;
    setSessions([]);
    setActive(null);
    setMessages([]);
    all.forEach((s) => localStorage.removeItem(messagesKey(s.session_id)));
    await Promise.allSettled(all.map((s) => deleteSession(s.session_id, s.access_token)));
  }, [sessions]);

  const handleFeedback = useCallback(
    async (message: ChatMessage, rating: 1 | -1) => {
      setFeedback((prev) => ({ ...prev, [message.id]: rating }));
      if (!active || !message.message_id) return;
      try {
        await sendFeedback(active.session_id, active.access_token, message.message_id, rating);
      } catch {
        /* keep local state; feedback is best-effort */
      }
    },
    [active]
  );

  const navigate = useCallback((v: View) => {
    if (v !== "assistant" && v !== "about" && v !== "security" && v !== "atm" && v !== "prices") {
      setSegment(v);
    }
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);

  const openAssistant = useCallback((seg: Segment) => {
    setSegment(seg);
    setView("assistant");
    window.scrollTo({ top: 0 });
  }, []);

  const askProduct = useCallback(
    (seg: Segment, product: Product) => {
      setSegment(seg);
      setView("assistant");
      window.scrollTo({ top: 0 });
      const q = `${t.askAbout} ${product.name[language]}`;
      void runQuery(q, true, seg);
    },
    [language, runQuery, t.askAbout]
  );

  const segContent = segmentById(segment);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Sidebar
        t={t}
        sessions={sessions}
        activeId={active?.session_id ?? null}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNew={handleNew}
        onSelect={handleSelect}
        onDelete={handleDelete}
        onClearAll={handleClearAll}
      />

      <Header
        t={t}
        language={language}
        view={view}
        healthy={healthy}
        onNavigate={navigate}
        onToggleLanguage={() => setLanguage((l) => (l === "en" ? "ar" : "en"))}
        onOpenHistory={() => setSidebarOpen(true)}
        onNewChat={() => { handleNew(); setView("assistant"); }}
      />

      {view !== "assistant" ? (
        <main className="min-h-0 flex-1 overflow-y-auto">
          <SegmentPage
            t={t}
            language={language}
            view={view}
            onAskProduct={askProduct}
            onOpenAssistant={openAssistant}
            onNavigate={navigate}
          />
        </main>
      ) : (
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="border-b border-slate-100 bg-white">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-3 py-2.5 sm:px-4">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-sab" />
            <p className="text-sm font-bold text-navy-900">{segContent.assistantName[language]}</p>
            <span className="text-xs text-slate-500">{segContent.nav[language]}</span>
          </div>
        </div>
        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
          {messages.length === 0 ? (
            <Welcome t={t} title={segContent.assistantName[language]} />
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-5 px-3 py-6 sm:px-4">
              {messages.map((m) => (
                <MessageBubble key={m.id} t={t} message={m} feedback={feedback[m.id]} onFeedback={handleFeedback} />
              ))}
            </div>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div role="alert" className="mx-auto w-full max-w-3xl px-3 sm:px-4">
            <div className="mb-2 flex animate-fade-up flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="min-w-0 flex-1">
                <strong className="font-semibold">{t.errorTitle}: </strong>
                {error.message}
              </p>
              {error.retryQuery && (
                <button
                  onClick={() => void runQuery(error.retryQuery!, false)}
                  disabled={busy}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
                >
                  {t.retry}
                </button>
              )}
              <button
                onClick={() => setError(null)}
                aria-label={t.dismiss}
                className="rounded-lg px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <Composer t={t} value={input} busy={busy} onChange={setInput} onSend={handleSend} onStop={() => abortRef.current?.abort()} />
        <footer className="px-4 pb-3 text-center text-[11px] leading-relaxed text-slate-500">{t.footer}</footer>
      </main>
      )}

      {view !== "assistant" && (
        <FloatingChat
          t={t}
          assistantName={segContent.assistantName[language]}
          messages={messages}
          busy={busy}
          onSend={(q) => void runQuery(q, true)}
          onExpand={() => setView("assistant")}
        />
      )}
    </div>
  );
}
