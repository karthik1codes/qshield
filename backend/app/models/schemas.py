from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    device_id: str
    public_key_kem: Optional[str] = None
    public_key_sig: Optional[str] = None
    kem_algorithm: str = "Kyber768"
    sig_algorithm: str = "Dilithium3"


class RegisterResponse(BaseModel):
    user_id: str
    message: str = "Registration initiated. Complete face verification."
    # Present only when the server generated PQC keypairs (store secret keys on device).
    public_key_kem: Optional[str] = None
    public_key_sig: Optional[str] = None
    secret_key_kem: Optional[str] = None
    secret_key_sig: Optional[str] = None
    kem_algorithm: Optional[str] = None
    sig_algorithm: Optional[str] = None
    pqc_backend: Optional[str] = None


class FaceVerifyRequest(BaseModel):
    user_id: str
    image_data: str = Field(..., description="Base64-encoded primary face frame")
    capture_mode: str = Field(
        default="live",
        description="Must be 'live' — file uploads are not accepted for biometrics",
    )
    frames: list[str] | None = Field(
        default=None,
        description="Sequential live frames for multi-frame liveness evaluation",
    )


class FaceVerifyResponse(BaseModel):
    verified: bool
    liveness_score: float
    match_score: float
    risk_score: float
    liveness_method: str | None = None


class KeyParamsResponse(BaseModel):
    kem_algorithm: str
    sig_algorithm: str
    note: str = "Generate key pairs on device; upload public keys via /register or /devices"
    backend: str = "dev-stub"
    liboqs_version: Optional[str] = None
    public_key_kem: Optional[str] = None
    public_key_sig: Optional[str] = None
    secret_key_kem: Optional[str] = None
    secret_key_sig: Optional[str] = None


class AuthChallengeRequest(BaseModel):
    user_id: str
    device_id: str


class AuthChallengeResponse(BaseModel):
    challenge_id: str
    nonce: str
    expires_at: datetime
    expires_in: int = Field(..., description="Seconds until the challenge nonce expires")


class AuthSignRequest(BaseModel):
    """Sign a challenge nonce with a device-held ML-DSA secret (liboqs on server)."""

    message: str = Field(..., description="Challenge nonce or message to sign")
    secret_key_sig: str = Field(..., description="Base64 ML-DSA secret key from /generate-keys")


class AuthSignResponse(BaseModel):
    signature: str
    sig_algorithm: str
    backend: str


class AuthVerifyRequest(BaseModel):
    challenge_id: str
    user_id: str
    device_id: str
    signature: str
    public_key_sig: Optional[str] = None


class AuthVerifyResponse(BaseModel):
    authenticated: bool
    access_token: Optional[str] = None
    token_type: str = "bearer"


class TokenRequest(BaseModel):
    user_id: str
    device_id: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class SessionResponse(BaseModel):
    user_id: str
    device_id: str
    issuer: str
    expires_at: datetime


class RiskAnalysisRequest(BaseModel):
    user_id: str
    device_id: str
    ip_address: Optional[str] = None


class RiskAnalysisResponse(BaseModel):
    risk_score: float
    factors: list[str]
    recommendation: str


class QuantumResearchResponse(BaseModel):
    algorithm: str
    qubits: int
    depth: int
    threat_level: str
    description: str
