# Insulin Test — Vercel deployment

This is a single-page FastAPI application with static HTML, CSS, JavaScript and Plotly charts. It loads the existing fitted soft-voting model from:

- `models/insulin_resistance_soft_voting_ensemble.joblib`
- `models/soft_voting.py` (the custom class required when loading the joblib artifact)

No changes are made to the research notebooks or the fitted model artifact.

## Local run

Use Python 3.12, then from the repository root:

```bash
python -m venv .venv
# Windows:
.venv\\Scripts\\activate
# macOS / Linux:
source .venv/bin/activate

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
uvicorn app:app --reload
```

Open `http://127.0.0.1:8000`. The JSON health endpoint is `/api/health`; predictions are sent to `POST /api/predict`.

## Connect and deploy with Vercel

1. In Vercel, choose **Add New → Project** and import `MJwd-Hasan/insulin_resistance`.
2. Select the `main` branch and set the project root directory to `.` (repository root).
3. Let Vercel detect the FastAPI Python framework. The root-level `app.py` exports the FastAPI object named `app`.
4. Keep the default build settings. No environment variables or custom install commands are required.
5. Deploy, then check `https://YOUR-DEPLOYMENT-URL/api/health` and open the deployment root.

The project includes `vercel.json` to set a 60-second function duration and exclude research notebooks, source datasets, and analysis outputs from the Python function bundle. It includes the fitted model, its custom class module, the static site, images, and the generated OpenMP runtime.

### Linux OpenMP runtime preparation

LightGBM expects a shared library named `libgomp.so.1`. Some Python wheels bundle GNU OpenMP under a hashed filename, while a minimal function runtime may not provide the standard system filename.

The Vercel build hook in `pyproject.toml` automatically runs `scripts/prepare_openmp_runtime.py` after dependency installation. It creates `vendor/libgomp.so.1` from the scikit-learn wheel's GNU OpenMP runtime, normalizes that runtime's SONAME, and the application preloads it before importing numerical or machine-learning packages. The original XGBoost wheel's separate bundled runtime is left intact. `vercel.json` explicitly includes the generated `vendor/` directory in the function bundle.

The GitHub Actions workflow runs the same preparation script, verifies that LightGBM requires the standard SONAME and that the vendored library loads, then loads the exact committed model and completes predictions.

## Model and input contract

The form submits exactly these six model predictors, in the fitted model's order:

1. `age_years`
2. `sex_code`
3. `education_level_code`
4. `bmi_kg_m2`
5. `alcohol_use_frequency_code`
6. `weekday_sleep_hours`

The API also requires a non-predictor eligibility confirmation because the notebook excluded current insulin users. Age must be at least 21 because the training filter was `age_years > 20`; ages above 80 are top-coded to 80 to match NHANES `RIDAGEYR`. BMI is restricted to the range documented in the modelling data (11.9–92.3 kg/m²). Sleep values preserve the NHANES special codes: 2 for less than 3 hours, 3–13.5 for reported hours, and 14 for 14 hours or more.

## Dependency compatibility

The joblib artifact emits a scikit-learn serialization-version warning when loaded under versions other than the version used to create it. The deployment dependencies now pin `scikit-learn==1.9.1`, matching the version recorded in the saved estimators' serialization metadata. Python 3.12 and the deployment dependency pins are checked by GitHub Actions. Keep the same package versions when loading the saved artifact.

XGBoost documents that pickle/joblib-style memory snapshots do not have the same cross-version compatibility guarantees as its stable JSON/UBJSON model format. The smoke test therefore loads the committed artifact and runs the XGBoost component as part of the five-model ensemble in the target dependency environment.

## Research and health-use limitations

- The classifier is a research demonstration, not a medical device, diagnosis, or treatment recommendation.
- Its outcome is the notebook's operational definition `HOMA-IR >= 2.6`. This cut-off is not presented as a universal clinical diagnostic threshold.
- The ensemble was trained on pooled US NHANES adults from 2017–March 2020 and August 2021–August 2023. Performance is not established for Bangladesh or other populations.
- The model's probability is a model output, not a clinically calibrated personal risk. A result below the 0.50 threshold does not rule out insulin resistance.
- HOMA-IR requires fasting laboratory insulin and glucose measurements. The six-input web form does not calculate a measured HOMA-IR value.
- The site does not store submissions in a database.

For research interpretation, see `eda_models.ipynb` and `ensemble_model.ipynb`.
