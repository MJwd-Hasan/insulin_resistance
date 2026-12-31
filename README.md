# NHANES Insulin Resistance Research

A reproducible NHANES-based research project exploring insulin resistance through the **Homeostatic Model Assessment of Insulin Resistance (HOMA-IR)** and developing machine-learning classifiers from demographic, anthropometric, and lifestyle information.

The repository contains the source NHANES component files, data-preparation workflow, merged analysis datasets, exploratory and predictive notebooks, trained model artifacts, and model-evaluation outputs.


## Insulin Test web application — v1.0.1

The repository includes a responsive FastAPI research application with a lightweight mobile interface, lazily rendered Plotly charts, an interactive BMI calculator, and a form that calls the saved pooled soft-voting ensemble.

- Local app: `uvicorn app:app --reload`
- Deployment instructions: [`VERCEL_DEPLOYMENT.md`](VERCEL_DEPLOYMENT.md)
- Vercel entrypoint: `app.py`
- Health check: `/api/health`
- Prediction API: `POST /api/predict`
- Application version: [`VERSION`](VERSION) — v1.0.1

The app explores whether six non-laboratory characteristics can provide a preliminary model estimate of the study-defined HOMA-IR outcome before blood sampling. It is a research prototype, not a validated screening test or a diagnostic service. Its positive-class probability is not a calibrated personal health risk; it must not be used to delay or replace laboratory testing or clinical assessment.

## Study periods

| Period | NHANES cycle |
|---|---|
| Pre-COVID | 2017–March 2020 |
| Post-COVID | August 2021–August 2023 |

The periods are treated as separate survey samples. The project does not estimate a causal effect of COVID-19 or interpret the period split as an intervention.

## Research objective

The primary predictive objective is to identify adults who meet an operational HOMA-IR-based insulin-resistance definition using predictors that do not directly reveal the laboratory outcome.

HOMA-IR is calculated as:

\[
\mathrm{HOMA\text{-}IR} =
\frac{\mathrm{Fasting\ insulin\ (\mu U/mL)}\times
\mathrm{Fasting\ glucose\ (mg/dL)}}{405}
\]

For classification, the study defines:

- **Insulin resistant (1):** HOMA-IR ≥ 2.6
- **Not insulin resistant (0):** HOMA-IR < 2.6

The 2.6 threshold is an operational research cut-off informed by the cited literature; it is not presented as a universal clinical diagnostic threshold. HOMA-IR and its fasting glucose and insulin components are used to construct the outcome, never as model predictors.

Five additional HOMA-IR bands are used for descriptive summaries and plots only:

| HOMA-IR range | Descriptive label |
|---|---|
| < 1.0 | Optimal sensitivity |
| 1.0–1.9 | Normal range |
| 2.0–2.9 | Early / mild IR |
| 3.0–4.9 | Moderate IR |
| ≥ 5.0 | Significant IR |

These descriptive labels are not asserted to be universally accepted diagnostic categories.

## Repository workflow

### 1. Prepare the NHANES datasets

Run [`prepare_nhanes_datasets.ipynb`](prepare_nhanes_datasets.ipynb) from the repository root. It reads the period-specific XPT component files and creates four CSV datasets in `MERGED_DATA/`.

| Output | Contents |
|---|---|
| `pre_covid.csv` | Pre-COVID Strategy 1: demographics, examination, selected non-target laboratory variables, and questionnaires |
| `pre_covid_demography_questionnaire.csv` | Pre-COVID Strategy 2: demographics and questionnaires |
| `post_covid.csv` | Post-COVID Strategy 1 |
| `post_covid_demography_questionnaire.csv` | Post-COVID Strategy 2 |

Fasting insulin and glucose are combined to calculate HOMA-IR before the remaining components are merged. The raw fasting insulin and glucose measurements are not retained as predictors in the merged analysis datasets.

The detailed component mapping, variable dictionary, code meanings, survey-design fields, missingness notes, and cross-period comparability guidance are documented in [`merge.md`](merge.md). The source-file mapping is also summarized in [`Details.txt`](Details.txt).

### 2. Exploratory analysis and pre-COVID-to-post-COVID evaluation

[`eda_models.ipynb`](eda_models.ipynb) contains the main exploratory and classification workflow:

- Loads and inspects the pre-COVID merged dataset.
- Examines HOMA-IR distributions and descriptive resistance bands.
- Performs survey-weighted categorical and numeric exploratory analyses, including multiple-testing adjustment where applicable.
- Audits unusual pre-COVID observations using the 1.5 × IQR rule; flagged observations are diagnostic and are not automatically removed or winsorized.
- Defines a binary outcome using HOMA-IR ≥ 2.6.
- Restricts the modelling population to adults older than 20 years and excludes current insulin users.
- Uses a fixed six-predictor set: `age_years`, `sex_code`, `education_level_code`, `bmi_kg_m2`, `alcohol_use_frequency_code`, and `weekday_sleep_hours`.
- Excludes HOMA-IR, fasting glucose, fasting insulin, current insulin use, waist circumference, and total fasting duration from the predictor set. No imputation is performed; incomplete modelling records are excluded.
- Compares ridge logistic regression, polynomial logistic regression, random forest, LightGBM, and XGBoost.

**Validation design:** the pre-COVID sample is the development dataset. Five-fold nested cross-validation uses the composite survey-stratum × PSU identifier to keep PSU groups together. Optuna tunes each classifier using weighted ROC AUC, and the best algorithm is selected using pre-COVID out-of-fold performance. The fitted pre-COVID models are then evaluated on the post-COVID sample, which is held blind until model selection and fitting are complete. The post-COVID data are not used for tuning, feature selection, preprocessing fitting, or training.

The notebook reports weighted classification metrics, ROC and precision-recall comparisons, coefficient/odds-ratio summaries for logistic models, VIF, and SHAP for the selected classifier. Blind-test uncertainty intervals are estimated with a stratified Rao–Wu rescaled PSU bootstrap. A fixed probability threshold of 0.50 is used for threshold-dependent metrics; it is not optimized on the post-COVID outcomes.

### 3. Pooled pre- and post-COVID ensemble modelling

[`ensemble_model.ipynb`](ensemble_model.ipynb) provides a separate pooled modelling workflow. Unlike the blind temporal evaluation in `eda_models.ipynb`, this notebook combines eligible pre- and post-COVID observations for model development and internal validation.

- Applies the same adult population restriction, current-insulin-user exclusion, outcome definition, predictor set, and complete-case approach.
- Uses period-qualified survey PSU groups so similarly numbered PSUs from different periods are not treated as the same sampling cluster.
- Fits and tunes five base classifiers: ridge logistic regression, polynomial logistic regression, random forest, LightGBM, and XGBoost.
- Uses five-fold PSU-grouped nested cross-validation with Optuna tuning and survey-weighted metrics.
- Builds an **equal-weight soft-voting ensemble** by averaging the five base learners' out-of-fold predicted probabilities.
- Refits the base learners on the pooled eligible dataset and exports the fitted ensemble and its component models.
- Produces pooled and period-specific out-of-fold summaries, fold-stability summaries, ROC, precision-recall, confusion-matrix, and calibration diagnostics.

The period-specific results in this notebook are subsets of pooled-model out-of-fold predictions. They are **not** a pre-COVID-trained / post-COVID-blind-test evaluation. Use `eda_models.ipynb` for that distinct temporal holdout design.

## Trained model and outputs

The ensemble notebook exports a portable model bundle and supporting inference class:

- [`models/insulin_resistance_soft_voting_ensemble.joblib`](models/insulin_resistance_soft_voting_ensemble.joblib) — fitted equal-weight soft-voting ensemble and model metadata.
- [`models/soft_voting.py`](models/soft_voting.py) — reusable `SoftVotingEnsemble` inference wrapper.
- [`models/best_insulin_resistance_model.joblib`](models/best_insulin_resistance_model.joblib) — selected standalone model artifact.
- [`models/__init__.py`](models/__init__.py) — model package initializer.

The pooled ensemble run writes its tuning and evaluation artifacts to [`Results/ensemble_model/`](Results/ensemble_model/), including:

| File | Description |
|---|---|
| `pooled_nested_cv_summary.csv` | Pooled out-of-fold model comparison |
| `period_specific_oof_metrics.csv` | Period-stratified pooled OOF metrics |
| `outer_fold_metrics.csv` | Outer-fold performance records |
| `aggregated_hyperparameters.json` | Aggregated fold-level tuning parameters |
| `final_model_parameters.json` | Parameters used for final refitting |
| `optuna_trial_log.csv` | Optuna trial history |
| `optuna_studies.sqlite3` | Persistent Optuna study database |
| `ensemble_calibration_bins.csv` | Calibration-bin summary |
| `roc_curves_oof.png` | OOF ROC curves |
| `precision_recall_curves_oof.png` | OOF precision-recall curves |
| `ensemble_confusion_matrix_oof.png` | OOF confusion matrix |
| `ensemble_calibration_oof.png` | OOF calibration plot |

## Using the exported ensemble

Load the bundle from the repository root. The input DataFrame must contain all six predictors with the same meanings and coding used during training. Categorical predictors may be supplied using their original NHANES numeric codes or corresponding category strings. Numeric predictors must be finite. The fitted workflow does not impute missing predictor values.

```python
import joblib
import pandas as pd

bundle = joblib.load(
    "models/insulin_resistance_soft_voting_ensemble.joblib"
)
model = bundle["ensemble"]

new_participant = pd.DataFrame([{
    "age_years": 42,
    "sex_code": 2,
    "education_level_code": 4,
    "bmi_kg_m2": 28.4,
    "alcohol_use_frequency_code": 2,
    "weekday_sleep_hours": 7.0,
}])

probability = float(model.predict_proba(new_participant)[0, 1])
predicted_class = int(
    probability >= bundle["probability_threshold"]
)

print({
    "insulin_resistance_probability": probability,
    "predicted_class": predicted_class,
})
```

A predicted class of 1 means the model classifies the participant as meeting the study's HOMA-IR ≥ 2.6 outcome definition. It is a research prediction, not a clinical diagnosis.

## Environment

The notebooks use Python and the following principal packages:

- `pandas`, `numpy`, `scipy`
- `matplotlib`, `seaborn`
- `scikit-learn`
- `optuna`
- `lightgbm`, `xgboost`
- `shap`
- `joblib`
- Jupyter Notebook / JupyterLab

Install the main dependencies with:

```bash
pip install pandas numpy scipy matplotlib seaborn scikit-learn optuna lightgbm xgboost shap joblib jupyter
```

Open the notebooks from the repository root so their relative data and output paths resolve correctly. Run the preparation notebook before the analysis notebook if the merged CSV files need to be regenerated.

## Important interpretation and limitations

- HOMA-IR is a surrogate index, and the binary target is a literature-informed operational threshold rather than a universal diagnosis.
- The model predicts a threshold-defined outcome; predictive importance and SHAP values do not establish causal or independent effects.
- Excluding glucose and insulin from predictors avoids direct mathematical leakage from the components used to calculate HOMA-IR. The six selected predictors are non-laboratory demographic, anthropometric, and lifestyle characteristics.
- PSU-grouped cross-validation prevents the same PSU group from appearing in both sides of a fold. GroupKFold itself does not calculate full NHANES Taylor-series variance estimates.
- The blind post-COVID evaluation and pooled ensemble cross-validation answer different questions and should not be conflated.
- Model performance may be affected by complete-case selection, survey-period differences, measurement differences, and the operational HOMA-IR threshold.
- The exported model requires the same six input features and coding conventions used during training.

## References

- Bhowmik et al. (2016). *Identifying Insulin Resistance by Fasting Blood Samples in Bangladeshi population with Normal Blood Glucose*. [https://doi.org/10.4103/2078-7685.198460](https://doi.org/10.4103/2078-7685.198460)
- Additional threshold discussion referenced in the analysis: [ScienceDirect study](https://www.sciencedirect.com/org/science/article/pii/S1470873626000013)
- NHANES component files and survey documentation: [CDC National Health and Nutrition Examination Survey](https://www.cdc.gov/nchs/nhanes/)

## License

See [`LICENSE`](LICENSE).
