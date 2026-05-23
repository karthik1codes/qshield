from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import AuthenticationLog, User
from app.services.pqc_service import pqc_service

# In-memory challenge store for MVP (use Redis in production)
_challenges: dict[str, dict] = {}
CHALLENGE_TTL = timedelta(minutes=5)


class AuthService:
    def create_challenge(self, user_id: str, device_id: str) -> dict:
        challenge_id = pqc_service.create_challenge_nonce()[:16]
        nonce = pqc_service.create_challenge_nonce()
        expires_at = datetime.now(timezone.utc) + CHALLENGE_TTL
        _challenges[challenge_id] = {
            "user_id": user_id,
            "device_id": device_id,
            "nonce": nonce,
            "expires_at": expires_at,
        }
        return {
            "challenge_id": challenge_id,
            "nonce": nonce,
            "expires_at": expires_at,
            "expires_in": int(CHALLENGE_TTL.total_seconds()),
        }

    def verify_challenge(
        self,
        challenge_id: str,
        user_id: str,
        device_id: str,
        signature_b64: str,
        public_key_b64: Optional[str],
    ) -> bool:
        stored = _challenges.get(challenge_id)
        if not stored:
            return False
        if stored["user_id"] != user_id or stored["device_id"] != device_id:
            return False
        if datetime.now(timezone.utc) > stored["expires_at"]:
            return False

        message = stored["nonce"].encode()
        if not pqc_service.liboqs_available:
            try:
                decoded = pqc_service.decode_b64(signature_b64).decode("utf-8", errors="ignore")
                if decoded == f"stub-sig:{stored['nonce']}":
                    return True
            except Exception:
                pass
        try:
            signature = pqc_service.decode_b64(signature_b64)
            public_key = pqc_service.decode_b64(public_key_b64 or "")
            return pqc_service.verify(message, signature, public_key)
        except Exception:
            return False
        finally:
            _challenges.pop(challenge_id, None)

    def issue_token(self, user_id: str, device_id: str) -> str:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
        payload = {
            "sub": user_id,
            "device_id": device_id,
            "exp": expire,
            "iss": settings.app_name,
        }
        return jwt.encode(payload, settings.secret_key, algorithm="HS256")

    async def log_auth(
        self,
        db: AsyncSession,
        user_id: str,
        success: bool,
        device_trust: float,
        ip_address: Optional[str] = None,
    ) -> None:
        log = AuthenticationLog(
            user_id=user_id,
            auth_status=success,
            device_trust=device_trust,
            ip_address=ip_address,
        )
        db.add(log)

    async def get_user(self, db: AsyncSession, user_id: str) -> Optional[User]:
        result = await db.execute(select(User).where(User.user_id == user_id))
        return result.scalar_one_or_none()

    async def get_user_by_email(self, db: AsyncSession, email: str) -> Optional[User]:
        result = await db.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

    async def get_user_by_phone(self, db: AsyncSession, phone: str) -> Optional[User]:
        result = await db.execute(select(User).where(User.phone == phone))
        return result.scalar_one_or_none()


auth_service = AuthService()
