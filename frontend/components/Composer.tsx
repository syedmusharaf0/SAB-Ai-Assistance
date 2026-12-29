"use client";

import { useEffect, useRef } from "react";
import type { Strings } from "@/lib/i18n";

export const MAX_CHARS = 2000;

interface Props {
  t: Strings;
  value: string;
  busy: boolean;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
}

export default function Composer({ t, value, busy, onChange, onSend, onStop }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && !busy;

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) onSend();
        }}
        className="rounded-2xl border border-navy-900/15 bg-white shadow-lift transition focus-within:border-teal-brand focus-within:ring-4 focus-within:ring-teal-brand/15"
      >
        <label htmlFor="sab-composer" className="sr-only">
          {t.placeholder}
        </label>
        <textarea
          id="sab-composer"
          ref={ref}
          value={value}
          maxLength={MAX_CHARS}
          rows={1}
          placeholder={t.placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          className="max-h-40 w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <div className="flex items-center gap-2 px-3 pb-2.5">
          <span className={`text-[11px] ${value.length > MAX_CHARS * 0.9 ? "font-semibold text-amber-600" : "text-slate-400"}`} aria-live="polite">
            {value.length}/{MAX_CHARS} {t.charLimit}
          </span>
          <span className="ms-auto hidden text-[11px] text-slate-400 sm:block">Enter ↵ · Shift+Enter</span>
          {busy ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={t.stop}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white transition hover:bg-navy-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <span aria-hidden className="block h-3 w-3 rounded-[3px] bg-white" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label={t.send}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-brand text-white transition enabled:hover:bg-teal-dark disabled:cursor-not-allowed disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-brand focus-visible:ring-offset-2"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden className="rtl:-scale-x-100">
                <path d="M12 19V5m-6 6 6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
