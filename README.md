# CPU Scheduler Simulator — KernelLab

**KernelLab** is an interactive, educational Operating Systems web application that simulates classic CPU scheduling algorithms, visualizes execution timelines using an animated Gantt chart, and computes process-level and system-level performance metrics.

Built strictly with **HTML5**, **CSS3**, and **Vanilla JavaScript** — no frameworks, bundlers, databases, or backend servers required.

---

## Features

- **Process Management**
  - Add processes with **Process ID**, **Arrival Time**, **Burst Time**, and **Priority**.
  - Strict input validation (prevents empty/non-integer values, negative arrival times, zero/negative burst or priority values, and duplicate Process IDs).
  - Remove individual processes, clear the entire queue, or load curated example data with one click.
- **CPU Scheduling Algorithms**
  1. **FCFS (First Come, First Served)** — Non-preemptive FIFO dispatch by arrival time.
  2. **SJF (Shortest Job First)** — Non-preemptive dispatch choosing the ready process with the smallest burst time.
  3. **Priority Scheduling** — Non-preemptive dispatch where a **smaller priority number indicates higher priority** (e.g., `1` has higher priority than `2`).
  4. **Round Robin (RR)** — Preemptive time-sliced scheduling with a configurable **Time Quantum ($q$)**.
  - Accurately models staggered arrival times, CPU idle periods (e.g., when no process has arrived yet), and tie-breaking rules.
- **Animated Gantt Chart Visualization**
  - Color-coded execution blocks proportional to duration.
  - Distinct hatched styling for **CPU Idle** intervals.
  - Aligned start and completion timestamp ticks.
  - **Play Timeline** / **Pause Timeline** controls with a moving playhead cursor and live CPU state inspector.
- **Performance Metrics Dashboard**
  - Per-process **Completion Time (CT)**, **Turnaround Time (TAT)**, and **Waiting Time (WT)**.
  - Summary KPIs for **Average Waiting Time**, **Average Turnaround Time**, **CPU Utilization (%)**, and **Simulation Status**.

---

## Project Structure

```text
mini-project/
├── index.html   # Semantic HTML5 structure and dashboard layout
├── style.css    # Dark navy & blue responsive UI styling and Gantt chart layout
├── script.js    # Scheduling algorithms, input validation, metrics, and playback
└── README.md    # Project documentation and local run instructions
```

---

## How to Run Locally

Because KernelLab uses pure HTML5, CSS3, and Vanilla JavaScript, you can run it directly in any modern browser:

### Option 1: Open Directly in Browser (Fastest)
1. Navigate to the project folder (`mini-project/`).
2. Double-click `index.html` (or right-click → **Open with** → Chrome, Edge, Firefox, or Safari).

### Option 2: Run with a Local Static Server (Optional)
If you prefer serving over `http://localhost`:

```bash
# Using Python 3
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

---

## Scheduling Formulas Used

- **Turnaround Time (TAT)**  
  `TAT = Completion Time − Arrival Time`
- **Waiting Time (WT)**  
  `WT = Turnaround Time − Burst Time`
- **Average Waiting Time**  
  `Avg WT = (Sum of Waiting Times) / Number of Processes`
- **Average Turnaround Time**  
  `Avg TAT = (Sum of Turnaround Times) / Number of Processes`
- **CPU Utilization (%)**  
  `CPU Utilization = (Total CPU Busy Time / Total Elapsed Time) × 100`

---

## Built-in Example Dataset

Clicking **Load Example Data** loads four processes designed to demonstrate staggered arrivals, algorithm differences, and CPU idle gaps:

| Process ID | Arrival Time | Burst Time | Priority |
| :--------- | :----------: | :--------: | :------: |
| `P1`       | 0            | 5          | 2        |
| `P2`       | 2            | 3          | 1        |
| `P3`       | 4            | 1          | 4        |
| `P4`       | 11           | 3          | 3        |

Notice the idle interval between `t = 9` and `t = 11` before `P4` arrives, resulting in **85.7% CPU Utilization** (`12 / 14 × 100`).
# miniproject
