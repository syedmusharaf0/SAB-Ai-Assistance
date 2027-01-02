"use client";

import type { Language, Strings } from "@/lib/i18n";
import { INFO_PAGES, segmentById, type Product, type Segment, type View } from "@/lib/content";
import { SAB_LOGO } from "@/lib/logo";

interface Props {
  t: Strings;
  language: Language;
  view: Exclude<View, "assistant">;
  onAskProduct: (segment: Segment, product: Product) => void;
  onOpenAssistant: (segment: Segment) => void;
  onNavigate: (v: View) => void;
}

function Hero({ title, sub, cta, onCta }: { title: string; sub: string; cta: string; onCta: () => void }) {
  return (
    <section className="relative overflow-hidden bg-navy-950 text-white">
      <div aria-hidden className="absolute -end-24 -top-24 h-80 w-80 rounded-full bg-sab/90 blur-3xl" />
      <div aria-hidden className="absolute -bottom-32 start-1/3 h-72 w-72 rounded-full bg-sab/40 blur-3xl" />
      <div className="relative mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-11">
        <div className="mb-6 inline-block rounded-lg bg-white px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAB_LOGO} alt="SAB — Saudi Awwal Bank (الأول)" className="h-10 w-auto sm:h-12" />
        </div>
        <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{title}</h1>
        <div aria-hidden className="mt-5 h-[5px] w-[74px] rounded bg-sab" />
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">{sub}</p>
        <button
          onClick={onCta}
          className="mt-8 rounded-lg bg-sab px-6 py-3 text-sm font-bold text-white transition hover:bg-sab-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {cta}
        </button>
      </div>
    </section>
  );
}

export function SiteFooter({ t, language, onNavigate }: { t: Strings; language: Language; onNavigate: (v: View) => void }) {
  const link = "block py-1 text-start text-sm text-white/75 transition hover:text-white";
  return (
    <footer className="bg-navy-950 text-white">
      <div className="mx-auto grid w-full max-w-[1440px] gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-11">
        <div>
          <div className="inline-block rounded-lg bg-white px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SAB_LOGO} alt="SAB — Saudi Awwal Bank (الأول)" className="h-10 w-auto" />
          </div>
          <p className="mt-4 text-sm leading-relaxed text-white/70">{t.tagline}</p>
          <p className="mt-3 text-sm font-semibold" dir="ltr">800 124 8888</p>
        </div>
        <nav aria-label={t.segments}>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-white/50">{t.segments}</h3>
          <button className={link} onClick={() => onNavigate("personal")}>{language === "ar" ? "الأفراد" : "Personal"}</button>
          <button className={link} onClick={() => onNavigate("sme")}>{language === "ar" ? "المنشآت الصغيرة والمتوسطة" : "SME"}</button>
          <button className={link} onClick={() => onNavigate("corporate")}>{language === "ar" ? "الشركات" : "Corporate"}</button>
          <button className={link} onClick={() => onNavigate("private")}>{language === "ar" ? "المصرفية الخاصة" : "Private"}</button>
          <button className={link} onClick={() => onNavigate("invest")}>{t.navInvest}</button>
        </nav>
        <nav aria-label={t.quickLinks}>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-white/50">{t.quickLinks}</h3>
          <button className={link} onClick={() => onNavigate("about")}>{t.navAbout}</button>
          <button className={link} onClick={() => onNavigate("assistant")}>{t.askAssistant}</button>
          <button className={link} onClick={() => onNavigate("prices")}>{t.prices}</button>
        </nav>
        <nav aria-label={t.support}>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-white/50">{t.support}</h3>
          <button className={link} onClick={() => onNavigate("security")}>{t.securityCenter}</button>
          <button className={link} onClick={() => onNavigate("atm")}>{t.atmBranches}</button>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-2 px-4 py-4 text-[11px] text-white/55 sm:px-6 lg:px-11">
          <span>{t.rights}</span>
          <span className="ms-auto">{t.demoBadge}</span>
        </div>
      </div>
    </footer>
  );
}

export default function SegmentPage({ t, language, view, onAskProduct, onOpenAssistant, onNavigate }: Props) {
  if (view === "about" || view === "security" || view === "atm" || view === "prices") {
    const page = INFO_PAGES[view];
    return (
      <div className="animate-fade-up">
        <Hero title={page.title[language]} sub={page.sub[language]} cta={t.askAssistant} onCta={() => onOpenAssistant("personal")} />
        <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-11">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {page.items.map((item) => (
              <article key={item.title.en} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
                <div aria-hidden className="mb-4 h-[4px] w-10 rounded bg-sab" />
                <h2 className="text-lg font-bold text-navy-900">{item.title[language]}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc[language]}</p>
              </article>
            ))}
          </div>
        </section>
        <SiteFooter t={t} language={language} onNavigate={onNavigate} />
      </div>
    );
  }

  const seg = segmentById(view);
  return (
    <div className="animate-fade-up">
      <Hero title={seg.heroTitle[language]} sub={seg.heroSub[language]} cta={t.askAssistant} onCta={() => onOpenAssistant(seg.id)} />
      <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-11">
        <h2 className="text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">{seg.sectionTitle[language]}</h2>
        <div aria-hidden className="mt-3 h-[4px] w-14 rounded bg-sab" />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {seg.products.map((product) => (
            <button
              key={product.name.en}
              onClick={() => onAskProduct(seg.id, product)}
              className="group rounded-2xl border border-slate-200 bg-white p-6 text-start shadow-card transition hover:-translate-y-0.5 hover:border-sab/50 hover:shadow-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-sab"
            >
              <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl bg-sab-light text-xl font-bold text-sab transition group-hover:bg-sab group-hover:text-white">
                {product.icon}
              </span>
              <span className="mt-4 block text-lg font-bold text-navy-900">{product.name[language]}</span>
              <span className="mt-2 block text-sm leading-relaxed text-slate-600">{product.desc[language]}</span>
              <span className="mt-4 block text-sm font-bold text-sab">
                {t.learnMore} <span aria-hidden className="inline-block rtl:-scale-x-100">→</span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <SiteFooter t={t} language={language} onNavigate={onNavigate} />
    </div>
  );
}
