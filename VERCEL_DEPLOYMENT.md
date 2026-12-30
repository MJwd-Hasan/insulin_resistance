# Insulin Test — Vercel deployment

This is a single-page FastAPI application with static HTML, CSS, JavaScript and Plotly charts. It loads the existing fitted soft-voting model from:

- \`models/insulin_resistance_soft_voting_ensemble.joblib\`
- \`models/soft_voting.py\` (the custom class required when loading the joblib artifact)

No changes are made to the research notebooks or the fitted model artifact.

## Local run

Use Python 3.12, then from the repository root:

\`\`\`bash
python -m venv .venv
# Windows:
.venv\\Scripts\\activate
# macOS / Linux:
source .venv/bin/activate

python -m pip install --upgrade pip
python -m pip install -r requirements.txt
uvicorn app:app --reload
\`\`\`

Open \`http://127.0.0.1:8000\`. The JSON health endpoint is \`/api/health\`; predictions are sent to \`POST /api/predict\`.

## Connect and deploy with Vercel

1. In Vercel, choose **Add New → Project** and import \`MJwd-Hasan/insulin_resistance\`.
2. Select the \`main\` branch and set the project root directory to \`.\` (repository root).
3. Let Vercel detect the FastAPI Python framework. The root-level \`app.py\` exports the FastAPI object named \`app\`.
4. Keep the default build settings. No environment variables are required for this demo.
5. Deploy, then check \`https://YOUR-DEPLOYMENT-URL/api/health\` and open the deployment root.

The project includes \`vercel.json\` to set a 60-second function duration and exclude research notebooks, source datasets, and analysis outputs from the Python function bundle. The app still includes the fitted model, its custom class module, the static site, and the images it serves.

## Model and input contract

The form submits exactly these six model predictors, in the fitted model's order:

1. \`age_years\`
2. \`sex_code\`
3. \`education_level_code\`
4. \`bmi_kg_m2\`
5. \`alcohol_use_frequency_code\`
6. \`weekday_sleep_hours\`

The API also requires a non-predictor eligibility confirmation because the notebook excluded current insulin users. Age must be at least 21 because the training filter was \`age_years > 20\`; ages above 80 are top-coded to 80 to match NHANES \`RIDAGEYR\`. BMI is restricted to the range documented in the modelling data (11.9–92.3 kg/m²). Sleep values preserve the NHANES special codes: 2 for less than 3 hours, 3–13.5 for reported hours, and 14 for 14 hours or more.

## Important model compatibility note

The notebook output shows scikit-learn 1.8.x during model fitting, so \`scikit-learn==1.8.0\` is pinned. The deployment dependencies are pinned to a tested Python 3.12 environment. XGBoost uses the official CPU-only `xgboost-cpu` distribution because the Vercel function runs on CPU and does not need CUDA/NCCL support. The committed CI smoke test loads the exact joblib artifact and runs an ensemble prediction with these pins. The notebook does not record every original training-library version, so preserve these tested pins unless you retrain and re-export the model. Joblib/pickle model files are not guaranteed to load across arbitrary library versions.

## Research and health-use limitations

- The classifier is a research demonstration, not a medical device, diagnosis, or treatment recommendation.
- Its outcome is the notebook's operational definition \`HOMA-IR >= 2.6\`. This cut-off is not presented as a universal clinical diagnostic threshold.
- The ensemble was trained on pooled US NHANES adults from 2017–March 2020 and August 2021–August 2023. Performance is not established for Bangladesh or other populations.
- The model's probability is a model output, not a clinically calibrated personal risk. A result below the 0.50 threshold does not rule out insulin resistance.
- HOMA-IR requires fasting laboratory insulin and glucose measurements. The six-input web form does not calculate a measured HOMA-IR value.
- The site does not store submissions in a database.

For research interpretation, see \`eda_models.ipynb\` and \`ensemble_model.ipynb\`.
