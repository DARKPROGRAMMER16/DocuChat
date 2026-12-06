"""Citation parsing and selection (TRD §8.7, FRD FR-40). Pure: no I/O."""

import re
from collections.abc import Sequence
from dataclasses import dataclass

from app.services.prompts import is_not_found

SNIPPET_CHARS = 300
SCORE_DECIMALS = 3
# A range like [p. 4-60] is expanded, but never into more pages than this.
MAX_RANGE_PAGES = 20

# A short bracket, then the page list inside it: [p. 4], [p.4], [p. 4, 6], [p. 4-6], [p. 4–6].
# Models also copy the context label (prompts.format_context) into citations, as in
# [p. 4, Source 1] or [Source 1 | p. 4], so other parts of the bracket are ignored.
# gpt-oss (production, TRD §3.3) writes full-width lenticular brackets instead: 【p. 5】.
_BRACKET = re.compile(r"[\[【]([^\[\]【】]{1,80})[\]】]")
_PAGE_LIST = re.compile(r"(?:^|[\s,;|])p\.?\s*(\d+(?:\s*[-–,]\s*\d+)*)(?=\s*(?:$|[,;|]))")
_PART = re.compile(r"(\d+)(?:\s*[-–]\s*(\d+))?")
_WHITESPACE = re.compile(r"\s+")


@dataclass(frozen=True)
class Hit:
    chunk_id: int
    page: int
    content: str
    score: float


@dataclass(frozen=True)
class SelectedCitation:
    page: int
    snippet: str
    score: float
    chunk_id: int


def cited_pages(answer: str) -> set[int]:
    pages: set[int] = set()
    page_lists = (
        page_list
        for bracket in _BRACKET.findall(answer)
        for page_list in _PAGE_LIST.findall(bracket.strip())
    )
    for page_list in page_lists:
        for start_text, end_text in _PART.findall(page_list):
            start = int(start_text)
            end = int(end_text) if end_text else start
            if start <= end <= start + MAX_RANGE_PAGES:
                pages.update(range(start, end + 1))
            else:
                pages.update({start, end})
    return pages


def snippet_of(content: str) -> str:
    text = _WHITESPACE.sub(" ", content).strip()
    return text if len(text) <= SNIPPET_CHARS else text[:SNIPPET_CHARS] + "…"


def select_citations(answer: str, hits: Sequence[Hit]) -> list[SelectedCitation]:
    """Cited hits, or all hits if the answer cites none; none for a not-found answer."""
    if is_not_found(answer):
        return []
    pages = cited_pages(answer)
    chosen = [hit for hit in hits if hit.page in pages] or list(hits)
    best_per_page: dict[int, Hit] = {}
    for hit in chosen:
        if hit.page not in best_per_page or hit.score > best_per_page[hit.page].score:
            best_per_page[hit.page] = hit
    return [
        SelectedCitation(
            page=hit.page,
            snippet=snippet_of(hit.content),
            score=round(hit.score, SCORE_DECIMALS),
            chunk_id=hit.chunk_id,
        )
        for hit in sorted(best_per_page.values(), key=lambda h: h.page)
    ]
