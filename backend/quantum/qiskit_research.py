"""
Quantum threat simulation using Qiskit.

Demonstrates Shor's algorithm concept on small circuits and estimates
classical vs quantum attack surface for educational / research endpoints.
"""

from __future__ import annotations

from dataclasses import dataclass

from qiskit import QuantumCircuit
from qiskit.quantum_info import Statevector


@dataclass
class QuantumThreatReport:
    algorithm: str
    qubits: int
    depth: int
    threat_level: str
    description: str


def build_shor_demo_circuit(n_qubits: int = 4) -> QuantumCircuit:
    """Small QFT-style circuit illustrating period-finding structure."""
    qc = QuantumCircuit(n_qubits, n_qubits)
    qc.h(range(n_qubits))
    for i in range(n_qubits - 1):
        qc.cp(3.14159 / (2 ** (i + 1)), i, i + 1)
    qc.measure(range(n_qubits), range(n_qubits))
    return qc


def analyze_rsa_threat(key_bits: int = 2048) -> QuantumThreatReport:
    """
    Estimate qubits required to break RSA (simplified theoretical model).
    Real Shor's requires millions of logical qubits for RSA-2048.
    """
    logical_qubits = key_bits * 2
    if key_bits >= 2048:
        threat = "critical_future"
        desc = (
            f"RSA-{key_bits} is vulnerable to Shor's algorithm on sufficiently "
            "large fault-tolerant quantum computers. Migrate to ML-KEM / ML-DSA."
        )
    elif key_bits >= 1024:
        threat = "high_future"
        desc = f"RSA-{key_bits} should be phased out; use hybrid PQC today."
    else:
        threat = "elevated"
        desc = f"RSA-{key_bits} is deprecated for new deployments."

    qc = build_shor_demo_circuit(4)
    return QuantumThreatReport(
        algorithm=f"RSA-{key_bits}",
        qubits=logical_qubits,
        depth=qc.depth(),
        threat_level=threat,
        description=desc,
    )


def simulate_circuit_state(n_qubits: int = 3) -> dict:
    """Run a minimal statevector simulation (no Aer required for small n)."""
    qc = QuantumCircuit(n_qubits)
    qc.h(0)
    if n_qubits > 1:
        qc.cx(0, 1)
    state = Statevector.from_instruction(qc)
    return {
        "num_qubits": n_qubits,
        "statevector_dim": 2**n_qubits,
        "probabilities": {
            format(i, f"0{n_qubits}b"): float(abs(state[i]) ** 2)
            for i in range(min(8, 2**n_qubits))
        },
    }


def get_pqc_recommendation() -> list[dict]:
    return [
        {
            "classical": "RSA / ECDH",
            "pqc_replacement": "ML-KEM (Kyber)",
            "use_case": "Key exchange",
        },
        {
            "classical": "RSA / ECDSA signatures",
            "pqc_replacement": "ML-DSA (Dilithium)",
            "use_case": "Authentication",
        },
        {
            "classical": "ECDSA (constrained)",
            "pqc_replacement": "FN-DSA (Falcon)",
            "use_case": "IoT / drones",
        },
        {
            "classical": "Long-term signatures",
            "pqc_replacement": "SLH-DSA (SPHINCS+)",
            "use_case": "Conservative security",
        },
    ]
