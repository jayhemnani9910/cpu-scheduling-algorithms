const algoSelect = document.getElementById("algo");
const priorityOrder = document.getElementById("priority-order");
const timeQuantum = document.getElementById("tq");
const contextSwitch = document.getElementById("context-switch");
const processBody = document.getElementById("processes");
const outputDiv = document.getElementById("output");
const emptyState = outputDiv.innerHTML;

const ALGORITHM_NAMES = {
    fcfs: "FCFS",
    sjf: "SJF",
    srtf: "SRTF",
    ljf: "LJF",
    lrtf: "LRTF",
    rr: "RR",
    hrrn: "HRRN",
    pnp: "PNP",
    pp: "PP",
};
const METRICS = [
    ["Completion", "#3366CC"],
    ["Turnaround", "#DC3912"],
    ["Waiting", "#FF9900"],
    ["Response", "#109618"],
];
const LANES = {
    remain: "Not arrived",
    ready: "Ready",
    running: "Running",
    block: "Blocked (IO)",
    terminate: "Done",
};

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const round = (value, digits = 2) => Number(value.toFixed(digits));
const sum = (values) => values.reduce((total, value) => total + value, 0);

//---------- setup form ----------

function syncSettings() {
    let algorithm = algoSelect.value;
    document.body.classList.toggle("show-priority", algorithm === "pnp" || algorithm === "pp");
    document.body.classList.toggle("show-rr", algorithm === "rr");
}

//limits keep one Calculate to about a second at worst (the RR chart runs one schedule per quantum)
const MAX_PROCESSES = 20;
const MAX_CPU_BURSTS = 5;
const MAX_BURST = 100;
const MAX_ARRIVAL = 999;

function numberInput(min, max, value) {
    return `<input type="number" min="${min}" max="${max}" step="1" value="${value}" />`;
}

function burstHTML(kind) {
    return `<label class="burst ${kind.toLowerCase()}">${kind}${numberInput(1, MAX_BURST, 1)}</label>`;
}

function addProcess() {
    processBody.insertRow().innerHTML = `
        <td class="process-id"></td>
        <td class="priority-only"><label class="cell-label"><span class="cell-name">Priority</span>${numberInput(1, 99, 1)}</label></td>
        <td><label class="cell-label"><span class="cell-name">Arrival</span>${numberInput(0, MAX_ARRIVAL, 0)}</label></td>
        <td><div class="bursts">${burstHTML("CPU")}</div></td>
        <td class="row-actions">
            <button type="button" class="icon" data-action="add-io" title="Add an IO burst and a CPU burst">+ IO</button>
            <button type="button" class="icon" data-action="remove-io" title="Remove the last IO and CPU burst">&minus; IO</button>
            <button type="button" class="icon" data-action="remove" title="Remove this process" aria-label="Remove this process">&times;</button>
        </td>`;
    refreshRows();
}

//process ids follow row order, so renumber after any change
function refreshRows() {
    let rows = [...processBody.rows];
    rows.forEach((row, i) => {
        row.cells[0].textContent = "P" + (i + 1);
        let burstCount = row.querySelectorAll(".burst").length;
        row.querySelector('[data-action="remove-io"]').disabled = burstCount === 1;
        row.querySelector('[data-action="add-io"]').disabled = burstCount >= 2 * MAX_CPU_BURSTS - 1;
        row.querySelector('[data-action="remove"]').disabled = rows.length === 1;
    });
    document.getElementById("add-process").disabled = rows.length >= MAX_PROCESSES;
}

processBody.onclick = (event) => {
    let button = event.target.closest("button");
    if (!button) {
        return;
    }
    let row = button.closest("tr");
    let bursts = row.querySelector(".bursts");
    switch (button.dataset.action) {
        case "add-io":
            bursts.insertAdjacentHTML("beforeend", burstHTML("IO") + burstHTML("CPU"));
            break;
        case "remove-io":
            bursts.lastElementChild.remove();
            bursts.lastElementChild.remove();
            break;
        case "remove":
            row.remove();
            break;
    }
    refreshRows();
};

//whole numbers only, inside the input's min and max
function clampInput(input) {
    let value = Number(input.value);
    let min = Number(input.min);
    let max = input.max === "" ? Infinity : Number(input.max);
    input.value = Number.isInteger(value) ? Math.min(Math.max(value, min), max) : min;
}

document.getElementById("setup").addEventListener("change", (event) => {
    if (event.target.type === "number") {
        clampInput(event.target);
    }
});

//bursts run CPU, IO, CPU, ...; each process starts with one CPU burst
function setProcesses(processes) {
    processBody.innerHTML = "";
    processes.slice(0, MAX_PROCESSES).forEach(({ priority, arrival, bursts }) => {
        bursts = bursts.slice(0, 2 * MAX_CPU_BURSTS - 1);
        addProcess();
        let row = processBody.rows[processBody.rows.length - 1];
        let burstBox = row.querySelector(".bursts");
        for (let i = 1; i < bursts.length; i += 2) {
            burstBox.insertAdjacentHTML("beforeend", burstHTML("IO") + burstHTML("CPU"));
        }
        let inputs = row.querySelectorAll("input");
        [priority, arrival, ...bursts].forEach((value, i) => {
            inputs[i].value = value;
            clampInput(inputs[i]);
        });
    });
    refreshRows();
}

//---------- share link ----------

//#a=rr&o=1&q=2&c=1&p=3.0.6_1.0.2_2.2.3-2-1 (p: priority.arrival.bursts per process)
function linkHash() {
    let processes = [...processBody.rows].map((row) => {
        let [priority, arrival, ...bursts] = [...row.querySelectorAll("input")].map(
            (el) => el.value
        );
        return [priority, arrival, bursts.join("-")].join(".");
    });
    let params = new URLSearchParams({
        a: algoSelect.value,
        o: priorityOrder.value,
        q: timeQuantum.value,
        c: contextSwitch.value,
        p: processes.join("_"),
    });
    return "#" + params.toString();
}

//returns false when the hash holds no processes, so the caller keeps the example
//a link must not load more than a page could sensibly run
const LINK_MAX_PROCESSES = 20;
const LINK_MAX_BURSTS = 9;

function loadHash(hash) {
    let params = new URLSearchParams(hash.slice(1));
    let processes = (params.get("p") || "")
        .split("_")
        .filter(Boolean)
        .slice(0, LINK_MAX_PROCESSES)
        .map((text) => {
            let [priority, arrival, bursts = ""] = text.split(".");
            bursts = bursts.split("-").slice(0, LINK_MAX_BURSTS);
            //bursts alternate CPU, IO, CPU, so a whole process needs an odd count
            if (bursts.length % 2 === 0) {
                bursts.pop();
            }
            return { priority, arrival, bursts };
        });
    if (processes.length === 0) {
        return false;
    }
    if (Object.hasOwn(ALGORITHM_NAMES, params.get("a"))) {
        algoSelect.value = params.get("a");
    }
    if (["1", "-1"].includes(params.get("o"))) {
        priorityOrder.value = params.get("o");
    }
    [
        [timeQuantum, "q"],
        [contextSwitch, "c"],
    ].forEach(([input, key]) => {
        if (params.has(key)) {
            input.value = params.get(key);
            clampInput(input);
        }
    });
    setProcesses(processes);
    return true;
}

function copyLink() {
    let button = document.getElementById("share");
    history.replaceState(null, "", linkHash());
    let inAddressBar = () => (button.textContent = "Link is in the address bar");
    //no clipboard API on plain http pages other than localhost
    if (navigator.clipboard) {
        navigator.clipboard
            .writeText(location.href)
            .then(() => (button.textContent = "Link copied"), inAddressBar);
    } else {
        inAddressBar();
    }
    setTimeout(() => (button.textContent = "Copy link"), 2000);
}

//"mixed" is shown on first load and after Reset, so Calculate gives a useful picture right away
const PRESETS = {
    mixed: [
        { priority: 3, arrival: 0, bursts: [6] },
        { priority: 1, arrival: 0, bursts: [2] },
        { priority: 2, arrival: 2, bursts: [3, 2, 1] },
        { priority: 4, arrival: 4, bursts: [4] },
    ],
    convoy: [
        { priority: 2, arrival: 0, bursts: [10] },
        { priority: 1, arrival: 1, bursts: [1] },
        { priority: 1, arrival: 1, bursts: [1] },
        { priority: 1, arrival: 2, bursts: [1] },
    ],
    io: [
        { priority: 1, arrival: 0, bursts: [3, 4, 2] },
        { priority: 2, arrival: 1, bursts: [2, 2, 3] },
        { priority: 3, arrival: 2, bursts: [5] },
    ],
    starve: [
        { priority: 3, arrival: 0, bursts: [8] },
        { priority: 1, arrival: 1, bursts: [2] },
        { priority: 1, arrival: 3, bursts: [2] },
        { priority: 2, arrival: 5, bursts: [2] },
        { priority: 1, arrival: 7, bursts: [2] },
    ],
};
const EXAMPLE = PRESETS.mixed;

function reset() {
    stopTimeLog();
    history.replaceState(null, "", location.pathname + location.search);
    setProcesses(EXAMPLE);
    algoSelect.value = "fcfs";
    priorityOrder.value = "1";
    timeQuantum.value = 1;
    contextSwitch.value = 0;
    syncSettings();
    outputDiv.innerHTML = emptyState;
}

//---------- scheduling ----------

function readInput(algorithm = algoSelect.value) {
    let input = new Input();
    [...processBody.rows].forEach((row, i) => {
        let [priority, arrival, ...bursts] = [...row.querySelectorAll("input")].map((el) =>
            Number(el.value)
        );
        input.processId.push(i);
        input.priority.push(priority);
        input.arrivalTime.push(arrival);
        input.processTime.push(bursts);
        input.processTimeLength.push(bursts.length);
        //CPU bursts sit at the even indexes
        input.totalBurstTime.push(sum(bursts.filter((_, j) => j % 2 === 0)));
    });
    setAlgorithmNameType(input, algorithm);
    input.contextSwitch = Number(contextSwitch.value);
    input.timeQuantum = Number(timeQuantum.value);
    return input;
}

function schedule(input, recordLog = true) {
    let utility = new Utility();
    let output = new Output();
    setUtility(input, utility);
    CPUScheduler(input, utility, output, Number(priorityOrder.value), recordLog);
    setOutput(input, output);
    return output;
}

//---------- results ----------

function section(title, caption) {
    let card = document.createElement("section");
    card.className = "card";
    card.innerHTML = `<h2>${title}</h2>` + (caption ? `<p class="subtitle">${caption}</p>` : "");
    outputDiv.appendChild(card);
    return card;
}

function showSummary(input, output) {
    let lastCompletion = Math.max(...output.completionTime);
    let [ct, tat, wt, rt] = output.averageTimes;
    let stats = [
        ["Avg turnaround", round(tat)],
        ["Avg waiting", round(wt)],
        ["Avg response", round(rt)],
        ["Avg completion", round(ct)],
        ["CPU utilization", round((sum(input.totalBurstTime) / lastCompletion) * 100) + "%"],
        ["Throughput", round(input.processId.length / lastCompletion, 3) + " / unit"],
    ];
    if (input.contextSwitch > 0) {
        stats.push(["Context switches", output.contextSwitches]);
    }
    let card = section("Results: " + algoSelect.selectedOptions[0].text);
    card.insertAdjacentHTML(
        "beforeend",
        `<div class="stats">${stats
            .map(
                ([label, value]) =>
                    `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`
            )
            .join("")}</div>`
    );
}

//the same process gets the same colour in both timelines, id is 1-based
const PROCESS_COLORS = [
    "#3366CC",
    "#DC3912",
    "#FF9900",
    "#109618",
    "#990099",
    "#0099C6",
    "#DD4477",
    "#66AA00",
    "#B82E2E",
    "#316395",
];
const processColor = (id) => PROCESS_COLORS[(id - 1) % PROCESS_COLORS.length];

//walk the schedule and hand each entry its start and end time
function withTimes(schedule) {
    let time = 0;
    return schedule.map(([id, length]) => {
        let start = time;
        time += length;
        return { id, start, end: time };
    });
}

const percent = (t, end) => (t / end) * 100 + "%";

//at most about 20 ticks: every 1, 2, 5, 10, 20, 50... units
const MIN_UNIT_PX = 8;

//every 1, 2, 5, 10, 20, 50... units, so ticks sit at least ~40 px apart
function tickStep(unitPx) {
    for (let step = 1; ; step *= 10) {
        for (let size of [step, 2 * step, 5 * step]) {
            if (size * unitPx >= 40) {
                return size;
            }
        }
    }
}

//rows of bars on a shared time axis; hover a bar for its exact start and end
function drawTimeline(card, rows, end) {
    let unitPx = Math.max(MIN_UNIT_PX, card.clientWidth / end);
    let step = tickStep(unitPx);
    let ticks = [];
    for (let t = 0; t <= end; t += step) {
        ticks.push(t);
    }
    let showLabels = rows.some(({ label }) => label);
    let rowHTML = rows
        .map(
            ({ label, bars }) => `<div class="tl-row">
                ${showLabels ? `<span class="tl-label">${label}</span>` : ""}
                <div class="tl-track">${bars
                    .map(
                        ({ start, end: stop, text, color, light }) =>
                            `<div class="tl-bar${light ? " light" : ""}" style="left: ${percent(start, end)}; width: ${percent(stop - start, end)}; background: ${color}" title="${text}: ${start} to ${stop}">${text}</div>`
                    )
                    .join("")}</div>
            </div>`
        )
        .join("");
    let axis = ticks
        .map((t) => `<span class="tl-tick" style="left: ${percent(t, end)}">${t}</span>`)
        .join("");
    card.insertAdjacentHTML(
        "beforeend",
        `<div class="chart-scroll"><div class="tl${showLabels ? " labelled" : ""}" style="min-width: ${end * MIN_UNIT_PX}px">
            ${rowHTML}
            <div class="tl-row"><span class="tl-label"></span><div class="tl-axis">${axis}</div></div>
        </div></div>`
    );
}

function showGanttChart(output) {
    let card = section("Gantt chart", "CS is a context switch, Idle means no process was ready.");
    let entries = withTimes(output.schedule).filter(({ start, end }) => end > start);
    let bars = entries.map(({ id, start, end }) =>
        id === -2
            ? { start, end, text: "CS", color: "var(--switch)" }
            : id === -1
              ? { start, end, text: "Idle", color: "var(--idle)", light: true }
              : { start, end, text: "P" + id, color: processColor(id) }
    );
    let end = entries.length ? entries[entries.length - 1].end : 0;
    drawTimeline(card, [{ label: "", bars }], end);
}

function showTimelineChart(input, output) {
    let card = section("Timeline", "When each process held the CPU, and when it was in IO.");
    let entries = withTimes(output.schedule);
    let rows = input.processId.map((i) => ({
        label: "P" + (i + 1),
        bars: entries
            .filter(({ id }) => id === i + 1)
            .map(({ start, end }) => ({
                start,
                end,
                text: "P" + (i + 1),
                color: processColor(i + 1),
            }))
            .concat(
                output.ioTimes
                    .filter(([id]) => id === i + 1)
                    .map(([, start, end]) => ({
                        start,
                        end,
                        text: "IO",
                        color: "var(--io)",
                        light: true,
                    }))
            ),
    }));
    let end = entries.length ? entries[entries.length - 1].end : 0;
    drawTimeline(card, rows, end);
}

function showFinalTable(input, output) {
    let card = section("Process table");
    let columns = [
        ["Arrival", input.arrivalTime],
        ["Burst", input.totalBurstTime],
        ["Completion", output.completionTime],
        ["Turnaround", output.turnAroundTime],
        ["Waiting", output.waitingTime],
        ["Response", output.responseTime],
    ];
    let body = input.processId
        .map(
            (i) =>
                `<tr><td>P${i + 1}</td>${columns.map(([, v]) => `<td>${v[i]}</td>`).join("")}</tr>`
        )
        .join("");
    let averages = ["", "", ...output.averageTimes].map(
        (v) => `<td>${v === "" ? "" : round(v)}</td>`
    );
    card.insertAdjacentHTML(
        "beforeend",
        `<div class="table-wrap"><table class="data-table">
            <thead><tr><th>Process</th>${columns.map(([name]) => `<th>${name}</th>`).join("")}</tr></thead>
            <tbody>${body}</tbody>
            <tfoot><tr><td>Average</td>${averages.join("")}</tr></tfoot>
        </table></div>`
    );
}

//---------- time log player ----------

let timeLogTimer = null;

function stopTimeLog() {
    clearInterval(timeLogTimer);
    timeLogTimer = null;
}

function laneOf(state, id) {
    return Object.keys(LANES).find((lane) => state[lane].includes(id));
}

function showTimeLog(output) {
    let log = output.timeLog;
    let card = section("Time log", "Step through how processes move between states.");
    card.insertAdjacentHTML(
        "beforeend",
        `<div class="player">
            <button type="button" class="icon" data-step="-1" aria-label="Previous step">&#9664;</button>
            <button type="button" class="primary" id="time-log-play">Play</button>
            <button type="button" class="icon" data-step="1" aria-label="Next step">&#9654;</button>
            <input type="range" min="0" max="${log.length - 1}" value="0" aria-label="Time log step" />
            <span class="player-time"></span>
        </div>
        <div class="lanes">${Object.entries(LANES)
            .map(
                ([lane, name]) =>
                    `<div class="lane ${lane}"><h4>${name}</h4><div class="chips"></div></div>`
            )
            .join("")}</div>
        <p class="moves"></p>`
    );
    let slider = card.querySelector("input[type=range]");
    let playButton = card.querySelector("#time-log-play");
    let chips = card.querySelectorAll(".chips");

    function render(index) {
        index = Math.min(Math.max(index, 0), log.length - 1);
        slider.value = index;
        let state = log[index];
        let previous = log[index - 1];
        let moves = [];
        Object.keys(LANES).forEach((lane, i) => {
            chips[i].innerHTML = state[lane]
                .map((id) => {
                    let from = previous && laneOf(previous, id);
                    let moved = from && from !== lane;
                    if (moved) {
                        moves.push(`P${id + 1}: ${LANES[from]} → ${LANES[lane]}`);
                    }
                    return `<span class="chip${moved ? " moved" : ""}">P${id + 1}</span>`;
                })
                .join("");
        });
        card.querySelector(".player-time").textContent =
            state.time < 0 ? "Start" : "t = " + state.time;
        card.querySelector(".moves").textContent = moves.join(" · ");
    }

    function setPlaying(playing) {
        stopTimeLog();
        playButton.textContent = playing ? "Pause" : "Play";
        if (!playing) {
            return;
        }
        if (Number(slider.value) === log.length - 1) {
            render(0);
        }
        timeLogTimer = setInterval(() => {
            let next = Number(slider.value) + 1;
            render(next);
            if (next >= log.length - 1) {
                setPlaying(false);
            }
        }, 1000);
    }

    playButton.onclick = () => setPlaying(timeLogTimer === null);
    slider.oninput = () => {
        setPlaying(false);
        render(Number(slider.value));
    };
    card.querySelectorAll("[data-step]").forEach((button) => {
        button.onclick = () => {
            setPlaying(false);
            render(Number(slider.value) + Number(button.dataset.step));
        };
    });
    render(0);
}

//---------- comparison charts ----------

function drawChart(card, type, labels, datasets, xLabel) {
    //Chart.js comes from a CDN; without it, say so and keep the rest of the results
    if (typeof Chart === "undefined") {
        card.insertAdjacentHTML(
            "beforeend",
            `<p class="subtitle">This chart needs Chart.js, which did not load. Check your internet connection.</p>`
        );
        return;
    }
    Chart.defaults.color = css("--muted");
    Chart.defaults.borderColor = css("--border");
    let box = document.createElement("div");
    box.className = "chart-box";
    let canvas = document.createElement("canvas");
    box.appendChild(canvas);
    card.appendChild(box);
    new Chart(canvas, {
        type,
        data: { labels, datasets },
        options: {
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true },
                x: { title: { display: true, text: xLabel } },
            },
        },
    });
}

function showRoundRobinChart(input) {
    let card = section(
        "Round Robin by time quantum",
        "Averages for every quantum up to the longest CPU burst. Lower is better."
    );
    let longestBurst = Math.max(
        ...input.processTime.flatMap((bursts) => bursts.filter((_, j) => j % 2 === 0))
    );
    let quanta = [];
    let series = [[], [], [], [], []];
    for (let quantum = 1; quantum <= longestBurst; quantum++) {
        let rrInput = readInput("rr");
        rrInput.timeQuantum = quantum;
        let output = schedule(rrInput, false);
        quanta.push(quantum);
        output.averageTimes.forEach((value, i) => series[i].push(value));
        series[4].push(output.contextSwitches);
    }
    let datasets = [...METRICS, ["Context switches", "#990099"]].map(([label, color], i) => ({
        label,
        data: series[i],
        borderColor: color,
        backgroundColor: color,
        fill: false,
    }));
    drawChart(card, "line", quanta, datasets, "Time quantum");
}

function showAlgorithmChart() {
    let card = section(
        "Algorithm comparison",
        "Average times for the same processes under every algorithm. Lower is better."
    );
    let algorithms = Object.keys(ALGORITHM_NAMES);
    let averages = algorithms.map(
        (algorithm) => schedule(readInput(algorithm), false).averageTimes
    );
    let datasets = METRICS.map(([label, color], i) => ({
        label,
        data: averages.map((times) => times[i]),
        backgroundColor: color,
    }));
    drawChart(card, "bar", Object.values(ALGORITHM_NAMES), datasets, "Algorithm");
}

//---------- wiring ----------

function calculate() {
    stopTimeLog();
    outputDiv.innerHTML = "";
    let input = readInput();
    let output = schedule(input);
    showSummary(input, output);
    showGanttChart(output);
    showTimelineChart(input, output);
    showFinalTable(input, output);
    showTimeLog(output);
    if (input.algorithm === "rr") {
        showRoundRobinChart(input);
    }
    showAlgorithmChart();
    outputDiv.scrollIntoView({ behavior: "smooth", block: "start" });
}

algoSelect.onchange = syncSettings;
document.getElementById("add-process").onclick = addProcess;
document.getElementById("reset").onclick = reset;
document.getElementById("share").onclick = copyLink;
document.getElementById("preset").onchange = (event) => {
    if (event.target.value) {
        setProcesses(PRESETS[event.target.value]);
        event.target.value = "";
    }
};
document.getElementById("calculate").onclick = calculate;

if (!loadHash(location.hash)) {
    setProcesses(EXAMPLE);
}
syncSettings();

//a second shared link opened in the same tab only changes the hash
window.addEventListener("hashchange", () => {
    if (loadHash(location.hash)) {
        stopTimeLog();
        syncSettings();
        outputDiv.innerHTML = emptyState;
    }
});
