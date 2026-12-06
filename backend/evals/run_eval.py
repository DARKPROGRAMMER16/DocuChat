"""RAG evaluation run (TRD §8.8) against a running local backend.

Run from backend/:  EVAL_TOKEN=... uv run --env-file .env python evals/run_eval.py

For each PDF in evals/cases.jsonl: upload a fresh copy through the API, wait for `ready`,
ask every case over the SSE chat endpoint (TRD §7.6, history cleared before each case so
answers can't leak between cases), and record answer, citations, not-found flag, time to
first token and total time. Raw similarity scores (top EVAL_RAW_TOP_K, default 8, before
MIN_SIMILARITY; stored as `raw_top5` for comparability with older reports) are read straight
from the chunks table with the same embedding model, so threshold choices can be judged.
Every case question is also scored against the *other* PDFs as extra off-topic samples
(scores only, no LLM call). Documents are deleted at the end.

Writes evals/reports/<YYYY-MM-DD-HHMM>.jsonl (raw rows) and <same>-summary.json.
The token is read from EVAL_TOKEN and never printed or written.
"""

import asyncio
import json
import os
import statistics
import sys
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import get_settings
from app.services.citations import cited_pages
from app.services.embeddings import FastEmbedEmbedder, to_pgvector
from app.services.prompts import NOT_FOUND_TEXT, is_not_found

EVALS_DIR = Path(__file__).resolve().parent
CASES_PATH = EVALS_DIR / "cases.jsonl"
PDF_DIR = EVALS_DIR / "pdfs"
REPORTS_DIR = EVALS_DIR / "reports"
API_BASE = os.environ.get("EVAL_API_BASE", "http://localhost:8000")
POLL_INTERVAL_S = 0.25
INGEST_TIMEOUT_S = 600
ANSWER_TIMEOUT_S = 180
RAW_TOP_K = int(os.environ.get("EVAL_RAW_TOP_K", "8"))
RATE_LIMIT_RETRIES = 12
RATE_LIMIT_WAIT_S = 10.0
THRESHOLD_GRID = [round(0.20 + 0.01 * i, 2) for i in range(61)]

_TOP_SQL = text(
    """
    select page_number, 1 - (embedding <=> cast(:q as extensions.vector)) as score
    from public.chunks
    where document_id = :doc and user_id = :uid
    order by embedding <=> cast(:q as extensions.vector)
    limit :k
    """
)
_GOLD_SQL = text(
    """
    select max(1 - (embedding <=> cast(:q as extensions.vector))) as score
    from public.chunks
    where document_id = :doc and user_id = :uid and page_number = any(:pages)
    """
)


@dataclass
class Case:
    id: str
    pdf: str
    question: str
    expected_pages: list[int]
    answerable: bool
    kind: str


def load_cases() -> list[Case]:
    cases = []
    for line in CASES_PATH.read_text().splitlines():
        if not line.strip():
            continue
        raw = json.loads(line)
        cases.append(
            Case(
                id=raw["id"],
                pdf=raw["pdf"],
                question=raw["question"],
                expected_pages=raw["expected_pages"],
                answerable=raw["answerable"],
                kind=raw.get("kind", "answerable" if raw["answerable"] else "unanswerable"),
            )
        )
    return cases


async def upload_and_wait(client: httpx.AsyncClient, pdf: Path) -> dict[str, Any]:
    started = time.perf_counter()
    with pdf.open("rb") as handle:
        response = await client.post(
            "/api/v1/documents", files={"file": (pdf.name, handle, "application/pdf")}
        )
    response.raise_for_status()
    doc = response.json()
    while doc["status"] == "processing":
        if time.perf_counter() - started > INGEST_TIMEOUT_S:
            raise TimeoutError(f"{pdf.name} still processing after {INGEST_TIMEOUT_S} s")
        await asyncio.sleep(POLL_INTERVAL_S)
        response = await client.get(f"/api/v1/documents/{doc['id']}")
        response.raise_for_status()
        doc = response.json()
    client_s = time.perf_counter() - started
    server_s = (
        datetime.fromisoformat(doc["updated_at"]) - datetime.fromisoformat(doc["created_at"])
    ).total_seconds()
    return {
        "type": "ingest",
        "pdf": pdf.name,
        "document_id": doc["id"],
        "status": doc["status"],
        "error_code": doc["error_code"],
        "page_count": doc["page_count"],
        "chunk_count": doc["chunk_count"],
        "ingest_client_s": round(client_s, 2),
        "ingest_server_s": round(server_s, 2),
    }


async def ask(client: httpx.AsyncClient, doc_id: str, question: str) -> dict[str, Any]:
    """Waits out CHAT_RATE_LIMIT (FRD §7 RATE_LIMITED, a per-minute window) instead of
    recording it as a failed case; the daily limit is checked up front in main()."""
    for _ in range(RATE_LIMIT_RETRIES):
        result = await ask_once(client, doc_id, question)
        if result["http_status"] != 429 or "RATE_LIMITED" not in result["error"]:
            return result
        await asyncio.sleep(result.get("retry_after_s") or RATE_LIMIT_WAIT_S)
    return result


async def ask_once(client: httpx.AsyncClient, doc_id: str, question: str) -> dict[str, Any]:
    """One question over SSE; returns answer, citation pages, timings and any error."""
    cleared = await client.delete(f"/api/v1/documents/{doc_id}/messages")
    cleared.raise_for_status()
    parts: list[str] = []
    citations: list[dict[str, Any]] = []
    error: dict[str, Any] | None = None
    ttft: float | None = None
    event = ""
    started = time.perf_counter()
    async with client.stream(
        "POST",
        f"/api/v1/documents/{doc_id}/messages",
        json={"content": question},
        timeout=ANSWER_TIMEOUT_S,
    ) as response:
        if response.status_code != 200:
            body = (await response.aread()).decode()
            retry_after = response.headers.get("Retry-After")
            return {
                "http_status": response.status_code,
                "error": body[:500],
                "retry_after_s": float(retry_after) + 1 if retry_after else None,
            }
        async for line in response.aiter_lines():
            if line.startswith("event:"):
                event = line.removeprefix("event:").strip()
            elif line.startswith("data:"):
                data = json.loads(line.removeprefix("data:").strip())
                if event == "token":
                    if ttft is None:
                        ttft = time.perf_counter() - started
                    parts.append(data["t"])
                elif event == "citations":
                    citations = data["citations"]
                elif event == "error":
                    error = data
    answer = "".join(parts)
    return {
        "http_status": 200,
        "answer": answer,
        "citation_pages": sorted({c["page"] for c in citations}),
        "citation_scores": [c.get("score") for c in citations],
        "answer_text_pages": sorted(cited_pages(answer)),
        "not_found": is_not_found(answer),
        "exact_not_found": answer.strip() == NOT_FOUND_TEXT,
        "error": error,
        "ttft_s": round(ttft, 3) if ttft is not None else None,
        "total_s": round(time.perf_counter() - started, 3),
    }


async def raw_scores(conn: Any, vec: str, doc_id: str, uid: str) -> list[dict[str, Any]]:
    rows = await conn.execute(_TOP_SQL, {"q": vec, "doc": doc_id, "uid": uid, "k": RAW_TOP_K})
    return [{"page": r.page_number, "score": round(float(r.score), 4)} for r in rows]


async def gold_score(conn: Any, vec: str, doc_id: str, uid: str, pages: list[int]) -> float | None:
    row = (
        await conn.execute(_GOLD_SQL, {"q": vec, "doc": doc_id, "uid": uid, "pages": pages})
    ).one()
    return round(float(row.score), 4) if row.score is not None else None


def score_case(row: dict[str, Any], min_similarity: float) -> dict[str, Any]:
    """TRD §8.8 scoring: answerable = any cited page expected; unanswerable = not-found
    text and no citations. Also flags pages named in the answer that were not retrieved."""
    retrieved_pages = {h["page"] for h in row["raw_top5"] if h["score"] >= min_similarity}
    outside = sorted(set(row.get("answer_text_pages", [])) - retrieved_pages)
    if row.get("http_status") != 200 or row.get("error"):
        correct = False
    elif row["answerable"]:
        correct = bool(set(row["citation_pages"]) & set(row["expected_pages"]))
    else:
        correct = row["not_found"] and not row["citation_pages"]
    return {
        "correct": correct,
        "cited_outside_hits": outside,
        "retrieval_hit_at_5": bool(
            {h["page"] for h in row["raw_top5"]} & set(row["expected_pages"])
        ),
        "hits_after_threshold": sum(h["score"] >= min_similarity for h in row["raw_top5"]),
    }


def percentile(values: list[float], pct: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round(pct / 100 * (len(ordered) - 1))))
    return ordered[index]


def describe(values: list[float]) -> dict[str, Any]:
    if not values:
        return {}
    return {
        "n": len(values),
        "min": min(values),
        "p25": percentile(values, 25),
        "median": statistics.median(values),
        "p75": percentile(values, 75),
        "max": max(values),
    }


def threshold_sweep(on_topic: list[float], off_topic: list[float]) -> list[dict[str, Any]]:
    """For each threshold: share of on-topic questions kept and off-topic ones rejected."""
    sweep = []
    for t in THRESHOLD_GRID:
        kept = sum(s >= t for s in on_topic) / len(on_topic) if on_topic else 0.0
        rejected = sum(s < t for s in off_topic) / len(off_topic) if off_topic else 0.0
        sweep.append({"t": t, "on_kept": round(kept, 3), "off_rejected": round(rejected, 3)})
    return sweep


def summarise(rows: list[dict[str, Any]], min_similarity: float) -> dict[str, Any]:
    ingests = [r for r in rows if r["type"] == "ingest"]
    cases = [r for r in rows if r["type"] == "case"]
    probes = [r for r in rows if r["type"] == "probe"]
    per_pdf: dict[str, Any] = {}
    for pdf in sorted({c["pdf"] for c in cases}):
        mine = [c for c in cases if c["pdf"] == pdf]
        ans = [c for c in mine if c["answerable"]]
        una = [c for c in mine if not c["answerable"]]
        per_pdf[pdf] = {
            "answerable_correct": f"{sum(c['correct'] for c in ans)}/{len(ans)}",
            "not_found_correct": f"{sum(c['correct'] for c in una)}/{len(una)}",
            "false_not_found": [c["id"] for c in ans if c.get("not_found")],
            "failing": [c["id"] for c in mine if not c["correct"]],
        }
    ans = [c for c in cases if c["answerable"]]
    off = [c for c in cases if c["kind"] == "off_topic"]
    near = [c for c in cases if c["kind"] == "near_topic"]
    ttfts = [c["ttft_s"] for c in cases if c.get("ttft_s") is not None]
    llm_ttfts = [
        c["ttft_s"] for c in cases if c.get("ttft_s") is not None and c["hits_after_threshold"]
    ]
    on_top1 = [c["raw_top5"][0]["score"] for c in ans if c["raw_top5"]]
    gold = [c["gold_score"] for c in ans if c.get("gold_score") is not None]
    off_top1 = [c["raw_top5"][0]["score"] for c in off if c["raw_top5"]]
    near_top1 = [c["raw_top5"][0]["score"] for c in near if c["raw_top5"]]
    probe_top1 = [p["top1"] for p in probes if p["top1"] is not None]
    return {
        "min_similarity": min_similarity,
        "ingestion": [
            {
                k: i[k]
                for k in (
                    "pdf",
                    "status",
                    "page_count",
                    "chunk_count",
                    "ingest_client_s",
                    "ingest_server_s",
                )
            }
            for i in ingests
        ],
        "per_pdf": per_pdf,
        "overall": {
            "answerable_correct": f"{sum(c['correct'] for c in ans)}/{len(ans)}",
            "off_topic_not_found": f"{sum(c['correct'] for c in off)}/{len(off)}",
            "near_topic_not_found": f"{sum(c['correct'] for c in near)}/{len(near)}",
            "false_not_found": [c["id"] for c in ans if c.get("not_found")],
            "cited_outside_hits": {
                c["id"]: c["cited_outside_hits"] for c in cases if c["cited_outside_hits"]
            },
            "retrieval_hit_at_5": f"{sum(c['retrieval_hit_at_5'] for c in ans)}/{len(ans)}",
            "errors": [c["id"] for c in cases if c.get("error") or c.get("http_status") != 200],
        },
        "latency": {
            "ttft_p50_s": percentile(ttfts, 50),
            "ttft_p95_s": percentile(ttfts, 95),
            "ttft_llm_only_p50_s": percentile(llm_ttfts, 50),
            "ttft_llm_only_p95_s": percentile(llm_ttfts, 95),
            "total_p50_s": percentile([c["total_s"] for c in cases if c.get("total_s")], 50),
            "total_p95_s": percentile([c["total_s"] for c in cases if c.get("total_s")], 95),
        },
        "scores": {
            "answerable_top1": describe(on_top1),
            "answerable_gold_page_best": describe(gold),
            "off_topic_top1": describe(off_top1),
            "near_topic_top1": describe(near_top1),
            "cross_doc_probe_top1": describe(probe_top1),
        },
        "sweep_answerable_vs_in_doc_unanswerable": threshold_sweep(on_top1, off_top1 + near_top1),
        "sweep_answerable_vs_off_topic_and_probes": threshold_sweep(on_top1, off_top1 + probe_top1),
    }


async def main() -> int:
    token = os.environ.get("EVAL_TOKEN")
    if not token:
        print("EVAL_TOKEN is not set", file=sys.stderr)
        return 2
    settings = get_settings()
    cases = load_cases()
    missing = sorted({c.pdf for c in cases if not (PDF_DIR / c.pdf).exists()})
    if missing:
        print(f"missing PDFs in {PDF_DIR}: {missing}", file=sys.stderr)
        return 2

    REPORTS_DIR.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d-%H%M")
    raw_path = REPORTS_DIR / f"{stamp}.jsonl"
    summary_path = REPORTS_DIR / f"{stamp}-summary.json"

    embedder = FastEmbedEmbedder(settings.embedding_model, settings.fastembed_cache_dir)
    engine = create_async_engine(settings.database_url.get_secret_value())
    headers = {"Authorization": f"Bearer {token}"}
    rows: list[dict[str, Any]] = []
    doc_ids: dict[str, str] = {}

    async with httpx.AsyncClient(base_url=API_BASE, headers=headers, timeout=60) as client:
        me = await client.get("/api/v1/me")
        me.raise_for_status()
        uid = me.json()["id"]
        usage = (await client.get("/api/v1/me/usage")).json()
        left = usage["messages_limit"] - usage["messages_today"]
        if left < len(cases):
            # DAILY_MESSAGE_LIMIT (FRD §7) would turn the remaining cases into 429s.
            print(
                f"only {left} questions left today for this user, need {len(cases)}",
                file=sys.stderr,
            )
            return 2
        try:
            for pdf in sorted({c.pdf for c in cases}):
                ingest = await upload_and_wait(client, PDF_DIR / pdf)
                rows.append(ingest)
                print(
                    f"ingested {pdf[:40]}: {ingest['status']}, "
                    f"{ingest['page_count']} p, {ingest['ingest_client_s']} s"
                )
                doc_ids[pdf] = ingest["document_id"]
                if ingest["status"] != "ready":
                    continue
                for case in [c for c in cases if c.pdf == pdf]:
                    vec = to_pgvector(await asyncio.to_thread(embedder.embed_query, case.question))
                    async with engine.connect() as conn:
                        top5 = await raw_scores(conn, vec, doc_ids[pdf], uid)
                        gold = (
                            await gold_score(conn, vec, doc_ids[pdf], uid, case.expected_pages)
                            if case.expected_pages
                            else None
                        )
                    result = await ask(client, doc_ids[pdf], case.question)
                    row = {
                        "type": "case",
                        "id": case.id,
                        "pdf": pdf,
                        "kind": case.kind,
                        "answerable": case.answerable,
                        "expected_pages": case.expected_pages,
                        "raw_top5": top5,
                        "gold_score": gold,
                        **result,
                    }
                    row.update(score_case(row, settings.min_similarity))
                    rows.append(row)
                    print(
                        f"{case.id}: {'ok ' if row['correct'] else 'BAD'} "
                        f"top1={top5[0]['score'] if top5 else None} "
                        f"cited={row.get('citation_pages')} nf={row.get('not_found')} "
                        f"ttft={row.get('ttft_s')} total={row.get('total_s')}"
                    )
            # Extra off-topic samples: every question against every other document.
            for case in cases:
                vec = to_pgvector(await asyncio.to_thread(embedder.embed_query, case.question))
                for pdf, doc_id in doc_ids.items():
                    if pdf == case.pdf:
                        continue
                    async with engine.connect() as conn:
                        top5 = await raw_scores(conn, vec, doc_id, uid)
                    rows.append(
                        {
                            "type": "probe",
                            "id": case.id,
                            "against": pdf,
                            "top1": top5[0]["score"] if top5 else None,
                        }
                    )
        finally:
            for doc_id in doc_ids.values():
                deleted = await client.delete(f"/api/v1/documents/{doc_id}")
                print(f"deleted {doc_id}: {deleted.status_code}")
            await engine.dispose()

    with raw_path.open("w") as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    summary = summarise(rows, settings.min_similarity)
    summary_path.write_text(json.dumps(summary, indent=2))
    print(f"wrote {raw_path} and {summary_path}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
