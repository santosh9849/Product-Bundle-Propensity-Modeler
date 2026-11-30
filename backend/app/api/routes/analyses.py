from typing import Any, Dict
from fastapi import APIRouter, BackgroundTasks, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.analysis_schema import RunAnalysisRequest
from app.services.analysis_service import (
    queue_dataset_analysis,
    list_user_analyses,
    get_analysis_by_id,
)

router = APIRouter(tags=["Analyses"])


@router.post("/datasets/{dataset_id}/analyze")
def run_dataset_analysis(
    dataset_id: str,
    payload: RunAnalysisRequest,
    background_tasks: BackgroundTasks,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return queue_dataset_analysis(
        db=db,
        current_user=current_user,
        dataset_id=dataset_id,
        background_tasks=background_tasks,
        min_support=payload.min_support,
        min_confidence=payload.min_confidence,
    )


@router.get("/analyses")
def get_analyses(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return {"analyses": list_user_analyses(db, str(current_user["_id"]))}


@router.get("/analyses/{analysis_id}")
def get_analysis_status(
    analysis_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return get_analysis_by_id(db, analysis_id, str(current_user["_id"]))