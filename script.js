/**
 * KernelLab — CPU Scheduler Simulator
 * Pure Vanilla JavaScript implementation of FCFS, SJF (Non-preemptive),
 * Priority Scheduling (Non-preemptive), and Round Robin with animated Gantt playback.
 */

(function () {
  "use strict";

  /* ========================================================================
     Constants & Educational Metadata
     ======================================================================== */

  const PROCESS_COLORS = [
    "#2563eb", // Royal Blue
    "#0891b2", // Cyan
    "#7c3aed", // Violet
    "#059669", // Emerald
    "#d97706", // Amber
    "#db2777", // Pink
    "#4f46e5", // Indigo
    "#0d9488", // Teal
    "#e11d48", // Rose
    "#ea580c"  // Orange
  ];

  const ALGORITHM_INFO = {
    FCFS: {
      label: "FCFS — First Come, First Served",
      shortLabel: "FCFS",
      description:
        "Dispatches processes strictly in order of arrival time. Simple and starvation-free, though long CPU-bound jobs can delay shorter tasks behind them (convoy effect)."
    },
    SJF: {
      label: "SJF — Shortest Job First (Non-preemptive)",
      shortLabel: "SJF (Non-preemptive)",
      description:
        "Among all processes currently in the ready queue, selects the one with the smallest burst time. Minimizes average waiting time for a given set of ready jobs, though long jobs may starve if short jobs keep arriving."
    },
    PRIORITY: {
      label: "Priority Scheduling (Non-preemptive)",
      shortLabel: "Priority (Non-preemptive)",
      description:
        "Executes the highest-priority ready process first, where a smaller priority number represents higher urgency (e.g., 1 beats 2). Ties are broken by earliest arrival time."
    },
    RR: {
      label: "Round Robin (Preemptive Time-Slicing)",
      shortLabel: "Round Robin",
      description:
        "Cycles through the ready queue giving each process at most one time quantum (q) per turn. Unfinished processes are placed at the back of the queue after newly arrived processes at that timestamp."
    }
  };

  const EXAMPLE_PROCESSES = [
    { id: "P1", arrivalTime: 0, burstTime: 5, priority: 2 },
    { id: "P2", arrivalTime: 2, burstTime: 3, priority: 1 },
    { id: "P3", arrivalTime: 4, burstTime: 1, priority: 4 },
    { id: "P4", arrivalTime: 11, burstTime: 3, priority: 3 }
  ];

  /* ========================================================================
     Application State
     ======================================================================== */

  const state = {
    processes: [],
    nextOrder: 0,
    selectedAlgorithm: "FCFS",
    simulation: null,
    status: "idle", // idle | ready | playing | paused | completed
    playback: {
      isPlaying: false,
      currentTime: 0,
      totalTime: 0,
      rafId: null,
      lastFrameTs: null,
      unitsPerSecond: 2
    }
  };

  /* ========================================================================
     DOM References
     ======================================================================== */

  const dom = {
    headerStatusPill: document.getElementById("header-status-pill"),
    headerStatusText: document.getElementById("header-status-text"),
    btnLoadExample: document.getElementById("btn-load-example"),
    btnClearProcesses: document.getElementById("btn-clear-processes"),

    processForm: document.getElementById("process-form"),
    inputPid: document.getElementById("input-pid"),
    inputArrival: document.getElementById("input-arrival"),
    inputBurst: document.getElementById("input-burst"),
    inputPriority: document.getElementById("input-priority"),
    formError: document.getElementById("form-error"),
    processCountBadge: document.getElementById("process-count-badge"),
    processQueueBody: document.getElementById("process-queue-body"),

    algoRadios: document.querySelectorAll('input[name="algorithm"]'),
    quantumContainer: document.getElementById("quantum-container"),
    inputQuantum: document.getElementById("input-quantum"),
    quantumError: document.getElementById("quantum-error"),

    btnRunSim: document.getElementById("btn-run-sim"),
    btnPlayTimeline: document.getElementById("btn-play-timeline"),
    btnPauseTimeline: document.getElementById("btn-pause-timeline"),

    metricAvgWt: document.getElementById("metric-avg-wt"),
    metricAvgTat: document.getElementById("metric-avg-tat"),
    metricCpuUtil: document.getElementById("metric-cpu-util"),
    metricCpuSub: document.getElementById("metric-cpu-sub"),
    metricSimStatus: document.getElementById("metric-sim-status"),
    metricSimSub: document.getElementById("metric-sim-sub"),

    ganttAlgoBadge: document.getElementById("gantt-algo-badge"),
    playbackClock: document.getElementById("playback-clock"),
    inspectorText: document.getElementById("inspector-text"),
    ganttEmpty: document.getElementById("gantt-empty"),
    ganttCanvas: document.getElementById("gantt-canvas"),
    ganttTrackWrapper: document.querySelector(".gantt-track-wrapper"),
    ganttPlayhead: document.getElementById("gantt-playhead"),
    ganttTrack: document.getElementById("gantt-track"),
    ganttTicks: document.getElementById("gantt-ticks"),
    ganttLegend: document.getElementById("gantt-legend"),

    resultsAlgoNote: document.getElementById("results-algo-note"),
    resultsTableBody: document.getElementById("results-table-body"),

    eduAlgoTitle: document.getElementById("edu-algo-title"),
    eduAlgoDescription: document.getElementById("edu-algo-description")
  };

  /* ========================================================================
     Utility Helpers
     ======================================================================== */

  /**
   * Assigns a distinct color to a process based on its queue index.
   * Falls back to golden-angle HSL hues when more than 10 processes exist.
   */
  function getProcessColor(index) {
    if (index < PROCESS_COLORS.length) {
      return PROCESS_COLORS[index];
    }
    const hue = (index * 137.508) % 360;
    return `hsl(${Math.round(hue)}, 72%, 48%)`;
  }

  /**
   * Re-computes deterministic colors across all queued processes so each remains distinct.
   */
  function reassignProcessColors() {
    state.processes.forEach((proc, idx) => {
      proc.color = getProcessColor(idx);
    });
  }

  /**
   * Suggests the next available process ID (e.g., P1, P2, P3...).
   */
  function suggestNextProcessId() {
    let counter = state.processes.length + 1;
    const existing = new Set(state.processes.map((p) => p.id.toUpperCase()));
    while (existing.has(`P${counter}`)) {
      counter += 1;
    }
    return `P${counter}`;
  }

  /**
   * Parses and validates an integer field from string input.
   */
  function parseStrictInt(rawValue) {
    const trimmed = String(rawValue).trim();
    if (trimmed === "" || !/^-?\d+$/.test(trimmed)) {
      return null;
    }
    const num = Number(trimmed);
    return Number.isSafeInteger(num) ? num : null;
  }

  /**
   * Formats numbers cleanly (up to 2 decimal places without trailing zeros).
   */
  function formatMetric(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, "");
  }

  function showError(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function clearError(element) {
    element.textContent = "";
    element.hidden = true;
  }

  /* ========================================================================
     CPU Scheduling Algorithms
     ======================================================================== */

  /**
   * Finalizes Gantt timeline and computes CT, TAT, WT, averages, and CPU utilization.
   */
  function buildSimulationResult(algorithmKey, algorithmLabel, processes, timeline, completionMap) {
    const processMetrics = processes.map((proc) => {
      const completionTime = completionMap.get(proc.id);
      const turnaroundTime = completionTime - proc.arrivalTime;
      const waitingTime = turnaroundTime - proc.burstTime;

      return {
        id: proc.id,
        color: proc.color,
        arrivalTime: proc.arrivalTime,
        burstTime: proc.burstTime,
        priority: proc.priority,
        completionTime,
        turnaroundTime,
        waitingTime
      };
    });

    const count = processMetrics.length;
    const totalWaitingTime = processMetrics.reduce((acc, item) => acc + item.waitingTime, 0);
    const totalTurnaroundTime = processMetrics.reduce((acc, item) => acc + item.turnaroundTime, 0);
    const totalBusyTime = timeline
      .filter((block) => block.type === "process")
      .reduce((acc, block) => acc + (block.end - block.start), 0);

    const totalElapsedTime = timeline.length > 0 ? timeline[timeline.length - 1].end : 0;
    const totalIdleTime = totalElapsedTime - totalBusyTime;
    const cpuUtilization = totalElapsedTime > 0 ? (totalBusyTime / totalElapsedTime) * 100 : 0;

    return {
      algorithmKey,
      algorithmLabel,
      timeline,
      processMetrics,
      summary: {
        avgWaitingTime: count > 0 ? totalWaitingTime / count : 0,
        avgTurnaroundTime: count > 0 ? totalTurnaroundTime / count : 0,
        cpuUtilization,
        totalBusyTime,
        totalIdleTime,
        totalElapsedTime
      }
    };
  }

  /**
   * First Come, First Served (FCFS) — Non-preemptive.
   * Ties in arrival time preserve original queue insertion order.
   */
  function runFCFS(processes) {
    const sorted = [...processes].sort((a, b) => {
      if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
      return a.order - b.order;
    });

    const timeline = [];
    const completionMap = new Map();
    let currentTime = 0;

    for (const proc of sorted) {
      if (currentTime < proc.arrivalTime) {
        timeline.push({
          type: "idle",
          id: "IDLE",
          start: currentTime,
          end: proc.arrivalTime
        });
        currentTime = proc.arrivalTime;
      }

      const start = currentTime;
      const end = start + proc.burstTime;
      timeline.push({
        type: "process",
        id: proc.id,
        color: proc.color,
        start,
        end
      });

      currentTime = end;
      completionMap.set(proc.id, end);
    }

    return buildSimulationResult("FCFS", ALGORITHM_INFO.FCFS.shortLabel, processes, timeline, completionMap);
  }

  /**
   * Shortest Job First (SJF) — Non-preemptive.
   * Picks the ready process with minimum burst time; ties broken by arrival time, then insertion order.
   */
  function runSJF(processes) {
    const remaining = [...processes];
    const timeline = [];
    const completionMap = new Map();
    let currentTime = 0;

    while (remaining.length > 0) {
      let ready = remaining.filter((p) => p.arrivalTime <= currentTime);

      if (ready.length === 0) {
        const nextArrival = Math.min(...remaining.map((p) => p.arrivalTime));
        timeline.push({
          type: "idle",
          id: "IDLE",
          start: currentTime,
          end: nextArrival
        });
        currentTime = nextArrival;
        ready = remaining.filter((p) => p.arrivalTime <= currentTime);
      }

      ready.sort((a, b) => {
        if (a.burstTime !== b.burstTime) return a.burstTime - b.burstTime;
        if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
        return a.order - b.order;
      });

      const chosen = ready[0];
      const start = currentTime;
      const end = start + chosen.burstTime;

      timeline.push({
        type: "process",
        id: chosen.id,
        color: chosen.color,
        start,
        end
      });

      currentTime = end;
      completionMap.set(chosen.id, end);

      const removeIdx = remaining.findIndex((p) => p.id === chosen.id);
      remaining.splice(removeIdx, 1);
    }

    return buildSimulationResult("SJF", ALGORITHM_INFO.SJF.shortLabel, processes, timeline, completionMap);
  }

  /**
   * Priority Scheduling — Non-preemptive.
   * Smaller priority value indicates higher priority; ties broken by arrival time, then insertion order.
   */
  function runPriority(processes) {
    const remaining = [...processes];
    const timeline = [];
    const completionMap = new Map();
    let currentTime = 0;

    while (remaining.length > 0) {
      let ready = remaining.filter((p) => p.arrivalTime <= currentTime);

      if (ready.length === 0) {
        const nextArrival = Math.min(...remaining.map((p) => p.arrivalTime));
        timeline.push({
          type: "idle",
          id: "IDLE",
          start: currentTime,
          end: nextArrival
        });
        currentTime = nextArrival;
        ready = remaining.filter((p) => p.arrivalTime <= currentTime);
      }

      ready.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
        return a.order - b.order;
      });

      const chosen = ready[0];
      const start = currentTime;
      const end = start + chosen.burstTime;

      timeline.push({
        type: "process",
        id: chosen.id,
        color: chosen.color,
        start,
        end
      });

      currentTime = end;
      completionMap.set(chosen.id, end);

      const removeIdx = remaining.findIndex((p) => p.id === chosen.id);
      remaining.splice(removeIdx, 1);
    }

    return buildSimulationResult(
      "PRIORITY",
      ALGORITHM_INFO.PRIORITY.shortLabel,
      processes,
      timeline,
      completionMap
    );
  }

  /**
   * Round Robin (RR) — Preemptive time-sliced scheduling.
   * Newly arrived processes at or before currentTime enter the ready queue
   * before a preempted process is re-queued at the tail.
   */
  function runRoundRobin(processes, quantum) {
    const sorted = [...processes].sort((a, b) => {
      if (a.arrivalTime !== b.arrivalTime) return a.arrivalTime - b.arrivalTime;
      return a.order - b.order;
    });

    const remainingTime = new Map(sorted.map((p) => [p.id, p.burstTime]));
    const readyQueue = [];
    const timeline = [];
    const completionMap = new Map();

    let nextIdx = 0;
    let completed = 0;
    let currentTime = 0;

    function enqueueArrivals(upToTime) {
      while (nextIdx < sorted.length && sorted[nextIdx].arrivalTime <= upToTime) {
        readyQueue.push(sorted[nextIdx]);
        nextIdx += 1;
      }
    }

    enqueueArrivals(0);

    while (completed < sorted.length) {
      if (readyQueue.length === 0) {
        const nextArrival = sorted[nextIdx].arrivalTime;
        timeline.push({
          type: "idle",
          id: "IDLE",
          start: currentTime,
          end: nextArrival
        });
        currentTime = nextArrival;
        enqueueArrivals(currentTime);
      }

      const currentProc = readyQueue.shift();
      const rem = remainingTime.get(currentProc.id);
      const execSlice = Math.min(quantum, rem);
      const start = currentTime;
      const end = start + execSlice;

      timeline.push({
        type: "process",
        id: currentProc.id,
        color: currentProc.color,
        start,
        end
      });

      currentTime = end;
      const updatedRem = rem - execSlice;
      remainingTime.set(currentProc.id, updatedRem);

      enqueueArrivals(currentTime);

      if (updatedRem > 0) {
        readyQueue.push(currentProc);
      } else {
        completed += 1;
        completionMap.set(currentProc.id, currentTime);
      }
    }

    return buildSimulationResult(
      "RR",
      `${ALGORITHM_INFO.RR.shortLabel} (q=${quantum})`,
      processes,
      timeline,
      completionMap
    );
  }

  /* ========================================================================
     UI Rendering Functions
     ======================================================================== */

  function updateStatusUI(statusKey, headerText, kpiLabel, kpiSub) {
    state.status = statusKey;
    dom.headerStatusPill.dataset.state = statusKey;
    dom.headerStatusText.textContent = headerText;
    dom.metricSimStatus.textContent = kpiLabel;
    if (kpiSub !== undefined) {
      dom.metricSimSub.textContent = kpiSub;
    }
  }

  function renderProcessQueue() {
    dom.processCountBadge.textContent = `${state.processes.length} queued`;
    dom.processQueueBody.innerHTML = "";

    if (state.processes.length === 0) {
      const emptyRow = document.createElement("tr");
      emptyRow.className = "empty-row";
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No processes added yet. Add one above or load example data.";
      emptyRow.appendChild(td);
      dom.processQueueBody.appendChild(emptyRow);
      return;
    }

    for (const proc of state.processes) {
      const tr = document.createElement("tr");

      // Process ID cell with color swatch
      const tdPid = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "pid-badge";
      const swatch = document.createElement("span");
      swatch.className = "pid-swatch";
      swatch.style.backgroundColor = proc.color;
      const pidLabel = document.createElement("span");
      pidLabel.textContent = proc.id;
      badge.append(swatch, pidLabel);
      tdPid.appendChild(badge);

      const tdArrival = document.createElement("td");
      tdArrival.className = "num-cell";
      tdArrival.textContent = proc.arrivalTime;

      const tdBurst = document.createElement("td");
      tdBurst.className = "num-cell";
      tdBurst.textContent = proc.burstTime;

      const tdPriority = document.createElement("td");
      tdPriority.className = "num-cell";
      tdPriority.textContent = proc.priority;

      const tdAction = document.createElement("td");
      tdAction.className = "col-action";
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-icon-remove";
      removeBtn.title = `Remove ${proc.id}`;
      removeBtn.setAttribute("aria-label", `Remove process ${proc.id}`);
      removeBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      `;
      removeBtn.addEventListener("click", () => removeProcess(proc.id));
      tdAction.appendChild(removeBtn);

      tr.append(tdPid, tdArrival, tdBurst, tdPriority, tdAction);
      dom.processQueueBody.appendChild(tr);
    }
  }

  function updateEducationalNotes() {
    const info = ALGORITHM_INFO[state.selectedAlgorithm];
    dom.eduAlgoTitle.textContent = info.label;
    dom.eduAlgoDescription.textContent = info.description;
  }

  function resetResultsDisplay() {
    stopPlayback();
    state.simulation = null;
    state.playback.currentTime = 0;
    state.playback.totalTime = 0;

    dom.metricAvgWt.textContent = "—";
    dom.metricAvgTat.textContent = "—";
    dom.metricCpuUtil.textContent = "—";
    dom.metricCpuSub.textContent = "Busy / Total Elapsed Time";

    dom.ganttAlgoBadge.textContent = "No Algorithm Run";
    dom.playbackClock.textContent = "t = 0 / 0";
    dom.inspectorText.textContent = "Run a simulation to inspect timeline execution.";

    dom.ganttEmpty.hidden = false;
    dom.ganttCanvas.hidden = true;
    dom.ganttTrack.innerHTML = "";
    dom.ganttTicks.innerHTML = "";
    dom.ganttLegend.innerHTML = "";
    dom.ganttPlayhead.classList.remove("visible");

    dom.resultsAlgoNote.textContent = "Awaiting simulation";
    dom.resultsTableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="7">No simulation results yet. Run a simulation to compute metrics.</td>
      </tr>
    `;

    dom.btnPlayTimeline.disabled = true;
    dom.btnPauseTimeline.disabled = true;

    if (state.processes.length === 0) {
      updateStatusUI("idle", "Idle — No Processes", "Idle", "Add processes to begin");
    } else {
      updateStatusUI("ready", `Ready — ${state.processes.length} Processes`, "Ready", "Click Run Simulation");
    }
  }

  function renderSimulationResults(result) {
    const { summary, processMetrics, timeline, algorithmLabel } = result;

    // KPI Cards
    dom.metricAvgWt.textContent = `${formatMetric(summary.avgWaitingTime)}`;
    dom.metricAvgTat.textContent = `${formatMetric(summary.avgTurnaroundTime)}`;
    dom.metricCpuUtil.textContent = `${summary.cpuUtilization.toFixed(1)}%`;
    dom.metricCpuSub.textContent = `${summary.totalBusyTime} busy / ${summary.totalElapsedTime} total`;

    // Gantt Header Badges
    dom.ganttAlgoBadge.textContent = algorithmLabel;
    dom.resultsAlgoNote.textContent = `${algorithmLabel} • ${processMetrics.length} processes`;

    // Build Results Table
    dom.resultsTableBody.innerHTML = "";
    for (const row of processMetrics) {
      const tr = document.createElement("tr");

      const tdProc = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "pid-badge";
      const swatch = document.createElement("span");
      swatch.className = "pid-swatch";
      swatch.style.backgroundColor = row.color;
      const pidText = document.createElement("span");
      pidText.textContent = row.id;
      badge.append(swatch, pidText);
      tdProc.appendChild(badge);

      const tdAt = document.createElement("td");
      tdAt.className = "num-cell";
      tdAt.textContent = row.arrivalTime;

      const tdBt = document.createElement("td");
      tdBt.className = "num-cell";
      tdBt.textContent = row.burstTime;

      const tdPri = document.createElement("td");
      tdPri.className = "num-cell";
      tdPri.textContent = row.priority;

      const tdCt = document.createElement("td");
      tdCt.className = "highlight-metric";
      tdCt.textContent = row.completionTime;

      const tdTat = document.createElement("td");
      tdTat.className = "highlight-metric";
      tdTat.textContent = row.turnaroundTime;

      const tdWt = document.createElement("td");
      tdWt.className = "highlight-metric";
      tdWt.textContent = row.waitingTime;

      tr.append(tdProc, tdAt, tdBt, tdPri, tdCt, tdTat, tdWt);
      dom.resultsTableBody.appendChild(tr);
    }

    // Build Gantt Chart
    renderGanttChart(timeline, summary.totalElapsedTime, processMetrics);
  }

  function renderGanttChart(timeline, totalElapsedTime, processMetrics) {
    dom.ganttEmpty.hidden = true;
    dom.ganttCanvas.hidden = false;
    dom.ganttTrack.innerHTML = "";
    dom.ganttTicks.innerHTML = "";
    dom.ganttLegend.innerHTML = "";

    // Ensure enough horizontal space per time unit so small slices remain legible
    const minPxWidth = Math.max(0, totalElapsedTime * 36);
    dom.ganttTrackWrapper.style.minWidth = minPxWidth > 0 ? `${minPxWidth}px` : "100%";

    const tickSet = new Set([0]);
    let hasIdle = false;

    for (const block of timeline) {
      const duration = block.end - block.start;
      const leftPct = (block.start / totalElapsedTime) * 100;
      const widthPct = (duration / totalElapsedTime) * 100;

      const el = document.createElement("div");
      el.className = `gantt-block ${block.type === "idle" ? "idle" : "process"}`;
      el.dataset.start = String(block.start);
      el.dataset.end = String(block.end);
      el.dataset.id = block.id;
      el.style.left = `${leftPct}%`;
      el.style.width = `${widthPct}%`;
      el.title = `${block.id}: t = ${block.start} → ${block.end} (Duration: ${duration})`;

      if (block.type === "process") {
        el.style.backgroundColor = block.color;
      } else {
        hasIdle = true;
      }

      const titleSpan = document.createElement("span");
      titleSpan.className = "gantt-block-title";
      titleSpan.textContent = block.id;

      const durSpan = document.createElement("span");
      durSpan.className = "gantt-block-duration";
      durSpan.textContent = `${duration}u`;

      el.append(titleSpan, durSpan);
      dom.ganttTrack.appendChild(el);

      tickSet.add(block.start);
      tickSet.add(block.end);
    }

    // Render aligned boundary timestamps
    const sortedTicks = Array.from(tickSet).sort((a, b) => a - b);
    for (const tick of sortedTicks) {
      const tickEl = document.createElement("span");
      tickEl.className = "gantt-tick";
      if (tick === 0) tickEl.classList.add("tick-start");
      if (tick === totalElapsedTime) tickEl.classList.add("tick-end");
      tickEl.style.left = `${(tick / totalElapsedTime) * 100}%`;
      tickEl.textContent = String(tick);
      dom.ganttTicks.appendChild(tickEl);
    }

    // Render legend
    for (const proc of processMetrics) {
      const item = document.createElement("div");
      item.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.backgroundColor = proc.color;
      const label = document.createElement("span");
      label.textContent = `${proc.id} (AT:${proc.arrivalTime}, BT:${proc.burstTime})`;
      item.append(swatch, label);
      dom.ganttLegend.appendChild(item);
    }

    if (hasIdle) {
      const idleItem = document.createElement("div");
      idleItem.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch idle";
      const label = document.createElement("span");
      label.textContent = "CPU Idle";
      idleItem.append(swatch, label);
      dom.ganttLegend.appendChild(idleItem);
    }
  }

  /* ========================================================================
     Animated Timeline Playback
     ======================================================================== */

  function updatePlaybackVisuals(currentTime) {
    const total = state.playback.totalTime;
    if (!state.simulation || total <= 0) return;

    const clamped = Math.max(0, Math.min(currentTime, total));
    const pct = (clamped / total) * 100;

    dom.ganttPlayhead.classList.add("visible");
    dom.ganttPlayhead.style.left = `${pct}%`;
    dom.playbackClock.textContent = `t = ${clamped.toFixed(1).replace(/\.0$/, "")} / ${total}`;

    const blocks = dom.ganttTrack.querySelectorAll(".gantt-block");
    let activeBlock = null;

    blocks.forEach((blockEl) => {
      const start = Number(blockEl.dataset.start);
      const end = Number(blockEl.dataset.end);

      blockEl.classList.remove("active", "unreached");

      if (clamped < start) {
        blockEl.classList.add("unreached");
      } else if (clamped >= start && clamped < end) {
        blockEl.classList.add("active");
        activeBlock = { id: blockEl.dataset.id, start, end };
      }
    });

    if (clamped >= total) {
      const last = state.simulation.timeline[state.simulation.timeline.length - 1];
      dom.inspectorText.textContent = `Completed at t = ${total} (last: ${last.id} [${last.start}→${last.end}])`;
    } else if (activeBlock) {
      if (activeBlock.id === "IDLE") {
        dom.inspectorText.textContent = `CPU Idle from t = ${activeBlock.start} to ${activeBlock.end}`;
      } else {
        dom.inspectorText.textContent = `Executing ${activeBlock.id} (${activeBlock.start} → ${activeBlock.end})`;
      }
    }
  }

  function stopPlayback() {
    if (state.playback.rafId !== null) {
      cancelAnimationFrame(state.playback.rafId);
      state.playback.rafId = null;
    }
    state.playback.isPlaying = false;
    state.playback.lastFrameTs = null;
  }

  function playbackStep(timestamp) {
    if (!state.playback.isPlaying) return;

    if (state.playback.lastFrameTs === null) {
      state.playback.lastFrameTs = timestamp;
    }

    const deltaSec = (timestamp - state.playback.lastFrameTs) / 1000;
    state.playback.lastFrameTs = timestamp;

    state.playback.currentTime += deltaSec * state.playback.unitsPerSecond;

    if (state.playback.currentTime >= state.playback.totalTime) {
      state.playback.currentTime = state.playback.totalTime;
      updatePlaybackVisuals(state.playback.currentTime);
      stopPlayback();
      dom.btnPlayTimeline.disabled = false;
      dom.btnPauseTimeline.disabled = true;
      updateStatusUI("completed", "Simulation Completed", "Completed", "Playback finished");
      return;
    }

    updatePlaybackVisuals(state.playback.currentTime);
    state.playback.rafId = requestAnimationFrame(playbackStep);
  }

  function startPlayback() {
    if (!state.simulation || state.playback.totalTime <= 0) return;

    // Restart from 0 if already at the end
    if (state.playback.currentTime >= state.playback.totalTime) {
      state.playback.currentTime = 0;
    }

    stopPlayback();
    state.playback.isPlaying = true;
    dom.btnPlayTimeline.disabled = true;
    dom.btnPauseTimeline.disabled = false;
    updateStatusUI("playing", "Playing Timeline...", "Playing", "Animating CPU execution");

    updatePlaybackVisuals(state.playback.currentTime);
    state.playback.rafId = requestAnimationFrame(playbackStep);
  }

  function pausePlayback() {
    if (!state.playback.isPlaying) return;
    stopPlayback();
    dom.btnPlayTimeline.disabled = false;
    dom.btnPauseTimeline.disabled = true;
    updateStatusUI("paused", "Timeline Paused", "Paused", `Paused at t = ${state.playback.currentTime.toFixed(1)}`);
  }

  /* ========================================================================
     Process Management Actions
     ======================================================================== */

  function addProcessFromForm(event) {
    event.preventDefault();
    clearError(dom.formError);

    const pid = dom.inputPid.value.trim();
    const arrival = parseStrictInt(dom.inputArrival.value);
    const burst = parseStrictInt(dom.inputBurst.value);
    const priority = parseStrictInt(dom.inputPriority.value);

    if (!pid) {
      showError(dom.formError, "Process ID is required.");
      dom.inputPid.focus();
      return;
    }

    if (state.processes.some((p) => p.id.toLowerCase() === pid.toLowerCase())) {
      showError(dom.formError, `Process ID "${pid}" already exists. Duplicate IDs are not allowed.`);
      dom.inputPid.focus();
      return;
    }

    if (arrival === null || arrival < 0) {
      showError(dom.formError, "Arrival Time must be a whole number ≥ 0.");
      dom.inputArrival.focus();
      return;
    }

    if (burst === null || burst < 1) {
      showError(dom.formError, "Burst Time must be a whole number ≥ 1.");
      dom.inputBurst.focus();
      return;
    }

    if (priority === null || priority < 1) {
      showError(dom.formError, "Priority must be a whole number ≥ 1 (smaller = higher priority).");
      dom.inputPriority.focus();
      return;
    }

    state.processes.push({
      id: pid,
      arrivalTime: arrival,
      burstTime: burst,
      priority,
      color: getProcessColor(state.processes.length),
      order: state.nextOrder++
    });

    renderProcessQueue();
    resetResultsDisplay();

    // Prepare form for convenient rapid entry
    dom.inputPid.value = suggestNextProcessId();
    dom.inputBurst.value = "";
    dom.inputPid.focus();
  }

  function removeProcess(pid) {
    state.processes = state.processes.filter((p) => p.id !== pid);
    reassignProcessColors();
    renderProcessQueue();
    resetResultsDisplay();
    dom.inputPid.value = suggestNextProcessId();
  }

  function clearAllProcesses() {
    clearError(dom.formError);
    clearError(dom.quantumError);
    state.processes = [];
    state.nextOrder = 0;
    renderProcessQueue();
    resetResultsDisplay();
    dom.inputPid.value = "P1";
    dom.inputArrival.value = "0";
    dom.inputBurst.value = "";
    dom.inputPriority.value = "1";
  }

  function loadExampleData() {
    clearError(dom.formError);
    clearError(dom.quantumError);

    state.processes = EXAMPLE_PROCESSES.map((item, idx) => ({
      id: item.id,
      arrivalTime: item.arrivalTime,
      burstTime: item.burstTime,
      priority: item.priority,
      color: getProcessColor(idx),
      order: idx
    }));
    state.nextOrder = EXAMPLE_PROCESSES.length;

    renderProcessQueue();
    resetResultsDisplay();
    dom.inputPid.value = suggestNextProcessId();
  }

  function handleRunSimulation() {
    clearError(dom.formError);
    clearError(dom.quantumError);

    if (state.processes.length === 0) {
      showError(dom.formError, "Add at least one process or click 'Load Example Data' before running.");
      return;
    }

    let result;
    if (state.selectedAlgorithm === "FCFS") {
      result = runFCFS(state.processes);
    } else if (state.selectedAlgorithm === "SJF") {
      result = runSJF(state.processes);
    } else if (state.selectedAlgorithm === "PRIORITY") {
      result = runPriority(state.processes);
    } else if (state.selectedAlgorithm === "RR") {
      const quantum = parseStrictInt(dom.inputQuantum.value);
      if (quantum === null || quantum < 1) {
        showError(dom.quantumError, "Time Quantum must be a whole number ≥ 1.");
        dom.inputQuantum.focus();
        return;
      }
      result = runRoundRobin(state.processes, quantum);
    }

    stopPlayback();
    state.simulation = result;

    const total = result.summary.totalElapsedTime;
    state.playback.totalTime = total;
    state.playback.currentTime = total;
    // Target ~4 to 10 seconds of animation depending on total duration
    const desiredDurationSec = Math.min(10, Math.max(4, total * 0.45));
    state.playback.unitsPerSecond = total > 0 ? total / desiredDurationSec : 1;

    renderSimulationResults(result);
    updatePlaybackVisuals(total);

    dom.btnPlayTimeline.disabled = total <= 0;
    dom.btnPauseTimeline.disabled = true;
    updateStatusUI("completed", `Completed — ${result.algorithmLabel}`, "Completed", "Click Play Timeline to animate");
  }

  /* ========================================================================
     Event Listeners & Initialization
     ======================================================================== */

  function bindEvents() {
    dom.processForm.addEventListener("submit", addProcessFromForm);
    dom.btnClearProcesses.addEventListener("click", clearAllProcesses);
    dom.btnLoadExample.addEventListener("click", loadExampleData);
    dom.btnRunSim.addEventListener("click", handleRunSimulation);
    dom.btnPlayTimeline.addEventListener("click", startPlayback);
    dom.btnPauseTimeline.addEventListener("click", pausePlayback);

    dom.algoRadios.forEach((radio) => {
      radio.addEventListener("change", (event) => {
        state.selectedAlgorithm = event.target.value;
        dom.quantumContainer.hidden = state.selectedAlgorithm !== "RR";
        clearError(dom.quantumError);
        updateEducationalNotes();

        if (state.simulation) {
          resetResultsDisplay();
        }
      });
    });

    dom.inputQuantum.addEventListener("input", () => {
      clearError(dom.quantumError);
    });
  }

  function init() {
    bindEvents();
    updateEducationalNotes();
    renderProcessQueue();
    resetResultsDisplay();
    dom.inputPid.value = "P1";
  }

  init();
})();
