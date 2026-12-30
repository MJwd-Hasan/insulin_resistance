(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const state = { sex_code: null, education_level_code: null, weekday_sleep_hours: null, bmi_kg_m2: null };
  const form = $("#predictionForm");
  const formError = $("#formError");
  const submitButton = $("#submitButton");
  const resultCard = $("#resultCard");
  const toast = $("#toast");
  let toastTimer;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setupReveals() {
    const elements = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      elements.forEach(element => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const siblings = entry.target.parentElement ? Array.from(entry.target.parentElement.children).filter(node => node.classList.contains("reveal")) : [];
          const index = siblings.indexOf(entry.target);
          entry.target.style.transitionDelay = (Math.max(index, 0) * 75) + "ms";
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -7% 0px" });
    elements.forEach(element => observer.observe(element));
  }

  function setupAmbient() {
    const layer = $("#ambient");
    if (!layer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const images = [1, 2, 3, 4, 5].map(number => "/IMAGES/background_rbc_" + number + ".png");
    for (let index = 0; index < 7; index += 1) {
      const particle = document.createElement("span");
      particle.className = "rbc-particle";
      const size = 34 + Math.random() * 70;
      particle.style.setProperty("--size", size + "px");
      particle.style.setProperty("--start-x", (Math.random() * 98 - 8) + "vw");
      particle.style.setProperty("--start-y", (8 + Math.random() * 84) + "vh");
      particle.style.setProperty("--duration", (42 + Math.random() * 32) + "s");
      particle.style.setProperty("--delay", (-Math.random() * 65) + "s");
      particle.style.backgroundImage = "url('" + images[index % images.length] + "')";
      layer.appendChild(particle);
    }
  }

  function setupNav() {
    const sections = ["home", "analysis", "test-now"].map(id => $("#" + id)).filter(Boolean);
    const links = $$(".nav-link");
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        links.forEach(link => link.classList.toggle("active", link.getAttribute("href") === "#" + entry.target.id));
      });
    }, { rootMargin: "-25% 0px -60% 0px" });
    sections.forEach(section => observer.observe(section));
  }

  function setupChoiceButtons() {
    $$("[data-group][data-value]").forEach(button => {
      button.addEventListener("click", () => {
        const group = button.dataset.group;
        const value = button.dataset.value;
        $$('[data-group="' + group + '"]').forEach(item => item.setAttribute("aria-pressed", String(item === button)));
        if (group === "sex") state.sex_code = Number(value);
        if (group === "education") state.education_level_code = Number(value);
        if (group === "sleep") {
          if (value === "range") {
            $("#sleepRangeField").hidden = false;
            const sleepInput = $("#sleepHours");
            sleepInput.focus();
            state.weekday_sleep_hours = sleepInput.value ? Number(sleepInput.value) : null;
          } else {
            $("#sleepRangeField").hidden = true;
            state.weekday_sleep_hours = Number(value);
          }
        }
      });
    });
    $("#sleepHours").addEventListener("input", event => {
      state.weekday_sleep_hours = event.target.value === "" ? null : Number(event.target.value);
    });
  }

  function setupBmiCalculator() {
    const weightUnit = $("#weightUnit");
    const heightUnit = $("#heightUnit");
    const weightInput = $("#weightValue");
    const bmiValue = $("#bmiValue");
    const bmiStatus = $("#bmiStatus");

    function setBmi(value, message) {
      state.bmi_kg_m2 = Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
      bmiValue.textContent = state.bmi_kg_m2 === null ? "—" : state.bmi_kg_m2.toFixed(1);
      bmiStatus.textContent = message;
    }

    function updateHeightFields() {
      $("#heightCmFields").hidden = heightUnit.value !== "cm";
      $("#heightMFields").hidden = heightUnit.value !== "m";
      $("#heightFtFields").hidden = heightUnit.value !== "ft";
      calculate();
    }

    function calculate() {
      const weightEntered = Number(weightInput.value);
      if (!weightInput.value || !Number.isFinite(weightEntered) || weightEntered <= 0) {
        setBmi(null, "Enter weight and height to calculate");
        return;
      }
      const kg = weightUnit.value === "lb" ? weightEntered * 0.45359237 : weightEntered;
      let heightMetres = NaN;
      if (heightUnit.value === "cm") {
        heightMetres = Number($("#heightCm").value) / 100;
      } else if (heightUnit.value === "m") {
        heightMetres = Number($("#heightM").value);
      } else {
        const feet = Number($("#heightFt").value);
        const inches = Number($("#heightIn").value || 0);
        if ($("#heightFt").value !== "" && feet >= 0 && inches >= 0 && inches < 12) {
          heightMetres = (feet * 12 + inches) * 0.0254;
        }
      }
      if (!Number.isFinite(heightMetres) || heightMetres < 0.5 || heightMetres > 2.5) {
        setBmi(null, "Enter a valid height to calculate");
        return;
      }
      const result = kg / (heightMetres * heightMetres);
      if (!Number.isFinite(result)) {
        setBmi(null, "Check the measurements and try again");
        return;
      }
      setBmi(result, "kg/m² · calculated from your measurements");
    }

    [weightInput, $("#heightCm"), $("#heightM"), $("#heightFt"), $("#heightIn")].forEach(input => input.addEventListener("input", calculate));
    weightUnit.addEventListener("change", calculate);
    heightUnit.addEventListener("change", updateHeightFields);
    updateHeightFields();
  }

  function readPayload() {
    const age = Number($("#ageYears").value);
    const alcohol = $("#alcoholCode").value;
    const sleepSelected = state.weekday_sleep_hours;
    const bmi = state.bmi_kg_m2;
    if (!Number.isInteger(age) || age < 21 || age > 120) throw new Error("This research model is intended for adults aged 21 or older. Enter an age from 21 to 120.");
    if (state.sex_code !== 1 && state.sex_code !== 2) throw new Error("Please select a sex-code option.");
    if (!Number.isInteger(state.education_level_code) || state.education_level_code < 1 || state.education_level_code > 5) throw new Error("Please select an education level.");
    if (!Number.isFinite(bmi)) throw new Error("Please enter weight and height to calculate BMI.");
    if (bmi < 11.9 || bmi > 92.3) throw new Error("The calculated BMI is outside the documented research-data range (11.9–92.3 kg/m²).");
    if (alcohol === "") throw new Error("Please select an alcohol-frequency response category.");
    if (!Number.isFinite(sleepSelected)) throw new Error("Please select a weekday-sleep category.");
    if ($("#sleepRangeField").hidden === false) {
      const sleep = Number($("#sleepHours").value);
      if (!Number.isFinite(sleep) || sleep < 3 || sleep > 13.5 || Math.round(sleep * 2) !== sleep * 2) {
        throw new Error("For the middle sleep category, enter a value from 3 to 13.5 in half-hour increments.");
      }
    }
    if (!$("#insulinConfirm").checked) throw new Error("Please confirm the study eligibility condition. The model excluded current insulin users.");
    return {
      age_years: age,
      sex_code: state.sex_code,
      education_level_code: state.education_level_code,
      bmi_kg_m2: bmi,
      alcohol_use_frequency_code: Number(alcohol),
      weekday_sleep_hours: sleepSelected,
      not_currently_taking_insulin: true
    };
  }

  function showError(message) {
    formError.textContent = message;
    formError.hidden = false;
    formError.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function clearError() {
    formError.textContent = "";
    formError.hidden = true;
  }

  function renderResult(data) {
    const probability = Math.max(0, Math.min(100, Number(data.probability_percent)));
    const positive = Number(data.prediction) === 1;
    $("#resultPercent").textContent = probability.toFixed(1);
    $("#resultImage").src = positive ? "/IMAGES/insulin_resistance_1.png" : "/IMAGES/insulin_resistance_0.png";
    $("#resultImage").alt = positive ? "Illustration for a positive study-defined model classification" : "Illustration for a negative study-defined model classification";
    $("#resultStatus").textContent = positive ? "Above model threshold" : "Below model threshold";
    $("#resultHeadline").textContent = positive ? "Positive study-defined classification" : "Negative study-defined classification";
    $("#resultDescription").textContent = positive
      ? "The ensemble assigned a probability at or above its 0.50 classification threshold for the study-defined HOMA-IR ≥ 2.6 class."
      : "The ensemble assigned a probability below its 0.50 classification threshold for the study-defined HOMA-IR ≥ 2.6 class. This does not rule out insulin resistance.";
    $("#probabilityFill").style.width = probability + "%";
    const guidance = $("#resultGuidance");
    guidance.classList.toggle("positive", positive);
    guidance.innerHTML = positive
      ? "<strong>Next step:</strong> This is not a diagnosis. Consider discussing the result with a qualified healthcare professional. They can decide whether fasting blood tests, including glucose and insulin, are appropriate and interpret any HOMA-IR calculation in clinical context. The 2.6 cut-off is specific to this research workflow."
      : "<strong>Keep the context in mind:</strong> A lower model estimate cannot rule out insulin resistance or replace laboratory testing. Discuss symptoms, concerns, and appropriate testing with a qualified healthcare professional.";
    resultCard.hidden = false;
    resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearError();
    let payload;
    try {
      payload = readPayload();
    } catch (error) {
      showError(error.message);
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Calculating…";
    try {
      const response = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "The model could not complete the estimate.");
      }
      renderResult(result);
    } catch (error) {
      showError(error.message || "Something went wrong. Please try again.");
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'Generate research estimate <span aria-hidden="true">↗</span>';
    }
  });

  function resetFormState() {
    state.sex_code = null;
    state.education_level_code = null;
    state.weekday_sleep_hours = null;
    state.bmi_kg_m2 = null;
    $$("[data-group][data-value]").forEach(button => button.setAttribute("aria-pressed", "false"));
    $("#sleepRangeField").hidden = true;
    $("#bmiValue").textContent = "—";
    $("#bmiStatus").textContent = "Enter weight and height to calculate";
    $("#heightUnit").dispatchEvent(new Event("change"));
    resultCard.hidden = true;
    $("#probabilityFill").style.width = "0";
    clearError();
  }

  $("#resetButton").addEventListener("click", () => {
    window.setTimeout(resetFormState, 0);
  });
  $("#newEstimateButton").addEventListener("click", () => {
    form.reset();
    resetFormState();
    $("#test-now").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function plotBaseLayout(height) {
    return {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: { family: "Special Elite, monospace", color: "#bfd5c4", size: 11 },
      margin: { l: 54, r: 24, t: 20, b: 52 },
      height: height || 300,
      showlegend: false,
      hoverlabel: { bgcolor: "#102c1d", bordercolor: "#6bbd86", font: { color: "#eff9f0" } }
    };
  }

  function renderCharts() {
    if (typeof Plotly === "undefined") return;
    const greenScale = ["#b4e89d", "#80d99b", "#56c889", "#36a977", "#23865e", "#176747"];
    const config = { responsive: true, displayModeBar: false, scrollZoom: false };

    Plotly.newPlot("prevalenceChart", [{
      type: "bar",
      x: ["Pre-COVID", "Post-COVID"],
      y: [45.560673, 43.603060],
      marker: { color: ["#77d99a", "#3da978"], line: { color: "#b9edac", width: 1 } },
      text: ["45.6%", "43.6%"],
      textposition: "outside",
      textfont: { color: "#e8f6e9", size: 13 },
      hovertemplate: "%{x}<br>Weighted prevalence: %{y:.1f}%<extra></extra>"
    }], {
      ...plotBaseLayout(300),
      yaxis: { title: "Weighted prevalence (%)", range: [0, 58], gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      xaxis: { gridcolor: "rgba(0,0,0,0)" }
    }, config);

    Plotly.newPlot("shapChart", [{
      type: "bar",
      orientation: "h",
      y: ["BMI", "Education", "Age", "Sex", "Alcohol frequency", "Weekday sleep"],
      x: [0.572302, 0.109010, 0.091146, 0.068737, 0.057446, 0.012204],
      marker: { color: greenScale, line: { color: "#b8edaa", width: .5 } },
      hovertemplate: "%{y}<br>Aggregated mean |SHAP|: %{x:.3f}<extra></extra>"
    }], {
      ...plotBaseLayout(300),
      margin: { l: 125, r: 20, t: 18, b: 40 },
      xaxis: { title: "Aggregated mean absolute SHAP", gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" }
    }, config);

    const bands = [
      { x0: 0, x1: 1, label: "<1.0", color: "#257f63", detail: "Optimal sensitivity" },
      { x0: 1, x1: 2, label: "1.0–1.9", color: "#579b6d", detail: "Normal range" },
      { x0: 2, x1: 3, label: "2.0–2.9", color: "#b79d53", detail: "Early / mild IR" },
      { x0: 3, x1: 5, label: "3.0–4.9", color: "#b87945", detail: "Moderate IR" },
      { x0: 5, x1: 7, label: "≥5.0", color: "#a95149", detail: "Significant IR" }
    ];
    const shapes = bands.map(band => ({ type: "rect", x0: band.x0, x1: band.x1, y0: 0.18, y1: 0.78, fillcolor: band.color, opacity: .78, line: { color: "rgba(230,245,229,.22)", width: 1 } }));
    shapes.push({ type: "line", x0: 2.6, x1: 2.6, y0: 0.06, y1: 0.92, line: { color: "#eaf7db", width: 3, dash: "dash" } });
    const annotations = bands.map(band => ({ x: (band.x0 + band.x1) / 2, y: .49, text: band.label, showarrow: false, font: { color: "#f2faee", size: 11 } }));
    annotations.push({ x: 2.6, y: .98, text: "2.6 study cut-off", showarrow: false, yanchor: "bottom", font: { color: "#d9f5c7", size: 10 } });
    Plotly.newPlot("homaScaleChart", [{
      type: "scatter",
      x: [0, 7],
      y: [0, 0],
      mode: "markers",
      marker: { opacity: 0, size: 1 },
      hoverinfo: "skip"
    }], {
      ...plotBaseLayout(260),
      margin: { l: 24, r: 24, t: 34, b: 40 },
      xaxis: { range: [0, 7], title: "HOMA-IR (conceptual scale)", gridcolor: "rgba(164,210,172,.1)", zeroline: false, tickvals: [0, 1, 2, 2.6, 3, 5, 7] },
      yaxis: { range: [0, 1], visible: false },
      shapes: shapes,
      annotations: annotations
    }, config);

    Plotly.newPlot("logisticChart", [
      { type: "bar", name: "ROC AUC", x: ["Pre-COVID OOF", "Post-COVID blind test"], y: [79.7047, 80.7266], marker: { color: "#86dfa0" }, hovertemplate: "%{x}<br>ROC AUC: %{y:.1f}%<extra></extra>" },
      { type: "bar", name: "Accuracy", x: ["Pre-COVID OOF", "Post-COVID blind test"], y: [72.1946, 72.6213], marker: { color: "#398e68" }, hovertemplate: "%{x}<br>Accuracy: %{y:.1f}%<extra></extra>" }
    ], {
      ...plotBaseLayout(300),
      barmode: "group",
      yaxis: { title: "Score (%)", range: [0, 95], gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      xaxis: { gridcolor: "rgba(0,0,0,0)" },
      legend: { orientation: "h", y: 1.15, x: 0, font: { color: "#bdd6c3", size: 10 } },
      showlegend: true
    }, config);
  }

  async function checkHealth() {
    try {
      const response = await fetch("/api/health");
      const data = await response.json();
      if (!response.ok || !data.model_artifact_present) showToast("Model artifact not found. Check the deployment bundle.");
    } catch (error) {
      showToast("The model API is not reachable right now.");
    }
  }

  setupReveals();
  setupAmbient();
  setupNav();
  setupChoiceButtons();
  setupBmiCalculator();
  renderCharts();
  checkHealth();
})();
