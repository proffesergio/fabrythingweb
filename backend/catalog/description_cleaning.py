"""Source-attribution cleanup + Fabrything rewrite for product descriptions.

Scraped supplier copy (PotakaIT, CanvasIT, Arogga) ships with seller-promo
sections baked in -- "Why Buy ... from Potaka IT?", "visit any of our
showrooms", "order it from Arogga" -- which then render on Fabrything as one
long scrolling paragraph still advertising the source store. This module:

1. Drops source-promo sections (a "why buy from <source>" heading and the
   paragraphs under it) and pure-CTA sentences ("buy/order ... from
   <source>", "visit our showrooms/website", AI tail-lines).
2. Rewrites remaining source-brand mentions to Fabrything, so retained
   copy ("we offer authentic products ...") reads as our own.
3. Re-flows wrapped scrape lines into real paragraphs (headings kept as
   their own paragraph) with single blank-line separation, so the
   storefront can render justified text with no blank gaps.

Pure function, idempotent: clean(clean(x)) == clean(x). Applied at the
Products.save() write boundary (covers imports + admin edits), by data
migration 0022 for existing rows, and by the `clean_product_descriptions`
management command for ad-hoc runs against any database.
"""

import html
import re

SOURCE_PATTERN = (
    r"(?:Arogga(?:\s+(?:Online\s+)?Pharmacy)?"
    r"|Potaka\s*IT|Potakait(?:\.com)?"
    r"|Canvas\s*IT|Canvasit(?:\.com\.bd|\.com)?)"
)
_SOURCE_RE = re.compile(SOURCE_PATTERN, re.IGNORECASE)
_SOURCE_URL_RE = re.compile(
    r"https?://\S*(?:arogga|potakait|canvasit)\S*", re.IGNORECASE
)
_TAG_RE = re.compile(r"<[^>]+>")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")

_CTA_PATTERNS = [
    re.compile(
        r"\b(?:buy|order|shop|purchase|get|grab)\b[^.!?]{0,90}?"
        r"\bfrom\b[^.!?]{0,40}?" + SOURCE_PATTERN,
        re.IGNORECASE,
    ),
    re.compile(r"\border\s+it\s+from\b[^.!?]{0,40}?" + SOURCE_PATTERN, re.IGNORECASE),
    re.compile(r"(?:visit|check)(?:ing)?\b[^.!?]{0,50}?\b(?:showroom|website)\b", re.IGNORECASE),
    re.compile(r"\bfrom\s+our\s+website\b", re.IGNORECASE),
    re.compile(r"\bfeel\s+free\s+to\s+ask\b", re.IGNORECASE),
    re.compile(r"\btailored\s+content\b", re.IGNORECASE),
    re.compile(r"\boptimized\s+meta\s+description\b", re.IGNORECASE),
]
_PROMO_HEADING_RE = re.compile(
    r"(?:why\b[^?]{0,80}?(?:from|at)\s+" + SOURCE_PATTERN
    + r"|" + SOURCE_PATTERN + r"[^?]{0,60}?(?:trusted|destination|partner|official\s+store))",
    re.IGNORECASE,
)


def _is_heading_line(line):
    if len(line) > 100:
        return False
    if line.endswith(":"):
        return True
    if line.endswith("?") and len(line) <= 90:
        return True
    # Short title-case fragment with no sentence terminator, followed by
    # more text: the scraped heading shape ("Key Features of X Processor").
    return (
        len(line) <= 80
        and not line.endswith((".", ",", ";", "!", ")", '"'))
        and len(line.split()) <= 12
        and line[:1].isupper()
    )


def _segment(block):
    """Split one blank-line block into (kind, text) paragraphs.

    Scrape output wraps body copy across single newlines mid-sentence, so
    body lines are rejoined with spaces; heading-like lines become their
    own paragraph.
    """
    paragraphs = []
    current = []

    def flush():
        if current:
            paragraphs.append(("body", " ".join(current)))
            current.clear()

    lines = [ln.strip() for ln in block.split("\n")]
    for i, line in enumerate(lines):
        if not line:
            continue
        is_last = i == len(lines) - 1
        # Colon-terminated short lines are headings even when another
        # heading follows ("Water-resistant:" then body).
        if line.endswith(":") and len(line) <= 100 and not is_last:
            flush()
            paragraphs.append(("heading", line))
            continue
        # Bare title-case fragments count as headings only with >=2 words;
        # a lone capitalised word is a wrapped body continuation ("Three").
        if _is_heading_line(line) and len(line.split()) >= 2 and not is_last:
            # A heading only counts if a body line actually follows it;
            # a trailing fragment just joins the preceding paragraph.
            rest = [ln for ln in lines[i + 1:] if ln]
            if rest and not _is_heading_line(rest[0]):
                flush()
                paragraphs.append(("heading", line))
                continue
        current.append(line)
    flush()
    return paragraphs


def _clean_sentence(sentence):
    """Return the sentence with Fabrything rewrite, or '' if it is promo."""
    for pattern in _CTA_PATTERNS:
        if pattern.search(sentence):
            return ""
    if _SOURCE_RE.search(sentence) and re.search(
        r"\b(?:showroom|our\s+website|trusted\s+destination|trusted\s+partner)\b",
        sentence,
        re.IGNORECASE,
    ):
        return ""
    cleaned = _SOURCE_RE.sub("Fabrything", sentence)
    return cleaned


def clean_product_description(text, product_name=""):
    """Return Fabrything-branded, source-free, paragraph-flowed copy."""
    if not text:
        return ""
    text = html.unescape(_TAG_RE.sub(" ", str(text)))
    text = _SOURCE_URL_RE.sub("", text).replace("\r\n", "\n").replace("\r", "\n")

    paragraphs = []
    for block in re.split(r"\n\s*\n", text):
        paragraphs.extend(_segment(block))

    # Scraped H1 repeated as the first line/paragraph: drop the duplicate.
    if product_name and paragraphs:
        kind, first = paragraphs[0]
        normalize = lambda s: re.sub(r"\s+", " ", s).strip().lower()
        if normalize(first) == normalize(product_name):
            paragraphs = paragraphs[1:]

    kept = []
    dropping_section = False
    for kind, para in paragraphs:
        if kind == "heading":
            if _PROMO_HEADING_RE.search(para):
                dropping_section = True
                continue
            dropping_section = False
            kept.append(_SOURCE_RE.sub("Fabrything", para))
            continue
        if dropping_section:
            continue
        sentences = []
        for sentence in _SENTENCE_SPLIT_RE.split(para):
            cleaned = _clean_sentence(sentence.strip())
            if cleaned:
                sentences.append(cleaned)
        if sentences:
            kept.append(" ".join(sentences))

    cleaned = "\n\n".join(
        re.sub(r"\s+", " ", p).strip() for p in kept if p.strip()
    )
    cleaned = re.sub(r"\s+([.,;:!?])", r"\1", cleaned)
    if not cleaned:
        # Everything was promo: fall back to the URL-stripped original
        # rather than blanking a sellable product's description.
        cleaned = re.sub(r"\s+", " ", text).strip()
    return cleaned
