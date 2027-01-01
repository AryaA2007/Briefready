from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from briefready.engine import (
    build_decisions,
    build_rules_only_fallback,
    compute_readiness,
    compute_risk,
    generate_dod_criteria,
)
from briefready.evidence import add_missed_vague_terms, find_named_option, find_quote_span, find_vague_terms, is_tentative, verify_and_label_items
from main import app
from briefready.schemas import AIExtractedItem, AIExtractionResult, AIReplyResult, AIQuestionAnswer, AIScopeChange

client = TestClient(app)


# --- Quote verification ---

def test_quote_span_exact_and_normalized():
    src = "Need a “modern”   website for my bakery with a contact page."
    span = find_quote_span(src, '"modern" website')
    assert span is not None
    assert src[span.start:span.end] == "“modern”   website"

    missing = find_quote_span(src, "mobile app with push notifications")
    assert missing is None


def test_unmatched_quote_blocked_never_confirmed():
    src = "Need a website for my bakery."
    raw = [
        AIExtractedItem(
            id="i1",
            category="deliverable",
            title="Hallucinated app",
            value="iOS app",
            quote="native iOS app",
            commitment="commitment",
        )
    ]
    items, blocked = verify_and_label_items(src, raw)
    assert len(items) == 0
    assert blocked == 1


# --- Commitment & cue rules ---

def test_commitment_exclusion_tentative_conditional_vague():
    src = (
        "Need a bakery website. No payments. "
        "Maybe add loyalty points later. "
        "Add payments if the budget permits. Need it ASAP."
    )
    raw = [
        AIExtractedItem(id="1", category="deliverable", title="Bakery website", value="Website", quote="bakery website", commitment="commitment"),
        AIExtractedItem(id="2", category="exclusion", title="No payments", value="Excluded", quote="No payments", commitment="exclusion"),
        AIExtractedItem(id="3", category="feature", title="Loyalty points", value="Loyalty", quote="loyalty points", commitment="tentative"),
        AIExtractedItem(id="4", category="feature", title="Conditional payments", value="Payments", quote="Add payments if the budget permits", commitment="conditional"),
        AIExtractedItem(id="5", category="date", title="Timeline", value="ASAP", quote="ASAP", commitment="vague"),
    ]
    items, blocked = verify_and_label_items(src, raw)
    assert blocked == 0
    by_id = {it.id: it for it in items}

    assert by_id["1"].label == "Confirmed"
    assert by_id["1"].in_checklist is True

    assert by_id["2"].label == "Confirmed"
    assert by_id["2"].excluded is True
    assert by_id["2"].in_checklist is False

    assert by_id["3"].label == "Unclear"
    assert by_id["3"].in_checklist is False

    assert by_id["4"].label == "Unclear"
    assert by_id["5"].label == "Unclear"


def test_mandatory_negation_not_optional_stays_confirmed():
    src = "Payments are not optional for checkout."
    raw = [
        AIExtractedItem(
            id="p1",
            category="feature",
            title="Payments",
            value="Required payments",
            quote="Payments are not optional",
            commitment="commitment",
        )
    ]
    items, _ = verify_and_label_items(src, raw)
    assert items[0].label == "Confirmed"
    assert items[0].excluded is False


def test_cue_downgrades_ai_commitment_to_unclear_review():
    src = "Maybe we need online ordering later."
    raw = [
        AIExtractedItem(
            id="o1",
            category="feature",
            title="Online ordering",
            value="Ordering",
            quote="online ordering",
            commitment="commitment",
        )
    ]
    items, _ = verify_and_label_items(src, raw)
    assert items[0].label == "Unclear"
    assert items[0].needs_review is True
    assert "Please review" in (items[0].review_reason or "")


def test_contradiction_preserves_both_quotes():
    src = "We want a simple one-page site. Also we need 12 separate product pages and a portal."
    raw = [
        AIExtractedItem(
            id="c1",
            category="constraint",
            title="Page count contradiction",
            value="One-page vs 12 pages",
            quote="simple one-page site",
            secondary_quote="12 separate product pages",
            commitment="contradiction",
        )
    ]
    items, _ = verify_and_label_items(src, raw)
    assert items[0].label == "Unclear"
    assert items[0].span is not None
    assert items[0].secondary_span is not None


# --- Risk scores ---

def test_risk_formula_and_floors():
    ordering = compute_risk(5, 5, 5, blocks_start=True, blocks_launch=False)
    assert ordering.score == 5.0
    assert ordering.priority == "Critical"

    page_list = compute_risk(3, 3, 4, blocks_start=False, blocks_launch=False)
    assert page_list.score == 3.3
    assert page_list.priority == "High"

    content_owner = compute_risk(3, 2, 2, blocks_start=False, blocks_launch=True)
    assert content_owner.score == 2.4
    assert content_owner.priority == "High"  # bumped because blocks_launch=True

    visual_style = compute_risk(1, 1, 2, blocks_start=False, blocks_launch=False)
    assert visual_style.score == 1.3
    assert visual_style.priority == "Low"


# --- Adaptive rules & Readiness (Bakery acceptance scenario) ---

def test_bakery_adaptive_questions_and_readiness():
    src = "Need a modern website for my bakery with a contact page and online ordering. Maybe add loyalty points later. Need it ASAP."
    raw = [
        AIExtractedItem(id="d1", category="deliverable", title="Bakery website", value="Website", quote="website for my bakery", commitment="commitment"),
        AIExtractedItem(id="d2", category="deliverable", title="Contact page", value="Contact page", quote="contact page", commitment="commitment"),
        AIExtractedItem(id="d3", category="feature", title="Online ordering", value="Online ordering", quote="online ordering", commitment="commitment"),
        AIExtractedItem(id="u1", category="style", title="Modern style", value="modern", quote="modern", commitment="vague"),
        AIExtractedItem(id="u2", category="feature", title="Loyalty points", value="Maybe later", quote="loyalty points", commitment="tentative"),
        AIExtractedItem(id="u3", category="date", title="Deadline", value="ASAP", quote="ASAP", commitment="vague"),
    ]
    items, _ = verify_and_label_items(src, raw)
    decisions = build_decisions(src, "ecommerce", items, answered_decisions={})

    assert decisions[0].id == "ordering_method"
    readiness = {r.item_id: r for r in compute_readiness(items, decisions)}
    assert readiness["d3"].status == "Blocked"
    assert readiness["d2"].status == "Partial"

    # Answer ordering_method with guest_form + its sub-questions
    answered = {
        "ordering_method": {"option_id": "guest_form", "answer_text": "Guest order form", "answer_source": "reply"},
        "order_form_fields": {"option_id": "basic", "answer_text": "Name, phone, items, address", "answer_source": "reply"},
        "order_destination": {"option_id": "email", "answer_text": "Send to business email", "answer_source": "reply"},
        "payment_method_guest": {"option_id": "cod", "answer_text": "Pay on delivery", "answer_source": "reply"},
    }
    decisions_after = build_decisions(src, "ecommerce", items, answered_decisions=answered)
    dec_map = {d.id: d for d in decisions_after}
    assert dec_map["cart_behavior"].status == "not_applicable"
    assert dec_map["user_login"].status == "not_applicable"
    assert dec_map["payment_gateway"].status == "not_applicable"

    readiness_after = {r.item_id: r for r in compute_readiness(items, decisions_after)}
    assert readiness_after["d3"].status == "Ready"
    assert readiness_after["d2"].status == "Partial"


# --- DoD Generator ---

def test_dod_generator_templates():
    src = "Need online ordering and a contact page."
    raw = [
        AIExtractedItem(id="d1", category="feature", title="Online ordering", value="Order", quote="online ordering", commitment="commitment"),
        AIExtractedItem(id="d2", category="deliverable", title="Contact page", value="Contact", quote="contact page", commitment="commitment"),
    ]
    items, _ = verify_and_label_items(src, raw)
    dod = generate_dod_criteria(items)
    assert len(dod) >= 4
    assert all(c.confirmed is False and c.source == "suggested" for c in dod)


# --- Fallback & Mixed Language ---

def test_rules_only_fallback_and_tamil_english():
    src = "Enakku oru modern bakery website venum, simple design, ASAP."
    vague = find_vague_terms(src)
    assert "modern" in vague
    assert "simple" in vague
    assert "asap" in vague

    ptype, items, _ = build_rules_only_fallback(src)
    assert ptype == "website"  # a bakery site is not a shop unless ordering is mentioned
    assert all(it.label == "Unclear" for it in items)  # never confirms automatically


# --- API Endpoints with mocked AI ---

def test_api_analyze_mocked_and_empty_rejected():
    res_empty = client.post("/api/analyze", json={"text": "   "})
    assert res_empty.status_code == 400

    mock_ai = AIExtractionResult(
        project_type="ecommerce",
        items=[
            AIExtractedItem(id="d1", category="deliverable", title="Bakery website", value="Website", quote="bakery website", commitment="commitment"),
        ],
    )
    with patch("main.extract_with_gemini", return_value=(mock_ai, False, None)):
        res = client.post("/api/analyze", json={"text": "Need a modern bakery website ASAP."})
    assert res.status_code == 200
    data = res.json()
    assert data["ai_used"] is True
    assert [i["title"] for i in data["items"] if i["label"] == "Confirmed"] == ["Bakery website"]
    assert {i["quote"] for i in data["items"] if i["label"] == "Unclear"} == {"modern", "ASAP"}
    assert data["items"][0]["label"] == "Confirmed"


def test_api_reply_scope_change_mocked():
    mock_reply = AIReplyResult(
        answers=[
            AIQuestionAnswer(
                decision_id="ordering_method",
                option_id="guest_form",
                answer_text="Guest order form",
                quote="Guest order form",
            )
        ],
        scope_changes=[
            AIScopeChange(
                change_type="added",
                category="deliverable",
                title="Photo gallery",
                new_value="Add a photo gallery",
                quote="add a photo gallery",
                reason="New deliverable requested in reply",
            ),
            AIScopeChange(
                change_type="removed",
                target_item_id="d2",
                category="deliverable",
                title="Contact page",
                old_value="Contact page",
                quote="don't need the contact page anymore",
                reason="Client removed contact page",
            ),
        ],
    )
    with patch("main.analyze_reply_with_gemini", return_value=(mock_reply, None)):
        res = client.post(
            "/api/reply",
            json={
                "reply_text": "Guest order form. Please add a photo gallery, and we don't need the contact page anymore.",
                "current_items": [],
                "open_decisions": [
                    {
                        "id": "ordering_method",
                        "question": "How should customers place orders?",
                        "reason": "Impact",
                        "risk": {"F": 5, "D": 5, "W": 5, "score": 5.0, "priority": "Critical"},
                        "status": "open",
                    }
                ],
            },
        )
    assert res.status_code == 200
    data = res.json()
    assert len(data["proposed_answers"]) == 1
    assert len(data["proposed_scope_changes"]) == 2


# --- Regressions found in review ---

def _item(id, title, quote, commitment="commitment", category="feature", value=None):
    return AIExtractedItem(id=id, category=category, title=title, value=value or title, quote=quote, commitment=commitment)


def test_excluded_feature_raises_no_questions():
    src = "Portfolio website with a contact form. No online payments."
    items, _ = verify_and_label_items(src, [
        _item("a", "Portfolio website", "Portfolio website", category="deliverable"),
        _item("b", "Online payments", "No online payments", "exclusion", "exclusion"),
    ])
    ids = {d.id for d in build_decisions(src, "portfolio", items)}
    assert "payment_gateway" not in ids


def test_unmentioned_ordering_and_partial_words_are_not_flagged():
    ids = {d.id for d in build_decisions("Need a website for my bakery with a Facebook link.", "website", [])}
    assert "ordering_method" not in ids
    assert "booking_method" not in ids


def test_website_not_blocked_by_features_named_in_its_description():
    src = "Need a website with online ordering."
    items, _ = verify_and_label_items(src, [
        _item("w", "Bakery website", "website", category="deliverable", value="Website with online ordering"),
        _item("o", "Online ordering", "online ordering"),
    ])
    ready = {r.item_id: r.status for r in compute_readiness(items, build_decisions(src, "website", items))}
    assert ready == {"w": "Partial", "o": "Blocked"}


def test_duplicate_ai_ids_are_made_unique():
    src = "Need a blog and a gallery."
    items, _ = verify_and_label_items(src, [_item("x", "Blog", "blog"), _item("x", "Gallery", "gallery")])
    assert len({i.id for i in items}) == 2


def test_reply_tentative_is_judged_per_clause():
    text = "Please add a photo gallery, and maybe a blog later."
    assert is_tentative(text, find_quote_span(text, "photo gallery")) is False
    assert is_tentative(text, find_quote_span(text, "a blog")) is True


def test_one_reply_can_answer_a_question_and_its_follow_ups():
    open_now = build_decisions("Need online ordering.", "website", [])
    reply = "Guest order form. Pay on delivery."
    answers = [
        AIQuestionAnswer(decision_id="ordering_method", option_id="guest_form", answer_text="Guest form", quote="Guest order form"),
        AIQuestionAnswer(decision_id="payment_method_guest", option_id="cod", answer_text="On delivery", quote="Pay on delivery"),
    ]
    assert "payment_method_guest" not in {d.id for d in open_now}
    with patch("main.analyze_reply_with_gemini", return_value=(AIReplyResult(answers=answers), None)):
        res = client.post("/api/reply", json={"reply_text": reply, "open_decisions": [d.model_dump() for d in open_now]})
    assert [a["decision_id"] for a in res.json()["proposed_answers"]] == ["ordering_method", "payment_method_guest"]


def test_done_criteria_follow_the_title_not_the_description():
    items, _ = verify_and_label_items("Need a website.", [
        _item("w", "Bakery website", "website", category="deliverable", value="Website with online ordering"),
    ])
    assert "pages load" in generate_dod_criteria(items)[0].text


def test_removing_a_deliverable_removes_its_questions():
    src = "Need a website with a contact page."
    items, _ = verify_and_label_items(src, [_item("c", "Contact page", "contact page", category="deliverable")])
    assert "contact_details" in {d.id for d in build_decisions(src, "website", items)}
    removed = items[0].model_copy(update={"excluded": True, "quote": "we don't need it anymore"})
    assert "contact_details" not in {d.id for d in build_decisions(src, "website", [removed])}


def test_questions_that_may_become_irrelevant_wait():
    top = lambda answered: {
        d.id for d in build_decisions("Online ordering with payment and login.", "website", [], answered) if d.show_in_top
    }
    assert "ordering_method" in top({})
    assert "payment_gateway" not in top({})
    assert "payment_gateway" in top({"ordering_method": {"option_id": "full_checkout", "answer_text": "Checkout"}})


GUEST_REPLY = "Guest order form with name, phone, items and address. Send orders to our email. Pay on delivery."


def _ans(option_id, text="x"):
    return {"option_id": option_id, "answer_text": text, "answer_quote": None, "answer_source": "reply"}


def test_main_answer_is_found_when_the_ai_returns_only_the_follow_ups():
    """Seen with the live AI: ordering stayed Blocked after a complete reply."""
    src = "Bakery website with online ordering."
    items, _ = verify_and_label_items(src, [_item("o", "Online ordering", "online ordering")])
    open_now = build_decisions(src, "website", items)
    only_follow_ups = [
        AIQuestionAnswer(decision_id="order_form_fields", answer_text="Name, phone, items, address", quote="name, phone, items and address"),
        AIQuestionAnswer(decision_id="order_destination", answer_text="Email", quote="Send orders to our email"),
        AIQuestionAnswer(decision_id="payment_method_guest", option_id="cod", answer_text="On delivery", quote="Pay on delivery"),
    ]
    with patch("main.analyze_reply_with_gemini", return_value=(AIReplyResult(answers=only_follow_ups), None)):
        res = client.post("/api/reply", json={"reply_text": GUEST_REPLY, "open_decisions": [d.model_dump() for d in open_now]})
    proposed = res.json()["proposed_answers"]
    assert proposed[0]["decision_id"] == "ordering_method" and proposed[0]["quote"] == "Guest order form"
    answered = {a["decision_id"]: _ans(a["option_id"], a["answer_text"]) for a in proposed}
    assert compute_readiness(items, build_decisions(src, "website", items, answered))[0].status == "Ready"


def test_named_option_ignores_negation_doubt_and_choices():
    labels = {"wa": "WhatsApp order button", "guest": "Guest order form"}
    assert find_named_option("Guest order form please.", labels)[0] == "guest"
    for text in ("We don't want a guest order form.", "Maybe a guest order form.", "Is a guest order form better?",
                 "Guest order form or WhatsApp order button, you choose."):
        assert find_named_option(text, labels) is None


def test_follow_up_answer_is_never_hidden():
    states = {d.id: d.status for d in build_decisions("Online ordering.", "website", [], {"payment_method_guest": _ans("cod")})}
    assert states["payment_method_guest"] == "answered"
    assert states["ordering_method"] == "open"


def test_new_main_answer_overrides_old_follow_ups():
    answers = {"payment_method_guest": _ans("cod"), "ordering_method": _ans("full_checkout")}
    states = {d.id: d.status for d in build_decisions("Online ordering.", "website", [], answers)}
    assert states["payment_method_guest"] == "not_applicable"
    assert states["payment_gateway"] == "open"


def test_vague_words_the_ai_missed_are_flagged_once():
    """Seen with the live AI: "simple" was hidden inside a confirmed quote."""
    src = "Need a simple salon website. Can you finish it quickly?"
    items, _ = verify_and_label_items(src, [
        _item("w", "Salon website", "need a simple salon website", category="deliverable"),
        _item("d", "Deadline", "quickly", "vague", "date"),
    ])
    unclear = [i.quote for i in add_missed_vague_terms(src, items) if i.label == "Unclear"]
    assert sorted(unclear) == ["quickly", "simple"]
