"""
Resolve native liboqs install paths and load liboqs-python (`oqs` module).

Call `configure_liboqs_env()` before importing `oqs`, then use `get_liboqs_runtime()`
for KeyEncapsulation / Signature helpers backed by real liboqs when the native
library is present under OQS_INSTALL_PATH or the project build tree.
"""

from __future__ import annotations

import logging
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, Iterator, Optional

logger = logging.getLogger(__name__)

BACKEND_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_ROOT.parent

# Windows: oqs.dll; Linux: liboqs.so; macOS: liboqs.dylib / liboqs.0.dylib
_NATIVE_LIB_NAMES = ("oqs", "liboqs")
_WIN_DLL_SUFFIX = ".dll"
_UNIX_SO_SUFFIX = ".so"
_MAC_DYLIB_SUFFIX = ".dylib"

_KEM_FALLBACKS = ("Kyber768", "ML-KEM-768")
_SIG_FALLBACKS = ("Dilithium3", "ML-DSA-65")


def liboqs_source_dir() -> Path:
    """Prefer <repo>/liboqs, else <backend>/liboqs."""
    for candidate in (REPO_ROOT / "liboqs", BACKEND_ROOT / "liboqs"):
        if candidate.is_dir() and (candidate / "CMakeLists.txt").exists():
            return candidate
    return REPO_ROOT / "liboqs"


def liboqs_install_dir(explicit_install: str | None = None) -> Path:
    """CMake install prefix (bin/ or lib/ holds the native shared library)."""
    if explicit_install:
        return Path(explicit_install).resolve()
    env = os.environ.get("OQS_INSTALL_PATH")
    if env:
        return Path(env).resolve()
    return liboqs_source_dir() / "install"


def _native_lib_filenames() -> tuple[str, ...]:
    if sys.platform == "win32":
        return tuple(f"{name}{_WIN_DLL_SUFFIX}" for name in _NATIVE_LIB_NAMES)
    if sys.platform == "darwin":
        return tuple(
            f"lib{name}{_MAC_DYLIB_SUFFIX}" for name in _NATIVE_LIB_NAMES
        ) + tuple(f"lib{name}.0{_MAC_DYLIB_SUFFIX}" for name in _NATIVE_LIB_NAMES)
    return tuple(f"lib{name}{_UNIX_SO_SUFFIX}" for name in _NATIVE_LIB_NAMES)


def iter_native_search_dirs(install: Path, source: Path | None = None) -> Iterator[Path]:
    """Directories that may contain the liboqs shared library."""
    src = source or liboqs_source_dir()
    candidates = (
        install / "bin",
        install / "lib",
        src / "build" / "bin" / "Release",
        src / "build" / "bin",
        src / "build" / "Release",
        src / "build" / "lib",
    )
    seen: set[Path] = set()
    for path in candidates:
        resolved = path.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        if path.is_dir():
            yield path


def find_native_library(
    explicit_install: str | None = None,
) -> Optional[Path]:
    """Return path to oqs.dll / liboqs.so if found under install or build dirs."""
    install = liboqs_install_dir(explicit_install)
    names = _native_lib_filenames()
    for directory in iter_native_search_dirs(install):
        for name in names:
            candidate = directory / name
            if candidate.is_file():
                return candidate
    return None


def _prepend_path(directory: Path) -> None:
    """Ensure directory is on PATH (Windows) or LD_LIBRARY_PATH (Unix)."""
    path_str = str(directory.resolve())
    if sys.platform == "win32":
        current = os.environ.get("PATH", "")
        if path_str not in current.split(os.pathsep):
            os.environ["PATH"] = path_str + os.pathsep + current
    else:
        key = "LD_LIBRARY_PATH"
        current = os.environ.get(key, "")
        if path_str not in current.split(":"):
            os.environ[key] = f"{path_str}:{current}" if current else path_str


def configure_liboqs_env(explicit_install: str | None = None) -> Path:
    """
    Set OQS_INSTALL_PATH and native library search paths for liboqs-python.
    Must run before `import oqs`.
    """
    install = liboqs_install_dir(explicit_install)
    os.environ["OQS_INSTALL_PATH"] = str(install)

    native = find_native_library(str(install))
    if native is not None:
        dll_dir = native.parent
        _prepend_path(dll_dir)
        if sys.platform == "win32" and hasattr(os, "add_dll_directory"):
            os.add_dll_directory(str(dll_dir))
        logger.debug("liboqs native library: %s", native)
    else:
        for dll_dir in iter_native_search_dirs(install):
            _prepend_path(dll_dir)
            if sys.platform == "win32" and hasattr(os, "add_dll_directory"):
                os.add_dll_directory(str(dll_dir.resolve()))

    return install


def _pick_enabled(
    requested: str,
    enabled: tuple[str, ...],
    fallbacks: tuple[str, ...],
) -> str:
    if requested in enabled:
        return requested
    for name in fallbacks:
        if name in enabled:
            return name
    raise RuntimeError(f"{requested!r} not enabled in liboqs (have {len(enabled)} mechanisms)")


@dataclass
class LibOQSStatus:
    available: bool
    install_path: Path
    native_library: Optional[Path]
    version: Optional[str]
    kem_algorithm: Optional[str]
    sig_algorithm: Optional[str]
    error: Optional[str]
    enabled_kem_count: int = 0
    enabled_sig_count: int = 0


class LibOQSRuntime:
    """Lazy loader and thin wrapper around liboqs-python `oqs` API."""

    def __init__(self) -> None:
        self._module: Optional[ModuleType] = None
        self._checked = False
        self._error: Optional[str] = None
        self._install: Optional[Path] = None
        self._native: Optional[Path] = None
        self._kem: Optional[str] = None
        self._sig: Optional[str] = None
        self._default_kem = "Kyber768"
        self._default_sig = "Dilithium3"

    def configure(
        self,
        install_path: str | None = None,
        default_kem: str = "Kyber768",
        default_sig: str = "Dilithium3",
    ) -> Path:
        self._default_kem = default_kem
        self._default_sig = default_sig
        self._install = configure_liboqs_env(install_path)
        self._native = find_native_library(
            str(self._install) if self._install else None
        )
        return self._install

    def load(self, install_path: str | None = None) -> ModuleType | None:
        if self._checked:
            return self._module

        self._checked = True
        install = self.configure(install_path)
        logger.info("liboqs source: %s", liboqs_source_dir())
        logger.info("OQS_INSTALL_PATH=%s", install)
        if self._native:
            logger.info("liboqs native: %s", self._native)
        else:
            self._error = (
                f"No native liboqs shared library under {install}. "
                "Build with cmake into liboqs/install (see README)."
            )
            logger.warning("%s", self._error)
            return None

        try:
            import oqs  # type: ignore

            enabled_kem = oqs.get_enabled_kem_mechanisms()
            enabled_sig = oqs.get_enabled_sig_mechanisms()
            self._kem = _pick_enabled(self._default_kem, enabled_kem, _KEM_FALLBACKS)
            self._sig = _pick_enabled(self._default_sig, enabled_sig, _SIG_FALLBACKS)
            self._module = oqs
            logger.info(
                "liboqs %s — KEM=%s, SIG=%s",
                oqs.oqs_version(),
                self._kem,
                self._sig,
            )
        except BaseException as exc:  # noqa: BLE001 — liboqs-python may raise SystemExit
            self._error = str(exc)
            logger.warning(
                "liboqs not loaded (%s). Build native lib per README; dev stubs apply.",
                exc,
            )
        return self._module

    @property
    def available(self) -> bool:
        return self.load() is not None

    @property
    def error(self) -> Optional[str]:
        self.load()
        return self._error

    @property
    def install_path(self) -> Path:
        if self._install is None:
            self.configure()
        assert self._install is not None
        return self._install

    @property
    def kem_algorithm(self) -> str:
        self.load()
        return self._kem or self._default_kem

    @property
    def sig_algorithm(self) -> str:
        self.load()
        return self._sig or self._default_sig

    def status(self) -> LibOQSStatus:
        oqs = self.load()
        return LibOQSStatus(
            available=oqs is not None,
            install_path=self.install_path,
            native_library=self._native,
            version=oqs.oqs_version() if oqs else None,
            kem_algorithm=self._kem,
            sig_algorithm=self._sig,
            error=self._error,
            enabled_kem_count=len(oqs.get_enabled_kem_mechanisms()) if oqs else 0,
            enabled_sig_count=len(oqs.get_enabled_sig_mechanisms()) if oqs else 0,
        )

    def generate_kem_keypair(self) -> tuple[bytes, bytes]:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.KeyEncapsulation(self.kem_algorithm) as kem:
            public_key = kem.generate_keypair()
            secret_key = kem.export_secret_key()
        return public_key, secret_key

    def generate_sig_keypair(self) -> tuple[bytes, bytes]:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.Signature(self.sig_algorithm) as sig:
            public_key = sig.generate_keypair()
            secret_key = sig.export_secret_key()
        return public_key, secret_key

    def encapsulate(self, public_key: bytes) -> tuple[bytes, bytes]:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.KeyEncapsulation(self.kem_algorithm) as kem:
            return kem.encap_secret(public_key)

    def decapsulate(self, ciphertext: bytes, secret_key: bytes) -> bytes:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.KeyEncapsulation(self.kem_algorithm, secret_key=secret_key) as kem:
            return kem.decap_secret(ciphertext)

    def sign(self, message: bytes, secret_key: bytes) -> bytes:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.Signature(self.sig_algorithm, secret_key=secret_key) as sig:
            return sig.sign(message)

    def verify(self, message: bytes, signature: bytes, public_key: bytes) -> bool:
        oqs = self.load()
        if not oqs:
            raise RuntimeError(self._error or "liboqs not available")
        with oqs.Signature(self.sig_algorithm) as sig:
            return sig.verify(message, signature, public_key)

    def algorithm_info(self) -> dict[str, Any]:
        st = self.status()
        return {
            "liboqs_available": st.available,
            "liboqs_version": st.version,
            "liboqs_error": st.error,
            "native_library": str(st.native_library) if st.native_library else None,
            "install_path": str(st.install_path),
            "backend": "liboqs" if st.available else "dev-stub",
            "kem_algorithm": st.kem_algorithm or self._default_kem,
            "sig_algorithm": st.sig_algorithm or self._default_sig,
            "enabled_kem_count": st.enabled_kem_count,
            "enabled_sig_count": st.enabled_sig_count,
        }


_runtime: Optional[LibOQSRuntime] = None


def get_liboqs_runtime() -> LibOQSRuntime:
    global _runtime
    if _runtime is None:
        _runtime = LibOQSRuntime()
    return _runtime
