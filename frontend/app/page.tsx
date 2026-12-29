"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Composer from "@/components/Composer";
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
import { SAB_LOGO } from "@/lib/logo";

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
    async (query: string, appendUser: boolean) => {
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
      try {
        const session = await ensureSession();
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
          controller.signal
        );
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
    [ensureSession, language, t]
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

  return (
    <div className="flex h-dvh overflow-hidden">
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

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Header — Option A: official SAB website identity (red / white / black) */}
        <header className="bg-white">
          <div className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-3 pt-3 sm:gap-6 sm:px-6 lg:px-11">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label={t.openSidebar}
              className="rounded-lg p-2 text-navy-900 hover:bg-sand focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SAB_LOGO} alt="SAB — Saudi Awwal Bank (الأول)" className="h-10 w-auto shrink-0 sm:h-[54px]" />
            <nav aria-label="SAB" className="ms-2 hidden items-center gap-7 text-[15px] text-navy-900 xl:flex">
              <a href="https://www.sab.com/en/personal/" target="_blank" rel="noreferrer" aria-current="page" className="border-b-[3px] border-sab pb-5 font-bold">{t.navPersonal}</a>
              <a href="https://www.sab.com/en/sme/" target="_blank" rel="noreferrer" className="pb-5 hover:text-sab">{t.navSme}</a>
              <a href="https://www.sab.com/en/corporate/" target="_blank" rel="noreferrer" className="pb-5 hover:text-sab">{t.navCorporate}</a>
              <a href="https://www.sab.com/en/private/" target="_blank" rel="noreferrer" className="pb-5 hover:text-sab">{t.navPrivate}</a>
              <a href="https://www.sab.com/en/about-us/" target="_blank" rel="noreferrer" className="pb-5 hover:text-sab">{t.navAbout}</a>
              <a href="https://www.sab.com/en/sab-invest/" target="_blank" rel="noreferrer" className="pb-5 hover:text-sab">{t.navInvest}</a>
            </nav>
            <div className="ms-auto flex items-center gap-2 pb-3 sm:gap-3">
              <span
                role="status"
                title={healthy === null ? t.checking : healthy ? t.online : t.offline}
                className="hidden items-center gap-1.5 text-xs font-medium text-slate-600 md:flex"
              >
                <span
                  aria-hidden
                  className={`h-2 w-2 rounded-full ${healthy === null ? "animate-pulse bg-amber-400" : healthy ? "bg-emerald-500" : "bg-red-500"}`}
                />
                {healthy === null ? t.checking : healthy ? t.online : t.offline}
              </span>
              <button
                onClick={handleNew}
                className="hidden rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-navy-900 transition hover:border-sab hover:text-sab focus:outline-none focus-visible:ring-2 focus-visible:ring-sab sm:block"
              >
                + {t.newChat}
              </button>
              <button
                onClick={() => setLanguage((l) => (l === "en" ? "ar" : "en"))}
                aria-label={language === "en" ? "Switch to Arabic" : "Switch to English"}
                className="rounded-lg px-2 py-2 text-[15px] font-semibold text-navy-900 transition hover:text-sab focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
              >
                {t.language}
              </button>
              <a
                href="https://www.sab.com/"
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-sab px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sab-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-sab focus-visible:ring-offset-2 sm:px-6"
              >
                {t.login}
              </a>
            </div>
          </div>
          <div className="border-y border-slate-200 bg-[#fafafa]">
            <div className="mx-auto flex w-full max-w-[1440px] items-center gap-6 overflow-x-auto whitespace-nowrap px-3 py-2.5 text-[13px] text-slate-700 sm:px-6 lg:px-11">
              <a href="https://www.sab.com/en/personal/" target="_blank" rel="noreferrer" className="hover:text-sab">{t.securityCenter}</a>
              <a href="https://www.sab.com/en/personal/" target="_blank" rel="noreferrer" className="hover:text-sab">{t.atmBranches}</a>
              <a href="https://www.sab.com/en/personal/" target="_blank" rel="noreferrer" className="hidden hover:text-sab sm:inline">{t.prices}</a>
              <span className="ms-auto hidden text-[11px] font-medium text-slate-500 lg:inline">{t.demoBadge}</span>
            </div>
          </div>
          <p className="bg-sab-light px-4 py-1.5 text-center text-[11px] font-medium text-navy-800 lg:hidden">
            {t.demoBadge}
          </p>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto" aria-live="polite">
          {messages.length === 0 ? (
            <Welcome t={t} />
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
    </div>
  );
}
