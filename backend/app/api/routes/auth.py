from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.session import get_db
from app.models.schemas import (
    AuthChallengeRequest,
    AuthChallengeResponse,
    AuthSignRequest,
    AuthSignResponse,
    AuthVerifyRequest,
    AuthVerifyResponse,
    SessionResponse,
    TokenRequest,
    TokenResponse,
)
from app.security import get_current_token
from app.services.auth_service import auth_service
from app.services.pqc_service import pqc_service

router = APIRouter()


@router.post("/authenticate/sign", response_model=AuthSignResponse)
async def auth_sign(body: AuthSignRequest):
    """Sign a message with Dilithium using liboqs (device secret from enrollment)."""
    try:
        signature = pqc_service.sign_b64(body.message, body.secret_key_sig)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    info = pqc_service.algorithm_info()
    return AuthSignResponse(
        signature=signature,
        sig_algorithm=pqc_service.sig_algorithm,
        backend=str(info.get("backend", "unknown")),
    )


@router.post("/authenticate/challenge", response_model=AuthChallengeResponse)
async def auth_challenge(body: AuthChallengeRequest, db: AsyncSession = Depends(get_db)):
    user = await auth_service.get_user(db, body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.device_id and user.device_id != body.device_id:
        raise HTTPException(status_code=403, detail="Device not trusted")

    data = auth_service.create_challenge(body.user_id, body.device_id)
    return AuthChallengeResponse(**data)


@router.post("/authenticate", response_model=AuthVerifyResponse)
async def authenticate(
    body: AuthVerifyRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    user = await auth_service.get_user(db, body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    public_key = body.public_key_sig or user.public_key_sig
    if not public_key:
        raise HTTPException(status_code=400, detail="No signature public key on file")

    ok = auth_service.verify_challenge(
        body.challenge_id,
        body.user_id,
        body.device_id,
        body.signature,
        public_key,
    )
    device_trust = 0.9 if ok else 0.0
    await auth_service.log_auth(
        db,
        body.user_id,
        ok,
        device_trust,
        request.client.host if request.client else None,
    )

    token = auth_service.issue_token(body.user_id, body.device_id) if ok else None
    return AuthVerifyResponse(authenticated=ok, access_token=token)


@router.get("/me", response_model=SessionResponse)
async def current_session(
    token: Annotated[dict[str, Any], Depends(get_current_token)],
):
    exp = token.get("exp")
    if not isinstance(exp, (int, float)):
        raise HTTPException(status_code=401, detail="Invalid or expired access token")
    return SessionResponse(
        user_id=str(token["sub"]),
        device_id=str(token.get("device_id", "")),
        issuer=str(token.get("iss", settings.app_name)),
        expires_at=datetime.fromtimestamp(exp, tz=timezone.utc),
    )


@router.post("/issue-token", response_model=TokenResponse)
async def issue_token(body: TokenRequest, db: AsyncSession = Depends(get_db)):
    user = await auth_service.get_user(db, body.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    token = auth_service.issue_token(body.user_id, body.device_id)
    return TokenResponse(
        access_token=token,
        expires_in=settings.access_token_expire_minutes * 60,
    )
