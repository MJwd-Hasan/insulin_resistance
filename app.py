from __future__ import annotations

import logging
import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from models.soft_voting import SoftVotingEnsemble

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "insulin_resistance_soft_voting_ensemble.joblib"
STATIC_DIR = BASE_DIR / "static"
IMAGES_DIR = BASE_DIR / "IMAGES"

FEATURES = [
    "age_years",
    "sex_code",
    "education_level_code",
    "bmi_kg_m2",
    "alcohol_use_frequency_code",
    "weekday_sleep_hours",
]
HOMA_IR_CUTOFF = 2.6
CLASSIFICATION_THRESHOLD = 0.5

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("insulin-test")

app = FastAPI(
    title="Insulin Test",
    description=(
        "Educational research interface for an NHANES-trained insulin-resistance "
        "classification model. It is not a medical diagnostic service."
    ),
    version="1.0.0",
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/IMAGES", StaticFiles(directory=IMAGES_DIR), name="images")


class PredictionRequest(BaseModel):
    age_years: int = Field(ge=21, le=120)
    sex_code: Literal[1, 2]
    education_level_code: Literal[1, 2, 3, 4, 5]
    bmi_kg_m2: float = Field(ge=11.9, le=92.3)
    alcohol_use_frequency_code: int = Field(ge=0, le=10)
    weekday_sleep_hours: float
    not_currently_taking_insulin: bool

    @field_validator("weekday_sleep_hours")
    @classmethod
    def validate_sleep_code(cls, value: float) -> float:
        valid = value in (2.0, 14.0) or 3.0 <= value <= 13.5
        if not valid:
            raise ValueError(
                "Use 2 for less than 3 hours, 3–13.5 for a reported value, "
                "or 14 for 14 hours or more."
            )
        return value

    @field_validator("bmi_kg_m2")
    @classmethod
    def validate_bmi_precision(cls, value: float) -> float:
        if not 0 < value < float("inf"):
            raise ValueError("BMI must be a finite positive number.")
        return round(value, 1)


@lru_cache(maxsize=1)
def load_model_bundle() -> dict:
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            "The fitted ensemble artifact is missing from models/."
        )

    loaded = joblib.load(MODEL_PATH)
    if not isinstance(loaded, dict) or "ensemble" not in loaded:
        raise TypeError("The joblib file does not contain the expected model bundle.")

    expected_features = loaded.get("features", FEATURES)
    if list(expected_features) != FEATURES:
        raise ValueError(
            "The model's predictor order does not match the web form configuration."
        )

    ensemble = loaded["ensemble"]
    if not isinstance(ensemble, SoftVotingEnsemble):
        if not callable(getattr(ensemble, "predict_proba", None)):
            raise TypeError("The saved ensemble does not expose predict_proba().")

    return loaded


@app.get("/", include_in_schema=False)
def homepage() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "model_artifact_present": MODEL_PATH.is_file(),
        "model_name": "NHANES pooled equal-weight soft-voting ensemble",
        "predictors": FEATURES,
    }


@app.post("/api/predict")
def predict(request: PredictionRequest) -> dict:
    if not request.not_currently_taking_insulin:
        raise HTTPException(
            status_code=422,
            detail=(
                "This research model excluded people currently taking insulin. "
                "It cannot provide an estimate for that group."
            ),
        )

    try:
        bundle = load_model_bundle()
        ensemble = bundle["ensemble"]

        row = pd.DataFrame(
            [
                {
                    "age_years": min(request.age_years, 80),
                    "sex_code": request.sex_code,
                    "education_level_code": request.education_level_code,
                    "bmi_kg_m2": request.bmi_kg_m2,
                    "alcohol_use_frequency_code": request.alcohol_use_frequency_code,
                    "weekday_sleep_hours": request.weekday_sleep_hours,
                }
            ],
            columns=FEATURES,
        )

        probability = float(ensemble.predict_proba(row)[0, 1])
        prediction = int(probability >= CLASSIFICATION_THRESHOLD)

        return {
            "prediction": prediction,
            "positive_class_probability": probability,
            "probability_percent": round(probability * 100, 1),
            "classification_threshold": CLASSIFICATION_THRESHOLD,
            "homa_ir_research_cutoff": HOMA_IR_CUTOFF,
            "age_value_used": min(request.age_years, 80),
            "age_top_coded": request.age_years > 80,
            "model_name": "Equal-weight soft-voting ensemble",
            "predictors": FEATURES,
            "disclaimer": (
                "Research classification only. This output is not a diagnosis, "
                "a measured HOMA-IR value, or a clinically calibrated personal risk."
            ),
        }
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Prediction failed")
        raise HTTPException(
            status_code=503,
            detail=(
                "The research model could not complete this estimate. "
                "Please review the deployment logs and model dependencies."
            ),
        ) from exc
