from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query

from app.models.schemas import QuantumResearchResponse
from app.security import get_current_token
from quantum.qiskit_research import (
    analyze_rsa_threat,
    get_pqc_recommendation,
    simulate_circuit_state,
)

router = APIRouter()


@router.get("/quantum/threat-analysis", response_model=QuantumResearchResponse)
async def threat_analysis(
    _: Annotated[dict[str, Any], Depends(get_current_token)],
    key_bits: int = Query(2048, ge=512, le=4096),
):
    report = analyze_rsa_threat(key_bits)
    return QuantumResearchResponse(
        algorithm=report.algorithm,
        qubits=report.qubits,
        depth=report.depth,
        threat_level=report.threat_level,
        description=report.description,
    )


@router.get("/quantum/simulate")
async def simulate(
    _: Annotated[dict[str, Any], Depends(get_current_token)],
    n_qubits: int = Query(3, ge=2, le=6),
):
    return simulate_circuit_state(n_qubits)


@router.get("/quantum/pqc-migration")
async def pqc_migration(_: Annotated[dict[str, Any], Depends(get_current_token)]):
    return {"recommendations": get_pqc_recommendation()}
