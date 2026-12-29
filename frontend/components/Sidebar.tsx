"use client";

import type { Strings } from "@/lib/i18n";
import { SAB_LOGO } from "@/lib/logo";

export interface SessionSummary {
  session_id: string;
  access_token: string;
  title: string;
  language: string;
  updated_at: number;
}

interface Props {
  t: Strings;
  sessions: SessionSummary[];
  activeId: string | null;
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onSelect: (s: SessionSummary) => void;
  onDelete: (s: SessionSummary) => void;
  onClearAll: () => void;
}

export default function Sidebar({ t, sessions, activeId, open, onClose, onNew, onSelect, onDelete, onClearAll }: Props) {
  return (
    <>
      {open && (
        <button
          aria-label={t.closeSidebar}
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px]"
        />
      )}
      <aside
        aria-label={t.history}
        className={`fixed inset-y-0 start-0 z-40 flex w-80 max-w-[86vw] shrink-0 flex-col bg-white text-navy-900 shadow-lift transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full rtl:translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 px-5 pb-4 pt-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAB_LOGO} alt="SAB — Saudi Awwal Bank (الأول)" className="h-11 w-auto" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-tight">{t.appName}</p>
            <p className="truncate text-[11px] text-slate-500">Saudi Awwal Bank</p>
          </div>
          <button
            onClick={onClose}
            aria-label={t.closeSidebar}
            className="ms-auto rounded-lg p-2 text-slate-500 hover:bg-sand hover:text-navy-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
          >
            ✕
          </button>
        </div>

        <div className="px-4">
          <button
            onClick={onNew}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-brand px-4 py-2.5 text-sm font-semibold text-white shadow-card transition hover:bg-teal-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-sab focus-visible:ring-offset-2"
          >
            <span aria-hidden className="text-base leading-none">+</span> {t.newChat}
          </button>
        </div>

        <p className="px-5 pb-2 pt-6 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{t.history}</p>
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {sessions.length === 0 ? (
            <p className="px-2 py-3 text-sm text-slate-500">{t.noHistory}</p>
          ) : (
            <ul className="space-y-1">
              {sessions.map((s) => (
                <li key={s.session_id} className="group relative">
                  <button
                    onClick={() => onSelect(s)}
                    aria-current={s.session_id === activeId ? "true" : undefined}
                    className={`w-full truncate rounded-lg px-3 py-2.5 pe-9 text-start text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sab ${
                      s.session_id === activeId ? "bg-sab-light font-semibold text-navy-900 shadow-[inset_3px_0_0_#db0011]" : "text-slate-700 hover:bg-sand hover:text-navy-900"
                    }`}
                    title={s.title}
                  >
                    {s.title || t.untitled}
                  </button>
                  <button
                    onClick={() => onDelete(s)}
                    aria-label={`${t.deleteChat}: ${s.title || t.untitled}`}
                    className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 opacity-0 transition hover:bg-white/10 hover:text-white focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sab group-hover:opacity-100"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                      <path d="M3 6h18M8 6V4h8v2m1 0-1 14H8L7 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>

        <div className="border-t border-slate-200 px-5 py-4">
          {sessions.length > 0 && (
            <button
              onClick={onClearAll}
              className="mb-3 rounded text-xs font-medium text-slate-500 underline-offset-2 hover:text-sab hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
            >
              {t.clearAll}
            </button>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500">{t.demoBadge}</p>
        </div>
      </aside>
    </>
  );
}
