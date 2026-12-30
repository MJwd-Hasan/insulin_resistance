from __future__ import annotations

import math
import sys
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPOSITORY_ROOT))

import sklearn

from app import (
    OPENMP_RUNTIME_SOURCE,
    PredictionRequest,
    health_check,
    load_model_bundle,
    predict,
)


def main() -> None:
    assert sklearn.__version__ == "1.9.1"

    if sys.platform.startswith("linux"):
        assert (REPOSITORY_ROOT / "vendor" / "libgomp.so.1").is_file()
        assert OPENMP_RUNTIME_SOURCE == "bundled"

    bundle = load_model_bundle()
    ensemble = bundle["ensemble"]

    assert len(bundle["base_models"]) == 5
    assert len(ensemble.estimators) == 5
    assert list(bundle["features"]) == [
        "age_years",
        "sex_code",
        "education_level_code",
        "bmi_kg_m2",
        "alcohol_use_frequency_code",
        "weekday_sleep_hours",
    ]

    health = health_check()
    assert health["status"] == "ok"
    assert health["model_ready"] is True
    assert health["smoke_test_passed"] is True
    assert health["openmp_runtime_loaded"] is True

    base_payload = dict(
        age_years=40,
        sex_code=1,
        education_level_code=4,
        bmi_kg_m2=25.4,
        weekday_sleep_hours=7.0,
        not_currently_taking_insulin=True,
    )
    never_payload = PredictionRequest(
        **base_payload,
        alcohol_use_frequency_code=0,
    )
    frequent_payload = PredictionRequest(
        **base_payload,
        alcohol_use_frequency_code=6,
    )
    never_result = predict(never_payload)
    frequent_result = predict(frequent_payload)

    for result in [never_result, frequent_result]:
        assert result["status"] == "ok"
        assert result["prediction"] in (0, 1)
        probability = float(result["positive_class_probability"])
        assert math.isfinite(probability)
        assert 0.0 <= probability <= 1.0
        assert math.isclose(
            float(result["probability_percent"]),
            probability * 100,
            abs_tol=0.11,
        )

    assert "0" in bundle["_web_display_categories"]["alcohol_use_frequency_code"]

    print("Model artifact loaded successfully.")
    print(f"scikit-learn version: {sklearn.__version__}")
    print("Five fitted base classifiers are present.")
    print(f"GNU OpenMP runtime: {OPENMP_RUNTIME_SOURCE}")
    print("Fitted categorical codes:", bundle["_web_trained_categories"])
    print("The NHANES 'Never in the last year' code 0 was mapped to its fitted encoder category.")
    print("Soft-voting predictions succeeded for alcohol code 0 and a nonzero category.")
    print(
        f"Never category: class={never_result['prediction']}, "
        f"positive probability={never_result['positive_class_probability']:.6f}"
    )
    print(
        f"Code 6 category: class={frequent_result['prediction']}, "
        f"positive probability={frequent_result['positive_class_probability']:.6f}"
    )


if __name__ == "__main__":
    main()
