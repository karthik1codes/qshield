from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.schemas import RiskAnalysisRequest, RiskAnalysisResponse
from app.security import assert_token_subject, get_current_token
from app.services.ai_service import ai_service
from app.services.auth_service import auth_service

router = APIRouter()


@router.post("/risk-analysis", response_model=RiskAnalysisResponse)
async def risk_analysis(
    body: RiskAnalysisRequest,
    token: Annotated[dict[str, Any], Depends(get_current_token)],
    db: AsyncSession = Depends(get_db),
):
    assert_token_subject(token, body.user_id)
    user = await auth_service.get_user(db, body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    result = ai_service.analyze_risk(body.user_id, body.device_id, body.ip_address)
    user.risk_score = result["risk_score"]

    return RiskAnalysisResponse(
        risk_score=result["risk_score"],
        factors=result["factors"],
        recommendation=result["recommendation"],
    )
