from fastapi import APIRouter

from app.api.routes import auth, quantum, register, risk, verify

api_router = APIRouter()
api_router.include_router(register.router, tags=["Registration"])
api_router.include_router(verify.router, tags=["Identity Verification"])
api_router.include_router(auth.router, tags=["Authentication"])
api_router.include_router(risk.router, tags=["Risk"])
api_router.include_router(quantum.router, tags=["Quantum Research"])
