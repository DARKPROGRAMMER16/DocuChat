"""Vector search inside one document (TRD §5.3, D4: exact cosine scan, no ANN index)."""

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.citations import Hit
from app.services.embeddings import to_pgvector

_SEARCH_SQL = text(
    """
    select id, page_number, content,
           1 - (embedding <=> cast(:query_vec as extensions.vector)) as score
    from public.chunks
    where document_id = :document_id and user_id = :user_id
    order by embedding <=> cast(:query_vec as extensions.vector)
    limit :top_k
    """
)


async def retrieve(
    session: AsyncSession,
    document_id: UUID,
    user_id: UUID,
    query_vector: list[float],
    top_k: int,
    min_similarity: float,
) -> list[Hit]:
    """Top-k passages of this document, best first, dropping those below the threshold."""
    rows = await session.execute(
        _SEARCH_SQL,
        {
            "query_vec": to_pgvector(query_vector),
            "document_id": document_id,
            "user_id": user_id,
            "top_k": top_k,
        },
    )
    return [
        Hit(chunk_id=row.id, page=row.page_number, content=row.content, score=float(row.score))
        for row in rows
        if float(row.score) >= min_similarity
    ]
