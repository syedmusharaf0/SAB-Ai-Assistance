"use client";

import { memo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage } from "@/lib/api";
import type { Strings } from "@/lib/i18n";
import Citations from "./Citations";
import { SAB_LOGO } from "@/lib/logo";

interface Props {
  t: Strings;
  message: ChatMessage;
  feedback?: 1 | -1;
  onFeedback: (message: ChatMessage, rating: 1 | -1) => void;
}

function MessageBubble({ t, message, feedback, onFeedback }: Props) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  if (isUser) {
    return (
      <div className="flex animate-fade-up justify-end" aria-label={t.you}>
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-navy-900 px-4 py-3 text-[15px] leading-relaxed text-white shadow-card sm:max-w-[75%]">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex animate-fade-up gap-3" aria-label={t.assistant}>
      <div aria-hidden className="mt-1 flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white px-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={SAB_LOGO} alt="" className="h-6 w-auto" />
      </div>
      <div className="min-w-0 max-w-[92%] flex-1 rounded-2xl rounded-es-md border border-navy-900/10 bg-white px-4 py-3 shadow-card sm:max-w-[85%]">
        {message.content ? (
          <div className="prose-sab text-[15px] leading-relaxed text-slate-800">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-dark underline decoration-teal-brand/40 underline-offset-2 hover:decoration-teal-brand">
                    {children}
                  </a>
                ),
                table: ({ children }) => (
                  <div className="my-3 overflow-x-auto rounded-lg border border-navy-900/10">
                    <table className="w-full border-collapse text-sm">{children}</table>
                  </div>
                ),
                th: ({ children }) => <th className="bg-navy-900 px-3 py-2 text-start font-semibold text-white">{children}</th>,
                td: ({ children }) => <td className="border-t border-navy-900/10 px-3 py-2 align-top">{children}</td>,
                p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 ps-5 last:mb-0">{children}</ul>,
                ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 ps-5 last:mb-0">{children}</ol>,
                h1: ({ children }) => <h3 className="mb-2 mt-3 text-base font-bold text-navy-900 first:mt-0">{children}</h3>,
                h2: ({ children }) => <h3 className="mb-2 mt-3 text-base font-bold text-navy-900 first:mt-0">{children}</h3>,
                h3: ({ children }) => <h4 className="mb-1.5 mt-3 text-[15px] font-bold text-navy-900 first:mt-0">{children}</h4>,
                code: ({ children }) => <code className="rounded bg-sand px-1.5 py-0.5 font-mono text-[13px] text-navy-800">{children}</code>,
                blockquote: ({ children }) => (
                  <blockquote className="my-2 border-s-4 border-gold bg-sand px-3 py-2 text-slate-700">{children}</blockquote>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
            {message.streaming && <span aria-hidden className="ms-0.5 inline-block h-4 w-2 animate-pulse bg-teal-brand align-text-bottom" />}
          </div>
        ) : (
          <div className="flex items-center gap-2 py-1 text-sm text-slate-500" role="status" aria-live="polite">
            <span className="flex gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 animate-pulse-dot rounded-full bg-teal-brand" style={{ animationDelay: `${i * 0.18}s` }} />
              ))}
            </span>
            {t.thinking}
          </div>
        )}

        {!message.streaming && message.citations && <Citations t={t} citations={message.citations} />}

        {!message.streaming && message.content && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {message.grounded && (
              <span className="me-1 rounded-full bg-teal-light px-2 py-0.5 text-[11px] font-medium text-teal-dark">✓ {t.grounded}</span>
            )}
            {message.cached && (
              <span className="me-1 rounded-full bg-sand px-2 py-0.5 text-[11px] font-medium text-slate-600">{t.cached}</span>
            )}
            {typeof message.latency_ms === "number" && (
              <span className="me-1 text-[11px] text-slate-400">{(message.latency_ms / 1000).toFixed(1)}s</span>
            )}
            <button
              onClick={copy}
              aria-label={t.copy}
              className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-sand hover:text-navy-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-brand"
            >
              {copied ? `✓ ${t.copied}` : `⧉ ${t.copy}`}
            </button>
            <button
              onClick={() => onFeedback(message, 1)}
              aria-label={t.helpful}
              aria-pressed={feedback === 1}
              className={`rounded-lg px-2 py-1.5 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-brand ${
                feedback === 1 ? "bg-teal-light text-teal-dark" : "text-slate-500 hover:bg-sand hover:text-navy-900"
              }`}
            >
              👍
            </button>
            <button
              onClick={() => onFeedback(message, -1)}
              aria-label={t.notHelpful}
              aria-pressed={feedback === -1}
              className={`rounded-lg px-2 py-1.5 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-brand ${
                feedback === -1 ? "bg-red-50 text-red-600" : "text-slate-500 hover:bg-sand hover:text-navy-900"
              }`}
            >
              👎
            </button>
            {feedback && <span className="text-xs text-slate-400">{t.feedbackThanks}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(MessageBubble);
