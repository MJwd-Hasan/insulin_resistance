# NHANES data preparation and merging strategy

## Purpose

This repository contains NHANES data for two separate periods:

- **Pre-COVID:** 2017–March 2020
- **Post-COVID:** August 2021–August 2023

The notebook `prepare_nhanes_datasets.ipynb` prepares two predictor strategies for each period. Its code uses `pandas.read_sas()` with explicit Latin-1 encoding for XPORT files, so `pyreadstat` is not required. It first creates the HOMA-IR outcome, then merges the other NHANES components using `SEQN`.

The two periods are not pooled. The resulting CSV files are kept separate for later temporal model evaluation.

## 1. The 15 core files

The same 15 component files are used for each period.

| NHANES component | Pre-COVID file | Post-COVID file | Variables retained |
|---|---|---|---|
| Demographics | `P_DEMO` | `DEMO_L` | Age, sex, race/ethnicity, education, marital status, income-to-poverty ratio, survey stratum and PSU |
| Examination | `P_BMX` | `BMX_L` | Body weight, height, BMI and waist circumference |
| Examination | `P_BPXO` | `BPXO_L` | Systolic BP, diastolic BP and pulse readings; the notebook also calculates their available-reading means |
| Laboratory | `P_INS` | `INS_L` | Fasting insulin used to calculate HOMA-IR |
| Laboratory | `P_GLU` | `GLU_L` | Fasting glucose used to calculate HOMA-IR |
| Laboratory | `P_GHB` | `GHB_L` | HbA1c |
| Laboratory | `P_HDL` | `HDL_L` | HDL cholesterol |
| Laboratory | `P_TRIGLY` | `TRIGLY_L` | Triglycerides |
| Laboratory | `P_TCHOL` | `TCHOL_L` | Total cholesterol |
| Questionnaire | `P_FASTQX` | `FASTQX_L` | Fasting duration |
| Questionnaire | `P_DIQ` | `DIQ_L` | Diabetes and prediabetes history; current insulin and diabetes-pill use |
| Questionnaire | `P_PAQ` | `PAQ_L` | Physical-activity variables available in each period |
| Questionnaire | `P_SMQ` | `SMQ_L` | Cigarette-smoking history and current smoking |
| Questionnaire | `P_ALQ` | `ALQ_L` | Alcohol-use history and frequency |
| Questionnaire | `P_SLQ` | `SLQ_L` | Weekday and weekend sleep hours |

The data files are in the matching folders under `PRE_COVID_2017_2020` and `POST_COVID_2021_2023`.

## 2. Create HOMA-IR before merging the other files

The notebook starts with the two fasting laboratory files for each period:

1. Read the insulin file and keep `SEQN`, `LBXIN`, and the period's fasting subsample weight.
2. Read the glucose file and keep `SEQN`, `LBXGLU`, and the same fasting subsample weight.
3. Join these two files using `SEQN`.
4. Check that the fasting-weight values in the two files agree.
5. Calculate HOMA-IR.
6. Keep participants with both laboratory measurements and a fasting weight greater than zero.

The formula used is:

\[
\text{HOMA-IR} = \frac{\text{fasting insulin (\mu U/mL)} \times \text{fasting glucose (mg/dL)}}{405}
\]

The NHANES codebooks identify `LBXIN` as insulin in µU/mL and `LBXGLU` as fasting glucose in mg/dL. The constant 405 is the corresponding form of the standard HOMA1-IR calculation when glucose is expressed in mg/dL.

**Important:** The raw fasting insulin and fasting glucose columns are used to create the outcome, but they are not included in the exported predictor datasets. This avoids direct target leakage because both measurements are part of the HOMA-IR formula. The CSVs contain the calculated `homa_ir` outcome.

## 3. Sampling weights and survey design

The outcome is only available for participants with fasting insulin and fasting glucose measurements. Therefore, use the fasting subsample weight, not the general interview or MEC examination weight.

| Period | Fasting subsample weight used |
|---|---|
| 2017–March 2020 | `WTSAFPRP` |
| August 2021–August 2023 | `WTSAF2YR` |

The notebook takes the fasting weight from the insulin file and checks it against the glucose file. It excludes records with a missing or non-positive fasting weight.

The demographic files provide the survey-design variables:

- `SDMVSTRA`: masked variance pseudo-stratum
- `SDMVPSU`: masked variance pseudo-PSU

They are renamed to `survey_stratum` and `survey_psu`. The fasting weight is renamed to `fasting_subsample_weight`.

The notebook preserves these fields in all four CSV files. It does not calculate weighted estimates or fit models. For later population estimates and survey-aware inference, specify the fasting weight together with the matching stratum and PSU variables in the survey-design procedure. Do not substitute the general MEC weight for the fasting subsample weight.

The two periods are kept separate because their published survey weights and cycle designs are period-specific. Do not pool the two weight columns or rescale one period's weights to the other period during this preparation step.

## 4. Two predictor strategies

### Strategy 1: Demographics + examination + laboratory + questionnaire

This is the wider predictor dataset. It contains:

- Demographic variables and survey-design fields
- Body measurements and blood-pressure readings
- HbA1c, HDL, triglycerides and total cholesterol
- Fasting duration and the selected questionnaire variables
- The HOMA-IR outcome and fasting subsample weight

The full-feature dataset also includes Friedewald LDL cholesterol (`LBDLDL`) from the same triglyceride/LDL file, with a clear name (`ldl_cholesterol_friedewald_mg_dl`).

The insulin and glucose measurements themselves are not retained as predictor columns because they directly define HOMA-IR.

### Strategy 2: Demographics + questionnaire

This is the reduced predictor dataset. It contains:

- Demographic variables and survey-design fields
- Fasting duration, diabetes history, physical activity, smoking, alcohol and sleep questionnaire variables
- The same HOMA-IR outcome and fasting subsample weight

The fasting laboratory files are still used to construct the outcome and identify the eligible fasting sample. They are not included as predictors in Strategy 2. In other words, “demographics + questionnaire” describes the predictor information, not how the HOMA-IR outcome is obtained.

## 5. How the merging works

- `SEQN` is the participant-level merge key in every component.
- HOMA-IR is created first from insulin and glucose.
- The HOMA-IR table is then merged with demographics.
- Questionnaire files are added to create Strategy 2.
- Examination and the remaining laboratory files are added to create Strategy 1.
- Left joins are used after the outcome table is created. This keeps the participants with a valid HOMA-IR outcome even when an optional questionnaire or examination variable is missing.
- The notebook checks that each component has no duplicate `SEQN) values before a one-to-one merge.
- Missing values remain missing. The notebook does not perform imputation, complete-case deletion, age filtering, or questionnaire recoding.

The participant identifier is renamed from `SEQN` to `participant_id` in the exported CSV files.

## 6. Variable naming and cross-period comparability

NHANES variable codes are renamed to readable names such as `age_years`, `bmi_kg_m2`, `waist_circumference_cm`, `hba1c_percent`, `hdl_cholesterol_mg_dl`, and `triglycerides_mg_dl`.

Some NHANES question wording and variable names changed between the periods. The clearest example is physical activity: the pre-pandemic `P_PAQ` file contains work, transportation and recreational activity items, while `PAQ_L` in the 2021–2023 cycle uses a different set of leisure-time activity questions. The notebook keeps these fields under names that describe their actual question concepts. It does not claim that differently worded questions are identical. Check the CDC codebooks before treating any such field as directly comparable in later analyses.

Questionnaire response codes are retained in their CDC form. Their meanings should be checked in the relevant codebook before recoding them for analysis.

## 7. CSV files created by the notebook

The notebook writes these four files to `MERGED_DATA`:

| CSV file | Contents |
|---|---|
| `pre_covid.csv` | Pre-COVID Strategy 1 |
| `pre_covid_demography_questionnaire.csv` | Pre-COVID Strategy 2 |
| `post_covid.csv` | Post-COVID Strategy 1 |
| `post_covid_demography_questionnaire.csv` | Post-COVID Strategy 2 |

The `ANALYSIS` folders are intentionally left empty for now.

## 8. Run the notebook

Open the repository in Jupyter Notebook or JupyterLab, open `prepare_nhanes_datasets.ipynb`, and run all cells from the repository root.

Required Python packages:

```bash
pip install --upgrade pandas numpy
```

## References

1. CDC/NCHS. **NHANES 2017–March 2020 Insulin (P_INS) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_INS.htm

2. CDC/NCHS. **NHANES 2017–March 2020 Plasma Fasting Glucose (P_GLU) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_GLU.htm

3. CDC/NCHS. **NHANES August 2021–August 2023 Insulin (INS_L) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/INS_L.htm

4. CDC/NCHS. **NHANES August 2021–August 2023 Plasma Fasting Glucose (GLU_L) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/GLU_L.htm

5. CDC/NCHS. **NHANES 2017–March 2020 Demographics (P_DEMO) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm

6. CDC/NCHS. **NHANES August 2021–August 2023 Demographics (DEMO_L) documentation.**  
   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DEMO_L.htm

7. CDC/NCHS. **NHANES Analytic Guidelines.**  
   https://wwwn.cdc.gov/nchs/nhanes/analyticguidelines.aspx

8. Matthews, D. R., et al. (1985). **Homeostasis model assessment: insulin resistance and beta-cell function from fasting plasma glucose and insulin concentrations in man.** Diabetologia, 28, 412–419.  
   https://pubmed.ncbi.nlm.nih.gov/3899825/
