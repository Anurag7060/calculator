(() => {
  "use strict";

  // ─── DOM refs ───
  const $ = id => document.getElementById(id);
  const exprEl   = $("display-expression");
  const resEl    = $("display-result");
  const displaySec = $("display-section");
  const keypad   = $("keypad");
  const sciPanel = $("sci-panel");
  const convPanel = $("conv-panel");
  const modeTabs = $("mode-tabs");
  const histDrawer = $("history-drawer");
  const histList   = $("history-list");
  const histEmpty  = $("history-empty");
  const btnHistory = $("btn-history");
  const btnTheme   = $("btn-theme");
  const btnClearHist = $("btn-clear-history");

  // Converter DOM refs
  const convCategory = $("conv-category");
  const convUnitFrom = $("conv-unit-from");
  const convUnitTo = $("conv-unit-to");
  const convValFrom = $("conv-val-from");
  const convValTo = $("conv-val-to");
  const convRowFrom = $("conv-from-row");
  const convRowTo = $("conv-to-row");
  const convSwapBtn = $("conv-swap-btn");

  // ─── State ───
  let mode = "standard"; // "standard" | "scientific" | "converter"
  let current = "0";
  let previous = "";
  let operator = "";
  let shouldReset = false;
  let history = JSON.parse(localStorage.getItem("calcx-history") || "[]");

  // Converter state
  let convActiveRow = "from"; // "from" or "to"
  let convVals = { from: "0", to: "0" };

  const convData = {
    length: {
      Meter: 1, Kilometer: 1000, Centimeter: 0.01, Millimeter: 0.001,
      Mile: 1609.344, Yard: 0.9144, Foot: 0.3048, Inch: 0.0254
    },
    weight: {
      Gram: 1, Kilogram: 1000, Milligram: 0.001,
      "Metric Ton": 1e6, Pound: 453.59237, Ounce: 28.349523125
    },
    temperature: {
      Celsius: { toBase: c => c, fromBase: c => c },
      Fahrenheit: { toBase: f => (f - 32) * 5/9, fromBase: c => (c * 9/5) + 32 },
      Kelvin: { toBase: k => k - 273.15, fromBase: c => c + 273.15 }
    },
    volume: {
      Liter: 1, Milliliter: 0.001, "Cubic Meter": 1000,
      Gallon: 3.78541, Quart: 0.946353, Pint: 0.473176, Cup: 0.24, "Fluid Ounce": 0.0295735
    },
    area: {
      "Square Meter": 1, "Square Kilometer": 1e6, Hectare: 10000,
      Acre: 4046.856, "Square Mile": 2.59e6, "Square Foot": 0.092903, "Square Inch": 0.00064516
    },
    speed: {
      "Meter/Second": 1, "Kilometer/Hour": 0.277778,
      "Mile/Hour": 0.44704, Knot: 0.514444
    },
    time: {
      Second: 1, Minute: 60, Hour: 3600, Day: 86400, Week: 604800, Year: 31536000
    },
    data: {
      Byte: 1, Kilobyte: 1024, Megabyte: 1048576, Gigabyte: 1073741824, Terabyte: 1099511627776
    }
  };

  // ─── Theme ───
  const savedTheme = localStorage.getItem("calcx-theme") || "dark";
  if (savedTheme === "light") document.documentElement.setAttribute("data-theme", "light");
  updateThemeIcon();

  btnTheme.addEventListener("click", () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    document.documentElement.setAttribute("data-theme", isLight ? "" : "light");
    localStorage.setItem("calcx-theme", isLight ? "dark" : "light");
    updateThemeIcon();
  });

  function updateThemeIcon() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    $("icon-sun").style.display  = isLight ? "none" : "";
    $("icon-moon").style.display = isLight ? ""     : "none";
  }

  // ─── Mode switching ───
  modeTabs.addEventListener("click", e => {
    const tab = e.target.closest(".mode-tab");
    if (!tab) return;
    modeTabs.querySelectorAll(".mode-tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    
    mode = tab.dataset.mode;
    
    if (mode === "converter") {
      displaySec.classList.add("hidden");
      sciPanel.classList.remove("show");
      convPanel.classList.add("show");
      keypad.classList.add("converter-mode");
      initConverter();
    } else {
      displaySec.classList.remove("hidden");
      convPanel.classList.remove("show");
      sciPanel.classList.toggle("show", mode === "scientific");
      keypad.classList.remove("converter-mode");
      updateDisplay();
    }
  });

  // ─── History ───
  btnHistory.addEventListener("click", () => histDrawer.classList.toggle("open"));
  btnClearHist.addEventListener("click", () => { history = []; saveHistory(); renderHistory(); });

  function saveHistory() { localStorage.setItem("calcx-history", JSON.stringify(history)); }

  function renderHistory() {
    histList.innerHTML = "";
    histEmpty.classList.toggle("hidden", history.length > 0);
    history.slice().reverse().forEach((item) => {
      const li = document.createElement("li");
      li.className = "history-item";
      li.innerHTML = `<div class="expr">${item.expr}</div><div class="res">${item.result}</div>`;
      li.addEventListener("click", () => {
        if (mode === "converter") return; // disabled in converter
        current = String(item.result);
        updateDisplay();
        histDrawer.classList.remove("open");
      });
      histList.appendChild(li);
    });
  }
  renderHistory();

  // ─── Display ───
  function updateDisplay() {
    if (mode === "converter") {
      convValFrom.textContent = formatNumber(convVals.from);
      convValTo.textContent = formatNumber(convVals.to);
      return;
    }
    resEl.textContent = formatNumber(current);
    exprEl.textContent = previous ? `${formatNumber(previous)} ${opSymbol(operator)}` : "";
  }

  function formatNumber(n) {
    if (n === "Error") return n;
    const num = parseFloat(n);
    if (isNaN(num)) return n;
    if (n.endsWith(".") || n.endsWith(".0")) return n;
    if (Math.abs(num) >= 1e15 || (Math.abs(num) < 1e-10 && num !== 0)) return num.toExponential(6);
    const parts = n.split(".");
    if (parts[1]) return parseFloat(parts[0]).toLocaleString("en-US") + "." + parts[1];
    return num.toLocaleString("en-US", { maximumFractionDigits: 10 });
  }

  function opSymbol(op) {
    return { add:"+", subtract:"−", multiply:"×", divide:"÷", pow:"^" }[op] || "";
  }

  function flashResult() {
    if (mode === "converter") return;
    resEl.classList.remove("flash");
    void resEl.offsetWidth;
    resEl.classList.add("flash");
  }

  // ─── Ripple ───
  function ripple(btn, e) {
    const r = document.createElement("span");
    r.className = "ripple";
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    r.style.width = r.style.height = size + "px";
    r.style.left = (e.clientX - rect.left - size/2) + "px";
    r.style.top  = (e.clientY - rect.top  - size/2) + "px";
    btn.appendChild(r);
    r.addEventListener("animationend", () => r.remove());
  }

  // ─── Keypad click ───
  document.addEventListener("click", e => {
    const btn = e.target.closest(".btn");
    if (!btn) return;
    ripple(btn, e);
    const action = btn.dataset.action;
    if (!action) return;
    handleAction(action);
    updateDisplay();
  });

  // ─── Converter Logic ───
  let converterListenersAttached = false;
  function initConverter() {
    populateUnits();
    if (!converterListenersAttached) {
      converterListenersAttached = true;
      convRowFrom.addEventListener("click", () => setActiveConvRow("from"));
      convRowTo.addEventListener("click", () => setActiveConvRow("to"));
      convCategory.addEventListener("change", populateUnits);
      convUnitFrom.addEventListener("change", computeConversion);
      convUnitTo.addEventListener("change", computeConversion);
      convSwapBtn.addEventListener("click", () => {
        const tempU = convUnitFrom.value;
        convUnitFrom.value = convUnitTo.value;
        convUnitTo.value = tempU;
        computeConversion();
      });
    }
    updateDisplay();
  }

  function populateUnits() {
    const cat = convCategory.value;
    const units = Object.keys(convData[cat]);
    convUnitFrom.innerHTML = units.map(u => `<option value="${u}">${u}</option>`).join("");
    convUnitTo.innerHTML = units.map(u => `<option value="${u}">${u}</option>`).join("");
    if (units.length > 1) convUnitTo.selectedIndex = 1;
    convVals = { from: "0", to: "0" };
    setActiveConvRow("from");
    computeConversion();
  }

  function setActiveConvRow(r) {
    convActiveRow = r;
    convRowFrom.classList.toggle("active", r === "from");
    convRowTo.classList.toggle("active", r === "to");
    convVals[convActiveRow] = "0";
    computeConversion();
  }

  function computeConversion() {
    const cat = convCategory.value;
    const fromU = convUnitFrom.value;
    const toU = convUnitTo.value;
    
    let sourceVal = parseFloat(convVals[convActiveRow]) || 0;
    let targetVal = 0;

    const sourceU = convActiveRow === "from" ? fromU : toU;
    const destU = convActiveRow === "from" ? toU : fromU;

    if (cat === "temperature") {
      const baseTemp = convData[cat][sourceU].toBase(sourceVal);
      targetVal = convData[cat][destU].fromBase(baseTemp);
    } else {
      const baseVal = sourceVal * convData[cat][sourceU];
      targetVal = baseVal / convData[cat][destU];
    }
    
    targetVal = parseFloat(targetVal.toPrecision(10));
    
    if (convActiveRow === "from") convVals.to = String(targetVal);
    else convVals.from = String(targetVal);
    
    updateDisplay();
  }

  function handleConverterInput(action) {
    let val = convVals[convActiveRow];
    if (/^[0-9]$/.test(action)) {
      if (val === "0") val = action;
      else if (val.replace(/[^0-9]/g,"").length < 15) val += action;
    } else if (action === "decimal") {
      if (!val.includes(".")) val += ".";
    } else if (action === "backspace") {
      val = val.length > 1 ? val.slice(0, -1) : "0";
      if (val === "-" || val === "-0") val = "0";
    } else if (action === "clear") {
      val = "0";
    } else if (action === "negate" && convCategory.value === "temperature") {
      val = val.startsWith("-") ? val.slice(1) : "-" + val;
    }
    convVals[convActiveRow] = val;
    computeConversion();
  }

  // ─── Core logic ───
  function handleAction(action) {
    if (mode === "converter") {
      handleConverterInput(action);
      return;
    }

    // Standard / Scientific
    if (/^[0-9]$/.test(action)) { appendDigit(action); }

    else switch (action) {
      case "decimal":   appendDecimal(); break;
      case "clear":     clearAll(); break;
      case "backspace": backspace(); break;
      case "negate":    negate(); break;
      case "percent":   percent(); break;
      case "add": case "subtract": case "multiply": case "divide": case "pow":
        setOperator(action); break;
      case "equals":    calculate(); break;

      // Scientific
      case "sin":  sciFunc(v => Math.sin(v * Math.PI / 180)); break;
      case "cos":  sciFunc(v => Math.cos(v * Math.PI / 180)); break;
      case "tan":  sciFunc(v => Math.tan(v * Math.PI / 180)); break;
      case "log":  sciFunc(v => Math.log10(v)); break;
      case "ln":   sciFunc(v => Math.log(v)); break;
      case "sqrt": sciFunc(v => Math.sqrt(v)); break;
      case "pi":   current = String(Math.PI); shouldReset = true; break;
      case "e":    current = String(Math.E); shouldReset = true; break;
      case "fact": sciFunc(v => factorial(v)); break;
    }
    updateDisplay();
  }

  function appendDigit(d) {
    if (current === "0" || shouldReset) { current = d; shouldReset = false; }
    else if (current.replace(/[^0-9]/g,"").length < 15) current += d;
    clearActiveOp();
  }

  function appendDecimal() {
    if (shouldReset) { current = "0."; shouldReset = false; return; }
    if (!current.includes(".")) current += ".";
  }

  function clearAll() { current = "0"; previous = ""; operator = ""; shouldReset = false; clearActiveOp(); }

  function backspace() {
    if (shouldReset) { current = "0"; shouldReset = false; return; }
    current = current.length > 1 ? current.slice(0, -1) : "0";
    if (current === "-" || current === "-0") current = "0";
  }

  function negate() {
    if (current === "0" || current === "Error") return;
    current = current.startsWith("-") ? current.slice(1) : "-" + current;
  }

  function percent() { current = String(parseFloat(current) / 100); shouldReset = true; }

  function setOperator(op) {
    if (operator && !shouldReset) calculate(true);
    previous = current;
    operator = op;
    shouldReset = true;
    clearActiveOp();
    const opBtn = document.querySelector(`[data-action="${op}"]`);
    if (opBtn && opBtn.classList.contains("op")) opBtn.classList.add("active-op");
  }

  function clearActiveOp() {
    document.querySelectorAll(".btn.op").forEach(b => b.classList.remove("active-op"));
  }

  function calculate(chain) {
    if (!operator || !previous) return;
    const a = parseFloat(previous);
    const b = parseFloat(current);
    let result;
    switch (operator) {
      case "add":      result = a + b; break;
      case "subtract": result = a - b; break;
      case "multiply": result = a * b; break;
      case "divide":   result = b === 0 ? "Error" : a / b; break;
      case "pow":      result = Math.pow(a, b); break;
    }
    const expr = `${formatNumber(previous)} ${opSymbol(operator)} ${formatNumber(current)}`;
    if (result !== "Error") result = parseFloat(result.toPrecision(12));
    if (!chain) {
      history.push({ expr: expr + " =", result });
      if (history.length > 50) history.shift();
      saveHistory();
      renderHistory();
    }
    current = String(result);
    previous = chain ? current : "";
    operator = chain ? "" : "";
    shouldReset = true;
    clearActiveOp();
    if (!chain) flashResult();
  }

  function sciFunc(fn) {
    const v = parseFloat(current);
    const r = fn(v);
    if (!isFinite(r) || isNaN(r)) { current = "Error"; } else { current = String(parseFloat(r.toPrecision(12))); }
    shouldReset = true;
    flashResult();
  }

  function factorial(n) {
    if (n < 0 || n !== Math.floor(n)) return NaN;
    if (n > 170) return Infinity;
    let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
  }

  // ─── Keyboard support ───
  document.addEventListener("keydown", e => {
    const key = e.key;
    if (/^[0-9]$/.test(key))      handleAction(key);
    else if (key === ".")          handleAction("decimal");
    else if (key === "+")          handleAction("add");
    else if (key === "-")          handleAction("subtract");
    else if (key === "*")          handleAction("multiply");
    else if (key === "/")        { e.preventDefault(); handleAction("divide"); }
    else if (key === "Enter" || key === "=") handleAction("equals");
    else if (key === "Backspace")  handleAction("backspace");
    else if (key === "Escape")     handleAction("clear");
    else if (key === "%")          handleAction("percent");
    else return;
    updateDisplay();
  });

  updateDisplay();
})();
