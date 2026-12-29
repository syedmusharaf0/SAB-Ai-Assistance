"use client";

import type { Citation } from "@/lib/api";
import type { Strings } from "@/lib/i18n";

function domain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function Citations({ t, citations }: { t: Strings; citations: Citation[] }) {
  if (!citations?.length) return null;
  // De-duplicate by URL, keep first occurrence.
  const seen = new Set<string>();
  const unique = citations.filter((c) => c.url && !seen.has(c.url) && seen.add(c.url));
  return (
    <div className="mt-4 border-t border-navy-900/8 pt-3">
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-navy-700/70">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
          <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t.sources}
      </p>
      <ol className="flex flex-wrap gap-2">
        {unique.map((c, i) => (
          <li key={c.url}>
            <a
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              title={c.snippet || c.title}
              className="group inline-flex max-w-[280px] items-center gap-2 rounded-full border border-teal-brand/30 bg-teal-light px-3 py-1.5 text-xs font-medium text-navy-800 transition hover:border-teal-brand hover:bg-teal-brand hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-brand"
            >
              <span aria-hidden className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-navy-900 text-[10px] font-bold text-white group-hover:bg-white group-hover:text-navy-900">
                {i + 1}
              </span>
              <span className="truncate">{c.title || domain(c.url)}</span>
              <span className="shrink-0 text-[10px] opacity-60">{domain(c.url)} ↗</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
