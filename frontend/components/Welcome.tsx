"use client";

import type { Strings } from "@/lib/i18n";
import { SAB_LOGO } from "@/lib/logo";

/** Option A empty state: official SAB logo, welcome, red rule. No suggested questions. */
export default function Welcome({ t, title }: { t: Strings; title?: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl animate-fade-up px-4 py-12 text-center sm:py-16">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={SAB_LOGO}
        alt="SAB — Saudi Awwal Bank (الأول)"
        className="mx-auto h-20 w-auto sm:h-24"
      />
      <h1 className="mt-7 text-3xl font-extrabold tracking-tight text-navy-900 sm:text-4xl">{title || t.emptyTitle}</h1>
      <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-slate-600">{t.emptySub}</p>
      <div aria-hidden className="mx-auto mt-8 h-[5px] w-[74px] rounded bg-sab" />
    </div>
  );
}
