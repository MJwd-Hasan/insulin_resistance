from __future__ import annotations

import ctypes
import logging
import os
import sys
from functools import lru_cache
from pathlib import Path
from typing import Literal

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

BASE_DIR = Path(__file__).resolve().parent
VENDORED_OPENMP_LIBRARY = BASE_DIR / "vendor" / "libgomp.so.1"


def _preload_openmp_runtime() -> str:
    if not sys.platform.startswith("linux"):
        return "not-required"

    library = (
        str(VENDORED_OPENMP_LIBRARY)
        if VENDORED_OPENMP_LIBRARY.is_file()
        else "libgomp.so.1"
    )
    try:
        ctypes.CDLL(library, mode=getattr(ctypes, "RTLD_GLOBAL", 0))
    except OSError as exc:
        raise RuntimeError(
            "The GNU OpenMP runtime could not be loaded. The Vercel build must run "
            "scripts/prepare_openmp_runtime.py and include vendor/libgomp.so.1."
        ) from exc

    return "bundled" if VENDORED_OPENMP_LIBRARY.is_file() else "system"


OPENMP_RUNTIME_SOURCE = _preload_openmp_runtime()

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from models.soft_voting import SoftVotingEnsemble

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
NHANES_ALCOHOL_NEVER_CODE = 0
ALCOHOL_NEVER_ENCODER_SENTINEL = 5.397605346934028e-79

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("insulin-test")

app = FastAPI(
    title="Insulin Test",
    description=(
        "NHANES-based research interface for an insulin-resistance classifier. "
        "It is not a medical diagnostic service."
    ),
    version="1.1.0",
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
        if not np.isfinite(value) or value <= 0:
            raise ValueError("BMI must be a finite positive number.")
        return round(value, 1)


def _smoke_test_ensemble(ensemble) -> float:
    sample = pd.DataFrame(
        [
            {
                "age_years": 40,
                "sex_code": 1,
                "education_level_code": 4,
                "bmi_kg_m2": 25.4,
                "alcohol_use_frequency_code": 6,
                "weekday_sleep_hours": 7.0,
            }
        ],
        columns=FEATURES,
    )
    probabilities = np.asarray(ensemble.predict_proba(sample), dtype=float)
    if probabilities.shape != (1, 2):
        raise RuntimeError(
            f"Unexpected ensemble probability shape: {probabilities.shape}"
        )
    if not np.isfinite(probabilities).all():
        raise RuntimeError("The ensemble returned a non-finite probability.")
    if not np.isclose(probabilities.sum(axis=1)[0], 1.0, atol=1e-6):
        raise RuntimeError("The ensemble class probabilities do not sum to one.")
    return float(probabilities[0, 1])


def _read_trained_categories(bundle: dict) -> dict[str, list[str]]:
    base_models = bundle["base_models"]
    first_pipeline = next(iter(base_models.values()))
    preprocessor = first_pipeline.named_steps["preprocessor"]
    categorical_pipeline = preprocessor.named_transformers_["categorical"]
    encoder = categorical_pipeline.named_steps["onehot"]
    categorical_features = bundle.get(
        "categorical_features",
        ["sex_code", "education_level_code", "alcohol_use_frequency_code"],
    )
    if len(categorical_features) != len(encoder.categories_):
        raise RuntimeError("The fitted categorical encoders do not match the declared fields.")
    return {
        feature: [str(value) for value in categories]
        for feature, categories in zip(categorical_features, encoder.categories_)
    }


def _display_trained_categories(categories: dict[str, list[str]]) -> dict[str, list[str]]:
    display_categories = {
        feature: list(values) for feature, values in categories.items()
    }
    alcohol_categories = display_categories.get("alcohol_use_frequency_code", [])
    sentinel = str(float(ALCOHOL_NEVER_ENCODER_SENTINEL))
    if sentinel in alcohol_categories:
        alcohol_categories[alcohol_categories.index(sentinel)] = "0"
    display_categories["alcohol_use_frequency_code"] = alcohol_categories
    return display_categories


def _alcohol_code_for_model(requested_code: int, trained_categories: list[str]):
    category_values = set(trained_categories)
    requested_label = str(requested_code)

    if requested_code == NHANES_ALCOHOL_NEVER_CODE:
        if "0" in category_values:
            return 0
        sentinel = str(float(ALCOHOL_NEVER_ENCODER_SENTINEL))
        if sentinel in category_values:
            return ALCOHOL_NEVER_ENCODER_SENTINEL
        raise HTTPException(
            status_code=422,
            detail=(
                "The fitted model does not contain the NHANES 'Never in the last year' "
                "category, so this selection cannot be estimated."
            ),
        )

    if requested_label not in category_values:
        raise HTTPException(
            status_code=422,
            detail=(
                f"The selected alcohol-frequency category ({requested_code}) was not "
                "represented in the fitted model's training data."
            ),
        )
    return requested_code


@lru_cache(maxsize=1)
def load_model_bundle() -> dict:
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"Fitted ensemble artifact not found at {MODEL_PATH}."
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
        raise TypeError(
            "The loaded artifact is not the repository's SoftVotingEnsemble."
        )

    base_models = loaded.get("base_models")
    if not isinstance(base_models, dict) or len(base_models) != 5:
        raise ValueError(
            "The model bundle must contain all five fitted base classifiers."
        )

    if len(ensemble.estimators) != 5:
        raise ValueError(
            "The soft-voting ensemble does not contain all five fitted classifiers."
        )

    if list(ensemble.features) != FEATURES:
        raise ValueError(
            "The ensemble's internal feature order does not match the web form."
        )

    for model_name, estimator in ensemble.estimators.items():
        if not callable(getattr(estimator, "predict_proba", None)):
            raise TypeError(
                f"Base classifier {model_name!r} does not support predict_proba()."
            )

    loaded["_web_trained_categories"] = _read_trained_categories(loaded)
    loaded["_web_display_categories"] = _display_trained_categories(loaded["_web_trained_categories"])
    loaded["_web_smoke_probability"] = _smoke_test_ensemble(ensemble)
    return loaded


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception):
    logger.exception("Unhandled request error at %s", request.url.path)
    if request.url.path.startswith("/api/"):
        return JSONResponse(
            status_code=500,
            content={
                "error_code": "unexpected_api_error",
                "detail": "The API could not complete the request. Check the server logs.",
            },
        )
    return JSONResponse(
        status_code=500,
        content={"detail": "The application could not render this page."},
    )


@app.get("/", include_in_schema=False)
def homepage() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health_check():
    try:
        bundle = load_model_bundle()
        ensemble = bundle["ensemble"]
        return {
            "status": "ok",
            "model_ready": True,
            "model_artifact_present": MODEL_PATH.is_file(),
            "model_loaded": True,
            "smoke_test_passed": True,
            "openmp_runtime_loaded": True,
            "openmp_runtime_source": OPENMP_RUNTIME_SOURCE,
            "smoke_test_probability": round(
                float(bundle["_web_smoke_probability"]), 6
            ),
            "base_classifier_count": len(ensemble.estimators),
            "trained_categories": bundle["_web_display_categories"],
            "model_name": "NHANES pooled equal-weight soft-voting ensemble",
            "predictors": FEATURES,
        }
    except Exception as exc:
        logger.exception("Model readiness check failed")
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "model_ready": False,
                "model_artifact_present": MODEL_PATH.is_file(),
                "smoke_test_passed": False,
                "error_code": "model_not_ready",
                "detail": (
                    f"The fitted ensemble could not be loaded or executed: "
                    f"{type(exc).__name__}: {exc}"
                ),
            },
        )


@app.post("/api/predict")
def predict(request: PredictionRequest):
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
        requested_categories = {
            "sex_code": str(request.sex_code),
            "education_level_code": str(request.education_level_code),
        }
        for feature, category in requested_categories.items():
            available = bundle["_web_trained_categories"].get(feature, [])
            if category not in available:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"The selected {feature.replace('_', ' ')} category ({category}) "
                        "was not represented in the fitted model's training data. "
                        f"Available model categories: {', '.join(available)}."
                    ),
                )

        alcohol_model_code = _alcohol_code_for_model(
            request.alcohol_use_frequency_code,
            bundle["_web_trained_categories"].get("alcohol_use_frequency_code", []),
        )

        row = pd.DataFrame(
            [
                {
                    "age_years": min(request.age_years, 80),
                    "sex_code": request.sex_code,
                    "education_level_code": request.education_level_code,
                    "bmi_kg_m2": request.bmi_kg_m2,
                    "alcohol_use_frequency_code": alcohol_model_code,
                    "weekday_sleep_hours": request.weekday_sleep_hours,
                }
            ],
            columns=FEATURES,
        )

        probabilities = np.asarray(ensemble.predict_proba(row), dtype=float)
        if probabilities.shape != (1, 2) or not np.isfinite(probabilities).all():
            raise RuntimeError("The fitted ensemble returned invalid probabilities.")

        probability = float(probabilities[0, 1])
        prediction = int(probability >= CLASSIFICATION_THRESHOLD)

        return {
            "status": "ok",
            "model_ready": True,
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
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "model_ready": False,
                "error_code": "prediction_failed",
                "detail": (
                    f"The fitted model could not complete the estimate: "
                    f"{type(exc).__name__}: {exc}"
                ),
            },
        )
