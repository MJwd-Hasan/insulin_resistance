"""Small, portable soft-voting wrapper for the NHANES insulin-resistance models.

The fitted base estimators are complete sklearn Pipelines. The wrapper averages
positive-class probabilities and deliberately keeps feature validation in one
place so it can be called from a notebook, script, or web application.
"""
from __future__ import annotations

import numpy as np
import pandas as pd


class SoftVotingEnsemble:
    """Equal-weight soft-voting ensemble over already-fitted estimators."""

    def __init__(self, estimators, features, categorical_features=None,
                 numeric_features=None, threshold=0.5):
        self.estimators = estimators
        self.features = list(features)
        self.categorical_features = list(categorical_features or [])
        self.numeric_features = list(numeric_features or [])
        self.threshold = float(threshold)
        self.classes_ = np.array([0, 1], dtype=np.int8)
        self.feature_names_in_ = np.asarray(self.features, dtype=object)

    @staticmethod
    def _category_code(value):
        if pd.isna(value):
            return np.nan
        try:
            numeric_value = float(value)
            if np.isfinite(numeric_value):
                return str(int(numeric_value)) if numeric_value.is_integer() else str(numeric_value)
        except (TypeError, ValueError):
            pass
        return str(value)

    def _prepare_input(self, X):
        if isinstance(X, pd.DataFrame):
            data = X.copy()
        else:
            data = pd.DataFrame(X, columns=self.features)

        missing_columns = [column for column in self.features if column not in data.columns]
        if missing_columns:
            raise ValueError(f"Missing required predictor columns: {missing_columns}")

        data = data.loc[:, self.features].copy()
        for column in self.categorical_features:
            data[column] = data[column].map(self._category_code).astype(object)
        for column in self.numeric_features:
            data[column] = pd.to_numeric(data[column], errors="coerce")

        if data.isna().any().any():
            missing = data.columns[data.isna().any()].tolist()
            raise ValueError(
                "This model was trained without imputation. Supply non-missing values "
                f"for all predictors. Missing values found in: {missing}"
            )
        if self.numeric_features:
            numeric_values = data[self.numeric_features].to_numpy(dtype=float)
            if not np.isfinite(numeric_values).all():
                raise ValueError("Numeric predictors must contain finite values only.")
        return data

    def predict_proba(self, X):
        data = self._prepare_input(X)
        if not self.estimators:
            raise RuntimeError("The ensemble has no fitted base estimators.")
        probabilities = []
        for name, estimator in self.estimators.items():
            if not hasattr(estimator, "predict_proba"):
                raise TypeError(f"Base estimator {name!r} does not support predict_proba.")
            probabilities.append(estimator.predict_proba(data)[:, 1])
        positive_probability = np.mean(np.column_stack(probabilities), axis=1)
        positive_probability = np.clip(positive_probability, 0.0, 1.0)
        return np.column_stack([1.0 - positive_probability, positive_probability])

    def predict(self, X):
        return (self.predict_proba(X)[:, 1] >= self.threshold).astype(np.int8)
