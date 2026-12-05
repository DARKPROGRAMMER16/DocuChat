"""Routes about the signed-in user (TRD §7.3). `/me/usage` is added in task 1.7."""

from fastapi import APIRouter

from app.deps import CurrentUser
from app.schemas import MeOut

router = APIRouter(prefix="/api/v1", tags=["me"])


@router.get("/me", response_model=MeOut)
async def me(user: CurrentUser) -> MeOut:
    return MeOut(id=user.id, email=user.email)
