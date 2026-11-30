/**
 * ============================================================================
 * MOBILE PHONE SCREEN LOCK USING DFA — DYNAMIC LENGTH & REPEATS ENABLED
 * ============================================================================
 * Formal Definition: M = (Q, Σ, δ, q0, F)
 *   For a password of length n (2 <= n <= 8):
 *   Q  = { q0, q1, ..., qn, qd }
 *   Σ  = { 1, 2, 3, 4, 5, 6, 7, 8, 9 }
 *   q0 = Initial State
 *   F  = { qn }
 */

(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // ==========================================================================
  // 1. DYNAMIC DFA MODEL (Pure Logic — Separated from UI)
  // ==========================================================================
  const DFA_CONFIG = {
    states: [],
    alphabet: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
    initialState: "q0",
    acceptState: "q4",
    deadState: "qd",
    expectedSequence: ["1", "2", "5", "8"],
    validRules: {}
  };

  let DELTA = {};

  /**
   * Rebuilds Q, F, validRules, and the complete deterministic transition table δ
   * for any password of length n (2 to 8), including repeated digits (e.g., 1111, 6969).
   */
  function buildDFATransitions(passwordDigits) {
    const n = passwordDigits.length;
    DFA_CONFIG.expectedSequence = [...passwordDigits];
    DFA_CONFIG.acceptState = `q${n}`;

    // Build states: q0, q1, ..., qn, qd
    const states = [];
    for (let i = 0; i <= n; i++) states.push(`q${i}`);
    states.push("qd");
    DFA_CONFIG.states = states;

    // Build valid transitions: qi --d[i]--> q(i+1)
    const rules = {};
    for (const s of states) rules[s] = {};
    for (let i = 0; i < n; i++) {
      rules[`q${i}`][passwordDigits[i]] = `q${i + 1}`;
    }
    DFA_CONFIG.validRules = rules;

    // Build complete total transition function δ: Q × Σ → Q
    const table = {};
    for (const state of states) {
      table[state] = {};
      for (const symbol of DFA_CONFIG.alphabet) {
        const next = rules[state][symbol];
        table[state][symbol] = next ? next : DFA_CONFIG.deadState;
      }
    }
    DELTA = table;
  }

  function evaluateTransition(state, symbol) {
    if (!DELTA[state] || !DFA_CONFIG.alphabet.includes(symbol)) {
      return DFA_CONFIG.deadState;
    }
    return DELTA[state][symbol];
  }

  function explainTransition(stepNum, prevState, input, nextState) {
    const acceptState = DFA_CONFIG.acceptState;

    if (nextState === acceptState) {
      return `Input '${input}' matches the final expected digit. The automaton reaches accepting state ${acceptState}! Submit now to unlock, or any extra digit will trap it in qd.`;
    }
    if (prevState === acceptState && nextState === "qd") {
      return `The automaton was already in accepting state ${acceptState}, so extra input '${input}' is invalid. It transitions to dead state qd.`;
    }
    if (prevState === "qd" && nextState === "qd") {
      return `The automaton is already trapped in dead state qd. Input '${input}' loops back to qd (no recovery possible).`;
    }
    if (nextState !== "qd") {
      return `Input '${input}' matches expected digit #${stepNum}. The automaton advances from ${prevState} to ${nextState}.`;
    }

    const idx = parseInt(prevState.slice(1), 10);
    const expected = DFA_CONFIG.expectedSequence[idx];
    return `At state ${prevState}, expected '${expected}' but received '${input}'. The automaton transitions immediately to dead state qd.`;
  }

  function classifyTransition(prevState, nextState) {
    if (nextState === DFA_CONFIG.acceptState) {
      return { label: `Accepted (${nextState})`, type: "accept" };
    }
    if (nextState === "qd") {
      return prevState === DFA_CONFIG.acceptState
        ? { label: "Extra Input → Dead", type: "dead" }
        : { label: "Dead State", type: "dead" };
    }
    return { label: "Correct", type: "ok" };
  }

  function computeExecutionSnapshot(sequence, stepCount) {
    const clampedSteps = Math.max(0, Math.min(stepCount, sequence.length));
    let currentState = DFA_CONFIG.initialState;
    const visitedStates = new Set([DFA_CONFIG.initialState]);
    const history = [];

    let lastPrevState = null;
    let lastInput = null;
    let lastNextState = DFA_CONFIG.initialState;
    let lastEdgeId = null;
    let lastExplanation =
      "Automaton initialized at start state q0. Tap dots on the phone or press Next Step to process the first symbol.";

    for (let i = 0; i < clampedSteps; i++) {
      const symbol = sequence[i];
      const prevState = currentState;
      const nextState = evaluateTransition(prevState, symbol);
      const classification = classifyTransition(prevState, nextState);
      const explanation = explainTransition(i + 1, prevState, symbol, nextState);

      history.push({
        step: i + 1,
        input: symbol,
        prevState,
        nextState,
        statusLabel: classification.label,
        statusType: classification.type,
        explanation
      });

      visitedStates.add(nextState);
      lastPrevState = prevState;
      lastInput = symbol;
      lastNextState = nextState;
      lastEdgeId = `edge-${prevState}-${nextState}`;
      lastExplanation = explanation;
      currentState = nextState;
    }

    return {
      stepIndex: clampedSteps,
      activeSequence: sequence.slice(0, clampedSteps),
      currentState,
      previousState: lastPrevState,
      lastInput,
      nextState: lastNextState,
      lastEdgeId,
      lastExplanation,
      visitedStates,
      history
    };
  }

  // ==========================================================================
  // 2. APPLICATION STATE
  // ==========================================================================
  const appState = {
    currentState: "q0",
    sequence: [],
    stepIndex: 0,
    isStepMode: false,
    isSubmitted: false,
    isPlaying: false,
    playTimerId: null,
    isPointerDragging: false
  };

  // ==========================================================================
  // 3. DOM REFERENCES
  // ==========================================================================
  const dom = {
    toggleStepModeBtn: document.getElementById("toggle-step-mode-btn"),
    stepModeBtnLabel: document.getElementById("step-mode-btn-label"),
    headerResetBtn: document.getElementById("header-reset-btn"),
    customPasswordInput: document.getElementById("custom-password-input"),
    setPasswordBtn: document.getElementById("set-password-btn"),
    defaultPasswordBtn: document.getElementById("default-password-btn"),
    passwordFeedback: document.getElementById("password-feedback"),
    phonePasswordBadge: document.getElementById("phone-password-badge"),

    stepModePanel: document.getElementById("step-mode-panel"),
    stepCounterLabel: document.getElementById("step-counter-label"),
    stepPrevBtn: document.getElementById("step-prev-btn"),
    stepNextBtn: document.getElementById("step-next-btn"),
    stepPlayBtn: document.getElementById("step-play-btn"),
    stepPauseBtn: document.getElementById("step-pause-btn"),
    stepLoadDefaultBtn: document.getElementById("step-load-default-btn"),
    stepExpTitle: document.getElementById("step-exp-title"),
    stepExpFormula: document.getElementById("step-exp-formula"),
    stepExpText: document.getElementById("step-exp-text"),

    phoneFrame: document.getElementById("phone-frame"),
    phoneClock: document.getElementById("phone-clock"),
    lockShackle: document.getElementById("lock-shackle"),
    phonePromptText: document.getElementById("phone-prompt-text"),
    phoneLiveStatus: document.getElementById("phone-live-status"),
    patternGridContainer: document.getElementById("pattern-grid-container"),
    patternLinesSvg: document.getElementById("pattern-lines-svg"),
    patternDots: Array.from(document.querySelectorAll(".pattern-dot")),
    enteredPatternDisplay: document.getElementById("entered-pattern-display"),
    phoneResultBanner: document.getElementById("phone-result-banner"),
    resultTitle: document.getElementById("result-title"),
    resultSubtitle: document.getElementById("result-subtitle"),
    phoneResetBtn: document.getElementById("phone-reset-btn"),
    phoneSubmitBtn: document.getElementById("phone-submit-btn"),

    dfaSvg: document.getElementById("dfa-svg"),
    dfaDynamicLayer: document.getElementById("dfa-dynamic-layer"),
    legendAcceptState: document.getElementById("legend-accept-state"),
    activeTransitionBanner: document.getElementById("active-transition-banner"),
    activeTransitionText: document.getElementById("active-transition-text"),

    testButtons: Array.from(document.querySelectorAll(".test-btn")),
    testCaseVerdict: document.getElementById("test-case-verdict"),

    execStatusBadge: document.getElementById("exec-status-badge"),
    metricCurrentState: document.getElementById("metric-current-state"),
    metricInputSymbol: document.getElementById("metric-input-symbol"),
    metricPrevState: document.getElementById("metric-prev-state"),
    metricNextState: document.getElementById("metric-next-state"),
    metricTransitionFn: document.getElementById("metric-transition-fn"),
    metricStatus: document.getElementById("metric-status"),
    metricTotalInputs: document.getElementById("metric-total-inputs"),
    historyTableBody: document.getElementById("history-table-body"),

    mathQSet: document.getElementById("math-q-set"),
    mathQCount: document.getElementById("math-q-count"),
    mathFSet: document.getElementById("math-f-set"),
    mathAcceptName: document.getElementById("math-accept-name"),
    mathAcceptName2: document.getElementById("math-accept-name-2"),
    mathAcceptSeq: document.getElementById("math-accept-seq"),
    mathTableHead: document.getElementById("math-table-head"),
    mathTableBody: document.getElementById("math-table-body"),

    eduToggleBtn: document.getElementById("edu-toggle-btn"),
    eduContent: document.getElementById("edu-content"),
    eduChevron: document.getElementById("edu-chevron")
  };

  // ==========================================================================
  // 4. DYNAMIC SVG DIAGRAM & MATH TABLE BUILDERS
  // ==========================================================================
  function createSvgEl(tag, attrs = {}, textContent = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (textContent !== null) el.textContent = textContent;
    return el;
  }

  /**
   * Dynamically draws the entire SVG DFA diagram for any password length n.
   */
  function rebuildDFASvg() {
    const seq = DFA_CONFIG.expectedSequence;
    const n = seq.length;
    const spacing = 145;
    const startX = 100;
    const topY = 120;
    const deadY = 315;
    const lastX = startX + n * spacing;
    const deadX = (startX + lastX) / 2;
    const viewWidth = Math.max(760, lastX + 90);

    dom.dfaSvg.setAttribute("viewBox", `0 0 ${viewWidth} 420`);
    dom.dfaDynamicLayer.innerHTML = "";

    // 1. Start arrow into q0
    const startGroup = createSvgEl("g", { class: "start-arrow-group" });
    startGroup.appendChild(createSvgEl("text", { x: 16, y: 102, class: "edge-label start-label" }, "Start"));
    startGroup.appendChild(
      createSvgEl("path", {
        d: `M 16 ${topY} L ${startX - 40} ${topY}`,
        class: "dfa-edge start-edge",
        "marker-end": "url(#arrow-active)"
      })
    );
    dom.dfaDynamicLayer.appendChild(startGroup);

    // 2. Valid transitions (top row: q0 -> q1 -> ... -> qn)
    const validGroup = createSvgEl("g", { class: "edges-valid" });
    for (let i = 0; i < n; i++) {
      const x1 = startX + i * spacing + 32;
      const x2 = startX + (i + 1) * spacing - (i + 1 === n ? 43 : 37);
      const midX = (x1 + x2) / 2;

      validGroup.appendChild(
        createSvgEl("path", {
          id: `edge-q${i}-q${i + 1}`,
          d: `M ${x1} ${topY} L ${x2} ${topY}`,
          class: "dfa-edge",
          "marker-end": "url(#arrow-default)"
        })
      );
      validGroup.appendChild(
        createSvgEl("text", { id: `label-q${i}-q${i + 1}`, x: midX, y: topY - 14, class: "edge-label" }, seq[i])
      );
    }
    dom.dfaDynamicLayer.appendChild(validGroup);

    // 3. Dead-state transitions (from q0..qn to qd + self-loop on qd)
    const deadGroup = createSvgEl("g", { class: "edges-dead" });
    for (let i = 0; i <= n; i++) {
      const sx = startX + i * spacing;
      const dx = deadX - sx;
      const dy = deadY - topY;
      const angle = Math.atan2(dy, dx);

      const p1x = sx + Math.cos(angle) * (i === n ? 38 : 33);
      const p1y = topY + Math.sin(angle) * (i === n ? 38 : 33);
      const p2x = deadX - Math.cos(angle) * 40;
      const p2y = deadY - Math.sin(angle) * 40;

      // Gentle curve outward
      const curveOffset = dx === 0 ? 0 : dx > 0 ? -24 : 24;
      const cx = (p1x + p2x) / 2 + curveOffset;
      const cy = (p1y + p2y) / 2 + 22;

      const labelText = i === n ? "Σ (extra)" : `Σ\\{${seq[i]}}`;
      const lx = 0.25 * p1x + 0.5 * cx + 0.25 * p2x + (dx === 0 ? 24 : 0);
      const ly = 0.25 * p1y + 0.5 * cy + 0.25 * p2y;

      deadGroup.appendChild(
        createSvgEl("path", {
          id: `edge-q${i}-qd`,
          d: `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
          class: "dfa-edge dead-edge-default",
          "marker-end": "url(#arrow-default)"
        })
      );
      deadGroup.appendChild(
        createSvgEl(
          "text",
          { id: `label-q${i}-qd`, x: lx.toFixed(1), y: ly.toFixed(1), class: "edge-label dead-label" },
          labelText
        )
      );
    }

    // Dead state self-loop
    deadGroup.appendChild(
      createSvgEl("path", {
        id: "edge-qd-qd",
        d: `M ${deadX - 22} ${deadY + 29} C ${deadX - 52} ${deadY + 85}, ${deadX + 52} ${deadY + 85}, ${deadX + 22} ${deadY + 29}`,
        class: "dfa-edge dead-edge-default",
        "marker-end": "url(#arrow-default)"
      })
    );
    deadGroup.appendChild(
      createSvgEl("text", { id: "label-qd-qd", x: deadX, y: deadY + 90, class: "edge-label dead-label" }, "Σ (any)")
    );
    dom.dfaDynamicLayer.appendChild(deadGroup);

    // 4. State nodes (q0..qn and qd)
    const nodesGroup = createSvgEl("g", { class: "dfa-nodes" });
    for (let i = 0; i <= n; i++) {
      const cx = startX + i * spacing;
      const isAccept = i === n;
      const g = createSvgEl("g", {
        id: `node-q${i}`,
        class: `dfa-node${isAccept ? " accepting-node" : ""}`,
        transform: `translate(${cx}, ${topY})`
      });

      if (isAccept) {
        g.appendChild(createSvgEl("circle", { r: 37, class: "node-outer-ring" }));
      }
      g.appendChild(createSvgEl("circle", { r: 31, class: "node-circle" }));
      g.appendChild(createSvgEl("text", { class: "node-title", dy: 4 }, `q${i}`));

      const subLabel = i === 0 ? "Initial" : isAccept ? "Accepting" : `Step ${i}`;
      g.appendChild(createSvgEl("text", { class: "node-sub", dy: isAccept ? 54 : 50 }, subLabel));
      nodesGroup.appendChild(g);
    }

    // Dead node qd
    const deadNode = createSvgEl("g", {
      id: "node-qd",
      class: "dfa-node dead-node",
      transform: `translate(${deadX}, ${deadY})`
    });
    deadNode.appendChild(createSvgEl("circle", { r: 34, class: "node-circle" }));
    deadNode.appendChild(createSvgEl("text", { class: "node-title", dy: 4 }, "qd"));
    deadNode.appendChild(createSvgEl("text", { class: "node-sub", dy: -42 }, "Dead State"));
    nodesGroup.appendChild(deadNode);

    dom.dfaDynamicLayer.appendChild(nodesGroup);
  }

  /**
   * Rebuilds the bottom formal 5-tuple & transition table δ dynamically.
   */
  function rebuildMathSection() {
    const seq = DFA_CONFIG.expectedSequence;
    const n = seq.length;
    const acceptState = DFA_CONFIG.acceptState;
    const uniqueDigits = [...new Set(seq)];

    dom.legendAcceptState.textContent = acceptState;
    dom.mathQSet.textContent = `{ ${DFA_CONFIG.states.join(", ")} }`;
    dom.mathQCount.textContent = `— Finite set of ${DFA_CONFIG.states.length} states`;
    dom.mathFSet.textContent = `{ ${acceptState} }`;
    dom.mathAcceptName.textContent = acceptState;
    dom.mathAcceptName2.textContent = acceptState;
    dom.mathAcceptSeq.textContent = seq.join(" → ");

    // Table header (unique digits in password + All Other Inputs)
    let headHtml = "<tr><th>State</th>";
    for (const d of uniqueDigits) {
      headHtml += `<th>Input ${d}</th>`;
    }
    headHtml += "<th>All Other Inputs (Σ)</th><th>Role</th></tr>";
    dom.mathTableHead.innerHTML = headHtml;

    // Table body
    let bodyHtml = "";
    for (const state of DFA_CONFIG.states) {
      const isInit = state === "q0";
      const isAccept = state === acceptState;
      const isDead = state === "qd";
      const prefix = isInit ? "→ " : isAccept ? "* " : "";

      let role = "";
      if (isInit) role = "Initial State";
      else if (isAccept) role = "Accepting State (F)";
      else if (isDead) role = "Dead / Trap State";
      else {
        const stepIdx = parseInt(state.slice(1), 10);
        role = `Matched "${seq.slice(0, stepIdx).join("-")}"`;
      }

      bodyHtml += `<tr data-state-row="${state}"><td><strong>${prefix}${state}</strong></td>`;
      for (const d of uniqueDigits) {
        const next = DELTA[state][d];
        const isValid = next !== "qd";
        bodyHtml += `<td class="${isValid ? "cell-valid" : ""}" data-cell="${state}-${d}">${next}</td>`;
      }
      bodyHtml += `<td data-cell="${state}-other">qd</td><td>${role}</td></tr>`;
    }
    dom.mathTableBody.innerHTML = bodyHtml;
  }

  /**
   * Synchronizes phone badge, SVG diagram, math table, and 6 predefined test cases.
   */
  function syncUIWithPassword() {
    const seq = DFA_CONFIG.expectedSequence;
    const n = seq.length;
    const unusedDigits = DFA_CONFIG.alphabet.filter((d) => !seq.includes(d));
    const wrongDigit = unusedDigits[0] || (seq[0] === "9" ? "1" : "9");
    const extraDigit = unusedDigits[1] || unusedDigits[0] || "9";

    dom.phonePasswordBadge.textContent = `Password: ${seq.join(" → ")}`;
    dom.stepLoadDefaultBtn.textContent = `Load ${seq.join("-")}`;

    rebuildDFASvg();
    rebuildMathSection();

    // Generate 6 meaningful test cases for any password (including repetitive ones like 1111)
    const wrongMid = [...seq];
    wrongMid[Math.min(2, n - 1)] = wrongDigit;

    const wrongSecond = [...seq];
    wrongSecond[Math.min(1, n - 1)] = wrongDigit;

    const wrongStart = [wrongDigit, ...seq.slice(1)];
    const incomplete = seq.slice(0, Math.max(1, n - 1));
    const extraInput = [...seq, extraDigit];

    const dynamicTests = [
      seq,         // Test 1: Accepted
      wrongMid,    // Test 2: Wrong middle/last digit
      wrongSecond, // Test 3: Wrong 2nd digit
      wrongStart,  // Test 4: Wrong start digit
      incomplete,  // Test 5: Incomplete
      extraInput   // Test 6: Extra input after accepting state
    ];

    dom.testButtons.forEach((btn, idx) => {
      if (!dynamicTests[idx]) return;
      btn.dataset.sequence = dynamicTests[idx].join(",");
      const seqLabel = btn.querySelector(".test-seq");
      if (seqLabel) seqLabel.textContent = dynamicTests[idx].join("-");
    });
  }

  // ==========================================================================
  // 5. LIVE UI RENDERING
  // ==========================================================================
  function renderAll() {
    const snapshot = computeExecutionSnapshot(appState.sequence, appState.stepIndex);
    appState.currentState = snapshot.currentState;

    renderPhoneUI(snapshot);
    renderDFADiagram(snapshot);
    renderExecutionPanel(snapshot);
    renderMathTableHighlight(snapshot);
    renderStepModeUI(snapshot);
  }

  function renderPhoneUI(snapshot) {
    const activeSeq = snapshot.activeSequence;
    const isDead = snapshot.currentState === "qd";
    const isAccepting = snapshot.currentState === DFA_CONFIG.acceptState;

    dom.patternDots.forEach((dot) => {
      const digit = dot.dataset.digit;
      const isSelected = activeSeq.includes(digit);
      dot.classList.toggle("selected", isSelected);
      dot.classList.toggle("dot-accept", isSelected && isAccepting);
      dot.classList.toggle("dot-dead", isSelected && isDead);
    });

    // Draw connecting SVG lines between consecutive distinct dots
    dom.patternLinesSvg.innerHTML = "";
    for (let i = 0; i < activeSeq.length - 1; i++) {
      if (activeSeq[i] === activeSeq[i + 1]) continue;
      const p1 = getDotCoordinates(activeSeq[i]);
      const p2 = getDotCoordinates(activeSeq[i + 1]);
      const line = createSvgEl("line", {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        class: `pattern-line${isAccepting ? " line-accept" : ""}${isDead ? " line-dead" : ""}`
      });
      dom.patternLinesSvg.appendChild(line);
    }

    dom.enteredPatternDisplay.textContent =
      activeSeq.length > 0 ? activeSeq.join(" → ") : "—";

    dom.phoneLiveStatus.className = "phone-status-pill";
    if (activeSeq.length === 0) {
      dom.phoneLiveStatus.textContent = "State: q0 (Ready)";
      dom.phoneLiveStatus.classList.add("status-idle");
    } else if (isAccepting) {
      dom.phoneLiveStatus.textContent = appState.isSubmitted
        ? `State: ${DFA_CONFIG.acceptState} (Unlocked)`
        : `State: ${DFA_CONFIG.acceptState} (Provisional — Click Submit)`;
      dom.phoneLiveStatus.classList.add("status-provisional");
    } else if (isDead) {
      dom.phoneLiveStatus.textContent = "State: qd (Dead State)";
      dom.phoneLiveStatus.classList.add("status-dead");
    } else {
      dom.phoneLiveStatus.textContent = `State: ${snapshot.currentState} (Processing)`;
      dom.phoneLiveStatus.classList.add("status-progress");
    }

    dom.phoneFrame.classList.remove("state-unlocked", "state-error");
    if (!appState.isSubmitted) {
      dom.phoneResultBanner.classList.add("hidden");
      dom.phonePromptText.textContent = "Enter Your Pattern";
      dom.lockShackle.setAttribute("d", "M8 11V7a4 4 0 0 1 8 0v4");
    } else {
      const verdict = evaluateSubmissionVerdict(snapshot);
      dom.phoneResultBanner.classList.remove("hidden", "result-granted", "result-denied");
      dom.resultTitle.textContent = verdict.title;
      dom.resultSubtitle.textContent = verdict.subtitle;

      if (verdict.accepted) {
        dom.phoneFrame.classList.add("state-unlocked");
        dom.phoneResultBanner.classList.add("result-granted");
        dom.phonePromptText.textContent = "Unlocked";
        dom.lockShackle.setAttribute("d", "M8 11V7a4 4 0 0 1 7.6-1.6");
      } else {
        dom.phoneFrame.classList.add("state-error");
        dom.phoneResultBanner.classList.add("result-denied");
        dom.phonePromptText.textContent = "Locked — Try Again";
        dom.lockShackle.setAttribute("d", "M8 11V7a4 4 0 0 1 8 0v4");
      }
    }
  }

  function getDotCoordinates(digitStr) {
    const num = parseInt(digitStr, 10) - 1;
    return { x: (num % 3) * 100 + 50, y: Math.floor(num / 3) * 100 + 50 };
  }

  function renderDFADiagram(snapshot) {
    for (const state of DFA_CONFIG.states) {
      const nodeEl = document.getElementById(`node-${state}`);
      if (!nodeEl) continue;
      nodeEl.classList.remove("active-state", "visited-state");
      if (state === snapshot.currentState) nodeEl.classList.add("active-state");
      else if (snapshot.visitedStates.has(state)) nodeEl.classList.add("visited-state");
    }

    dom.dfaDynamicLayer.querySelectorAll(".dfa-edge:not(.start-edge)").forEach((edge) => {
      edge.classList.remove("edge-active", "edge-active-accept", "edge-active-dead");
      edge.setAttribute("marker-end", "url(#arrow-default)");
    });
    dom.dfaDynamicLayer.querySelectorAll(".edge-label:not(.start-label)").forEach((lbl) => {
      lbl.classList.remove("label-active", "label-accept", "label-dead-active");
    });

    dom.activeTransitionBanner.classList.remove("banner-accept", "banner-dead");

    if (snapshot.lastEdgeId && snapshot.lastInput !== null) {
      const edgeEl = document.getElementById(snapshot.lastEdgeId);
      const labelEl = document.getElementById(snapshot.lastEdgeId.replace("edge-", "label-"));

      const isDead = snapshot.currentState === "qd";
      const isAccept = snapshot.currentState === DFA_CONFIG.acceptState;

      if (edgeEl) {
        if (isAccept) {
          edgeEl.classList.add("edge-active-accept");
          edgeEl.setAttribute("marker-end", "url(#arrow-accept)");
        } else if (isDead) {
          edgeEl.classList.add("edge-active-dead");
          edgeEl.setAttribute("marker-end", "url(#arrow-dead)");
        } else {
          edgeEl.classList.add("edge-active");
          edgeEl.setAttribute("marker-end", "url(#arrow-active)");
        }
      }

      if (labelEl) {
        if (isAccept) labelEl.classList.add("label-accept");
        else if (isDead) labelEl.classList.add("label-dead-active");
        else labelEl.classList.add("label-active");
      }

      dom.activeTransitionText.textContent = `δ(${snapshot.previousState}, ${snapshot.lastInput}) = ${snapshot.currentState}`;
      if (isAccept) dom.activeTransitionBanner.classList.add("banner-accept");
      if (isDead) dom.activeTransitionBanner.classList.add("banner-dead");
    } else {
      dom.activeTransitionText.textContent = "Initial State → q0 (Awaiting Input)";
    }
  }

  function renderExecutionPanel(snapshot) {
    dom.metricCurrentState.textContent = snapshot.currentState;
    dom.metricInputSymbol.textContent = snapshot.lastInput ?? "—";
    dom.metricPrevState.textContent = snapshot.previousState ?? "—";
    dom.metricNextState.textContent = snapshot.nextState;
    dom.metricTotalInputs.textContent = String(snapshot.stepIndex);

    dom.metricTransitionFn.textContent =
      snapshot.lastInput !== null
        ? `δ(${snapshot.previousState}, ${snapshot.lastInput}) = ${snapshot.currentState}`
        : "—";

    dom.execStatusBadge.className = "pill";
    if (snapshot.stepIndex === 0) {
      dom.execStatusBadge.textContent = "Idle";
      dom.execStatusBadge.classList.add("pill-neutral");
      dom.metricStatus.textContent = "Waiting for input";
    } else if (snapshot.currentState === DFA_CONFIG.acceptState) {
      dom.execStatusBadge.textContent = appState.isSubmitted ? "Accepted" : "Provisional Accept";
      dom.execStatusBadge.classList.add("pill-green");
      dom.metricStatus.textContent = appState.isSubmitted
        ? `String Accepted (${DFA_CONFIG.acceptState} ∈ F)`
        : `Reached ${DFA_CONFIG.acceptState} — Submit to unlock`;
    } else if (snapshot.currentState === "qd") {
      dom.execStatusBadge.textContent = "Rejected (Dead)";
      dom.execStatusBadge.classList.add("pill-red");
      dom.metricStatus.textContent =
        snapshot.previousState === DFA_CONFIG.acceptState
          ? `Extra input after ${DFA_CONFIG.acceptState} → qd`
          : "Incorrect Transition → qd";
    } else {
      dom.execStatusBadge.textContent = appState.isSubmitted ? "Incomplete" : "Processing";
      dom.execStatusBadge.classList.add(appState.isSubmitted ? "pill-red" : "pill-purple");
      dom.metricStatus.textContent = appState.isSubmitted
        ? "Incomplete — Not in F"
        : "Correct Transition";
    }

    dom.historyTableBody.innerHTML = "";
    if (snapshot.history.length === 0) {
      dom.historyTableBody.innerHTML =
        '<tr class="empty-row"><td colspan="5">No transitions executed yet.</td></tr>';
      return;
    }

    for (const row of snapshot.history) {
      const tr = document.createElement("tr");
      const statusClass =
        row.statusType === "accept"
          ? "status-tag-accept"
          : row.statusType === "dead"
          ? "status-tag-dead"
          : "status-tag-ok";

      tr.innerHTML = `
        <td>${row.step}</td>
        <td>${row.input}</td>
        <td>${row.prevState}</td>
        <td>${row.nextState}</td>
        <td class="${statusClass}">${row.statusLabel}</td>
      `;
      dom.historyTableBody.appendChild(tr);
    }

    const scrollBox = dom.historyTableBody.closest(".table-scroll");
    if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;
  }

  function renderMathTableHighlight(snapshot) {
    dom.mathTableBody.querySelectorAll("tr").forEach((tr) => {
      tr.classList.toggle("row-active", tr.dataset.stateRow === snapshot.currentState);
    });

    dom.mathTableBody.querySelectorAll("td[data-cell]").forEach((td) => {
      td.classList.remove("cell-active", "cell-active-dead", "cell-active-accept");
    });

    if (snapshot.lastInput !== null && snapshot.previousState !== null) {
      const specificCell = dom.mathTableBody.querySelector(
        `td[data-cell="${snapshot.previousState}-${snapshot.lastInput}"]`
      );
      const targetCell =
        specificCell ||
        dom.mathTableBody.querySelector(`td[data-cell="${snapshot.previousState}-other"]`);

      if (targetCell) {
        if (snapshot.currentState === DFA_CONFIG.acceptState) {
          targetCell.classList.add("cell-active-accept");
        } else if (snapshot.currentState === "qd") {
          targetCell.classList.add("cell-active-dead");
        } else {
          targetCell.classList.add("cell-active");
        }
      }
    }
  }

  function renderStepModeUI(snapshot) {
    const total = appState.sequence.length;
    const idx = snapshot.stepIndex;

    dom.stepCounterLabel.textContent = `Step ${idx} / ${total}`;
    dom.stepPrevBtn.disabled = idx <= 0 || appState.isPlaying;
    dom.stepNextBtn.disabled = idx >= total || appState.isPlaying;
    dom.stepPlayBtn.disabled = total === 0 || idx >= total || appState.isPlaying;
    dom.stepPauseBtn.disabled = !appState.isPlaying;

    if (idx === 0) {
      dom.stepExpTitle.textContent = "STEP 0 — INITIAL STATE (q0)";
      dom.stepExpFormula.textContent =
        total > 0
          ? `Loaded sequence: ${appState.sequence.join(" → ")}`
          : "Waiting for input symbol from Σ = {1..9}";
      dom.stepExpText.textContent =
        total > 0
          ? `Pattern "${appState.sequence.join("-")}" is queued. Press Next Step or Play All to trace each DFA transition.`
          : "Tap dots on the phone, click the Load button, or choose a Predefined Test Case to trace the DFA step by step.";
    } else {
      dom.stepExpTitle.textContent = `STEP ${idx}`;
      dom.stepExpFormula.textContent = `Input: ${snapshot.lastInput}  |  Previous: ${snapshot.previousState}  |  δ(${snapshot.previousState}, ${snapshot.lastInput}) = ${snapshot.currentState}`;
      dom.stepExpText.textContent = snapshot.lastExplanation;
    }
  }

  // ==========================================================================
  // 6. VERDICT & CONTROLLERS
  // ==========================================================================
  function evaluateSubmissionVerdict(snapshot) {
    const acceptState = DFA_CONFIG.acceptState;
    if (snapshot.currentState === acceptState) {
      return {
        accepted: true,
        title: "ACCESS GRANTED",
        subtitle: "PHONE UNLOCKED SUCCESSFULLY",
        reason: `The input string "${snapshot.activeSequence.join("-")}" ended in accepting state ${acceptState} ∈ F.`
      };
    }

    if (snapshot.currentState === "qd") {
      const hadExtraInput = snapshot.history.some(
        (h) => h.prevState === acceptState && h.nextState === "qd"
      );
      if (hadExtraInput) {
        return {
          accepted: false,
          title: "ACCESS DENIED",
          subtitle: `INCORRECT PATTERN — EXTRA INPUT AFTER ${acceptState}`,
          reason: `The sequence reached ${acceptState} on "${DFA_CONFIG.expectedSequence.join("-")}", but extra input moved the DFA into dead state qd.`
        };
      }
      return {
        accepted: false,
        title: "ACCESS DENIED",
        subtitle: "INCORRECT PATTERN",
        reason: "An unexpected symbol transitioned the DFA into dead state qd (qd ∉ F)."
      };
    }

    return {
      accepted: false,
      title: "ACCESS DENIED",
      subtitle: "INCOMPLETE PATTERN — FINAL STATE NOT REACHED",
      reason: `Execution stopped at state ${snapshot.currentState}, which is not an accepting state (${snapshot.currentState} ∉ F).`
    };
  }

  function applyCustomPassword(rawValue) {
    const digits = rawValue.replace(/[^0-9]/g, "").split("");

    if (digits.length < 2 || digits.length > 8) {
      dom.passwordFeedback.textContent = "Please enter between 2 and 8 digits (1–9).";
      dom.passwordFeedback.className = "password-feedback err";
      return;
    }
    if (digits.some((d) => d === "0")) {
      dom.passwordFeedback.textContent = "Digits must be from the alphabet Σ = {1..9} (no 0).";
      dom.passwordFeedback.className = "password-feedback err";
      return;
    }

    buildDFATransitions(digits);
    syncUIWithPassword();
    resetSimulation(true);

    dom.customPasswordInput.value = digits.join("");
    dom.passwordFeedback.textContent = `DFA rebuilt (${DFA_CONFIG.states.length} states)! Active password: ${digits.join(" → ")}.`;
    dom.passwordFeedback.className = "password-feedback ok";
  }

  /**
   * Processes a digit tap/drag. Repeats like 1-1-1-1 or 6-9-6-9 are allowed!
   */
  function handleDigitInput(digit, isDragMove = false) {
    if (appState.isPlaying) return;

    if (appState.isSubmitted) {
      resetSimulation(false);
    }

    const currentActiveSeq = appState.sequence.slice(0, appState.stepIndex);

    // During continuous drag, avoid firing the same dot repeatedly while hovering over it
    if (isDragMove && currentActiveSeq[currentActiveSeq.length - 1] === digit) {
      return;
    }

    appState.sequence = [...currentActiveSeq, digit];
    appState.stepIndex = appState.sequence.length;

    dom.testCaseVerdict.classList.add("hidden");
    renderAll();
  }

  function submitPattern() {
    stopAutoPlay();
    appState.isSubmitted = true;
    renderAll();
  }

  function resetSimulation(hideVerdict = true) {
    stopAutoPlay();
    appState.currentState = DFA_CONFIG.initialState;
    appState.sequence = [];
    appState.stepIndex = 0;
    appState.isSubmitted = false;

    if (hideVerdict) {
      dom.testCaseVerdict.classList.add("hidden");
    }
    renderAll();
  }

  function toggleStepMode() {
    stopAutoPlay();
    appState.isStepMode = !appState.isStepMode;

    dom.stepModePanel.classList.toggle("hidden", !appState.isStepMode);
    dom.toggleStepModeBtn.classList.toggle("active-mode", appState.isStepMode);
    dom.stepModeBtnLabel.textContent = appState.isStepMode
      ? "EXIT STEP-BY-STEP MODE"
      : "STEP-BY-STEP DFA EXECUTION";

    if (appState.isStepMode && appState.sequence.length > 0) {
      appState.stepIndex = 0;
      appState.isSubmitted = false;
    } else if (!appState.isStepMode) {
      appState.stepIndex = appState.sequence.length;
    }
    renderAll();
  }

  function stepNext() {
    if (appState.stepIndex < appState.sequence.length) {
      appState.stepIndex += 1;
      appState.isSubmitted = false;
      renderAll();
    }
  }

  function stepPrevious() {
    if (appState.stepIndex > 0) {
      appState.stepIndex -= 1;
      appState.isSubmitted = false;
      renderAll();
    }
  }

  function startAutoPlay(autoSubmitAtEnd = false, testName = null) {
    stopAutoPlay();
    if (appState.sequence.length === 0) return;

    appState.isPlaying = true;
    renderAll();

    appState.playTimerId = window.setInterval(() => {
      if (appState.stepIndex < appState.sequence.length) {
        appState.stepIndex += 1;
        renderAll();
      } else {
        stopAutoPlay();
        if (autoSubmitAtEnd) {
          appState.isSubmitted = true;
          renderAll();
          if (testName) {
            const snap = computeExecutionSnapshot(appState.sequence, appState.stepIndex);
            const verdict = evaluateSubmissionVerdict(snap);
            dom.testCaseVerdict.classList.remove("hidden", "verdict-accept", "verdict-reject");
            dom.testCaseVerdict.classList.add(verdict.accepted ? "verdict-accept" : "verdict-reject");
            dom.testCaseVerdict.innerHTML = `<strong>${testName} (${appState.sequence.join("-")}): ${verdict.title}</strong> — ${verdict.reason}`;
          }
        }
      }
    }, 750);
  }

  function stopAutoPlay() {
    if (appState.playTimerId !== null) {
      clearInterval(appState.playTimerId);
      appState.playTimerId = null;
    }
    if (appState.isPlaying) {
      appState.isPlaying = false;
      renderAll();
    }
  }

  function runTestCase(sequenceStr, testName) {
    resetSimulation(true);
    appState.sequence = sequenceStr.split(",");
    appState.stepIndex = 0;
    renderAll();
    startAutoPlay(true, testName);
  }

  // ==========================================================================
  // 7. EVENT LISTENERS
  // ==========================================================================
  function bindEvents() {
    dom.setPasswordBtn.addEventListener("click", () => {
      applyCustomPassword(dom.customPasswordInput.value);
    });

    dom.customPasswordInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applyCustomPassword(dom.customPasswordInput.value);
    });

    dom.defaultPasswordBtn.addEventListener("click", () => {
      applyCustomPassword("1258");
    });

    dom.patternDots.forEach((dot) => {
      dot.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        appState.isPointerDragging = true;
        handleDigitInput(dot.dataset.digit, false);
      });
    });

    dom.patternGridContainer.addEventListener("pointermove", (e) => {
      if (!appState.isPointerDragging) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dot = el ? el.closest(".pattern-dot") : null;
      if (dot && dot.dataset.digit) {
        handleDigitInput(dot.dataset.digit, true);
      }
    });

    window.addEventListener("pointerup", () => {
      appState.isPointerDragging = false;
    });
    window.addEventListener("pointercancel", () => {
      appState.isPointerDragging = false;
    });

    dom.phoneSubmitBtn.addEventListener("click", submitPattern);
    dom.phoneResetBtn.addEventListener("click", () => resetSimulation(true));
    dom.headerResetBtn.addEventListener("click", () => resetSimulation(true));

    dom.toggleStepModeBtn.addEventListener("click", toggleStepMode);
    dom.stepNextBtn.addEventListener("click", stepNext);
    dom.stepPrevBtn.addEventListener("click", stepPrevious);
    dom.stepPlayBtn.addEventListener("click", () => startAutoPlay(false, null));
    dom.stepPauseBtn.addEventListener("click", stopAutoPlay);
    dom.stepLoadDefaultBtn.addEventListener("click", () => {
      resetSimulation(true);
      appState.sequence = [...DFA_CONFIG.expectedSequence];
      appState.stepIndex = 0;
      renderAll();
    });

    dom.testButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        runTestCase(btn.dataset.sequence, btn.dataset.name);
      });
    });

    dom.eduToggleBtn.addEventListener("click", () => {
      const isHidden = dom.eduContent.classList.toggle("hidden");
      dom.eduToggleBtn.setAttribute("aria-expanded", String(!isHidden));
      dom.eduChevron.classList.toggle("rotated", !isHidden);
    });
  }

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    dom.phoneClock.textContent = `${hh}:${mm}`;
  }

  // ==========================================================================
  // 8. INITIALIZATION
  // ==========================================================================
  updateClock();
  setInterval(updateClock, 30000);
  buildDFATransitions(["1", "2", "5", "8"]);
  syncUIWithPassword();
  bindEvents();
  renderAll();
})();