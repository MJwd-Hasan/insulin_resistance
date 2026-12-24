# NHANES HOMA-IR data preparation, merging, and variable dictionary

## 1. Purpose and scope

This document describes how the repository constructs the HOMA-IR outcome and merges NHANES demographic, questionnaire, examination, and laboratory data for two survey periods:

- **Pre-COVID:** NHANES 2017–March 2020.
- **Post-COVID:** NHANES August 2021–August 2023.

The preparation notebook is `prepare_nhanes_datasets.ipynb`. It reads the NHANES SAS transport (`.xpt`) files, creates HOMA-IR from fasting insulin and fasting glucose, merges participant-level records using `SEQN`, and writes four CSV files.

**Train/test clarification:** The current notebook does **not** create a train/test split. It writes the four complete merged datasets listed in Section 7. The 63-column variable list and training missingness percentages in this document were supplied for the pre-COVID full-feature dataset. The variable definitions, response levels, and units below apply to both the training and test partitions when that dataset is split: splitting rows must not change a variable's meaning or coding. The test-partition missingness percentages were not supplied, so they are not invented or reported here.

The missingness values in the tables are the **training-set percentages supplied for this documentation**. They are rounded to two decimal places. They are not recomputed from repository files.

## 2. NHANES component files

The same component families are used in each survey period. The period-specific public-use file names differ.

| Component | Pre-COVID file | Post-COVID file | Main retained information |
|---|---|---|---|
| Demographics | `P_DEMO` | `DEMO_L` | Participant demographics, income-to-poverty ratio, survey stratum and PSU |
| Body measures | `P_BMX` | `BMX_L` | Weight, height, BMI and waist circumference |
| Blood pressure | `P_BPXO` | `BPXO_L` | Oscillometric systolic BP, diastolic BP and pulse readings |
| Insulin | `P_INS` | `INS_L` | Fasting insulin used only to calculate HOMA-IR |
| Fasting glucose | `P_GLU` | `GLU_L` | Fasting glucose used only to calculate HOMA-IR |
| Glycohemoglobin | `P_GHB` | `GHB_L` | HbA1c |
| HDL cholesterol | `P_HDL` | `HDL_L` | Direct HDL cholesterol |
| Triglycerides / LDL | `P_TRIGLY` | `TRIGLY_L` | Triglycerides and calculated Friedewald LDL cholesterol |
| Total cholesterol | `P_TCHOL` | `TCHOL_L` | Total cholesterol |
| Fasting questionnaire | `P_FASTQX` | `FASTQX_L` | Hours and minutes since last non-water food/drink |
| Diabetes questionnaire | `P_DIQ` | `DIQ_L` | Diagnosed diabetes, prediabetes, insulin and diabetes-pill questions |
| Physical activity | `P_PAQ` | `PAQ_L` | Physical-activity questionnaire items; questions differ by period |
| Smoking | `P_SMQ` | `SMQ_L` | Cigarette-smoking history and current smoking |
| Alcohol | `P_ALQ` | `ALQ_L` | Alcohol-use history and frequency |
| Sleep | `P_SLQ` | `SLQ_L` | Usual weekday and weekend sleep hours |

The pre-COVID files are in `PRE_COVID_2017_2020/`; the post-COVID files are in `POST_COVID_2021_2023/`.

## 3. HOMA-IR outcome creation

HOMA-IR is constructed **before** merging the other NHANES components. For each survey period, the notebook:

1. Reads the fasting insulin file and retains `SEQN`, `LBXIN`, and the period's fasting subsample weight.
2. Reads the fasting glucose file and retains `SEQN`, `LBXGLU`, and the same fasting subsample weight.
3. Inner-joins the two laboratory files by `SEQN`, requiring a one-to-one participant match.
4. Checks that the weight values from the two files agree.
5. Calculates HOMA-IR and retains participants with positive insulin, glucose, and fasting weight and a finite HOMA-IR value.
6. Drops the raw insulin and glucose columns before any predictor dataset is built.

The formula used is:

\[
\mathrm{HOMA\text{-}IR}
= \frac{\mathrm{fasting\ insulin}\;(\mu U/mL)\times
\mathrm{fasting\ glucose}\;(mg/dL)}{405}.
\]

The resulting HOMA-IR value is an **index (unitless)**. It is a continuous outcome in this project; do not assume that it is a binary classification label unless a separate, scientifically justified threshold-based analysis is explicitly defined.

**Leakage safeguard:** `LBXIN` and `LBXGLU` (and their readable temporary names) are used to construct the outcome but are not retained as predictors. Both measurements are direct components of the HOMA-IR formula. Including either in a model intended to predict HOMA-IR would create direct target leakage. The exported files retain `homa_ir`, not the two raw measurements.

## 4. Fasting weights and survey design

The fasting subsample weight is used because the analytic sample is defined by participants with fasting insulin and fasting glucose measurements.

| Survey period | NHANES weight variable | Exported name |
|---|---|---|
| 2017–March 2020 | `WTSAFPRP` | `fasting_subsample_weight` |
| August 2021–August 2023 | `WTSAF2YR` | `fasting_subsample_weight` |

The notebook obtains the fasting weight from both fasting laboratory files, checks agreement, and excludes records with missing or non-positive fasting weights. It preserves the weight as a survey expansion weight; it is **not a measurement in kilograms** and has no physical unit.

The demographic component supplies:

- `SDMVSTRA` → `survey_stratum`: masked variance pseudo-stratum.
- `SDMVPSU` → `survey_psu`: masked variance pseudo-primary sampling unit.

Keep the fasting weight, stratum, and PSU together for survey-aware population estimates and inference. Do not replace the fasting subsample weight with the general interview or MEC weight for this fasting-laboratory analytic sample. The two survey periods have period-specific survey designs and weights; do not pool or interchange their weights without following the applicable NHANES analytic guidance.

## 5. Variable dictionary and training missingness

### How to read the tables

- **NHANES source** gives the original public-use field name and component file.
- **Levels / values** describes the NHANES response codes or numerical measurement scale. For continuous variables, the listed range is the documented public-file range where available; it is not a clinical reference interval.
- **Unit** gives the NHANES measurement unit or states that the field is an identifier, code, or survey weight.
- **Train missing** is the percentage supplied for the training partition. The same field definitions apply in the test partition. Test missingness percentages were not supplied.

A dot (`.`) in a source codebook means missing. In the exported CSV, pandas missing values remain `NaN`. **Special numeric response codes are not automatically missing in the current notebook**: codes such as 7/9, 77/99, 777/999, and 7777/9999 remain numeric values unless a later cleaning step explicitly recodes them. Review these codes before modelling.

### 5.1 Identifiers, outcome, weights, and design variables

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `participant_id` | `SEQN` in all components | Unique NHANES respondent sequence number; identifier only, not a predictor. | Identifier; none | 0.00% |
| `survey_period` | Created in notebook | `2017-March 2020` or `August 2021-August 2023`. | Categorical label; none | 0.00% |
| `homa_ir` | Derived from `LBXIN` and `LBXGLU` | Continuous HOMA1-IR index: insulin (µU/mL) × glucose (mg/dL) ÷ 405. | Unitless index | 0.00% |
| `fasting_subsample_weight` | `WTSAFPRP` / `WTSAF2YR` | Positive NHANES fasting subsample sample weight. It represents the number of people in the target population represented by a sampled participant. | Survey weight / expansion factor; no physical unit | 0.00% |
| `survey_stratum` | `SDMVSTRA` | Masked variance pseudo-stratum identifier. The pre-COVID public file documents values 149–172; use the appropriate cycle's codes for the post-COVID file. | Sampling-design code; none | 0.00% |
| `survey_psu` | `SDMVPSU` | Masked variance pseudo-PSU identifier. The pre-COVID public file documents values 1–3; use the appropriate cycle's codes for the post-COVID file. | Sampling-design code; none | 0.00% |

### 5.2 Demographic and socioeconomic variables

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `sex_code` | `RIAGENDR`, `P_DEMO` / `DEMO_L` | `1` = Male; `2` = Female. The NHANES field label is “Gender”. | Categorical code; none | 0.00% |
| `age_years` | `RIDAGEYR` | Age at screening. `0–79` = age in years; `80` = 80 years or older (top-coded). | Years | 0.00% |
| `race_ethnicity_code` | `RIDRETH3` | `1` = Mexican American; `2` = Other Hispanic; `3` = Non-Hispanic White; `4` = Non-Hispanic Black; `6` = Non-Hispanic Asian; `7` = Other race, including multiracial. Code `5` is not used. | Categorical code; none | 0.00% |
| `education_level_code` | `DMDEDUC2` | Adults 20+: `1` = Less than 9th grade; `2` = 9th–11th grade (including 12th grade without diploma); `3` = High-school graduate/GED; `4` = Some college or AA degree; `5` = College graduate or above; `7` = Refused; `9` = Don't know. Not asked for participants under 20. | Ordinal categorical code; none | 15.37% |
| `marital_status_code` | `DMDMARTZ` | Adults 20+: `1` = Married/living with partner; `2` = Widowed/divorced/separated; `3` = Never married; `77` = Refused; `99` = Don't know. Not asked for participants under 20. | Categorical code; none | 15.37% |
| `family_income_to_poverty_ratio` | `INDFMPIR` | Continuous family-income-to-poverty-guideline ratio: `0.00–4.98` as released; `5.00` means 5.00 or more (top-coded). | Ratio; unitless | 13.47% |

### 5.3 Fasting and diabetes questionnaire variables

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `fasting_duration_hours` | `PHAFSTHR` | Hours between the last non-water food/drink and venipuncture. `0–29` = reported hours; `30` = 30 hours or more. | Hours | 0.00% |
| `fasting_duration_minutes` | `PHAFSTMN` | Minute component of the same fasting interval: `0–59`. It is stored separately from hours. | Minutes | 0.00% |
| `doctor_diagnosed_diabetes_code` | `DIQ010` | `1` = Yes; `2` = No; `3` = Borderline; `7` = Refused; `9` = Don't know. | Categorical code; none | 0.00% |
| `ever_told_prediabetes_code` | `DIQ160` | `1` = Yes; `2` = No; `7` = Refused; `9` = Don't know. | Categorical code; none | 16.58% |
| `currently_taking_insulin_code` | `DIQ050` | `1` = Yes; `2` = No; `7` = Refused; `9` = Don't know. Asked within the diabetes questionnaire's skip pattern, not as a universal question to every participant. | Categorical code; none | 86.05% |
| `currently_taking_diabetes_pills_code` | `DIQ070` | `1` = Yes; `2` = No; `7` = Refused; `9` = Don't know. Asked only after the relevant diabetes/prediabetes questionnaire routing. | Categorical code; none | 74.27% |

### 5.4 Physical-activity variables: pre-COVID `P_PAQ`

These names map to the **2017–March 2020 adult physical-activity questionnaire**. The yes/no activity questions use `1` = Yes, `2` = No, `7` = Refused, and `9` = Don't know. Follow-up day questions use `1–7` days per typical week, `77` = Refused, and `99` = Don't know. The follow-up questions are skipped when the preceding answer does not require them, so a blank follow-up is often structurally inapplicable rather than a failed response.

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `vigorous_work_activity_code` | `PAQ605` | Whether work/chores involve vigorous-intensity activity: `1` Yes; `2` No; `7` Refused; `9` Don't know. | Categorical code; none | 11.81% |
| `vigorous_work_activity_days` | `PAQ610` | Days per typical week doing vigorous work activity: `1–7`; `77` Refused; `99` Don't know. Follow-up to `PAQ605`. | Days/week | 77.62% |
| `vigorous_work_activity_minutes` | `PAD615` | Duration of vigorous work activity on a typical day; numerical duration, generally at least 10 minutes and below 24 hours. NHANES special values: `7777` Refused; `9999` Don't know. | Minutes/day | 77.77% |
| `moderate_work_activity_code` | `PAQ620` | Whether work/chores involve moderate-intensity activity: `1` Yes; `2` No; `7` Refused; `9` Don't know. | Categorical code; none | 11.81% |
| `moderate_work_activity_days` | `PAQ625` | Days per typical week doing moderate work activity: `1–7`; `77` Refused; `99` Don't know. Follow-up to `PAQ620`. | Days/week | 61.73% |
| `moderate_work_activity_minutes` | `PAD630` | Duration of moderate work activity on a typical day; numerical duration, generally at least 10 minutes and below 24 hours. NHANES special values: `7777` Refused; `9999` Don't know. | Minutes/day | 61.92% |
| `walk_or_bicycle_transportation_code` | `PAQ635` | Whether the participant walks or bicycles for transportation for at least 10 continuous minutes: `1` Yes; `2` No; `7` Refused; `9` Don't know. | Categorical code; none | 11.81% |
| `transportation_activity_days` | `PAQ640` | Days per typical week walking/bicycling for transportation: `1–7`; `77` Refused; `99` Don't know. Follow-up to `PAQ635`. | Days/week | 79.16% |
| `transportation_activity_minutes` | `PAD645` | Duration of walking/bicycling for transportation on a typical day; numerical duration, generally at least 10 minutes and below 24 hours. NHANES special values: `7777` Refused; `9999` Don't know. | Minutes/day | 79.31% |
| `vigorous_recreational_activity_code` | `PAQ650` | Whether the participant does vigorous sports, fitness, or recreational activity: `1` Yes; `2` No; `7` Refused; `9` Don't know. | Categorical code; none | 11.81% |
| `vigorous_recreational_activity_days` | `PAQ655` | Days per typical week doing vigorous recreational activity: `1–7`; `77` Refused; `99` Don't know. Follow-up to `PAQ650`. | Days/week | 78.27% |
| `vigorous_recreational_activity_minutes` | `PAD660` | Duration of vigorous recreational activity on a typical day; numerical duration, generally at least 10 minutes and below 24 hours. NHANES special values: `7777` Refused; `9999` Don't know. | Minutes/day | 78.29% |
| `moderate_recreational_activity_code` | `PAQ665` | Whether the participant does moderate sports, fitness, or recreational activity: `1` Yes; `2` No; `7` Refused; `9` Don't know. | Categorical code; none | 11.81% |
| `moderate_recreational_activity_days` | `PAQ670` | Days per typical week doing moderate recreational activity: `1–7`; `77` Refused; `99` Don't know. Follow-up to `PAQ665`. | Days/week | 63.85% |
| `moderate_recreational_activity_minutes` | `PAD675` | Duration of moderate recreational activity on a typical day; numerical duration, generally at least 10 minutes and below 24 hours. NHANES special values: `7777` Refused; `9999` Don't know. | Minutes/day | 63.94% |
| `sedentary_activity_minutes_per_day` | `PAD680` | Usual time sitting on a typical day, excluding sleep. Public-file values are `0–1320`; `7777` Refused; `9999` Don't know. | Minutes/day | 11.96% |

### 5.5 Smoking, alcohol, and sleep variables

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `smoked_100_cigarettes_lifetime_code` | `SMQ020` | Ever smoked at least 100 cigarettes: `1` = Yes; `2` = No; `7` = Refused; `9` = Don't know. | Categorical code; none | 11.81% |
| `current_cigarette_smoking_code` | `SMQ040` | Current smoking status: `1` = Every day; `2` = Some days; `3` = Not at all; `7` = Refused; `9` = Don't know. This question follows the smoking questionnaire routing. | Categorical code; none | 63.37% |
| `ever_consumed_alcohol_code` | `ALQ111` | Ever had at least one alcoholic drink (per NHANES definition): `1` = Yes; `2` = No; `7` = Refused; `9` = Don't know. | Categorical code; none | 16.93% |
| `alcohol_use_frequency_code` | `ALQ121` | Frequency of drinking in the past 12 months: `0` = Never in the last year; `1` = Every day; `2` = Nearly every day; `3` = 3–4 times/week; `4` = 2 times/week; `5` = Once/week; `6` = 2–3 times/month; `7` = Once/month; `8` = 7–11 times/year; `9` = 3–6 times/year; `10` = 1–2 times/year; `77` = Refused; `99` = Don't know. | Ordered frequency category; none | 24.74% |
| `average_alcoholic_drinks_per_day` | `ALQ130` | Average number of drinks on drinking days in the past 12 months: `1–13` = reported number; `15` = 15 or more; `777` = Refused; `999` = Don't know. NHANES instructs responses below one drink to be entered as 1. | Drinks per drinking day | 41.79% |
| `days_with_4_or_5_drinks_past_year` | `ALQ142` | Frequency category for days with at least 4 drinks for women or 5 for men in the past year. Codes use the frequency scale: `0` = Never in the last year; `1–10` = the ALQ121 frequency categories; `777` = Refused; `999` = Don't know. Despite this output name, the raw field is a frequency category, not a literal count of calendar days. | Ordered frequency category; none | 41.79% |
| `weekday_sleep_hours` | `SLD012` | Usual sleep hours on weekdays/workdays: `2` = less than 3 hours; `3–13.5` = reported hours; `14` = 14 hours or more. | Hours/night | 8.45% |
| `weekend_sleep_hours` | `SLD013` | Usual sleep hours on weekends/non-workdays: `2` = less than 3 hours; `3–13.5` = reported hours; `14` = 14 hours or more. | Hours/night | 8.48% |

Sleep variables are NHANES-derived reports of the main sleep period. They should not automatically be interpreted as total 24-hour sleep including naps.

### 5.6 Body measurements and blood pressure

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `body_weight_kg` | `BMXWT` | Measured body weight; continuous numeric measure. Pre-COVID public-file range: 3.2–254.3. | kg | 1.49% |
| `height_cm` | `BMXHT` | Standing height; continuous numeric measure. Pre-COVID public-file range: 78.3–199.6. | cm | 1.64% |
| `bmi_kg_m2` | `BMXBMI` | NHANES body mass index, calculated as weight (kg) / height (m)² and rounded to one decimal place. Pre-COVID public-file range: 11.9–92.3. | kg/m² | 1.75% |
| `waist_circumference_cm` | `BMXWAIST` | Measured waist circumference; continuous numeric measure. Pre-COVID public-file range: 40.0–187.5. | cm | 4.24% |
| `systolic_bp_reading_1_mmhg` | `BPXOSY1` | First oscillometric systolic blood-pressure reading; continuous numeric measurement. | mmHg | 9.82% |
| `systolic_bp_reading_2_mmhg` | `BPXOSY2` | Second oscillometric systolic blood-pressure reading; continuous numeric measurement. | mmHg | 9.90% |
| `systolic_bp_reading_3_mmhg` | `BPXOSY3` | Third oscillometric systolic blood-pressure reading; continuous numeric measurement. | mmHg | 10.16% |
| `diastolic_bp_reading_1_mmhg` | `BPXODI1` | First oscillometric diastolic blood-pressure reading; continuous numeric measurement. | mmHg | 9.82% |
| `diastolic_bp_reading_2_mmhg` | `BPXODI2` | Second oscillometric diastolic blood-pressure reading; continuous numeric measurement. | mmHg | 9.90% |
| `diastolic_bp_reading_3_mmhg` | `BPXODI3` | Third oscillometric diastolic blood-pressure reading; continuous numeric measurement. | mmHg | 10.16% |
| `pulse_reading_1_bpm` | `BPXOPLS1` | Pulse associated with the first oscillometric reading; continuous numeric measurement. | beats/minute (bpm) | 16.52% |
| `pulse_reading_2_bpm` | `BPXOPLS2` | Pulse associated with the second oscillometric reading; continuous numeric measurement. | beats/minute (bpm) | 16.61% |
| `pulse_reading_3_bpm` | `BPXOPLS3` | Pulse associated with the third oscillometric reading; continuous numeric measurement. | beats/minute (bpm) | 16.82% |
| `mean_systolic_bp_mmhg` | Derived from `BPXOSY1–BPXOSY3` | Row-wise arithmetic mean of available systolic readings; pandas skips missing readings. A mean can therefore be based on one, two, or three readings. | mmHg | 9.82% |
| `mean_diastolic_bp_mmhg` | Derived from `BPXODI1–BPXODI3` | Row-wise arithmetic mean of available diastolic readings; pandas skips missing readings. | mmHg | 9.82% |
| `mean_pulse_bpm` | Derived from `BPXOPLS1–BPXOPLS3` | Row-wise arithmetic mean of available pulse readings; pandas skips missing readings. | beats/minute (bpm) | 16.52% |

The ranges in the NHANES public codebooks are observed data ranges, not diagnostic cutoffs or clinical normal ranges. No categorical clinical thresholds are applied in the preparation notebook.

### 5.7 Laboratory predictors

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `hba1c_percent` | `LBXGH` | Glycohemoglobin (HbA1c); continuous laboratory measurement. Pre-COVID public-file range: 2.8–16.2. | % | 0.19% |
| `hdl_cholesterol_mg_dl` | `LBDHDD` | Direct HDL cholesterol; continuous laboratory measurement. Pre-COVID public-file range: 5–189. | mg/dL | 0.06% |
| `triglycerides_mg_dl` | `LBXTR` | Serum triglycerides; continuous laboratory measurement. Pre-COVID public-file range: 10–2684. | mg/dL | 0.06% |
| `ldl_cholesterol_friedewald_mg_dl` | `LBDLDL` | Calculated LDL cholesterol using the Friedewald equation: total cholesterol − HDL cholesterol − triglycerides/5. NHANES releases it as an integer mg/dL value and it is missing when triglycerides are outside the equation's applicable range (the documentation specifies triglycerides below 400 mg/dL). Pre-COVID public-file range: 7–357. | mg/dL | 0.78% |
| `total_cholesterol_mg_dl` | `LBXTC` | Serum total cholesterol; continuous laboratory measurement. Pre-COVID public-file range: 71–446. | mg/dL | 0.06% |

### 5.8 Post-COVID physical-activity variables: `PAQ_L`

The August 2021–August 2023 file uses a different, leisure-time physical-activity instrument. These fields are present in the post-COVID full-feature CSV, but they are **not** part of the supplied 63-variable pre-COVID missingness list. The post-COVID `PAQ_L` file is targeted to participants aged 18 years and older.

| Exported variable | NHANES source | Definition and levels / values | Unit | Train missing |
|---|---|---|---|---:|
| `moderate_leisure_activity_frequency` | `PAD790Q` | Number of moderate-intensity leisure-time activity sessions: `0–180`; `7777` = Refused; `9999` = Don't know. Interpret together with `moderate_leisure_activity_frequency_unit`. | Count per selected time unit | Not supplied |
| `moderate_leisure_activity_frequency_unit` | `PAD790U` | Frequency unit: `D` = Day; `M` = Month; `W` = Week; `Y` = Year. Blank is missing. | Categorical unit code | Not supplied |
| `moderate_leisure_activity_minutes` | `PAD800` | Duration of moderate leisure-time activity per occasion: numeric public-file values `1–720`; `7777` = Refused; `9999` = Don't know. | Minutes per occasion | Not supplied |
| `vigorous_leisure_activity_frequency` | `PAD810Q` | Number of vigorous-intensity leisure-time activity sessions: `0–200`; `7777` = Refused; `9999` = Don't know. Interpret together with `vigorous_leisure_activity_frequency_unit`. | Count per selected time unit | Not supplied |
| `vigorous_leisure_activity_frequency_unit` | `PAD810U` | Frequency unit: `D` = Day; `M` = Month; `W` = Week; `Y` = Year. Blank is missing. | Categorical unit code | Not supplied |
| `vigorous_leisure_activity_minutes` | `PAD820` | Duration of vigorous leisure-time activity per occasion: numeric public-file values `1–900`; `7777` = Refused; `9999` = Don't know. | Minutes per occasion | Not supplied |
| `sedentary_activity_minutes_per_day` | `PAD680` | Usual daily sitting time, excluding sleep: numeric public-file values `0–1380`; `7777` = Refused; `9999` = Don't know. | Minutes/day | Not supplied |

The frequency quantity and frequency unit are a pair. For example, a value of 3 with unit `W` means three sessions per week; a value of 3 with unit `M` means three sessions per month. Do not model the quantity alone as if it were already “times per week.” The time-per-occasion fields are reported as minutes in the released variables. NHANES advises checking unusually large reported durations; values at or above 24 hours are excluded by the questionnaire's hard edits.


### 5.9 Explicit code-to-meaning tables for coded variables

This section is intended to let an analyst interpret the values printed by `train[var].unique()`. The tables give the **meaning of each source code**, not merely the observed order in which values happened to appear in the training data. A source-defined code may be absent from this particular training sample and still be a valid code in the NHANES codebook.

**Do not apply one global rule to codes 7 and 9.** Their meanings depend on the variable. For example, in `race_ethnicity_code`, 7 means “Other race, including multiracial”; in some questionnaire variables, 7 means “Refused”. Likewise, 9 can be a valid frequency category in one variable and “Don't know” in another. Recode special values variable by variable.

#### `sex_code` — `RIAGENDR`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Male | Valid nominal category |
| 2 | Female | Valid nominal category |
| `NaN` | Missing | Missing |

The NHANES SAS label for `RIAGENDR` is “Gender”; the public-use codes are 1 = Male and 2 = Female. Thus your observed values `[2, 1]` mean Female and Male, respectively. This is nominal, not a numeric scale. Source: [P_DEMO codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `race_ethnicity_code` — `RIDRETH3`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Mexican American | Valid nominal category |
| 2 | Other Hispanic | Valid nominal category |
| 3 | Non-Hispanic White | Valid nominal category |
| 4 | Non-Hispanic Black | Valid nominal category |
| 6 | Non-Hispanic Asian | Valid nominal category |
| 7 | Other race, including multiracial | Valid nominal category |
| `NaN` | Missing | Missing |

Code 5 is not used in `RIDRETH3`. Your observed six values are exactly the six released categories. In particular, **do not recode 7 as refused or missing**. Source: [P_DEMO codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `education_level_code` — `DMDEDUC2`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Less than 9th grade | Valid ordered level |
| 2 | 9th–11th grade, including 12th grade without diploma | Valid ordered level |
| 3 | High-school graduate/GED or equivalent | Valid ordered level |
| 4 | Some college or Associate of Arts degree | Valid ordered level |
| 5 | College graduate or above | Valid ordered level |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Not released / not asked / missing | Missing |

This is **ordinal categorical**: the five education levels have a natural order, but the numerical gaps between codes are not equal educational increments. Your observed code 9 is “Don't know”, not a ninth education category. This item is released for adults aged 20 years and older, which explains some structural missingness. Source: [P_DEMO codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `marital_status_code` — `DMDMARTZ`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Married / living with partner | Valid nominal category |
| 2 | Widowed / divorced / separated | Valid nominal category |
| 3 | Never married | Valid nominal category |
| 77 | Refused | Recode to missing |
| 99 | Don't know | Recode to missing |
| `NaN` | Not released / not asked / missing | Missing |

This variable is **nominal**, not ordinal. NHANES releases it for adults aged 20 years and older and collapses the original marital categories into these three public categories. Source: [P_DEMO codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `survey_stratum` — `SDMVSTRA`

| Value / range | NHANES meaning | Treatment |
|---|---|---|
| 149–172 | Masked variance pseudo-stratum identifiers in the 2017–March 2020 pre-pandemic file | Nominal survey-design ID; not an ordered measurement |
| `NaN` | Missing | Should be absent in the current exported analytic sample |

The 2017–March 2020 file contains 24 masked variance strata. A stratum number is only an identifier; stratum 172 is not “greater” in a quantitative sense than stratum 149. Your diagnostic may call this variable numeric because it has more than ten distinct values, but its analytical type is a survey-design grouping identifier. Source: [P_DEMO codebook and analytic notes](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `survey_psu` — `SDMVPSU`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Masked variance pseudo-PSU identifier | Nominal survey-design ID |
| 2 | Masked variance pseudo-PSU identifier | Nominal survey-design ID |
| 3 | Masked variance pseudo-PSU identifier | Nominal survey-design ID |
| `NaN` | Missing | Should be absent in the current exported analytic sample |

The NHANES file documents one to three PSU codes within the masked design. The values `[1, 2, 3]` are **not** a scale and should not be interpreted as low/medium/high. Use PSU together with the stratum and the appropriate fasting subsample weight for survey-design estimation. Source: [P_DEMO codebook and analytic notes](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm).

#### `doctor_diagnosed_diabetes_code` — `DIQ010`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 3 | Borderline | Valid nominal response; do not merge with No automatically |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Missing | Missing |

Your observed value 3 means Borderline, not a numeric severity level. Source: [P_DIQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DIQ.htm).

#### `ever_told_prediabetes_code` — `DIQ160`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Missing / not asked by age or questionnaire routing | Missing |

Your observed 1, 2, and 9 values mean Yes, No, and Don't know. This item is targeted to participants aged 12 years and older; values can be missing for younger participants or according to routing. Source: [P_DIQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DIQ.htm).

#### `currently_taking_insulin_code` — `DIQ050`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Not asked due to diabetes-questionnaire routing / missing | Missing |

Your observed values 1 and 2 mean Yes and No. A `NaN` here must not automatically be interpreted as No: NHANES routes this question based on previous diabetes responses. Source: [P_DIQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DIQ.htm).

#### `currently_taking_diabetes_pills_code` — `DIQ070`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Not asked due to diabetes-questionnaire routing / missing | Missing |

Your observed value 9 means Don't know, not “category 9”. Missingness is also affected by the questionnaire's diabetes-history routing. Source: [P_DIQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DIQ.htm).

#### Yes/no physical-activity fields

The following five variables have the same NHANES response convention in the 2017–March 2020 physical-activity questionnaire:

| Variable | NHANES source | 1 | 2 | 7 | 9 |
|---|---|---|---|---|---|
| `vigorous_work_activity_code` | `PAQ605` | Yes | No | Refused | Don't know |
| `moderate_work_activity_code` | `PAQ620` | Yes | No | Refused | Don't know |
| `walk_or_bicycle_transportation_code` | `PAQ635` | Yes | No | Refused | Don't know |
| `vigorous_recreational_activity_code` | `PAQ650` | Yes | No | Refused | Don't know |
| `moderate_recreational_activity_code` | `PAQ665` | Yes | No | Refused | Don't know |

These are nominal categorical variables. Your unique-value output may show only a subset of the source-defined codes (for example, 1 and 2, or 1, 2, and 9). Do not assume a code that is absent from the training sample is invalid in the codebook. Source: [P_PAQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_PAQ.htm).

#### Physical-activity days-per-week fields

These are **discrete numeric counts**, not nominal categories. They have a meaningful quantity (days in a typical week) and a natural order. The numeric count is 1–7; the 77/99 values are response-status codes, not counts.

| Variable | NHANES source | 1–7 | 77 | 99 | `NaN` |
|---|---|---|---|---|---|
| `vigorous_work_activity_days` | `PAQ610` | Number of days/week | Refused | Don't know | Not answered / skip pattern |
| `moderate_work_activity_days` | `PAQ625` | Number of days/week | Refused | Don't know | Not answered / skip pattern |
| `transportation_activity_days` | `PAQ640` | Number of days/week | Refused | Don't know | Not answered / skip pattern |
| `vigorous_recreational_activity_days` | `PAQ655` | Number of days/week | Refused | Don't know | Not answered / skip pattern |
| `moderate_recreational_activity_days` | `PAQ670` | Number of days/week | Refused | Don't know | Not answered / skip pattern |

For example, `vigorous_work_activity_days = 5` means five days in a typical week, not category number five. If the preceding yes/no question was No, the follow-up is normally skipped; do not fill that skip with zero unless your chosen derived-feature definition deliberately interprets a “No” as zero days and documents that transformation. Source: [P_PAQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_PAQ.htm).

#### Activity-duration and sedentary-time special codes

The following duration fields are numeric measurements, not category codes. Their special values must be removed from the numeric scale before analysis.

| Variables | NHANES source fields | Numeric measurement | Special values |
|---|---|---|---|
| `vigorous_work_activity_minutes` | `PAD615` | Minutes on a typical day | 7777 = Refused; 9999 = Don't know |
| `moderate_work_activity_minutes` | `PAD630` | Minutes on a typical day | 7777 = Refused; 9999 = Don't know |
| `transportation_activity_minutes` | `PAD645` | Minutes on a typical day | 7777 = Refused; 9999 = Don't know |
| `vigorous_recreational_activity_minutes` | `PAD660` | Minutes on a typical day | 7777 = Refused; 9999 = Don't know |
| `moderate_recreational_activity_minutes` | `PAD675` | Minutes on a typical day | 7777 = Refused; 9999 = Don't know |
| `sedentary_activity_minutes_per_day` | `PAD680` | Minutes sitting on a typical day | 7777 = Refused; 9999 = Don't know |

The activity-duration questions permit interviewers to record a duration expressed as minutes or hours, while the public-use field labels and codebook tables describe the variables as minutes. Do not apply an additional hours-to-minutes conversion to the released numeric column unless you have verified that the raw values in your particular file are still in hours. NHANES codebook hard edits restrict activity durations to under 24 hours. Source: [P_PAQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_PAQ.htm).

#### `smoked_100_cigarettes_lifetime_code` — `SMQ020`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Missing / not asked | Missing |

This is a yes/no history field, not a numeric quantity. Source: [P_SMQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_SMQ.htm).

#### `current_cigarette_smoking_code` — `SMQ040`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Every day | Valid ordered response |
| 2 | Some days | Valid ordered response |
| 3 | Not at all | Valid ordered response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Missing / not asked by routing | Missing |

This is an ordered categorical response (daily → some days → not at all), but the distance between levels is not a measured numeric interval. Source: [P_SMQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_SMQ.htm).

#### `ever_consumed_alcohol_code` — `ALQ111`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1 | Yes | Valid nominal response |
| 2 | No | Valid nominal response |
| 7 | Refused | Recode to missing |
| 9 | Don't know | Recode to missing |
| `NaN` | Missing / not asked | Missing |

This is a yes/no history response. Source: [P_ALQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_ALQ.htm).

#### `alcohol_use_frequency_code` — `ALQ121`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 0 | Never in the last year | Valid ordered frequency category |
| 1 | Every day | Valid ordered frequency category |
| 2 | Nearly every day | Valid ordered frequency category |
| 3 | 3–4 times a week | Valid ordered frequency category |
| 4 | 2 times a week | Valid ordered frequency category |
| 5 | Once a week | Valid ordered frequency category |
| 6 | 2–3 times a month | Valid ordered frequency category |
| 7 | Once a month | Valid ordered frequency category |
| 8 | 7–11 times in the last year | Valid ordered frequency category |
| 9 | 3–6 times in the last year | Valid ordered frequency category |
| 10 | 1–2 times in the last year | Valid ordered frequency category |
| 77 | Refused | Recode to missing |
| 99 | Don't know | Recode to missing |
| `NaN` | Missing / routed out | Missing |

**This variable is categorical despite having more than ten unique values** when the two nonresponse codes are present. The values are response labels, not a continuous frequency count. The source coding increases from more frequent to less frequent responses across 1–10, with 0 reserved for never; don't interpret the raw code as a linear number of drinking days. Source: [P_ALQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_ALQ.htm).

#### `average_alcoholic_drinks_per_day` — `ALQ130`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 1–13 | Reported average number of drinks on days when the respondent drank (values below one were entered as 1) | Discrete numeric count |
| 15 | 15 drinks or more | Top-coded upper category; not exactly 15 |
| 777 | Refused | Recode to missing |
| 999 | Don't know | Recode to missing |
| `NaN` | Missing / routed out | Missing |

This is a discrete count-like amount, not a nominal category. Treat 15 as top-coded (15 or more), and remove 777/999 from the numeric scale. The source codebook's released frequency table lists values 1–13 and 15; do not invent a level 14 if it is not present in the release. Source: [P_ALQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_ALQ.htm).

#### `days_with_4_or_5_drinks_past_year` — `ALQ142`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 0 | Never in the last year | Valid ordered frequency category |
| 1 | Every day | Valid ordered frequency category |
| 2 | Nearly every day | Valid ordered frequency category |
| 3 | 3–4 times a week | Valid ordered frequency category |
| 4 | 2 times a week | Valid ordered frequency category |
| 5 | Once a week | Valid ordered frequency category |
| 6 | 2–3 times a month | Valid ordered frequency category |
| 7 | Once a month | Valid ordered frequency category |
| 8 | 7–11 times in the last year | Valid ordered frequency category |
| 9 | 3–6 times in the last year | Valid ordered frequency category |
| 10 | 1–2 times in the last year | Valid ordered frequency category |
| 77 | Refused | Recode to missing |
| 99 | Don't know | Recode to missing |
| `NaN` | Missing / routed out | Missing |

Despite the current exported name containing the word `days`, `ALQ142` is a **frequency response category**, not a literal integer count of calendar days. Treat it as ordered categorical. For clearer interpretation, consider renaming it in a future data-preparation revision to `frequency_4_or_5_plus_drinks_code` (do not rename it in a CSV without updating the downstream code). NHANES displays the question threshold according to the survey's sex-specific wording. Source: [P_ALQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_ALQ.htm).

#### `weekday_sleep_hours` — `SLD012` and `weekend_sleep_hours` — `SLD013`

| Value | NHANES meaning | Treatment |
|---:|---|---|
| 2 | Less than 3 hours | Bottom-coded numeric interval |
| 3–13.5 | Reported number of hours (released in half-hour increments) | Numeric measure |
| 14 | 14 hours or more | Top-coded numeric interval |
| `NaN` | Missing | Missing |

These fields are numeric sleep-duration measures with censored end categories. In particular, 2 does **not** mean exactly two hours, and 14 does **not** mean exactly fourteen hours. Treating them as ordinary exact-valued continuous measurements introduces approximation at both tails. Source: [P_SLQ codebook](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_SLQ.htm).

### 5.10 Data-type decision: more than ten unique values does not mean numeric

The number of unique values is a description of observed cardinality. It does not establish the statistical measurement level. Use the meaning of the field and the NHANES codebook.

| Variable / group | Correct analytical type | Why |
|---|---|---|
| `participant_id` | Identifier (integer/string storage) | Sequence number; arbitrary label, not a measurement. Keep for joins/audits but exclude from model features. |
| `survey_period` | Categorical label | In a single-period file it is constant and should be dropped from predictors. If periods are pooled, retain as a categorical period indicator. |
| `homa_ir` | Continuous numeric outcome | Primary regression target; not an input feature when predicting itself. |
| `fasting_subsample_weight` | Positive numeric survey weight | Design/estimation weight, not an ordinary clinical predictor. |
| `survey_stratum`, `survey_psu` | Nominal survey-design identifiers | Numeric-looking codes identify sampling groups; they are neither measured nor ordered. |
| `sex_code`, `race_ethnicity_code`, `marital_status_code` | Nominal categorical | The codes identify labels without a quantitative order. |
| `education_level_code` | Ordinal categorical | Education levels have a natural order; code spacing is not an interval scale. |
| `doctor_diagnosed_diabetes_code`, `ever_told_prediabetes_code`, medication-use codes | Nominal categorical | Yes/No/Borderline/Refused/Don't know response codes. |
| Physical-activity yes/no fields | Nominal categorical | Activity presence/absence responses, not amounts. |
| Physical-activity days fields | Discrete numeric counts | 1–7 days/week is a count; 77/99 are nonresponse codes. |
| Physical-activity minutes and sedentary-time fields | Numeric duration | The released measures are numeric durations; 7777/9999 are special response codes. |
| `smoked_100_cigarettes_lifetime_code`, `ever_consumed_alcohol_code` | Nominal categorical | Binary history responses with field-specific nonresponse codes. |
| `current_cigarette_smoking_code` | Ordered categorical | Every day, some days, not at all; categories are ordered but not equally spaced. |
| `alcohol_use_frequency_code`, `days_with_4_or_5_drinks_past_year` | Ordered categorical | Their 0–10 codes are frequency labels. They are categorical even with more than ten observed unique values after special codes are included. |
| `average_alcoholic_drinks_per_day` | Discrete numeric count with top-code | 1–13 are counts; 15 means 15 or more; 777/999 are nonresponse values. |
| `age_years` | Discrete numeric measure | Age in whole years, with 80 representing 80 years or older. |
| `family_income_to_poverty_ratio` | Numeric ratio | Continuous ratio scale, with 5 representing 5 or more. |
| Fasting duration hours/minutes | Numeric duration | Actual elapsed time components; combine consistently if a single duration feature is needed. |
| `weekday_sleep_hours`, `weekend_sleep_hours` | Numeric duration with bottom/top coding | Most values are numeric hours, but 2 and 14 represent intervals (<3 and ≥14). |
| Body measurements, blood pressure, pulse, HbA1c, and lipid measures | Numeric continuous measurements | Their values represent physical or laboratory quantities with stated units. |
| Derived mean blood pressure/pulse fields | Numeric derived measurements | Means of available repeated readings; each participant's mean may use a different number of readings. |

**Conclusion:** Do **not** label every variable with more than ten unique values as numeric. Your own output gives at least two counterexamples: `survey_stratum` can have 24 unique values and is still a nominal design ID; `alcohol_use_frequency_code` can have more than ten values and is still a coded ordinal response. Conversely, a field with fewer than ten unique values can be numeric: a days-per-week variable with values 1–7 is a discrete count.

A more defensible rule is:

- **Identifier:** numeric or string representation, but not a model feature.
- **Nominal category:** labels with no natural order.
- **Ordinal category:** ordered labels, not assumed to have equal spacing.
- **Discrete numeric:** counts or integer measurements with a meaningful arithmetic interpretation.
- **Continuous numeric:** quantities measured on a scale.
- **Design field:** survey weight, stratum, or PSU; retain for correct survey analysis, not as ordinary predictor by default.
- **Outcome:** the variable being predicted; never include it in the predictor matrix.

### 5.11 Practical recoding rules before modelling

1. Preserve a raw copy of every NHANES column.
2. Apply field-specific nonresponse recoding only. For the fields documented above, examples include 7/9, 77/99, 777/999, and 7777/9999. Do not globally replace these values across all columns.
3. Do not one-hot encode survey strata/PSUs as ordinary clinical features. Retain them for survey-design methods.
4. Keep `participant_id` outside the predictor matrix and retain it only for record tracking.
5. Drop `survey_period` from a single-period training matrix because it has no variation. Keep it as a categorical label only in a pooled-period design.
6. Keep `homa_ir` in the target vector (`y`) only.
7. Decide explicitly how top-/bottom-coded values are handled: age 80+, poverty ratio 5+, sleep <3 / ≥14 hours, and ALQ130 15+ are not exact measurements at those boundary codes.
8. For yes/no follow-up questions, distinguish a true “No” from a skipped question. A missing activity-days value after an answer of “No” is not ordinary item nonresponse.
9. Apply imputation, encoding, scaling, feature selection, and other fitted transformations on the training partition only; apply the fitted transformations to the test partition.
10. Recalculate unique-value counts after special-code recoding, but do not let the count determine the measurement level.

The definitions and response mappings above use the public-use 2017–March 2020 NHANES documentation for the pre-COVID variables represented in the supplied output. For post-COVID data, consult the corresponding August 2021–August 2023 codebook before carrying a mapping over. The notebook does not harmonize all questionnaire items across periods.

## 6. Interpreting the supplied training missingness

The percentages below should not be treated as a pure measure of respondent refusal or data-collection failure. NHANES variables have different target ages and questionnaire routing.

1. **Education and marital status:** `DMDEDUC2` and `DMDMARTZ` are adult variables for participants aged 20 years and older. Their missingness can therefore reflect age-based ineligibility.
2. **Physical activity, smoking, and alcohol:** The pre-COVID adult physical-activity, cigarette-smoking, and alcohol questions are generally targeted to adults aged 18 years and older. Participants outside the eligible age range contribute structural missingness.
3. **Follow-up activity fields:** Days and minutes are collected only after the relevant screening question and follow NHANES skip logic. A large missing percentage in a follow-up field does not mean that every blank is an unknown activity duration.
4. **Diabetes medication fields:** Insulin and diabetes-pill questions are asked only for participants routed into the relevant diabetes-questionnaire section. Their high missingness is expected to include structural skips.
5. **Alcohol frequency and quantity:** Alcohol questions are routed based on previous responses. For example, a participant reporting no alcohol use can have no response to later quantity/frequency items by design.
6. **Continuous examination/laboratory fields:** Missingness may reflect eligibility, inability to obtain a measurement, specimen availability, or laboratory-specific release rules. It should still be investigated before modelling.

The training missingness figures were calculated or supplied separately from the NHANES codebook frequencies. They describe the supplied training partition, not the entire NHANES source files. The current notebook does not compute a train/test missingness report.

**Recommended data-cleaning rule:** Preserve the original raw-coded columns. Create explicit cleaned versions in a later preprocessing pipeline by mapping the documented refusal/don't-know codes to missing values, and separately identify structural skips where possible. Do not convert every blank to “No”, and do not convert every missing follow-up to zero. A blank activity-duration field after a “No” answer is not equivalent to zero observed minutes unless the analysis defines and justifies that transformation.

## 7. Output CSV files

The notebook writes these files to `MERGED_DATA/`:

| CSV file | Period | Strategy | Columns |
|---|---|---|---:|
| `pre_covid.csv` | 2017–March 2020 | Strategy 1: demographics + questionnaires + examination + selected non-target laboratory predictors | 63 |
| `pre_covid_demography_questionnaire.csv` | 2017–March 2020 | Strategy 2: demographics + questionnaires | 42 |
| `post_covid.csv` | August 2021–August 2023 | Strategy 1 | 54 |
| `post_covid_demography_questionnaire.csv` | August 2021–August 2023 | Strategy 2 | 33 |

The notebook's reported creation counts are 4,625 pre-COVID HOMA-IR participants and 3,483 post-COVID HOMA-IR participants. These are the notebook's saved-dataset counts, not train/test partition sizes.

Both strategies within a period are built from the same HOMA-IR participant list. The full-feature strategy adds body measurements, blood pressure, HbA1c, HDL, triglycerides/LDL, and total cholesterol. The reduced strategy does not include those additional examination and laboratory predictor components.

## 8. Important cross-period comparability note

The pre-COVID physical-activity variables in Section 5.4 are from `P_PAQ` and capture work activity, transport activity, and recreational activity. The August 2021–August 2023 `PAQ_L` questionnaire uses different leisure-time activity fields (including frequency and frequency-unit variables) alongside sedentary time. The post-COVID notebook therefore maps these fields to separate names such as `moderate_leisure_activity_frequency`, `moderate_leisure_activity_frequency_unit`, and `vigorous_leisure_activity_minutes`.

Do **not** treat pre-COVID work/transport/recreation measures and post-COVID leisure-time measures as identical variables merely because they refer generally to physical activity. Any temporal comparison should first establish a defensible common construct, compatible measurement scale, and appropriate harmonization strategy. The notebook preserves the distinct post-COVID names instead of claiming item-level equivalence.

## 9. Merge and validation procedure

- `SEQN` is the merge key in each NHANES component and is renamed to `participant_id` in the exported CSVs.
- XPT columns are standardized to uppercase before selecting variables.
- Each source file is checked for a valid, non-missing `SEQN` and duplicate participant IDs.
- Component merges use left joins with one-to-one validation, preserving the eligible HOMA-IR sample when optional predictors are missing.
- The insulin and glucose files are inner-joined first because both measurements are required to calculate HOMA-IR.
- Fasting weights are checked across the insulin and glucose files.
- The two predictor strategies are checked to contain the same participant IDs within each period.
- The notebook checks that exported HOMA-IR is finite, fasting weights are positive, survey-design fields are present, and raw insulin/glucose columns are absent.
- Missing values are retained. The notebook does not impute, remove complete cases, apply a general age filter, recode questionnaire sentinel values, or create train/test splits.
- The notebook calculates the means of the available blood-pressure/pulse readings but retains the individual readings as separate columns.

## 10. Train/test handling for subsequent modelling

When creating a training and test partition from one of the exported CSVs:

1. Split participants/rows, not columns. The train and test partitions must retain the same variable definitions and compatible column schema.
2. Keep `participant_id` for tracking and audit, but do not use it as a predictive feature.
3. Keep `homa_ir` as the outcome. Do not include it in the predictor matrix.
4. Do not include fasting insulin or fasting glucose as predictors; they are used to calculate HOMA-IR and have already been excluded from the exported CSVs.
5. Fit imputation, encoding, scaling, feature selection, and any other learned preprocessing on the training partition only. Apply the fitted transformations to the test partition without refitting.
6. Calculate and report missingness separately in train and test. Large train/test differences should be investigated, especially for variables with NHANES age restrictions and conditional skip patterns.
7. Treat the fasting weight, survey stratum, and PSU as survey-design information. Whether and how to use the weight in predictive model fitting is a separate methodological decision; do not automatically treat the sampling weight or design IDs as ordinary clinical predictors.
8. Keep pre-COVID and post-COVID periods separate unless a later analysis explicitly harmonizes the survey designs, measures, and weight handling.

## 11. Run the preparation notebook

From the repository root, install the notebook's required packages:

```bash
pip install --upgrade pandas numpy
```

Open `prepare_nhanes_datasets.ipynb` in Jupyter Notebook or JupyterLab, restart the kernel, and run all cells. The notebook contains the imports, mappings, functions, checks, and file-writing steps.

## 12. NHANES documentation and methodological references

The codebook links below are the primary source for the variable labels, target ages, response codes, and measurement units. Use the codebook for the relevant survey period when working with post-COVID variables.

### Pre-COVID: 2017–March 2020

1. [Demographics and sample weights (P_DEMO)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DEMO.htm)
2. [Body measures (P_BMX)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_BMX.htm)
3. [Blood pressure - oscillometric (P_BPXO)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_BPXO.htm)
4. [Fasting questionnaire (P_FASTQX)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_FASTQX.htm)
5. [Diabetes questionnaire (P_DIQ)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_DIQ.htm)
6. [Physical activity questionnaire (P_PAQ)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_PAQ.htm)
7. [Smoking - cigarette use (P_SMQ)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_SMQ.htm)
8. [Alcohol use (P_ALQ)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_ALQ.htm)
9. [Sleep disorders (P_SLQ)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_SLQ.htm)
10. [Glycohemoglobin (P_GHB)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_GHB.htm)
11. [HDL cholesterol (P_HDL)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_HDL.htm)
12. [LDL cholesterol and triglycerides (P_TRIGLY)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_TRIGLY.htm)
13. [Total cholesterol (P_TCHOL)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_TCHOL.htm)
14. [Insulin (P_INS)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_INS.htm)
15. [Plasma fasting glucose (P_GLU)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/P_GLU.htm)

### Post-COVID: August 2021–August 2023

1. [Demographics and sample weights (DEMO_L)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DEMO_L.htm)
2. [Physical activity questionnaire (PAQ_L)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/PAQ_L.htm)
3. [Insulin (INS_L)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/INS_L.htm)
4. [Plasma fasting glucose (GLU_L)](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/GLU_L.htm)

### Survey methods and HOMA

- [NHANES Analytic Guidelines](https://wwwn.cdc.gov/nchs/nhanes/analyticguidelines.aspx)
- Matthews, D. R., Hosker, J. P., Rudenski, A. S., Naylor, B. A., Treacher, D. F., & Turner, R. C. (1985). *Homeostasis model assessment: insulin resistance and beta-cell function from fasting plasma glucose and insulin concentrations in man*. Diabetologia, 28, 412–419. [PubMed record](https://pubmed.ncbi.nlm.nih.gov/3899825/)

---

**Documentation note:** This file documents the current data-preparation notebook and the pre-COVID full-feature training missingness summary supplied for it. It does not claim that test-set missingness has been calculated, that a train/test split already exists in the repository, or that the pre- and post-COVID questionnaire instruments are fully interchangeable.
