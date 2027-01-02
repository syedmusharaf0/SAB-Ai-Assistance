"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/api";
import type { Strings } from "@/lib/i18n";
import { SAB_LOGO } from "@/lib/logo";

interface Props {
  t: Strings;
  assistantName: string;
  messages: ChatMessage[];
  busy: boolean;
  onSend: (query: string) => void;
  onExpand: () => void;
}

export default function FloatingChat({ t, assistantName, messages, busy, onSend, onExpand }: Props) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && open) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  const submit = () => {
    const q = value.trim();
    if (!q || busy) return;
    setValue("");
    onSend(q);
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label={t.openAssistant}
        className="fixed bottom-5 end-5 z-40 flex items-center gap-2.5 rounded-full bg-sab py-3 pe-5 ps-4 text-sm font-bold text-white shadow-lift transition hover:bg-sab-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-sab focus-visible:ring-offset-2"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M21 12a8 8 0 0 1-8 8H4l2.3-2.9A8 8 0 1 1 21 12z" strokeLinejoin="round" />
          <path d="M8.5 11h.01M12 11h.01M15.5 11h.01" strokeLinecap="round" strokeWidth="2.6" />
        </svg>
        {t.askAssistant}
      </button>
    );
  }

  return (
    <section
      aria-label={assistantName}
      className="fixed bottom-4 end-4 z-40 flex h-[min(560px,calc(100dvh-2rem))] w-[min(384px,calc(100vw-2rem))] animate-fade-up flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift"
    >
      <div className="flex items-center gap-3 bg-navy-950 px-4 py-3 text-white">
        <span className="rounded-md bg-white px-1.5 py-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAB_LOGO} alt="" className="h-6 w-auto" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight">{assistantName}</p>
          <p className="truncate text-[11px] text-white/65">{t.tagline}</p>
        </div>
        <button onClick={onExpand} aria-label={t.expandAssistant} title={t.expandAssistant} className="ms-auto rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button onClick={() => setOpen(false)} aria-label={t.closeAssistant} className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          ✕
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-sand px-3 py-4" aria-live="polite">
        {messages.length === 0 ? (
          <p className="px-2 pt-6 text-center text-sm leading-relaxed text-slate-600">{t.emptySub}</p>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-navy-900 px-3.5 py-2.5 text-sm leading-relaxed text-white">{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl rounded-es-md border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 shadow-card">
                  {m.content ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <span className="flex items-center gap-2 text-slate-500" role="status">
                      <span className="flex gap-1" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-sab" style={{ animationDelay: `${i * 0.18}s` }} />
                        ))}
                      </span>
                      {t.thinking}
                    </span>
                  )}
                  {!m.streaming && m.citations && m.citations.length > 0 && (
                    <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-500">
                      <span className="font-semibold uppercase tracking-wide">{t.sources}: </span>
                      {[...new Set(m.citations.map((c) => c.title).filter(Boolean))].slice(0, 4).join(" · ")}
                    </p>
                  )}
                </div>
              </div>
            )
          )
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
      >
        <label htmlFor="sab-widget-input" className="sr-only">{t.placeholder}</label>
        <textarea
          id="sab-widget-input"
          value={value}
          rows={1}
          maxLength={2000}
          placeholder={t.placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          className="max-h-24 min-w-0 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm leading-relaxed focus:border-sab focus:outline-none focus:ring-2 focus:ring-sab/20"
        />
        <button
          type="submit"
          disabled={!value.trim() || busy}
          aria-label={t.send}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sab text-white transition enabled:hover:bg-sab-dark disabled:cursor-not-allowed disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="rtl:-scale-x-100">
            <path d="M12 19V5m-6 6 6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
    </section>
  );
}
