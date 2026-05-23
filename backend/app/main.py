from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.config import settings
from app.db.session import init_db
from app.services.pqc_service import pqc_service

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    info = pqc_service.algorithm_info()
    logger.info(
        "PQC backend=%s kem=%s sig=%s liboqs=%s",
        info.get("backend"),
        info.get("kem_algorithm"),
        info.get("sig_algorithm"),
        info.get("liboqs_version") or info.get("liboqs_error"),
    )
    yield


app = FastAPI(
    title=settings.app_name,
    description="Post-quantum secure authentication & identity verification",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/health")
async def health():
    return {"status": "ok", "service": settings.app_name}
