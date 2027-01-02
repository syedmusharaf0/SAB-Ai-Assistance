"use client";

import type { Language, Strings } from "@/lib/i18n";
import { SEGMENTS, type View } from "@/lib/content";
import { SAB_LOGO } from "@/lib/logo";

interface Props {
  t: Strings;
  language: Language;
  view: View;
  healthy: boolean | null;
  onNavigate: (v: View) => void;
  onToggleLanguage: () => void;
  onOpenHistory: () => void;
  onNewChat: () => void;
}

export default function Header({ t, language, view, healthy, onNavigate, onToggleLanguage, onOpenHistory, onNewChat }: Props) {
  const navBtn = (active: boolean) =>
    `whitespace-nowrap border-b-[3px] pb-4 pt-1 text-[15px] transition hover:text-sab focus:outline-none focus-visible:ring-2 focus-visible:ring-sab ${
      active ? "border-sab font-bold text-navy-900" : "border-transparent text-navy-900"
    }`;
  return (
    <header className="sticky top-0 z-20 bg-white shadow-[0_1px_0_rgba(0,0,0,.06)]">
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-3 pt-3 sm:gap-5 sm:px-6 lg:px-11">
        <button
          onClick={onOpenHistory}
          aria-label={t.openSidebar}
          className="rounded-lg p-2 text-navy-900 hover:bg-sand focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
        <button onClick={() => onNavigate("personal")} aria-label={t.home} className="shrink-0 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-sab">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAB_LOGO} alt="SAB — Saudi Awwal Bank (الأول)" className="h-10 w-auto sm:h-[54px]" />
        </button>
        <nav aria-label="SAB" className="ms-2 hidden items-end gap-6 xl:flex">
          {SEGMENTS.filter((s) => s.id !== "invest").map((s) => (
            <button key={s.id} onClick={() => onNavigate(s.id)} aria-current={view === s.id ? "page" : undefined} className={navBtn(view === s.id)}>
              {s.nav[language]}
            </button>
          ))}
          <button onClick={() => onNavigate("about")} aria-current={view === "about" ? "page" : undefined} className={navBtn(view === "about")}>
            {t.navAbout}
          </button>
          <button onClick={() => onNavigate("invest")} aria-current={view === "invest" ? "page" : undefined} className={navBtn(view === "invest")}>
            {t.navInvest}
          </button>
        </nav>
        <div className="ms-auto flex items-center gap-2 pb-3 sm:gap-3">
          <span role="status" className="hidden items-center gap-1.5 text-xs font-medium text-slate-600 md:flex">
            <span aria-hidden className={`h-2 w-2 rounded-full ${healthy === null ? "animate-pulse bg-amber-400" : healthy ? "bg-emerald-500" : "bg-red-500"}`} />
            {healthy === null ? t.checking : healthy ? t.online : t.offline}
          </span>
          <button
            onClick={onNewChat}
            className="hidden rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-navy-900 transition hover:border-sab hover:text-sab focus:outline-none focus-visible:ring-2 focus-visible:ring-sab lg:block"
          >
            + {t.newChat}
          </button>
          <button
            onClick={onToggleLanguage}
            aria-label={language === "en" ? "Switch to Arabic" : "Switch to English"}
            className="rounded-lg px-2 py-2 text-[15px] font-semibold text-navy-900 transition hover:text-sab focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
          >
            {t.language}
          </button>
          <button
            onClick={() => onNavigate("assistant")}
            className="rounded-lg bg-sab px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sab-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-sab focus-visible:ring-offset-2 sm:px-5"
          >
            {t.askAssistant}
          </button>
        </div>
      </div>
      {/* Mobile / tablet segment nav */}
      <nav aria-label="SAB segments" className="flex gap-5 overflow-x-auto px-4 xl:hidden">
        {SEGMENTS.map((s) => (
          <button key={s.id} onClick={() => onNavigate(s.id)} aria-current={view === s.id ? "page" : undefined} className={navBtn(view === s.id)}>
            {s.nav[language]}
          </button>
        ))}
        <button onClick={() => onNavigate("about")} className={navBtn(view === "about")}>{t.navAbout}</button>
      </nav>
      <div className="border-y border-slate-200 bg-[#fafafa]">
        <div className="mx-auto flex w-full max-w-[1440px] items-center gap-6 overflow-x-auto whitespace-nowrap px-3 py-2.5 text-[13px] text-slate-700 sm:px-6 lg:px-11">
          <button onClick={() => onNavigate("security")} className={`hover:text-sab ${view === "security" ? "font-bold text-sab" : ""}`}>{t.securityCenter}</button>
          <button onClick={() => onNavigate("atm")} className={`hover:text-sab ${view === "atm" ? "font-bold text-sab" : ""}`}>{t.atmBranches}</button>
          <button onClick={() => onNavigate("prices")} className={`hover:text-sab ${view === "prices" ? "font-bold text-sab" : ""}`}>{t.prices}</button>
          <span className="ms-auto hidden text-[11px] font-medium text-slate-500 lg:inline">{t.demoBadge}</span>
        </div>
      </div>
    </header>
  );
}
