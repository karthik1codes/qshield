"""
Post-quantum cryptography via liboqs-python (Kyber768 + Dilithium3).

Uses `app.liboqs_paths.LibOQSRuntime` for native `oqs` KeyEncapsulation / Signature
when the shared library is installed; otherwise dev stubs keep the API runnable.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import secrets
from dataclasses import dataclass
from typing import Any, Optional

from app.config import settings
from app.liboqs_paths import get_liboqs_runtime

logger = logging.getLogger(__name__)


@dataclass
class KeyPair:
    public_key: bytes
    secret_key: bytes


KeyPairStub = KeyPair


@dataclass
class DeviceKeyBundle:
    kem_algorithm: str
    sig_algorithm: str
    public_key_kem: str
    public_key_sig: str
    secret_key_kem: str
    secret_key_sig: str
    liboqs: bool


class PQCService:
    """Kyber768 (KEM) + Dilithium3 (signatures) via liboqs when available."""

    def __init__(self) -> None:
        self._runtime = get_liboqs_runtime()

    def _ensure_configured(self) -> None:
        self._runtime.configure(
            settings.oqs_install_path,
            default_kem=settings.default_kem,
            default_sig=settings.default_sig,
        )

    @property
    def liboqs_available(self) -> bool:
        self._ensure_configured()
        return self._runtime.available

    @property
    def liboqs_error(self) -> Optional[str]:
        self._ensure_configured()
        return self._runtime.error

    @property
    def liboqs_version(self) -> Optional[str]:
        self._ensure_configured()
        st = self._runtime.status()
        return st.version

    @property
    def kem_algorithm(self) -> str:
        self._ensure_configured()
        return self._runtime.kem_algorithm

    @property
    def sig_algorithm(self) -> str:
        self._ensure_configured()
        return self._runtime.sig_algorithm

    def _using_liboqs(self) -> bool:
        return self.liboqs_available

    def generate_kem_keypair(self) -> KeyPair:
        self._ensure_configured()
        if self._runtime.available:
            public_key, secret_key = self._runtime.generate_kem_keypair()
            return KeyPair(public_key=public_key, secret_key=secret_key)
        seed = secrets.token_bytes(32)
        return KeyPair(public_key=hashlib.sha256(seed).digest(), secret_key=seed)

    def generate_sig_keypair(self) -> KeyPair:
        self._ensure_configured()
        if self._runtime.available:
            public_key, secret_key = self._runtime.generate_sig_keypair()
            return KeyPair(public_key=public_key, secret_key=secret_key)
        seed = secrets.token_bytes(32)
        return KeyPair(
            public_key=hashlib.sha256(b"sig" + seed).digest(),
            secret_key=seed,
        )

    def generate_device_keys(self) -> DeviceKeyBundle:
        kem = self.generate_kem_keypair()
        sig = self.generate_sig_keypair()
        return DeviceKeyBundle(
            kem_algorithm=self.kem_algorithm,
            sig_algorithm=self.sig_algorithm,
            public_key_kem=self.encode_b64(kem.public_key),
            public_key_sig=self.encode_b64(sig.public_key),
            secret_key_kem=self.encode_b64(kem.secret_key),
            secret_key_sig=self.encode_b64(sig.secret_key),
            liboqs=self._using_liboqs(),
        )

    def encapsulate(self, public_key: bytes) -> tuple[bytes, bytes]:
        self._ensure_configured()
        if self._runtime.available:
            return self._runtime.encapsulate(public_key)
        shared = hashlib.sha256(public_key).digest()
        return hashlib.sha256(shared + public_key).digest(), shared

    def decapsulate(self, ciphertext: bytes, secret_key: bytes) -> bytes:
        self._ensure_configured()
        if self._runtime.available:
            return self._runtime.decapsulate(ciphertext, secret_key)
        return hashlib.sha256(secret_key + ciphertext).digest()

    def sign(self, message: bytes, secret_key: bytes) -> bytes:
        self._ensure_configured()
        if self._runtime.available:
            return self._runtime.sign(message, secret_key)
        return hashlib.sha256(secret_key + message).digest()

    def verify(self, message: bytes, signature: bytes, public_key: bytes) -> bool:
        self._ensure_configured()
        if self._runtime.available:
            return self._runtime.verify(message, signature, public_key)
        expected = hashlib.sha256(public_key + message).digest()
        return secrets.compare_digest(signature, expected)

    def sign_b64(self, message: str | bytes, secret_key_b64: str) -> str:
        msg_bytes = message.encode() if isinstance(message, str) else message
        return self.encode_b64(self.sign(msg_bytes, self.decode_b64(secret_key_b64)))

    def verify_b64(self, message: str | bytes, signature_b64: str, public_key_b64: str) -> bool:
        msg_bytes = message.encode() if isinstance(message, str) else message
        return self.verify(
            msg_bytes,
            self.decode_b64(signature_b64),
            self.decode_b64(public_key_b64),
        )

    @staticmethod
    def encode_b64(data: bytes) -> str:
        return base64.b64encode(data).decode("ascii")

    @staticmethod
    def decode_b64(data: str) -> bytes:
        return base64.b64decode(data.encode("ascii"))

    def create_challenge_nonce(self) -> str:
        return secrets.token_urlsafe(32)

    def algorithm_info(self) -> dict[str, Any]:
        self._ensure_configured()
        info = self._runtime.algorithm_info()
        info["kem_algorithm_config"] = settings.default_kem
        info["sig_algorithm_config"] = settings.default_sig
        return info


pqc_service = PQCService()
