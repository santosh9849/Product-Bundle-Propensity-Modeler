from typing import Any, Dict
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.auth_schema import UserResponse
from app.schemas.user_schema import ProfileUpdateRequest, PasswordChangeRequest
from app.services.user_service import update_user_profile, change_user_password

router = APIRouter(prefix="/users", tags=["Users"])


@router.put("/profile", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return update_user_profile(db, current_user, payload)


@router.put("/password")
def update_password(
    payload: PasswordChangeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return change_user_password(db, current_user, payload)