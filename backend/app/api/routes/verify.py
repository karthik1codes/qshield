from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.schemas import FaceVerifyRequest, FaceVerifyResponse
from app.security import assert_token_subject, get_optional_token
from app.services.ai_service import ai_service
from app.services.auth_service import auth_service

router = APIRouter()


@router.post("/verify-face", response_model=FaceVerifyResponse)
async def verify_face(
    body: FaceVerifyRequest,
    token: Annotated[dict[str, Any] | None, Depends(get_optional_token)],
    db: AsyncSession = Depends(get_db),
):
    if token is not None:
        assert_token_subject(token, body.user_id)
    user = await auth_service.get_user(db, body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    result = ai_service.verify_face(
        body.user_id,
        body.image_data,
        user.biometric_hash,
        capture_mode=body.capture_mode,
        frames=body.frames,
    )
    if result["verified"] and result.get("biometric_hash"):
        user.biometric_hash = result["biometric_hash"]
        user.risk_score = result["risk_score"]

    return FaceVerifyResponse(
        verified=result["verified"],
        liveness_score=result["liveness_score"],
        match_score=result["match_score"],
        risk_score=result["risk_score"],
        liveness_method=result.get("liveness_method"),
    )
