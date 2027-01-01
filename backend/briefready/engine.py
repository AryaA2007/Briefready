from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from briefready.evidence import find_vague_terms, find_quote_span
from briefready.schemas import (
    BriefItem,
    DecisionOption,
    DecisionState,
    DoDCriterion,
    PriorityLevel,
    ReadinessItem,
    ReadinessStatus,
    RiskBreakdown,
)

KB_PATH = Path(__file__).parent / "knowledge_base.json"


def load_knowledge_base() -> list[dict[str, Any]]:
    with open(KB_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def compute_risk(
    F: int, D: int, W: int, blocks_start: bool = False, blocks_launch: bool = False
) -> RiskBreakdown:
    """R = 0.4F + 0.3D + 0.3W. If blocks_start or blocks_launch, at least High."""
    score = round(0.4 * F + 0.3 * D + 0.3 * W, 2)
    if score >= 4.0:
        priority: PriorityLevel = "Critical"
    elif score >= 3.0:
        priority = "High"
    elif score >= 2.0:
        priority = "Medium"
    else:
        priority = "Low"

    if (blocks_start or blocks_launch) and priority in ("Low", "Medium"):
        priority = "High"

    return RiskBreakdown(
        F=F,
        D=D,
        W=W,
        score=score,
        priority=priority,
        blocks_start=blocks_start,
        blocks_launch=blocks_launch,
    )


def _matches_keywords(text: str, keywords: list[str]) -> bool:
    lower = text.lower()
    for kw in keywords:
        if kw == "_added_by_option":
            continue
        # Whole words only, so "facebook" never triggers a booking question.
        if re.search(r"\b" + re.escape(kw.lower()) + r"(?:s|es|d|ed|ing)?\b", lower):
            return True
    return False


def build_decisions(
    source_text: str,
    project_type: str,
    items: list[BriefItem],
    answered_decisions: dict[str, dict[str, Any]] | None = None,
) -> list[DecisionState]:
    """
    Select relevant decisions from the JSON knowledge base, apply adaptive
    skip/add rules from answered decisions, score risk, and mark top 5.
    """
    kb = load_knowledge_base()
    kb_map = {d["id"]: d for d in kb}
    answered = answered_decisions or {}

    # Things the client ruled out must not trigger questions about them.
    wanted_text = source_text
    for it in items:
        if it.excluded:
            for phrase in filter(None, (it.quote, it.title)):
                wanted_text = re.sub(re.escape(phrase), " ", wanted_text, flags=re.IGNORECASE)

    combined_text = " ".join(
        [wanted_text, project_type]
        + [f"{it.title} {it.value}" for it in items if not it.excluded]
    ).lower()

    active_ids: set[str] = set()
    for d in kb:
        if _matches_keywords(combined_text, d.get("applies_when", [])):
            active_ids.add(d["id"])

    # Determine skipped and added decision IDs from answered options
    skipped_ids: set[str] = set()
    added_ids: set[str] = set()

    def chosen_option(dec_id: str) -> dict[str, Any]:
        opt_id = (answered[dec_id] or {}).get("option_id")
        return next((o for o in kb_map[dec_id].get("options", []) if o["id"] == opt_id), {})

    known_answers = [dec_id for dec_id in answered if dec_id in kb_map]
    may_skip = {s for dec_id in known_answers for s in chosen_option(dec_id).get("skip_decisions", [])}
    # Main answers first, so an old follow-up answer cannot override a new main one.
    for dec_id in sorted(known_answers, key=lambda i: i in may_skip):
        if dec_id in skipped_ids:
            continue
        option = chosen_option(dec_id)
        skipped_ids.update(option.get("skip_decisions", []))
        added_ids.update(option.get("add_decisions", []))

    # An accepted answer is always shown, even before its main question is answered.
    active_ids.update(added_ids, known_answers)
    # Include explicitly skipped decisions if they were previously active or added
    all_relevant_ids = active_ids | (skipped_ids & set(kb_map.keys()))

    states: list[DecisionState] = []
    for d in kb:
        dec_id = d["id"]
        if dec_id not in all_relevant_ids:
            continue

        risk = compute_risk(
            d["F"], d["D"], d["W"], d.get("blocks_start", False), d.get("blocks_launch", False)
        )
        options = [DecisionOption(**opt) for opt in d.get("options", [])]

        status = "open"
        ans_info = answered.get(dec_id)
        if dec_id in skipped_ids:
            status = "not_applicable"
        elif ans_info:
            status = "answered"

        states.append(
            DecisionState(
                id=dec_id,
                question=d["question"],
                reason=d["reason"],
                affected_deliverables=d.get("affected_deliverables", []),
                affected_components=d.get("affected_components", []),
                risk=risk,
                options=options,
                status=status,
                answer_option_id=ans_info.get("option_id") if ans_info else None,
                answer_text=ans_info.get("answer_text") if ans_info else None,
                answer_quote=ans_info.get("answer_quote") if ans_info else None,
                answer_source=ans_info.get("answer_source") if ans_info else None,
                show_in_top=False,
            )
        )

    # Sort open first (by blocks_start desc, risk score desc, blocks_launch desc), then answered, then not_applicable
    priority_order = {"open": 0, "answered": 1, "not_applicable": 2}
    states.sort(
        key=lambda s: (
            priority_order[s.status],
            0 if s.risk.blocks_start else 1,
            -s.risk.score,
            0 if s.risk.blocks_launch else 1,
            s.id,
        )
    )

    # Mark top 5 open decisions as show_in_top
    # Hold back questions that an open question may still make irrelevant.
    may_be_skipped = {
        dec_id for s in states if s.status == "open" for opt in s.options for dec_id in opt.skip_decisions
    }
    top_count = 0
    for s in states:
        if s.status == "open" and s.id not in may_be_skipped and top_count < 5:
            s.show_in_top = True
            top_count += 1

    return states


def follow_up_decisions(open_decisions: list[DecisionState]) -> list[DecisionState]:
    """
    Questions that only appear after an open one is answered. One client reply
    often answers both, e.g. "guest order form, pay on delivery".
    """
    kb_map = {d["id"]: d for d in load_knowledge_base()}
    known = {d.id for d in open_decisions}
    result: list[DecisionState] = []
    for decision in open_decisions:
        for option in decision.options:
            for dec_id in option.add_decisions:
                if dec_id in known or dec_id not in kb_map:
                    continue
                known.add(dec_id)
                d = kb_map[dec_id]
                result.append(
                    DecisionState(
                        id=dec_id,
                        question=d["question"],
                        reason=d["reason"],
                        risk=compute_risk(
                            d["F"], d["D"], d["W"], d.get("blocks_start", False), d.get("blocks_launch", False)
                        ),
                        options=[DecisionOption(**opt) for opt in d.get("options", [])],
                    )
                )
    return result


def _match_text(item: BriefItem, decisions: list[DecisionState]) -> str:
    """Match on the title; use the longer value only if the title matches nothing."""
    title = item.title.lower()
    targets = {t.lower() for d in decisions for t in d.affected_deliverables}
    if any(t in title for t in targets):
        return title
    return f"{title} {item.value}".lower()


def _decision_affects_deliverable(decision: DecisionState, item_text: str) -> bool:
    """
    Strictly check whether a decision affects a specific confirmed deliverable.
    Ensures page_list, visual_style, deadline_target, content_owner affect
    overall website / content pages, NOT the ordering function.
    """
    is_ordering_item = any(
        kw in item_text for kw in ("order", "ordering", "checkout", "cart", "shop")
    ) and "website" not in item_text

    if decision.id in ("page_list", "visual_style", "deadline_target", "content_owner", "domain_hosting", "revision_budget", "definition_of_done"):
        if is_ordering_item:
            return False

    for target in decision.affected_deliverables:
        t = target.lower()
        if t in item_text or (t == "overall website" and "website" in item_text):
            return True
    return False


def compute_readiness(
    items: list[BriefItem],
    decisions: list[DecisionState],
    dod_criteria: list[DoDCriterion] | None = None,
) -> list[ReadinessItem]:
    """
    Per confirmed (non-excluded) deliverable readiness with exact reasons.
    Unconfirmed DoD criteria are counted separately and do NOT change readiness.
    """
    dod_list = dod_criteria or []
    open_decisions = [d for d in decisions if d.status == "open"]
    result: list[ReadinessItem] = []

    for item in items:
        if item.label != "Confirmed" or item.excluded:
            continue
        if item.category not in ("deliverable", "feature"):
            continue

        blocking: list[str] = []
        partial: list[str] = []
        item_text = _match_text(item, decisions)

        for d in open_decisions:
            if _decision_affects_deliverable(d, item_text):
                if d.risk.blocks_start:
                    blocking.append(d.question)
                else:
                    partial.append(d.question)

        if blocking:
            status: ReadinessStatus = "Blocked"
            reasons = [f"Must be decided first: {q}" for q in blocking]
        elif partial:
            status = "Partial"
            reasons = [f"Still open: {q}" for q in partial]
        else:
            status = "Ready"
            reasons = ["No open decisions affect this deliverable."]

        unconfirmed_dod = sum(
            1 for c in dod_list if c.deliverable_id == item.id and not c.confirmed
        )

        result.append(
            ReadinessItem(
                item_id=item.id,
                title=item.title,
                status=status,
                reasons=reasons,
                blocking_decisions=blocking,
                partial_decisions=partial,
                unconfirmed_dod_count=unconfirmed_dod,
            )
        )

    return result


def generate_dod_criteria(
    items: list[BriefItem], existing_dod: list[DoDCriterion] | None = None
) -> list[DoDCriterion]:
    """
    Generate 2-4 testable Definition of Done criteria per confirmed deliverable
    from deterministic templates. Preserves existing user edits/confirmations.
    """
    existing = existing_dod or []
    existing_by_deliv: dict[str, list[DoDCriterion]] = {}
    for c in existing:
        existing_by_deliv.setdefault(c.deliverable_id, []).append(c)

    result: list[DoDCriterion] = []
    for item in items:
        if item.label != "Confirmed" or item.excluded:
            continue
        if item.category not in ("deliverable", "feature"):
            continue

        if item.id in existing_by_deliv and existing_by_deliv[item.id]:
            result.extend(existing_by_deliv[item.id])
            continue

        # The title decides; a website "with online ordering" is still a website.
        known = ("order", "checkout", "cart", "contact", "book", "appointment", "reserve",
                 "gallery", "portfolio", "photo", "website", "site", "landing")
        t = item.title.lower()
        if not any(word in t for word in known):
            t = f"{t} {item.value.lower()}"
        if "order" in t or "checkout" in t or "cart" in t:
            templates = [
                "Customer can complete a test order end-to-end on mobile and desktop.",
                "Required fields show clear validation errors when left blank.",
                "Order confirmation is shown and notification reaches the agreed destination.",
            ]
        elif "contact" in t:
            templates = [
                "All agreed contact details display accurately and links (tel/mailto) work.",
                "Contact page layout renders cleanly on mobile and desktop viewports.",
            ]
        elif "book" in t or "appointment" in t or "reserve" in t:
            templates = [
                "Customer can select a slot/time and submit a booking request.",
                "Confirmation message displays with booking summary details.",
            ]
        elif "gallery" in t or "portfolio" in t or "photo" in t:
            templates = [
                "Images load quickly without distortion across mobile and desktop.",
                "Tapping an image opens a clear larger view or detail state.",
            ]
        elif "website" in t or "site" in t or "landing" in t:
            templates = [
                "All agreed pages load without broken links or console errors.",
                "Layout is responsive and readable on mobile (375px) and desktop (1280px).",
                "Page title and basic SEO metadata are set correctly.",
            ]
        else:
            templates = [
                f"'{item.title}' is implemented and accessible in the live preview.",
                f"'{item.title}' works cleanly on both mobile and desktop screens.",
            ]

        for idx, text in enumerate(templates):
            result.append(
                DoDCriterion(
                    id=f"dod-{item.id}-{idx + 1}",
                    deliverable_id=item.id,
                    text=text,
                    confirmed=False,
                    source="suggested",
                )
            )

    return result


def build_rules_only_fallback(source_text: str) -> tuple[str, list[BriefItem], list[str]]:
    """
    Rules-only fallback when AI is unavailable or rate-limited (429).
    Flags vague words and NEVER confirms anything automatically.
    """
    vague_terms = find_vague_terms(source_text)
    items: list[BriefItem] = []

    for idx, term in enumerate(vague_terms):
        span = find_quote_span(source_text, term)
        if not span:
            continue
        items.append(
            BriefItem(
                id=f"vague-{idx + 1}",
                category="style",
                title=f"Vague term: {term}",
                value=f"Client wrote '{term}' — needs concrete definition.",
                quote=span.text,
                commitment="vague",
                label="Unclear",
                excluded=False,
                needs_review=True,
                review_reason="Flagged by rules-only fallback (AI unavailable)",
                source_kind="original",
                confirmed_by_user=False,
                span=span,
                in_checklist=False,
                is_vague_flag=True,
            )
        )

    lower = source_text.lower()
    if any(k in lower for k in ("order", "shop", "cart", "store", "ecommerce")):
        project_type = "ecommerce"
    elif any(k in lower for k in ("book", "appointment", "reserve")):
        project_type = "booking"
    elif any(k in lower for k in ("portfolio", "gallery", "showcase")):
        project_type = "portfolio"
    elif any(k in lower for k in ("dashboard", "portal", "web app", "app")):
        project_type = "web_app"
    else:
        project_type = "website"

    return project_type, items, vague_terms
