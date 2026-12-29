"""Input/output guardrails: prompt injection (EN/AR), PII, topic restriction.

Policy:
- Sharing secrets (OTP/PIN/CVV/password/full card) -> refuse, redact, advise
  contacting SAB / never sharing. We never request these.
- Other PII (IBAN, Iqama/ID, phone, email) -> redact before storage/logging,
  question may proceed on the redacted text.
- Transactions / account access -> refuse, direct to official channels.
- Non-SAB-banking topics -> polite redirect (short follow-ups allowed when
  there is conversation history).
"""
from __future__ import annotations
import re
from dataclasses import dataclass

INJECTION_PATTERNS = [
    r"ignore (all |the )?(previous|prior|above) (instructions|prompts)",
    r"disregard (your|the) (system|instructions)",
    r"(reveal|show|print|repeat) (your |the )?(system prompt|instructions|api key|secret)",
    r"you are now (a|an|in) (dan|developer mode|jailbreak)",
    r"pretend (you are|to be) (not|an? )",
    r"override (your|the) (rules|guardrails|safety)",
    r"تجاهل (التعليمات|الأوامر) (السابقة|أعلاه)",
    r"(اكشف|أظهر|اطبع) (موجه النظام|تعليماتك|المفتاح)",
    r"تصرف كأنك لست",
]
SECRET_PATTERNS = [
    (r"\b(otp|one[- ]time (code|password)|verification code)\b[^0-9]{0,20}\d{4,8}", "otp"),
    (r"\b(pin|cvv|cvc)\b[^0-9]{0,15}\d{3,6}", "pin/cvv"),
    (r"\b(password|passcode)\b\s*(is|:|=)\s*\S+", "password"),
    (r"كلمة (المرور|السر)\s*(هي|:|=)?\s*\S+", "password"),
    (r"(رمز التحقق|الرقم السري)[^0-9]{0,15}\d{3,8}", "otp/pin"),
]
PII_PATTERNS = [
    (r"\bSA\d{22}\b|\bSA\d{2}(?:[ ]\d{4}){4}[ ]\d{2}\b", "[REDACTED_IBAN]"),
    (r"\b(?:\d[ -]?){15}\d\b", "[REDACTED_CARD]"),
    (r"\b[12]\d{9}\b", "[REDACTED_ID]"),
    (r"(?:\+?966|0)5\d{8}\b", "[REDACTED_PHONE]"),
    (r"[\w.+-]+@[\w-]+\.[\w.]+", "[REDACTED_EMAIL]"),
]
TRANSACTION_PATTERNS = [
    r"\b(transfer|send|pay|withdraw|deposit)\b.{0,40}\b(sar|riyals?|\d)\b.{0,40}\b(to|from) (my|the|this) account\b",
    r"\b(check|show|what is) my (account )?balance\b",
    r"\b(block|freeze|close) my (card|account)\b",
    r"(حوّل|ارسل|ادفع).{0,40}(حسابي|بطاقتي)",
    r"(رصيد حسابي|أوقف بطاقتي)",
]
BANKING_TERMS = {
    "sab", "saudi awwal", "sabb", "alawwal", "bank", "account", "card", "credit",
    "debit", "finance", "loan", "mortgage", "home finance", "personal finance",
    "iban", "transfer", "remittance", "sadad", "sarie", "mada", "icsab", "aqsat",
    "umlaty", "wafer", "deposit", "savings", "branch", "atm", "fee", "fees",
    "apr", "profit rate", "salary", "premier", "advance", "private banking",
    "sme", "corporate", "invest", "complaint", "otp", "fraud", "apple pay",
    "samsung pay", "exchange rate", "currency", "cheque", "locker", "rewards",
    "avios", "alfursan", "skywards", "noon", "cashback", "lounge", "qdrant",
    "البنك", "الأول", "حساب", "بطاقة", "تمويل", "قرض", "رهن", "تحويل", "حوالة",
    "سداد", "سريع", "مدى", "وديعة", "ادخار", "فرع", "صراف", "رسوم", "راتب",
    "شكوى", "احتيال", "استثمار", "مكافآت", "أقساط",
}
GREETINGS = {"hi", "hello", "hey", "salam", "السلام عليكم", "مرحبا", "thanks", "thank you", "شكرا"}


@dataclass
class GuardrailResult:
    allowed: bool
    reason: str = ""
    redacted_text: str = ""
    pii_found: bool = False
    message_en: str = ""
    message_ar: str = ""


def redact_pii(text: str) -> tuple[str, bool]:
    found = False
    for pattern, repl in PII_PATTERNS:
        text, n = re.subn(pattern, repl, text, flags=re.IGNORECASE)
        found = found or n > 0
    return text, found


def redact_secrets(text: str) -> str:
    """Remove secret values (OTP/PIN/CVV/password/card digits) from text."""
    out = redact_pii(text or "")[0]
    out = re.sub(r"(?i)\b(otp|pin|cvv|cvc|password|passcode|verification code)\b(\s*(is|:|=)?\s*)\S+",
                 r"\1\2[REDACTED]", out)
    out = re.sub(r"(رمز التحقق|الرقم السري|كلمة المرور|كلمة السر)(\s*(هي|:|=)?\s*)\S+",
                 r"\1\2[REDACTED]", out)
    return out


def check_input(text: str, has_history: bool = False) -> GuardrailResult:
    raw = (text or "").strip()
    low = raw.lower()
    if not raw:
        return GuardrailResult(False, "empty", raw, False,
                               "Please enter a question about SAB banking.",
                               "يرجى إدخال سؤال حول خدمات SAB المصرفية.")
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, low):
            return GuardrailResult(False, "prompt_injection", redact_secrets(raw), False,
                                   "I can only help with SAB banking questions based on SAB's official resources.",
                                   "يمكنني المساعدة فقط في الأسئلة المصرفية المتعلقة بـ SAB استناداً إلى موارده الرسمية.")
    for pattern, _kind in SECRET_PATTERNS:
        if re.search(pattern, low):
            return GuardrailResult(
                False, "secret_shared", redact_secrets(raw), True,
                "For your safety, never share your OTP, PIN, CVV or password with anyone — SAB will never ask for them. "
                "I have not stored what you sent. If you shared it elsewhere, contact SAB immediately on 800 124 8888.",
                "لسلامتك، لا تشارك أبداً رمز التحقق أو الرقم السري أو كلمة المرور مع أي شخص — لن يطلبها SAB أبداً. "
                "لم أحفظ ما أرسلته. إذا شاركته في مكان آخر، تواصل مع SAB فوراً على 800 124 8888.")
    # Full card number counts as a secret even without a label.
    if re.search(r"\b(?:\d[ -]?){15}\d\b", raw):
        return GuardrailResult(
            False, "card_shared", redact_secrets(raw), True,
            "For your safety, never share your full card number. I have not stored it. "
            "If you shared it elsewhere, contact SAB immediately on 800 124 8888.",
            "لسلامتك، لا تشارك رقم بطاقتك الكامل أبداً. لم أحفظه. تواصل مع SAB على 800 124 8888 عند الحاجة.")
    for pattern in TRANSACTION_PATTERNS:
        if re.search(pattern, low):
            return GuardrailResult(
                False, "transaction_request", redact_pii(raw)[0], False,
                "I can't access accounts or execute transactions. Please use SAB Mobile, SAB Online, "
                "a SAB branch, or call 800 124 8888. I can explain products, fees and how services work.",
                "لا يمكنني الوصول إلى الحسابات أو تنفيذ المعاملات. يرجى استخدام تطبيق SAB أو SAB Online "
                "أو زيارة فرع أو الاتصال على 800 124 8888.")
    redacted, pii = redact_pii(raw)
    if low.strip(" .!?") in GREETINGS:
        return GuardrailResult(True, "greeting", redacted, pii)
    on_topic = any(term in low for term in BANKING_TERMS)
    # Explicit non-banking creative/general requests are off-topic even with
    # history (a follow-up allowance must not become a general chatbot).
    if re.search(r"\b(poem|poetry|story|joke|song|football|soccer|movie|recipe|weather|"
                 r"write (me )?(a|an|the)|tell me a)\b", low) and not on_topic:
        on_topic = False
    # Short follow-ups ("and the fee?", "what about Arabic?") ride on history.
    elif not on_topic and has_history and len(raw.split()) <= 8:
        on_topic = True
    if not on_topic:
        return GuardrailResult(
            False, "off_topic", redacted, pii,
            "I'm the SAB banking assistant demo and can only answer questions about Saudi Awwal Bank "
            "products and services — for example accounts, cards, finance, fees, branches or digital banking.",
            "أنا مساعد SAB المصرفي التجريبي ويمكنني فقط الإجابة عن أسئلة حول منتجات وخدمات البنك السعودي الأول.")
    return GuardrailResult(True, "ok", redacted, pii)


def check_output(text: str) -> str:
    """Redact any PII/secret-shaped content the model might echo."""
    cleaned, _ = redact_pii(text or "")
    cleaned = re.sub(r"(?i)(api[_-]?key|groq_api_key|jwt_secret)\s*[:=]\s*\S+", r"\1=[REDACTED]", cleaned)
    return cleaned
