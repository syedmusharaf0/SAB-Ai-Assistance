import type { Language } from "./i18n";

export type Segment = "personal" | "sme" | "corporate" | "private" | "invest";
export type View = Segment | "about" | "security" | "atm" | "prices" | "assistant";

export interface Product {
  name: Record<Language, string>;
  desc: Record<Language, string>;
  icon: string;
}

export interface SegmentContent {
  id: Segment;
  nav: Record<Language, string>;
  assistantName: Record<Language, string>;
  heroTitle: Record<Language, string>;
  heroSub: Record<Language, string>;
  sectionTitle: Record<Language, string>;
  products: Product[];
}

const p = (en: string, ar: string, den: string, dar: string, icon: string): Product => ({
  name: { en, ar },
  desc: { en: den, ar: dar },
  icon,
});

export const SEGMENTS: SegmentContent[] = [
  {
    id: "personal",
    nav: { en: "Personal", ar: "الأفراد" },
    assistantName: { en: "SAB Personal Assistant", ar: "مساعد SAB للأفراد" },
    heroTitle: { en: "Banking that moves with you", ar: "خدمات مصرفية ترافقك أينما كنت" },
    heroSub: {
      en: "Accounts, cards, finance and digital banking from Saudi Awwal Bank — explore our products and ask the SAB Assistant anything.",
      ar: "حسابات وبطاقات وتمويل وخدمات مصرفية رقمية من البنك السعودي الأول — اكتشف منتجاتنا واسأل مساعد SAB عن أي شيء.",
    },
    sectionTitle: { en: "Personal banking products", ar: "منتجات المصرفية الشخصية" },
    products: [
      p("Advance Account", "حساب Advance", "A preferred banking package with dedicated service, priority branch access and a complimentary Advance Visa Platinum credit card for eligible customers.", "باقة مصرفية مميزة بخدمة مخصصة وأولوية في الفروع وبطاقة Advance Visa Platinum الائتمانية مجاناً للعملاء المؤهلين.", "◆"),
      p("Premier Account", "حساب Premier", "Our top-tier personal banking relationship with a dedicated relationship manager and exclusive privileges.", "أعلى مستوى من العلاقة المصرفية الشخصية مع مدير علاقة مخصص ومزايا حصرية.", "★"),
      p("Credit Cards", "البطاقات الائتمانية", "Visa and Mastercard credit cards with rewards, lounge access on selected cards and worldwide acceptance.", "بطاقات Visa وMastercard الائتمانية مع مكافآت ودخول صالات المطارات لبطاقات مختارة وقبول عالمي.", "▭"),
      p("Qatar Airways Co-brand Card", "بطاقة الخطوط القطرية المشتركة", "Earn Avios on everyday spending with the SAB Qatar Airways co-branded credit card.", "اكسب نقاط Avios على مشترياتك اليومية مع بطاقة SAB والخطوط الجوية القطرية المشتركة.", "✈"),
      p("Personal Finance", "التمويل الشخصي", "Shariah-compliant personal finance for your plans, with flexible tenors and quick processing for eligible customers.", "تمويل شخصي متوافق مع الشريعة لخططك، بآجال مرنة وإجراءات سريعة للعملاء المؤهلين.", "◈"),
      p("SAB Mobile & Online", "تطبيق SAB والخدمات الإلكترونية", "Manage accounts, transfer money, pay bills and open products anytime with SAB Mobile and SAB Online.", "أدر حساباتك وحوّل الأموال وادفع الفواتير وافتح المنتجات في أي وقت عبر تطبيق SAB والخدمات الإلكترونية.", "▣"),
      p("Apple Pay & mada", "Apple Pay ومدى", "Pay securely in stores and online with Apple Pay and your mada debit card.", "ادفع بأمان في المتاجر وعبر الإنترنت باستخدام Apple Pay وبطاقة مدى.", "◎"),
      p("Savings & Deposits", "الادخار والودائع", "Grow your money with savings accounts and Shariah-compliant deposit options.", "نمِّ أموالك مع حسابات الادخار وخيارات الودائع المتوافقة مع الشريعة.", "⬢"),
    ],
  },
  {
    id: "sme",
    nav: { en: "SME", ar: "المنشآت الصغيرة والمتوسطة" },
    assistantName: { en: "SAB SME Assistant", ar: "مساعد SAB للمنشآت الصغيرة والمتوسطة" },
    heroTitle: { en: "Banking built for growing businesses", ar: "خدمات مصرفية مصممة لنمو أعمالك" },
    heroSub: {
      en: "Accounts, finance, trade and payroll solutions for small and medium enterprises across Saudi Arabia.",
      ar: "حسابات وتمويل وخدمات تجارية وحلول رواتب للمنشآت الصغيرة والمتوسطة في جميع أنحاء المملكة.",
    },
    sectionTitle: { en: "SME banking solutions", ar: "حلول مصرفية للمنشآت الصغيرة والمتوسطة" },
    products: [
      p("Business Accounts", "حسابات الأعمال", "Current accounts for your establishment with digital onboarding and day-to-day banking tools.", "حسابات جارية لمنشأتك مع فتح رقمي وأدوات مصرفية يومية.", "◆"),
      p("SME Finance", "تمويل المنشآت الصغيرة والمتوسطة", "Working capital and growth finance solutions tailored to your business cash flow.", "حلول تمويل لرأس المال العامل والنمو مصممة بما يناسب التدفقات النقدية لأعمالك.", "◈"),
      p("Trade Services", "الخدمات التجارية", "Letters of credit, guarantees and documentary collections to support your trade.", "اعتمادات مستندية وضمانات وتحصيلات مستندية لدعم تجارتك.", "⬢"),
      p("Payroll Services", "خدمات الرواتب", "Pay salaries efficiently and compliantly through SAB payroll channels.", "ادفع الرواتب بكفاءة وامتثال عبر قنوات SAB للرواتب.", "▣"),
      p("Business Credit Cards", "بطاقات الأعمال الائتمانية", "Control company spending with business cards and consolidated statements.", "تحكم في مصروفات شركتك ببطاقات الأعمال وكشوف موحدة.", "▭"),
      p("Point of Sale (POS)", "نقاط البيع", "Accept card payments in-store with SAB POS terminals and fast settlement.", "اقبل مدفوعات البطاقات في متجرك مع أجهزة نقاط بيع SAB وتسوية سريعة.", "◎"),
    ],
  },
  {
    id: "corporate",
    nav: { en: "Corporate", ar: "الشركات" },
    assistantName: { en: "SAB Corporate Assistant", ar: "مساعد SAB للشركات" },
    heroTitle: { en: "Global banking for Saudi corporates", ar: "خدمات مصرفية عالمية للشركات السعودية" },
    heroSub: {
      en: "Corporate accounts, treasury, trade finance and cash management backed by an international network.",
      ar: "حسابات شركات وخزينة وتمويل تجاري وإدارة نقد مدعومة بشبكة دولية.",
    },
    sectionTitle: { en: "Corporate & institutional banking", ar: "المصرفية للشركات والمؤسسات" },
    products: [
      p("Corporate Accounts", "حسابات الشركات", "Operating and collection accounts structured around your treasury needs.", "حسابات تشغيل وتحصيل مصممة حول احتياجات الخزينة لديك.", "◆"),
      p("Treasury Services", "خدمات الخزينة", "FX, money markets and risk-management solutions for corporate treasuries.", "حلول صرف أجنبي وأسواق مال وإدارة مخاطر لخزائن الشركات.", "⬢"),
      p("Trade Finance", "التمويل التجاري", "Import/export finance, letters of credit and supply-chain solutions.", "تمويل الاستيراد والتصدير والاعتمادات المستندية وحلول سلسلة الإمداد.", "◈"),
      p("Cash Management", "إدارة النقد", "Collections, payments and liquidity management across your accounts.", "التحصيل والمدفوعات وإدارة السيولة عبر حساباتك.", "▣"),
      p("Global Transaction Banking", "الخدمات المصرفية العالمية للمعاملات", "Integrated GTB platform for payments, receivables and account services.", "منصة متكاملة للمدفوعات والمستحقات وخدمات الحسابات.", "◎"),
      p("Corporate Finance", "تمويل الشركات", "Structured lending and advisory for large projects and expansions.", "إقراض مهيكل واستشارات للمشاريع الكبيرة والتوسعات.", "★"),
    ],
  },
  {
    id: "private",
    nav: { en: "Private", ar: "المصرفية الخاصة" },
    assistantName: { en: "SAB Private Assistant", ar: "مساعد SAB للمصرفية الخاصة" },
    heroTitle: { en: "Private banking, personally yours", ar: "مصرفية خاصة، مصممة لك شخصياً" },
    heroSub: {
      en: "Dedicated relationship managers, wealth solutions and exclusive privileges for private clients.",
      ar: "مديرو علاقة مخصصون وحلول ثروات ومزايا حصرية لعملاء المصرفية الخاصة.",
    },
    sectionTitle: { en: "Private banking & wealth", ar: "المصرفية الخاصة وإدارة الثروات" },
    products: [
      p("Private Banking", "المصرفية الخاصة", "A dedicated relationship manager and priority service across every channel.", "مدير علاقة مخصص وخدمة ذات أولوية عبر جميع القنوات.", "★"),
      p("Wealth Management", "إدارة الثروات", "Investment advisory and portfolio solutions aligned to your goals.", "استشارات استثمارية وحلول محافظ متوافقة مع أهدافك.", "⬢"),
      p("Exclusive Cards", "البطاقات الحصرية", "Premium cards with travel, lounge and lifestyle privileges.", "بطاقات مميزة بمزايا سفر وصالات مطارات وأسلوب حياة.", "▭"),
      p("Deposits & Treasury", "الودائع والخزينة", "Tailored deposit and treasury solutions for private clients.", "حلول ودائع وخزينة مصممة لعملاء المصرفية الخاصة.", "◆"),
    ],
  },
  {
    id: "invest",
    nav: { en: "SAB Invest", ar: "الأول للاستثمار" },
    assistantName: { en: "SAB Invest Assistant", ar: "مساعد الأول للاستثمار" },
    heroTitle: { en: "Invest with confidence", ar: "استثمر بثقة" },
    heroSub: {
      en: "Mutual funds, brokerage and digital investing through SAB Invest.",
      ar: "صناديق استثمار ووساطة واستثمار رقمي عبر الأول للاستثمار.",
    },
    sectionTitle: { en: "Investment products", ar: "المنتجات الاستثمارية" },
    products: [
      p("Mutual Funds", "صناديق الاستثمار", "Diversified local, regional and global funds managed by SAB Invest.", "صناديق متنوعة محلية وإقليمية وعالمية يديرها الأول للاستثمار.", "⬢"),
      p("Brokerage", "الوساطة", "Trade Saudi equities and more with SAB Invest brokerage services.", "تداول الأسهم السعودية وغيرها مع خدمات وساطة الأول للاستثمار.", "◈"),
      p("SAB Invest App", "تطبيق الأول للاستثمار", "Open an investment account and manage your portfolio from your phone.", "افتح حساباً استثمارياً وأدر محفظتك من هاتفك.", "▣"),
      p("Investment Advisory", "الاستشارات الاستثمارية", "Guidance to build a portfolio that matches your risk profile.", "إرشاد لبناء محفظة تناسب مستوى المخاطر لديك.", "◆"),
    ],
  },
];

export const segmentById = (id: Segment): SegmentContent =>
  SEGMENTS.find((s) => s.id === id) ?? SEGMENTS[0];

export interface InfoPage {
  title: Record<Language, string>;
  sub: Record<Language, string>;
  items: { title: Record<Language, string>; desc: Record<Language, string> }[];
}

export const INFO_PAGES: Record<"about" | "security" | "atm" | "prices", InfoPage> = {
  about: {
    title: { en: "About Saudi Awwal Bank", ar: "عن البنك السعودي الأول" },
    sub: {
      en: "Saudi Awwal Bank (SAB) is one of Saudi Arabia's leading banks, formed from the merger of SABB and Alawwal Bank, serving personal, SME, corporate and private clients nationwide.",
      ar: "البنك السعودي الأول (SAB) من البنوك الرائدة في المملكة، تشكّل من اندماج ساب والأول، ويخدم عملاء الأفراد والمنشآت والشركات والمصرفية الخاصة في جميع أنحاء المملكة.",
    },
    items: [
      { title: { en: "Our heritage", ar: "إرثنا" }, desc: { en: "SAB combines decades of Saudi banking experience with an international shareholder network, including HSBC as a major shareholder.", ar: "يجمع SAB بين عقود من الخبرة المصرفية السعودية وشبكة مساهمين دولية، بما فيها HSBC كمساهم رئيسي." } },
      { title: { en: "Who we serve", ar: "من نخدم" }, desc: { en: "Personal, SME, corporate, institutional and private banking clients, plus investors through SAB Invest.", ar: "عملاء الأفراد والمنشآت الصغيرة والمتوسطة والشركات والمؤسسات والمصرفية الخاصة، والمستثمرين عبر الأول للاستثمار." } },
      { title: { en: "Digital first", ar: "الرقمية أولاً" }, desc: { en: "SAB Mobile, SAB Online and digital onboarding make everyday banking available anytime, anywhere.", ar: "تطبيق SAB والخدمات الإلكترونية وفتح الحساب رقمياً تجعل الخدمات المصرفية اليومية متاحة في أي وقت ومن أي مكان." } },
      { title: { en: "Contact us", ar: "تواصل معنا" }, desc: { en: "Call SAB customer care on 800 124 8888, or ask the SAB Assistant on this page.", ar: "اتصل بخدمة عملاء SAB على 8001248888، أو اسأل مساعد SAB في هذه الصفحة." } },
    ],
  },
  security: {
    title: { en: "Security Center", ar: "مركز الأمان" },
    sub: {
      en: "Protect your accounts: SAB will never ask for your password, PIN, CVV or one-time codes by phone, email or message.",
      ar: "احمِ حساباتك: لن يطلب منك SAB أبداً كلمة المرور أو الرقم السري أو رمز التحقق عبر الهاتف أو البريد أو الرسائل.",
    },
    items: [
      { title: { en: "Never share codes", ar: "لا تشارك الرموز أبداً" }, desc: { en: "One-time passwords (OTP) are for you only. Anyone asking for them is attempting fraud — hang up and call 800 124 8888.", ar: "رموز التحقق لمرة واحدة لك فقط. أي شخص يطلبها يحاول الاحتيال — أغلق الخط واتصل على 8001248888." } },
      { title: { en: "Beware phishing", ar: "احذر التصيّد" }, desc: { en: "Check sender addresses and links carefully. SAB does not ask you to update details through email or SMS links.", ar: "تحقق من عناوين المرسلين والروابط بعناية. لا يطلب SAB تحديث بياناتك عبر روابط البريد أو الرسائل." } },
      { title: { en: "Secure your devices", ar: "أمّن أجهزتك" }, desc: { en: "Keep your phone and apps updated, use screen locks and biometric sign-in where available.", ar: "حدّث هاتفك وتطبيقاتك، واستخدم قفل الشاشة والدخول بالبصمة عند توفرها." } },
      { title: { en: "Report fraud", ar: "الإبلاغ عن الاحتيال" }, desc: { en: "If you suspect fraud, freeze your card in SAB Mobile and call 800 124 8888 immediately.", ar: "إذا اشتبهت باحتيال، جمّد بطاقتك في تطبيق SAB واتصل على 8001248888 فوراً." } },
    ],
  },
  atm: {
    title: { en: "ATM & Branches", ar: "أجهزة الصراف والفروع" },
    sub: {
      en: "SAB branches and ATMs serve customers across the Kingdom, with self-service available around the clock.",
      ar: "فروع وأجهزة صراف SAB تخدم العملاء في جميع أنحاء المملكة، مع خدمة ذاتية على مدار الساعة.",
    },
    items: [
      { title: { en: "ATM services", ar: "خدمات الصراف الآلي" }, desc: { en: "Cash withdrawal and deposit, transfers, bill payments, balance enquiries and card services.", ar: "سحب وإيداع نقدي وتحويلات ودفع فواتير واستعلام عن الرصيد وخدمات البطاقات." } },
      { title: { en: "Branch services", ar: "خدمات الفروع" }, desc: { en: "Account opening, finance applications, cards and dedicated Advance and Premier areas in selected branches.", ar: "فتح حسابات وطلبات تمويل وبطاقات ومناطق مخصصة لعملاء Advance وPremier في فروع مختارة." } },
      { title: { en: "Find a location", ar: "ابحث عن موقع" }, desc: { en: "Ask the SAB Assistant about branches and ATMs, or call 800 124 8888 for the nearest location.", ar: "اسأل مساعد SAB عن الفروع وأجهزة الصراف، أو اتصل على 8001248888 لأقرب موقع." } },
    ],
  },
  prices: {
    title: { en: "Prices of Financing & Saving Products", ar: "أسعار منتجات التمويل والادخار" },
    sub: {
      en: "Financing profit rates, saving returns and service fees depend on the product, tenor and eligibility. Ask the SAB Assistant for the published tariff details with sources.",
      ar: "تعتمد معدلات أرباح التمويل وعوائد الادخار ورسوم الخدمات على المنتج والأجل والأهلية. اسأل مساعد SAB عن تفاصيل التعريفة المنشورة مع المصادر.",
    },
    items: [
      { title: { en: "Personal finance pricing", ar: "أسعار التمويل الشخصي" }, desc: { en: "Profit rates vary by amount, tenor and salary assignment. The assistant can explain how pricing is calculated.", ar: "تختلف معدلات الأرباح حسب المبلغ والأجل وتحويل الراتب. يمكن للمساعد شرح كيفية احتساب الأسعار." } },
      { title: { en: "Card fees & charges", ar: "رسوم البطاقات" }, desc: { en: "Annual fees, late-payment and cash-advance charges are published in the bank tariff. Ask the assistant for a specific card.", ar: "الرسوم السنوية ورسوم التأخر والسحب النقدي منشورة في تعريفة البنك. اسأل المساعد عن بطاقة محددة." } },
      { title: { en: "Saving products", ar: "منتجات الادخار" }, desc: { en: "Expected profit on deposits depends on tenor and amount. Ask the assistant about current published terms.", ar: "يعتمد الربح المتوقع على الودائع على الأجل والمبلغ. اسأل المساعد عن الشروط المنشورة الحالية." } },
      { title: { en: "Bank tariff", ar: "تعريفة البنك" }, desc: { en: "The full tariff of fees and charges is available through SAB channels; the assistant cites official sources in its answers.", ar: "تعريفة الرسوم الكاملة متاحة عبر قنوات SAB؛ ويستشهد المساعد بالمصادر الرسمية في إجاباته." } },
    ],
  },
};
