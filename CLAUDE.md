# cpu-scheduling-algorithms

Static page that runs 9 CPU scheduling algorithms (FCFS, SJF, SRTF, LJF, LRTF, PNP, PP,
RR, HRRN) on user-entered processes with CPU/IO bursts. For OS students. Live on GitHub Pages.

## Commands (verified)

- `npm install`
- `npm test` (node, no framework; all must pass)
- `npm run lint` (eslint), `npm run format:check` (prettier), `npx --yes htmlhint index.html`
- Run: `python3 -m http.server 8000`, open http://localhost:8000
- Browser smoke: `node ~/.claude/skills/audit/browse.js .` (follows `browse.json`, exit 0 = no console errors; writes `.audit/`, delete it after)
- CI runs all four checks on Node 24; Pages deploys on push to main.

## Layout

- `scheduler.js`: engine. No DOM. Loaded by a script tag AND `require`d by tests, so keep the `module.exports` guard at the bottom.
- `script.js`: UI. Reads the form, calls the engine, draws charts. Uses globals from scheduler.js (`Input`, `CPUScheduler`, ...).
- `index.html`, `style.css`: layout, CSS vars for theme colours (`--surface`, `--switch`, `--idle`...).
- `tests/scheduler.test.js`: `runTest(name, processes, algo, expected, options)`; processes use `bt` or `processTime: [cpu, io, cpu...]`.

## Limits

- `MAX_PROCESSES`, `MAX_CPU_BURSTS`, `MAX_BURST`, `MAX_ARRIVAL` at the top of script.js, `max` on `#tq` (100) and `#context-switch` (10) in index.html. Worst case (20 x 5 x 100-unit bursts, RR quantum 1, switch 10) blocks ~1 s in Chromium; raise them only with a timing check.

## Share link

- `#a=<algo>&o=<1|-1>&q=<quantum>&c=<switch>&p=<priority>.<arrival>.<b1-b2-b3>_...` (`linkHash`/`loadHash` in script.js). Every value goes through `clampInput`, so a link can never set what the form would not allow; `LINK_MAX_PROCESSES` (20) and `LINK_MAX_BURSTS` (9) cap how much a link can load. Keep old links loading if you change the format.

## Conventions

- 4-space indent, double quotes, prettier enforces it. `let` is common, keep the style.
- Comments are short lower-case `//` lines explaining the why.
- Time steps one unit at a time; output.schedule entries are `[id, length]`, id 1-based, -1 idle, -2 context switch.
- Gantt and Timeline are plain HTML/CSS (`drawTimeline` in script.js, `.tl-*` classes in style.css). Only Chart.js 4 comes from a CDN (`scales.x`/`scales.y`, `Chart.defaults.color`).

## Gotchas

- A context switch runs only when a process leaves the CPU and another is ready (RR quantum end, burst end, preemption). `output.contextSwitches` is the real count; the UI shows it as is.
- Cost grows with total burst time (one step per time unit, one copied time log snapshot per step). The RR chart and the comparison run one schedule per quantum/algorithm, so they pass `recordLog = false` to skip the time log.
- Ties go to the lower process id; burst-based algorithms compare the current/next CPU burst (`currentBurst` in scheduler.js), not total CPU time. README and the page's "How ties and switches are handled" list document these rules: change both if you change them.
- Open issues #9-#12 are good-first-issues for outside contributors; leave them for contributors.

## Do not touch

- `.github/workflows/jekyll-gh-pages.yml` (deploy), `LICENSE`, `docs/demo.gif`.

After a change that alters how to run it, the layout, or behaviour, update this file,
.claude/agents/ and README in the same commit.
