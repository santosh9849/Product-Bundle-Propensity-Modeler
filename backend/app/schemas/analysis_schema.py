from typing import Optional
from pydantic import BaseModel, Field


class RunAnalysisRequest(BaseModel):
    min_support: float = Field(default=0.01, ge=0.0001, le=0.9)
    min_confidence: float = Field(default=0.2, ge=0.01, le=1.0)