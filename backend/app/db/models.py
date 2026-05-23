import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    user_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)
    public_key_kem: Mapped[str | None] = mapped_column(Text, nullable=True)
    public_key_sig: Mapped[str | None] = mapped_column(Text, nullable=True)
    kem_algorithm: Mapped[str | None] = mapped_column(String(64), nullable=True)
    sig_algorithm: Mapped[str | None] = mapped_column(String(64), nullable=True)
    biometric_hash: Mapped[str | None] = mapped_column(Text, nullable=True)
    device_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    risk_score: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AuthenticationLog(Base):
    __tablename__ = "authentication_logs"

    log_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    auth_status: Mapped[bool] = mapped_column(Boolean, default=False)
    device_trust: Mapped[float] = mapped_column(Float, default=0.0)
    ip_address: Mapped[str | None] = mapped_column(String(45), nullable=True)
