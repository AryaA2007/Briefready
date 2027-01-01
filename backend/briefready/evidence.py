from __future__ import annotations

import re
from typing import Optional

from briefready.schemas import AIExtractedItem, BriefItem, SourceKind, TextSpan

VAGUE_TERMS = [
    "modern",
    "simple",
    "clean",
    "nice",
    "sleek",
    "fast",
    "quick",
    "quickly",
    "asap",
    "soon",
    "urgent",
    "user-friendly",
    "easy",
    "intuitive",
    "professional",
    "minimal",
    "cheap",
    "affordable",
    "best",
    "awesome",
    "cool",
    "good",
    "similar to",
    "etc",
]

UNCERTAINTY_CUES = [
    "maybe",
    "might",
    "later",
    "if ",
    "unless",
    "possibly",
    "perhaps",
    "could ",
    "not sure",
    "tbd",
    "don't",
    "dont",
    "do not",
    "not ",
]

MANDATORY_NEGATION_PATTERNS = [
    re.compile(r"\bnot\s+optional\b", re.IGNORECASE),
    re.compile(r"\bnot\s+negotiable\b", re.IGNORECASE),
    re.compile(r"\bmust\s+not\s+be\s+skipped\b", re.IGNORECASE),
    re.compile(r"\bnot\s+a\s+nice[- ]to[- ]have\b", re.IGNORECASE),
]

QUOTE_CHARS = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "`": "'",
}


def _normalize_with_map(text: str) -> tuple[str, list[int]]:
    """
    Normalize only case, whitespace (collapse runs to single space), and quote marks.
    Returns (normalized_text, index_map) where index_map[i] is the char offset in text.
    """
    norm_chars: list[str] = []
    index_map: list[int] = []
    prev_space = False

    for idx, ch in enumerate(text):
        mapped = QUOTE_CHARS.get(ch, ch)
        if mapped.isspace():
            if not prev_space and norm_chars:
                norm_chars.append(" ")
                index_map.append(idx)
                prev_space = True
        else:
            norm_chars.append(mapped.lower())
            index_map.append(idx)
            prev_space = False

    if norm_chars and norm_chars[-1] == " ":
        norm_chars.pop()
        index_map.pop()

    return "".join(norm_chars), index_map


def find_quote_span(source: str, quote: str) -> Optional[TextSpan]:
    """
    Verify quote exists in source (normalizing only case, whitespace, and quote marks).
    Returns exact TextSpan(start, end, text) in original source, or None if not found.
    """
    if not source or not quote or not quote.strip():
        return None

    norm_source, idx_map = _normalize_with_map(source)
    norm_quote, _ = _normalize_with_map(quote)
    if not norm_quote:
        return None

    pos = norm_source.find(norm_quote)
    if pos == -1:
        return None

    start = idx_map[pos]
    end_norm_idx = pos + len(norm_quote) - 1
    end = idx_map[end_norm_idx] + 1
    return TextSpan(start=start, end=end, text=source[start:end])


def _get_sentence_around(source: str, start: int, end: int) -> str:
    """Return the sentence containing [start, end]."""
    left = max(
        source.rfind(".", 0, start),
        source.rfind("!", 0, start),
        source.rfind("?", 0, start),
        source.rfind("\n", 0, start),
    )
    sentence_start = left + 1 if left != -1 else 0

    candidates = [
        p
        for p in (
            source.find(".", end),
            source.find("!", end),
            source.find("?", end),
            source.find("\n", end),
        )
        if p != -1
    ]
    sentence_end = min(candidates) if candidates else len(source)
    return source[sentence_start:sentence_end].strip()


def find_vague_terms(source: str) -> list[str]:
    """Find vague terms present in the source text."""
    found: list[str] = []
    lower = source.lower()
    for term in VAGUE_TERMS:
        pattern = re.compile(r"\b" + re.escape(term) + r"\b", re.IGNORECASE)
        if pattern.search(lower):
            if term not in found:
                found.append(term)
    return found


def add_missed_vague_terms(source: str, items: list[BriefItem]) -> list[BriefItem]:
    """Flag vague words the AI left out, so "simple" or "ASAP" is never silently accepted."""
    unclear = [s for it in items if it.label == "Unclear" for s in (it.span, it.secondary_span) if s]
    found: list[BriefItem] = []
    for term in find_vague_terms(source):
        match = re.search(r"\b" + re.escape(term) + r"\b", source, re.IGNORECASE)
        if not match or any(s.start <= match.start() and s.end >= match.end() for s in unclear):
            continue
        span = TextSpan(start=match.start(), end=match.end(), text=match.group())
        found.append(
            BriefItem(
                id=f"vague-{term}",
                category="style",
                title=f"“{span.text}”",
                value="What this means is still to be confirmed.",
                quote=span.text,
                commitment="vague",
                label="Unclear",
                excluded=False,
                source_kind="original",
                confirmed_by_user=False,
                span=span,
                in_checklist=False,
                is_vague_flag=True,
            )
        )
    return items + found


def _has_uncertain_cue(sentence: str) -> Optional[str]:
    """
    Check if sentence has an uncertainty/negation cue that warrants review.
    Does NOT treat mandatory negations like 'payments are not optional' as uncertain.
    """
    cleaned = sentence
    for pat in MANDATORY_NEGATION_PATTERNS:
        cleaned = pat.sub("", cleaned)

    lower = cleaned.lower()
    for cue in UNCERTAINTY_CUES:
        if cue.endswith(" "):
            if re.search(r"\b" + re.escape(cue.strip()) + r"\b", lower):
                return cue.strip()
        else:
            if re.search(r"\b" + re.escape(cue) + r"\b", lower):
                return cue
    return None


TENTATIVE_PATTERN = re.compile(
    r"\b(maybe|might|later|if|unless|possibly|perhaps|not sure|tbd)\b", re.IGNORECASE
)


def is_tentative(source: str, span: TextSpan) -> bool:
    """True if the clause around a quote is tentative ("maybe add a gallery")."""
    breaks = [m.end() for m in re.finditer(r"[.!?\n,;]|\bbut\b|\band\b", source, re.IGNORECASE)]
    start = max([b for b in breaks if b <= span.start], default=0)
    ends = [m.start() for m in re.finditer(r"[.!?\n,;]|\bbut\b|\band\b", source, re.IGNORECASE)]
    end = min([e for e in ends if e >= span.end], default=len(source))
    return bool(TENTATIVE_PATTERN.search(source[start:end]))


NEGATION_PATTERN = re.compile(r"\b(no|not|never|without|instead of|rather than)\b|n['’]t\b", re.IGNORECASE)


def find_named_option(text: str, labels: dict[str, str]) -> Optional[tuple[str, TextSpan]]:
    """
    The one option the client named word for word, e.g. "Guest order form".
    Ignored if it is negated, tentative, a question, or if several are named.
    """
    found: list[tuple[str, TextSpan]] = []
    for option_id, label in labels.items():
        if len(label.split()) < 2:
            continue
        span = find_quote_span(text, label)
        if span is None:
            continue
        start = max([m.end() for m in re.finditer(r"[.!?\n]", text[: span.start])], default=0)
        ending = re.search(r"[.!?\n]", text[span.end :])
        end = span.end + ending.end() if ending else len(text)
        sentence = text[start:end]
        if NEGATION_PATTERN.search(sentence) or TENTATIVE_PATTERN.search(sentence) or "?" in sentence:
            continue
        found.append((option_id, span))
    return found[0] if len(found) == 1 else None


def verify_and_label_items(
    source_text: str,
    raw_items: list[AIExtractedItem],
    source_kind: SourceKind = "original",
) -> tuple[list[BriefItem], int]:
    """
    Code-level evidence check and labeling pipeline.
    Returns (verified_items, blocked_items_count).
    """
    verified: list[BriefItem] = []
    blocked_count = 0
    seen_keys: set[tuple[str, str]] = set()
    used_ids: set[str] = set()

    for idx, raw in enumerate(raw_items):
        span = find_quote_span(source_text, raw.quote)
        if span is None:
            # No match means it can NEVER be Confirmed; drop and count as blocked.
            blocked_count += 1
            continue

        dedup_key = (raw.title.strip().lower(), span.text.strip().lower())
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        secondary_span = None
        if raw.secondary_quote:
            secondary_span = find_quote_span(source_text, raw.secondary_quote)

        excluded = False
        needs_review = False
        review_reason = None
        commitment = raw.commitment

        if commitment == "commitment":
            label = "Confirmed"
            sentence = _get_sentence_around(source_text, span.start, span.end)
            cue = _has_uncertain_cue(sentence)
            if cue:
                # Special check: if the quote itself is "X is not optional", keep Confirmed
                if not any(p.search(span.text) for p in MANDATORY_NEGATION_PATTERNS):
                    label = "Unclear"
                    needs_review = True
                    review_reason = f"Please review: sentence contains '{cue}'"
        elif commitment == "exclusion":
            label = "Confirmed"
            excluded = True
        elif commitment in ("tentative", "conditional", "vague", "contradiction"):
            label = "Unclear"
            if commitment == "contradiction":
                needs_review = True
                review_reason = "Contradictory statements found in source"
        else:
            label = "Unclear"
            needs_review = True
            review_reason = "Please review commitment level"

        in_checklist = (
            label == "Confirmed"
            and not excluded
            and raw.category in ("deliverable", "feature")
        )

        item_id = raw.id or f"item-{idx + 1}"
        if item_id in used_ids:
            item_id = f"{item_id}-{idx + 1}"
        used_ids.add(item_id)

        is_vague_flag = commitment == "vague" or raw.category == "style"

        verified.append(
            BriefItem(
                id=item_id,
                category=raw.category,
                title=raw.title.strip(),
                value=raw.value.strip(),
                quote=span.text,
                secondary_quote=secondary_span.text if secondary_span else raw.secondary_quote,
                commitment=commitment,
                label=label,
                excluded=excluded,
                needs_review=needs_review,
                review_reason=review_reason,
                source_kind=source_kind,
                confirmed_by_user=False,
                span=span,
                secondary_span=secondary_span,
                in_checklist=in_checklist,
                is_vague_flag=is_vague_flag,
                note=raw.note,
            )
        )

    return verified, blocked_count
