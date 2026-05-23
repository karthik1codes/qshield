"""
AI identity verification — MVP placeholder.

Replace with TensorFlow / ONNX models for face match, liveness, deepfake detection.
Live camera captures only: multi-frame temporal variance for liveness scoring.
"""

from __future__ import annotations

import base64
import hashlib


def _decode_frame(data: str) -> bytes:
    try:
        return base64.b64decode(data.split(",")[-1])
    except Exception:
        return data.encode()


def _temporal_byte_variance(frames: list[bytes]) -> float:
    """Sampled mean absolute difference between consecutive frames (0–1 scale)."""
    if len(frames) < 2:
        return 0.0
    scores: list[float] = []
    for i in range(1, len(frames)):
        a, b = frames[i - 1], frames[i]
        n = min(len(a), len(b))
        if n < 64:
            continue
        step = max(1, n // 2000)
        diff = sum(abs(a[j] - b[j]) for j in range(0, n, step))
        samples = len(range(0, n, step))
        scores.append((diff / samples) / 255.0)
    return sum(scores) / len(scores) if scores else 0.0


class AIIdentityService:
    def verify_face(
        self,
        user_id: str,
        image_data: str,
        stored_hash: str | None,
        *,
        capture_mode: str = "live",
        frames: list[str] | None = None,
    ) -> dict:
        """Face match + multi-frame liveness (live camera only)."""
        if capture_mode != "live":
            return {
                "verified": False,
                "liveness_score": 0.0,
                "match_score": 0.0,
                "risk_score": 1.0,
                "biometric_hash": None,
                "liveness_method": "rejected_upload",
                "rejection_reason": "File upload not permitted. Use live camera capture.",
            }

        all_frames = frames if frames and len(frames) >= 2 else None
        if not all_frames:
            return {
                "verified": False,
                "liveness_score": 0.0,
                "match_score": 0.0,
                "risk_score": 1.0,
                "biometric_hash": None,
                "liveness_method": "rejected_single_frame",
                "rejection_reason": "Provide at least 2 sequential live frames for liveness.",
            }

        decoded = [_decode_frame(f) for f in all_frames]
        digests = [hashlib.sha256(raw).hexdigest() for raw in decoded]
        unique_ratio = len(set(digests)) / len(digests)
        byte_variance = _temporal_byte_variance(decoded)

        # Identical hashes AND no byte-level motion → static image / replay
        if unique_ratio < 0.34 and byte_variance < 0.002:
            liveness_score = 0.05
            liveness_method = "static_replay_detected"
        else:
            motion_boost = min(0.4, byte_variance * 8.0)
            liveness_score = min(1.0, 0.5 + unique_ratio * 0.25 + motion_boost)
            liveness_method = "multi_frame_live"

        primary = decoded[-1]
        embedding_hash = hashlib.sha256(primary).hexdigest()
        match_score = 0.99 if stored_hash and stored_hash == embedding_hash else 0.85
        risk_score = max(0.0, 1.0 - (liveness_score * 0.5 + match_score * 0.5))

        verified = liveness_score > 0.3 and match_score > 0.8
        return {
            "verified": verified,
            "liveness_score": round(liveness_score, 4),
            "match_score": round(match_score, 4),
            "risk_score": round(risk_score, 4),
            "biometric_hash": embedding_hash,
            "liveness_method": liveness_method,
        }

    def analyze_risk(self, user_id: str, device_id: str, ip_address: str | None) -> dict:
        factors: list[str] = []
        score = 0.1

        if not device_id:
            factors.append("missing_device_id")
            score += 0.4

        if ip_address and ip_address.startswith("10."):
            factors.append("private_network")
        else:
            score += 0.05

        recommendation = "allow" if score < 0.5 else "step_up_verification"
        return {
            "risk_score": round(min(1.0, score), 4),
            "factors": factors or ["baseline_ok"],
            "recommendation": recommendation,
        }


ai_service = AIIdentityService()
