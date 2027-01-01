from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from briefready.engine import (
    build_decisions,
    build_rules_only_fallback,
    compute_readiness,
    follow_up_decisions,
    generate_dod_criteria,
)
from briefready.evidence import add_missed_vague_terms, find_named_option, find_quote_span, is_tentative, find_vague_terms, verify_and_label_items
from briefready.gemini_client import analyze_reply_with_gemini, extract_with_gemini
from briefready.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ProposedAnswer,
    ProposedScopeChange,
    RecomputeRequest,
    RecomputeResponse,
    ReplyRequest,
    ReplyResponse,
)

app = FastAPI(title="BriefReady API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "briefready",
        "ai_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
    }


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_request(payload: AnalyzeRequest) -> AnalyzeResponse:
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Please paste a client request before analysing.")

    ai_result, cached, fallback_reason = extract_with_gemini(text)
    vague_terms = find_vague_terms(text)

    if ai_result is not None:
        items, blocked_count = verify_and_label_items(text, ai_result.items, source_kind="original")
        items = add_missed_vague_terms(text, items)
        project_type = ai_result.project_type or "general"
        ai_used = True
    else:
        project_type, items, _ = build_rules_only_fallback(text)
        blocked_count = 0
        ai_used = False

    decisions = build_decisions(text, project_type, items, answered_decisions={})
    dod_criteria = generate_dod_criteria(items, existing_dod=[])
    readiness = compute_readiness(items, decisions, dod_criteria)

    return AnalyzeResponse(
        source_text=text,
        project_type=project_type,
        ai_used=ai_used,
        ai_fallback_reason=fallback_reason,
        cached=cached,
        blocked_items_count=blocked_count,
        items=items,
        decisions=decisions,
        readiness=readiness,
        dod_criteria=dod_criteria,
        vague_terms=vague_terms,
    )


@app.post("/api/reply", response_model=ReplyResponse)
def analyze_reply(payload: ReplyRequest) -> ReplyResponse:
    reply_text = payload.reply_text.strip()
    if not reply_text:
        raise HTTPException(status_code=400, detail="Please paste a client reply.")

    questions = payload.open_decisions + follow_up_decisions(payload.open_decisions)
    ai_result, fallback_reason = analyze_reply_with_gemini(
        reply_text, payload.current_items, questions
    )

    if ai_result is None:
        return ReplyResponse(
            reply_text=reply_text,
            ai_used=False,
            ai_fallback_reason=fallback_reason,
            blocked_items_count=0,
            proposed_answers=[],
            proposed_scope_changes=[],
        )

    blocked_count = 0
    decision_map = {d.id: d for d in questions}
    proposed_answers: list[ProposedAnswer] = []

    for idx, ans in enumerate(ai_result.answers):
        span = find_quote_span(reply_text, ans.quote)
        if span is None:
            blocked_count += 1
            continue
        dec = decision_map.get(ans.decision_id)
        if not dec:
            continue
        proposed_answers.append(
            ProposedAnswer(
                id=f"ans-{idx + 1}",
                decision_id=ans.decision_id,
                question=dec.question,
                option_id=ans.option_id,
                answer_text=ans.answer_text,
                quote=span.text,
                span=span,
                status="pending",
            )
        )

    # Backup for the AI: if the client named an option word for word, propose it too.
    answered_ids = {a.decision_id for a in proposed_answers}
    for dec in questions:
        if dec.id in answered_ids:
            continue
        labels = {o.id: o.label for o in dec.options}
        named = find_named_option(reply_text, labels)
        if named:
            option_id, span = named
            proposed_answers.insert(
                0,
                ProposedAnswer(
                    id=f"named-{dec.id}",
                    decision_id=dec.id,
                    question=dec.question,
                    option_id=option_id,
                    answer_text=labels[option_id],
                    quote=span.text,
                    span=span,
                    status="pending",
                ),
            )

    proposed_changes: list[ProposedScopeChange] = []
    for idx, ch in enumerate(ai_result.scope_changes):
        span = find_quote_span(reply_text, ch.quote)
        if span is None:
            blocked_count += 1
            continue
        proposed_changes.append(
            ProposedScopeChange(
                id=f"chg-{idx + 1}",
                change_type=ch.change_type,
                target_item_id=ch.target_item_id,
                category=ch.category,
                title=ch.title,
                old_value=ch.old_value,
                new_value=ch.new_value,
                quote=span.text,
                span=span,
                reason=ch.reason,
                tentative=is_tentative(reply_text, span),
                status="pending",
            )
        )

    return ReplyResponse(
        reply_text=reply_text,
        ai_used=True,
        ai_fallback_reason=None,
        blocked_items_count=blocked_count,
        proposed_answers=proposed_answers,
        proposed_scope_changes=proposed_changes,
    )


@app.post("/api/recompute", response_model=RecomputeResponse)
def recompute_state(payload: RecomputeRequest) -> RecomputeResponse:
    """
    Pure deterministic recomputation — NEVER calls the AI.
    Updates decisions, adaptive questions, readiness, and DoD after user edits or accepted replies.
    """
    decisions = build_decisions(
        payload.source_text,
        payload.project_type,
        payload.items,
        answered_decisions=payload.answered_decisions,
    )
    dod_criteria = generate_dod_criteria(payload.items, existing_dod=payload.existing_dod)
    readiness = compute_readiness(payload.items, decisions, dod_criteria)
    return RecomputeResponse(
        decisions=decisions,
        readiness=readiness,
        dod_criteria=dod_criteria,
    )
