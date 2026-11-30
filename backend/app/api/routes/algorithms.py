from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.services.benchmark_service import benchmark_algorithms_for_user

router = APIRouter(prefix="/algorithms", tags=["Algorithm Benchmark"])


def _ensure_owner_access(current_user: Dict[str, Any]) -> None:
    if str(current_user.get("role") or "").strip().lower() == "customer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner/workspace access is required for algorithm benchmarking.",
        )


@router.get("/benchmark")
def run_benchmark(
    dataset_id: Optional[str] = None,
    min_support: float = Query(default=0.01, gt=0.0, le=1.0),
    min_confidence: float = Query(default=0.2, ge=0.0, le=1.0),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_access(current_user)
    return benchmark_algorithms_for_user(
        db,
        str(current_user["_id"]),
        dataset_id=dataset_id,
        min_support=min_support,
        min_confidence=min_confidence,
    )


@router.get("/results")
def benchmark_results(
    dataset_id: Optional[str] = None,
    min_support: float = Query(default=0.01, gt=0.0, le=1.0),
    min_confidence: float = Query(default=0.2, ge=0.0, le=1.0),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_access(current_user)
    data = benchmark_algorithms_for_user(
        db,
        str(current_user["_id"]),
        dataset_id=dataset_id,
        min_support=min_support,
        min_confidence=min_confidence,
    )
    return {
        "dataset_id": data.get("dataset_id"),
        "dataset_name": data.get("dataset_name"),
        "weights": data.get("weights"),
        "algorithms": data.get("algorithms", []),
    }


@router.get("/best")
def best_algorithm(
    dataset_id: Optional[str] = None,
    min_support: float = Query(default=0.01, gt=0.0, le=1.0),
    min_confidence: float = Query(default=0.2, ge=0.0, le=1.0),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_access(current_user)
    data = benchmark_algorithms_for_user(
        db,
        str(current_user["_id"]),
        dataset_id=dataset_id,
        min_support=min_support,
        min_confidence=min_confidence,
    )
    return {
        "dataset_id": data.get("dataset_id"),
        "best_algorithm": data.get("best_algorithm"),
        "weights": data.get("weights"),
    }


@router.get("/explanations")
def algorithm_explanations(
    dataset_id: Optional[str] = None,
    min_support: float = Query(default=0.01, gt=0.0, le=1.0),
    min_confidence: float = Query(default=0.2, ge=0.0, le=1.0),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    _ensure_owner_access(current_user)
    data = benchmark_algorithms_for_user(
        db,
        str(current_user["_id"]),
        dataset_id=dataset_id,
        min_support=min_support,
        min_confidence=min_confidence,
    )
    return {
        "dataset_id": data.get("dataset_id"),
        "explanations": data.get("explanations", []),
    }
