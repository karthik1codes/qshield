from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User
from app.db.session import get_db
from app.models.schemas import KeyParamsResponse, RegisterRequest, RegisterResponse
from app.services.auth_service import auth_service
from app.services.pqc_service import pqc_service

router = APIRouter()


@router.post("/register", response_model=RegisterResponse)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    if not body.email and not body.phone:
        raise HTTPException(status_code=400, detail="Email or phone required")

    if body.email:
        existing = await auth_service.get_user_by_email(db, body.email)
        if existing:
            return RegisterResponse(
                user_id=existing.user_id,
                message="Email already registered. Use Login with this user ID.",
            )

    if body.phone:
        existing = await auth_service.get_user_by_phone(db, body.phone)
        if existing:
            return RegisterResponse(
                user_id=existing.user_id,
                message="Phone already registered. Use Login with this user ID.",
            )

    public_key_kem = body.public_key_kem
    public_key_sig = body.public_key_sig
    kem_algorithm = body.kem_algorithm
    sig_algorithm = body.sig_algorithm
    generated_bundle = None

    if not public_key_sig or not public_key_kem:
        generated_bundle = pqc_service.generate_device_keys()
        public_key_kem = public_key_kem or generated_bundle.public_key_kem
        public_key_sig = public_key_sig or generated_bundle.public_key_sig
        kem_algorithm = generated_bundle.kem_algorithm
        sig_algorithm = generated_bundle.sig_algorithm

    user = User(
        email=body.email,
        phone=body.phone,
        device_id=body.device_id,
        public_key_kem=public_key_kem,
        public_key_sig=public_key_sig,
        kem_algorithm=kem_algorithm,
        sig_algorithm=sig_algorithm,
    )
    db.add(user)
    await db.flush()
    info = pqc_service.algorithm_info()
    resp = RegisterResponse(user_id=user.user_id, pqc_backend=str(info.get("backend")))
    if generated_bundle:
        resp.public_key_kem = generated_bundle.public_key_kem
        resp.public_key_sig = generated_bundle.public_key_sig
        resp.secret_key_kem = generated_bundle.secret_key_kem
        resp.secret_key_sig = generated_bundle.secret_key_sig
        resp.kem_algorithm = generated_bundle.kem_algorithm
        resp.sig_algorithm = generated_bundle.sig_algorithm
    return resp


@router.get("/generate-keys", response_model=KeyParamsResponse)
async def generate_keys_info():
    """Generate Kyber768 + Dilithium3 keypairs (liboqs when native lib is loaded)."""
    info = pqc_service.algorithm_info()
    bundle = pqc_service.generate_device_keys()
    if bundle.liboqs:
        note = (
            "Kyber768 + Dilithium3 keypairs from liboqs. "
            "Store secret keys on the device only; upload public keys via POST /register."
        )
    else:
        note = (
            "Dev-stub keys (native liboqs not loaded). "
            "Build liboqs into ../liboqs/install per README, then restart backend."
        )
    return KeyParamsResponse(
        kem_algorithm=bundle.kem_algorithm,
        sig_algorithm=bundle.sig_algorithm,
        backend=info["backend"],
        liboqs_version=info.get("liboqs_version"),
        public_key_kem=bundle.public_key_kem,
        public_key_sig=bundle.public_key_sig,
        secret_key_kem=bundle.secret_key_kem,
        secret_key_sig=bundle.secret_key_sig,
        note=note,
    )
