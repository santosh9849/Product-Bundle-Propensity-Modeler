from typing import Any, Dict
from fastapi import APIRouter, Depends, status
from pymongo.database import Database

from app.api.dependencies import get_current_user
from app.database.connection import get_database
from app.schemas.auth_schema import (
    UserRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth_service import register_user, authenticate_user, serialize_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, db: Database = Depends(get_database)):
    return register_user(db, payload)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, db: Database = Depends(get_database)):
    return authenticate_user(db, payload)


@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: Dict[str, Any] = Depends(get_current_user)):
    return serialize_user(current_user)