"""Citation parsing and selection (TRD §8.7, §13.2 item 6; FRD FR-40)."""

import pytest

from app.services.citations import Hit, cited_pages, select_citations, snippet_of
from app.services.prompts import NOT_FOUND_TEXT

HITS = [
    Hit(chunk_id=10, page=4, content="Notice period is thirty days.", score=0.71),
    Hit(chunk_id=11, page=6, content="Termination requires writing.", score=0.65),
    Hit(chunk_id=12, page=4, content="Another passage on page four.", score=0.80),
    Hit(chunk_id=13, page=9, content="Unrelated appendix.", score=0.40),
]


@pytest.mark.parametrize(
    ("answer", "pages"),
    [
        ("It is 30 days [p. 4].", {4}),
        ("It is 30 days [p.4].", {4}),
        ("See [p. 4, 6].", {4, 6}),
        ("See [p. 4-6].", {4, 5, 6}),
        ("See [p. 4–6].", {4, 5, 6}),
        ("First [p. 4] then [p. 9].", {4, 9}),
        ("No citation here.", set()),
        ("Not a citation [page 4] or (p. 4).", set()),
        # llama3.1 copies the context label into its citations (eval 2026-12-06).
        ("It is 30 days [p. 4, Source 1].", {4}),
        ("See [p. 4, 6, Source 2].", {4, 6}),
        ("See [Source 1 | p. 4].", {4}),
        ("See [Source 3, p. 6].", {6}),
        ("A source label alone [Source 1] is not a page.", set()),
        ("[Source 12 | p. 3]", {3}),
        # gpt-oss (Groq, OpenRouter) writes full-width brackets (provider check 2026-12-06).
        ("The eyes were sapphires【p. 5】.", {5}),
        ("Sapphires【Source 1 | p. 5】 again【p. 8】.", {5, 8}),
        ("Mixed [p. 4] and 【p. 6】.", {4, 6}),
    ],
)
def test_cited_pages_are_parsed(answer: str, pages: set[int]) -> None:
    assert cited_pages(answer) == pages


def test_huge_range_does_not_expand_to_every_page() -> None:
    assert cited_pages("[p. 1-5000]") == {1, 5000}


def test_only_cited_pages_are_selected_with_best_score_per_page() -> None:
    citations = select_citations("Thirty days [p. 4] in writing [p. 6].", HITS)

    assert [(c.page, c.chunk_id, c.score) for c in citations] == [(4, 12, 0.8), (6, 11, 0.65)]


def test_answer_without_citations_gets_all_hits() -> None:
    citations = select_citations("Thirty days.", HITS)

    assert [c.page for c in citations] == [4, 6, 9]


def test_citation_with_source_label_selects_only_that_page() -> None:
    citations = select_citations("Thirty days [p. 4, Source 1].", HITS)

    assert [c.page for c in citations] == [4]


def test_answer_citing_unknown_pages_gets_all_hits() -> None:
    assert [c.page for c in select_citations("See [p. 99].", HITS)] == [4, 6, 9]


def test_not_found_answer_gets_no_citations() -> None:
    assert select_citations(NOT_FOUND_TEXT, HITS) == []


def test_snippet_collapses_whitespace_and_cuts_at_300_chars() -> None:
    assert snippet_of("a\n\n  b\tc") == "a b c"
    long = snippet_of("x" * 400)
    assert len(long) == 301 and long.endswith("…")


def test_scores_are_rounded_to_three_decimals() -> None:
    [citation] = select_citations("[p. 9]", [Hit(1, 9, "text", 0.123456)])

    assert citation.score == 0.123


def test_full_width_citation_selects_only_that_page() -> None:
    citations = select_citations("It is 30 days【p. 6】.", HITS)

    assert [c.page for c in citations] == [6]
