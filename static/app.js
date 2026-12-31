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

  async function readApiResponse(response) {
    const rawBody = await response.text();
    if (!rawBody || !rawBody.trim()) {
      throw new Error(
        "The API returned an empty response (HTTP " + response.status + "). " +
        "The serverless function may have failed before FastAPI started. " +
        "Check the deployment runtime logs and /api/health."
      );
    }
    let data;
    try {
      data = JSON.parse(rawBody);
    } catch (error) {
      const readableBody = rawBody
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 220);
      throw new Error(
        "The API returned a non-JSON response (HTTP " + response.status + "). " +
        (readableBody || "No readable error details were returned.") +
        " Check Vercel function logs."
      );
    }
    if (!response.ok) {
      throw new Error(
        (data && (data.detail || data.message)) ||
        ("The API request failed with HTTP " + response.status + ".")
      );
    }
    return data;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2800);
  }


  function setupLogoFocus() {
    const art = $(".hero-centered .hero-art");
    if (!art) return;
    let releaseTimer = null;
    const focus = () => {
      window.clearTimeout(releaseTimer);
      art.classList.add("is-focused");
    };
    const release = () => {
      window.clearTimeout(releaseTimer);
      releaseTimer = window.setTimeout(() => {
        art.classList.remove("is-focused");
      }, 2800);
    };
    art.addEventListener("pointerenter", focus);
    art.addEventListener("pointerleave", release);
    art.addEventListener("focusin", focus);
    art.addEventListener("focusout", release);
  }

  function setupReveals() {
    const elements = Array.from(document.querySelectorAll(".reveal"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      elements.forEach(element => element.classList.add("is-visible"));
      return;
    }

    let observer;
    try {
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      }, { threshold: 0.01, rootMargin: "0px 0px 120px 0px" });

      elements.forEach(element => observer.observe(element));
      document.documentElement.classList.add("reveal-motion-enabled");
    } catch (error) {
      if (observer) observer.disconnect();
      document.documentElement.classList.remove("reveal-motion-enabled");
      elements.forEach(element => element.classList.add("is-visible"));
      console.error("Scroll reveal animations were disabled safely:", error);
    }
  }



  function setupAmbient() {
    const layer = $("#ambient");
    if (!layer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const narrowViewport = window.matchMedia("(max-width: 680px)").matches;
    const touchViewport = window.matchMedia("(pointer: coarse)").matches;
    const mediumViewport = window.matchMedia("(max-width: 980px)").matches;
    const baseParticleCount = narrowViewport ? 4 : touchViewport || mediumViewport ? 6 : 12;
    const particleCount = Math.round(baseParticleCount * 1.75);
    const images = [
      "/IMAGES/background_rbc_1.png",
      "/IMAGES/background_rbc_2.png",
      "/IMAGES/background_rbc_3.png",
      "/IMAGES/background_rbc_4.png",
      "/IMAGES/background_rbc_5.png"
    ];
    const particles = document.createDocumentFragment();

    for (let index = 0; index < particleCount; index += 1) {
      const particle = document.createElement("span");
      particle.className = "rbc-particle";
      const baseSize = narrowViewport ? 28 + Math.random() * 20 : 34 + Math.random() * 26;
      const size = baseSize * 2;
      particle.style.setProperty("--size", size.toFixed(0) + "px");
      particle.style.setProperty("--start-x", (Math.random() * 96 - 5).toFixed(1) + "vw");
      particle.style.setProperty("--start-y", (8 + Math.random() * 84).toFixed(1) + "vh");
      particle.style.setProperty("--duration", (56 + Math.random() * 26).toFixed(0) + "s");
      particle.style.setProperty("--delay", (-Math.random() * 76).toFixed(1) + "s");
      particle.style.backgroundImage = "url('" + images[index % images.length] + "')";
      particles.appendChild(particle);
    }
    layer.appendChild(particles);

    const updateVisibility = () => {
      document.body.classList.toggle("ambient-motion-paused", document.hidden);
    };
    document.addEventListener("visibilitychange", updateVisibility, { passive: true });
    updateVisibility();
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
      if (!Number.isFinite(sleep) || sleep < 3 || sleep > 13.5) {
        throw new Error("For the middle sleep category, enter a value from 3 to 13.5 hours.");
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
      const result = await readApiResponse(response);
      if (!result || result.status !== "ok" || !Number.isFinite(Number(result.probability_percent))) {
        throw new Error("The prediction response did not contain a valid model estimate. Check /api/health and the function logs.");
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

  let plotlyLoadingPromise = null;

  function loadPlotly() {
    if (window.Plotly) return Promise.resolve();
    if (plotlyLoadingPromise) return plotlyLoadingPromise;
    plotlyLoadingPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.plot.ly/plotly-2.35.2.min.js";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        plotlyLoadingPromise = null;
        reject(new Error("Plotly could not be loaded."));
      };
      document.head.appendChild(script);
    });
    return plotlyLoadingPromise;
  }

  function setupChartsWhenNearViewport() {
    const section = $("#analysis");
    if (!section) return;
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      loadPlotly()
        .then(() => renderCharts())
        .catch(error => {
          console.error("Analysis charts could not be loaded:", error);
          showToast("Analysis charts are temporarily unavailable. Please refresh.");
        });
    };
    if (!("IntersectionObserver" in window)) {
      start();
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        start();
      }
    }, { rootMargin: "700px 0px" });
    observer.observe(section);
  }

  function renderCharts() {
    if (typeof Plotly === "undefined") return;
    const greenScale = ["#b4e89d", "#80d99b", "#56c889", "#36a977", "#23865e", "#176747"];
    const config = { responsive: true, displayModeBar: false, scrollZoom: false };
    const pendingPlots = new Map();
    let chartObserver = null;

    function mountPlot(id, data, layout, plotConfig = config) {
      const target = $("#" + id);
      if (!target || target.dataset.plotState) return;
      const draw = () => {
        if (target.dataset.plotState) return;
        target.dataset.plotState = "loading";
        const responsiveLayout = { ...layout, autosize: true };
        Plotly.newPlot(target, data, responsiveLayout, plotConfig)
          .then(() => { target.dataset.plotState = "ready"; })
          .catch(error => {
            delete target.dataset.plotState;
            console.error("Could not render chart " + id + ":", error);
          });
      };
      if (!("IntersectionObserver" in window)) {
        draw();
        return;
      }
      if (!chartObserver) {
        chartObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const render = pendingPlots.get(entry.target);
            pendingPlots.delete(entry.target);
            chartObserver.unobserve(entry.target);
            if (render) render();
          });
        }, { rootMargin: "180px 0px" });
      }
      pendingPlots.set(target, draw);
      chartObserver.observe(target);
    }

    mountPlot("prevalenceChart", [{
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

    mountPlot("shapChart", [{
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
    mountPlot("homaScaleChart", [{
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

    mountPlot("logisticChart", [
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


    mountPlot("numericRelationChart", [{
      type: "bar",
      orientation: "h",
      y: ["BMI", "Age", "Weekday sleep"],
      x: [0.526985, 0.025675, -0.003946],
      marker: { color: ["#78d89b", "#5aa980", "#477e69"], line: { color: "#b8edaa", width: .7 } },
      text: ["r = 0.527", "r = 0.026", "r = −0.004"],
      textposition: "outside",
      cliponaxis: false,
      hovertemplate: "%{y}<br>Weighted Pearson r: %{x:.3f}<extra></extra>"
    }], {
      ...plotBaseLayout(295),
      margin: { l: 112, r: 66, t: 18, b: 42 },
      xaxis: { title: "Weighted Pearson correlation", range: [-.10, .72], gridcolor: "rgba(164,210,172,.1)", zeroline: true, zerolinecolor: "rgba(210,240,210,.3)" },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" }
    }, config);

    mountPlot("educationOutcomeChart", [{
      type: "bar",
      orientation: "h",
      y: ["Less than 9th grade", "9th–11th grade", "High-school / GED", "Some college / AA", "College graduate+"],
      x: [4.051163, 3.840985, 3.744347, 3.581605, 2.852256],
      marker: { color: greenScale.slice(0, 5), line: { color: "#b8edaa", width: .6 } },
      text: ["4.05", "3.84", "3.74", "3.58", "2.85"],
      textposition: "outside",
      cliponaxis: false,
      customdata: [289, 409, 852, 1186, 934],
      hovertemplate: "%{y}<br>Weighted mean HOMA-IR: %{x:.2f}<br>Unweighted n: %{customdata}<extra></extra>"
    }], {
      ...plotBaseLayout(325),
      margin: { l: 145, r: 50, t: 18, b: 42 },
      xaxis: { title: "Weighted mean HOMA-IR", range: [0, 4.8], gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" }
    }, config);

    mountPlot("alcoholOutcomeChart", [{
      type: "bar",
      orientation: "h",
      y: [
        "Every day", "Nearly every day", "3–4 times/week", "2 times/week",
        "Once/week", "Once/month", "2–3 times/month", "3–6 times/year",
        "1–2 times/year", "7–11 times/year"
      ],
      x: [2.198823, 2.375155, 2.774494, 2.926871, 3.580158, 3.494674, 3.251021, 3.565799, 3.804649, 4.579119],
      marker: { color: ["#4e9c72", "#58a77b", "#62b47f", "#6cc286", "#78d89b", "#78d89b", "#78d89b", "#78d89b", "#78d89b", "#78d89b"], line: { color: "#b8edaa", width: .5 } },
      customdata: [123, 134, 221, 243, 239, 229, 431, 313, 344, 185],
      hovertemplate: "%{y}<br>Weighted mean HOMA-IR: %{x:.2f}<br>Unweighted n: %{customdata}<extra></extra>"
    }], {
      ...plotBaseLayout(390),
      margin: { l: 150, r: 26, t: 16, b: 42 },
      xaxis: { title: "Weighted mean HOMA-IR", range: [0, 5.3], gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      yaxis: { autorange: "reversed", gridcolor: "rgba(0,0,0,0)" }
    }, config);

    mountPlot("sexOutcomeChart", [{
      type: "bar",
      x: ["Female", "Male"],
      y: [3.286491, 3.554851],
      marker: { color: ["#72d49a", "#3b9a70"], line: { color: "#b8edaa", width: .8 } },
      text: ["3.29", "3.55"],
      textposition: "outside",
      hovertemplate: "%{x}<br>Weighted mean HOMA-IR: %{y:.2f}<extra></extra>"
    }], {
      ...plotBaseLayout(295),
      yaxis: { title: "Weighted mean HOMA-IR", range: [0, 4.3], gridcolor: "rgba(164,210,172,.1)", zeroline: false },
      xaxis: { gridcolor: "rgba(0,0,0,0)" },
      annotations: [{ x: .5, y: 1.04, xref: "paper", yref: "paper", text: "FDR-adjusted p = 0.183 · not significant", showarrow: false, font: { color: "#a9c1ae", size: 10 } }]
    }, config);
  }

  async function checkHealth() {
    try {
      const response = await fetch("/api/health");
      const data = await readApiResponse(response);
      if (!data.model_ready || !data.smoke_test_passed) {
        showToast("The ensemble is not ready. Check /api/health for the model error.");
        return;
      }
      const alcoholCategories = data.trained_categories?.alcohol_use_frequency_code;
      if (Array.isArray(alcoholCategories)) {
        const supported = new Set(alcoholCategories.map(String));
        Array.from($("#alcoholCode").options).forEach(option => {
          if (option.value === "") return;
          option.disabled = !supported.has(option.value);
          if (!supported.has(option.value) && !option.textContent.includes("not in model")) {
            option.textContent += " — not in model";
          }
          if (supported.has(option.value)) {
            option.textContent = option.textContent.replace(" — not in model", "");
          }
        });
      }
      console.info("Insulin Test model smoke test passed:", data.base_classifier_count, "base classifiers.");
    } catch (error) {
      showToast("The model API is not reachable right now.");
    }
  }

  setupReveals();
  setupLogoFocus();
  setupAmbient();
  setupNav();
  setupChoiceButtons();
  setupBmiCalculator();
  checkHealth();
  setupChartsWhenNearViewport();
})();
