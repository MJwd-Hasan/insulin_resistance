# NHANES Insulin Resistance Research

## Overview
This repository analyzes insulin resistance using NHANES data from two periods:
- **Pre-COVID:** 2017–March 2020
- **Post-COVID:** August 2021–August 2023

The project merges demographic, lifestyle, and lab data to study HOMA-IR (Homeostatic Model Assessment of Insulin Resistance) as a continuous outcome.

## Key Components
1. **Data Sources**  
   - NHANES component files (demographics, lab results, surveys)
   - Merged datasets in `MERGED_DATA/`

2. **HOMA-IR Calculation**  
   $$
   \text{HOMA-IR} = \frac{\text{fasting insulin (µU/mL)} \times \text{fasting glucose (mg/dL)}}{405}
   $$
   - Derived from `LBXIN` and `LBXGLU` lab measurements
   - Excludes records with missing/invalid values

3. **Variables Included**  
   - Demographics (age, race, education)
   - Lifestyle factors (physical activity, sleep, smoking)
   - Lab measurements (glucose, insulin, lipids)
   - Survey responses (diabetes diagnosis, medication use)

## Data Processing
- Cleaned and merged 63+ variables across 2+ million records
- Retained `homa_ir` as the continuous outcome
- Preserved survey weights for population estimation
- Documented missingness patterns (e.g., 15.37% missing in education level)

## Analysis
The notebook provides:
- Variable type summaries
- Missing value distributions
- Baseline statistics for key metrics
- Preparation for predictive modeling
