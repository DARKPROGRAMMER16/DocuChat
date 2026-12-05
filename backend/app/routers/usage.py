"""Routes about the signed-in user (TRD §7.3)."""

from fastapi import APIRouter

from app.deps import AppSettings, CurrentUser, DbSession
from app.schemas import MeOut, UsageOut
from app.services import usage

router = APIRouter(prefix="/api/v1", tags=["me"])


@router.get("/me", response_model=MeOut)
async def me(user: CurrentUser) -> MeOut:
    return MeOut(id=user.id, email=user.email)


@router.get("/me/usage", response_model=UsageOut)
async def my_usage(user: CurrentUser, session: DbSession, settings: AppSettings) -> UsageOut:
    return await usage.get_usage(session, user.id, settings)
