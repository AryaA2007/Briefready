from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

Category = Literal[
    "deliverable",
    "feature",
    "constraint",
    "date",
    "responsibility",
    "style",
    "exclusion",
]

CommitmentType = Literal[
    "commitment",
    "exclusion",
    "tentative",
    "conditional",
    "vague",
    "contradiction",
]

LabelStatus = Literal["Confirmed", "Unclear", "Missing"]
SourceKind = Literal["original", "reply", "user"]
PriorityLevel = Literal["Critical", "High", "Medium", "Low"]
ReadinessStatus = Literal["Ready", "Partial", "Blocked"]
ComplexityLevel = Literal["Lower", "Medium", "Higher"]
ScopeChangeType = Literal["added", "changed", "removed"]


# --- AI Output Schemas (AI proposes only; never assigns final labels/scores) ---

class AIExtractedItem(BaseModel):
    id: str = Field(description="Short unique slug or id, e.g. item-1")
    category: Category = Field(description="Item category")
    title: str = Field(description="Short plain label (2-6 words)")
    value: str = Field(description="Concise description of what was requested")
    quote: str = Field(description="EXACT verbatim quote copied from the source text")
    secondary_quote: Optional[str] = Field(
        default=None,
        description="Second exact quote from the source text if this is a contradiction",
    )
    commitment: CommitmentType = Field(
        description="Commitment level expressed by the client in the quote"
    )
    note: Optional[str] = Field(
        default=None,
        description="Optional short factual note, e.g. vague term or contradiction detail",
    )


class AIExtractionResult(BaseModel):
    project_type: str = Field(
        description="One of: website, ecommerce, booking, portfolio, web_app, general"
    )
    items: list[AIExtractedItem] = Field(default_factory=list)


class AIScopeChange(BaseModel):
    change_type: ScopeChangeType = Field(description="added, changed, or removed")
    target_item_id: Optional[str] = Field(
        default=None,
        description="Existing brief item id if changed or removed",
    )
    category: Category = Field(default="deliverable")
    title: str = Field(description="Short title of the changed/added/removed item")
    old_value: Optional[str] = Field(default=None)
    new_value: Optional[str] = Field(default=None)
    quote: str = Field(description="Exact quote from the client reply")
    reason: str = Field(description="Short factual explanation")


class AIQuestionAnswer(BaseModel):
    decision_id: str = Field(description="ID of the open decision answered by the reply")
    option_id: Optional[str] = Field(
        default=None, description="Matching option ID if one fits, else null"
    )
    answer_text: str = Field(description="Plain summary of the client's answer")
    quote: str = Field(description="Exact quote from the client reply proving the answer")


class AIReplyResult(BaseModel):
    answers: list[AIQuestionAnswer] = Field(default_factory=list)
    scope_changes: list[AIScopeChange] = Field(default_factory=list)
    extracted_items: list[AIExtractedItem] = Field(default_factory=list)


# --- Verified Domain Models ---

class TextSpan(BaseModel):
    start: int
    end: int
    text: str


class BriefItem(BaseModel):
    id: str
    category: Category
    title: str
    value: str
    quote: str = ""
    secondary_quote: Optional[str] = None
    commitment: CommitmentType = "commitment"
    label: LabelStatus
    excluded: bool = False
    needs_review: bool = False
    review_reason: Optional[str] = None
    source_kind: SourceKind = "original"
    confirmed_by_user: bool = False
    span: Optional[TextSpan] = None
    secondary_span: Optional[TextSpan] = None
    in_checklist: bool = False
    is_vague_flag: bool = False
    note: Optional[str] = None


class RiskBreakdown(BaseModel):
    F: int = Field(ge=1, le=5)
    D: int = Field(ge=1, le=5)
    W: int = Field(ge=1, le=5)
    score: float
    priority: PriorityLevel
    blocks_start: bool = False
    blocks_launch: bool = False
    formula_note: str = "R = 0.4F + 0.3D + 0.3W (weights are first estimates)"


class DecisionOption(BaseModel):
    id: str
    label: str
    description: str
    skip_decisions: list[str] = Field(default_factory=list)
    add_decisions: list[str] = Field(default_factory=list)
    affected_components: list[str] = Field(default_factory=list)
    complexity: ComplexityLevel = "Medium"


class DecisionState(BaseModel):
    id: str
    question: str
    reason: str
    affected_deliverables: list[str] = Field(default_factory=list)
    affected_components: list[str] = Field(default_factory=list)
    risk: RiskBreakdown
    options: list[DecisionOption] = Field(default_factory=list)
    status: Literal["open", "answered", "not_applicable"] = "open"
    answer_option_id: Optional[str] = None
    answer_text: Optional[str] = None
    answer_quote: Optional[str] = None
    answer_source: Optional[SourceKind] = None
    show_in_top: bool = False


class ReadinessItem(BaseModel):
    item_id: str
    title: str
    status: ReadinessStatus
    reasons: list[str] = Field(default_factory=list)
    blocking_decisions: list[str] = Field(default_factory=list)
    partial_decisions: list[str] = Field(default_factory=list)
    unconfirmed_dod_count: int = 0


class DoDCriterion(BaseModel):
    id: str
    deliverable_id: str
    text: str
    confirmed: bool = False
    source: Literal["suggested", "user"] = "suggested"


class ProposedScopeChange(BaseModel):
    id: str
    change_type: ScopeChangeType
    target_item_id: Optional[str] = None
    category: Category = "deliverable"
    title: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    quote: str
    span: Optional[TextSpan] = None
    reason: str
    tentative: bool = False
    status: Literal["pending", "accepted", "rejected"] = "pending"


class ProposedAnswer(BaseModel):
    id: str
    decision_id: str
    question: str
    option_id: Optional[str] = None
    answer_text: str
    quote: str
    span: Optional[TextSpan] = None
    status: Literal["pending", "accepted", "rejected"] = "pending"


# --- API Request / Response Models ---

class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=12000)


class AnalyzeResponse(BaseModel):
    source_text: str
    project_type: str
    ai_used: bool
    ai_fallback_reason: Optional[str] = None
    cached: bool = False
    blocked_items_count: int = 0
    items: list[BriefItem] = Field(default_factory=list)
    decisions: list[DecisionState] = Field(default_factory=list)
    readiness: list[ReadinessItem] = Field(default_factory=list)
    dod_criteria: list[DoDCriterion] = Field(default_factory=list)
    vague_terms: list[str] = Field(default_factory=list)


class ReplyRequest(BaseModel):
    reply_text: str = Field(..., min_length=1, max_length=8000)
    current_items: list[BriefItem] = Field(default_factory=list)
    open_decisions: list[DecisionState] = Field(default_factory=list)
    project_type: str = "general"


class ReplyResponse(BaseModel):
    reply_text: str
    ai_used: bool
    ai_fallback_reason: Optional[str] = None
    blocked_items_count: int = 0
    proposed_answers: list[ProposedAnswer] = Field(default_factory=list)
    proposed_scope_changes: list[ProposedScopeChange] = Field(default_factory=list)


class RecomputeRequest(BaseModel):
    project_type: str = "general"
    source_text: str = ""
    items: list[BriefItem] = Field(default_factory=list)
    answered_decisions: dict[str, dict] = Field(default_factory=dict)
    existing_dod: list[DoDCriterion] = Field(default_factory=list)


class RecomputeResponse(BaseModel):
    decisions: list[DecisionState]
    readiness: list[ReadinessItem]
    dod_criteria: list[DoDCriterion]
