# Zakład 9 (AI Quest)

A graphical game that teaches Python and AI engineering from zero. You drive around a rainy district at night and work the night shift in an underground data plant that was shut down in 1994 and is somehow still running. Documents ride a belt into a machine, and a few lines of Python decide where they end up. The machine is broken. You fix the code, press Run and watch what happens.

It is written for a .NET developer who wants to become an AI Engineer, so every level also shows the same idea in C#. The game text is in Polish. Programming terms stay in English, the way job offers use them.

## Play

Requires [uv](https://docs.astral.sh/uv/), which installs Python 3.12 for you.

```bash
git clone https://github.com/mczubala/ai-quest.git
cd ai-quest
uv run quest
```

The game opens in your browser at `http://localhost:8421`. Keep the terminal window open while you play. It has three places: the city, the hall and the workshop.

### The city

You start on the street, seen from above. Walk and drive with WASD or the arrow keys, press E to use things or take a car, Shift to run and Space for the handbrake. M opens the map, where you can pick a destination. Esc pauses the game and lists every key.

1. Answer the ringing phone, then drive to the device it talks about.
2. Fix its Python. **Testuj** (test) shows only the first few cases and is always safe.
3. **Wdróż** (deploy) runs every case. If one fails, patrol cars come for you, and you have to lose them before you can try again.
4. A deployed fix changes the street: the gate lifts, the lights clear the queue, the drones stop chasing the wrong people.

**Chases.** Deployed hacks fight back: 1 shuts the gate behind you, 2 blacks out the district, 3 sends the patrol to a wrong address. Three hard crashes also bring a patrol, and a wrecked car needs the workshop or the garage.

**Terminals.** Cars, people and cassettes in the street are live Python data. A terminal asks for something ("stop the three fastest cars") and your code really does it. Your answer also has to work on a street you cannot see. The six tasks go from a filter, through search by meaning, to tool calling with an allow list. After the first one, Q opens a console anywhere and F runs your saved script, even during a chase.

**The rival drone.** Also open once the three hacks run. Somebody else's drone steals parcels, and you take it over with a note it reads: `note(rival)` has to get past its blocklist (prompt injection). Then its owners try the same on you, and `guard(call, task)` checks every tool call of your own model against the task: allow, block or ask a human. The eval counts leaked attacks and false alarms. A captured drone follows you and stops patrols in a chase (key 4).

**Warm-ups and the garage.** Every mission names the machines in the hall that teach what it needs, one click away and one click back. Click your energy in the city to buy parts for your car.

**The drone.** With all three hacks deployed, a drone without a pilot waits behind the plant, and you write its agent: `step(see)` gets an observation and returns one tool call, in a loop. **Eval** flies it through ten missions, replays any of them over the map and charts the score of every version. **Wypuść** (release) needs 6 of 10 on a hidden test set, and from then on the drone flies paid missions over the city on its own. Its live results are shown next to the offline score. The missions cover capacity, planning for battery, failed tool calls, memory and a prompt injection.

**The interrogation.** Somebody cut a cable in the plant. You collect eight documents in the streets and write `search(question, docs)` for an informant who reads only the first 300 characters you hand him. **Eval** checks ten questions, and a click on any of them shows what the model read and where on the map it came from. Chunking, ranking by embeddings, a metadata filter, overlap and hybrid search each raise the score. **Przesłuchaj** (interrogate) asks other questions, and there a wrong answer sounds as sure as a right one, so you check the sources before you accuse one of four suspects.

**Outages.** Once all three hacks run, devices start receiving new data: a changed plate format, a sensor that returns `None`, a model that drops a field. You repair your own deployed code without breaking what worked.

**Courier runs** pay a little for deliveries on time, more for a streak, and draw attention from the fourth one. R turns on the car radio. The sound button switches between everything, effects only and silence. All sound is synthesised in the browser.

New cars come only from deployed code. Workshop and plant are buildings on the map, and the buttons at the top still open them directly.

### The hall

1. Press **Uruchom** (Run) and see what goes wrong.
2. Change the code. Click any line to read what it does in plain Polish.
3. After a mistake, time rewinds to the line that decided it. Drag the timeline or use the arrow keys to step through your code and see every variable.
4. Press **Uruchom** again. Each fixed machine recovers a diary entry left by the previous operator and produces energy, even while you are away. Spend it on switching on more of the plant.

Fixed machines unlock **Tryb awaryjny** (emergency mode): the fault comes back, and you have 90 seconds, one attempt and no help. Three days after a fix, a machine you never fixed in emergency mode breaks down on its own (an incident): it produces no energy until you fix it from memory.

Each level teaches one new thing and needs one to three changed lines. The first twelve go from `return` and `elif` to a model threshold, RAG retrieval, retries, prompt injection and `asyncio.gather`. Each is rated out of three: fix it, fix it without looking at the solution, fix it in few lines.

### The workshop

The **Warsztat** tab teaches the work around the code. You take over a small real project in `player/ora` that grows with every job: files, a terminal and CI.

- The terminal runs real commands in that project: `python`, `pytest`, `mypy`, `uv run ...` and simple file tools. There is no shell behind it, so no pipes.
- Click a place in a traceback, a failed test or a mypy error to open the file at that line.
- **Oddaj zlecenie** runs CI on a clean copy: your tests, types when the job needs them, and a hidden acceptance check. One job also swaps the old bug back in to see whether your test catches it.
- You can edit the same files in your own editor. The page picks up the changes when you come back to it.

The first eight jobs cover tracebacks, modules, pytest, writing a test before the fix, type hints, a silent bug, API keys and validating model output with Pydantic. Backend, evals and agents come next.

## The game master

Every night (`uv run quest gm install`, 3:00 by default, via launchd) or on demand (`uv run quest gm run`), Claude looks at how you played and adds a few levels, workshop jobs, terminals or outages. It needs macOS and the [Claude Code](https://claude.com/claude-code) CLI.

1. The engine writes a report: stars, attempts, peeked solutions, ratings and skill gaps weighted by job offers.
2. In a separate git worktree, `claude -p --restricted` (file tools only, no shell, no web) follows [`gm/GM_PROMPT.md`](gm/GM_PROMPT.md), works through `gm/BACKLOG.md` and writes patch notes.
3. The engine runs the quality gate under `sandbox-exec`, with no network and no writes outside the worktree: allowed paths only, a new changelog entry, green `quest selfcheck` and `pytest tests`. Failures go back to Claude for up to three fixes.
4. On success the changes are committed locally to the current branch and a notification tells you new machines are waiting. On failure nothing changes, and the branch is kept as `gm-rejected/...`.

Once merged, its levels and engine changes run like any other code in the repo. Review them with `git log -p --author="AI Quest Game Master"`.

## How it works

```
levels/<NN-slug>/
    level.toml      goal, lesson, example, hints, diary entry, bins, skills
    code.py         the broken machine the player starts with
    solution.py     the simplest fix, its length sets the third star
    also/*.py       other correct solutions, which the judge must accept too
    world.py        feeds documents to the player's function and reports each trip
city/<NN-slug>/       same files as a level, plus the phone call and how many cases a test shows
outages/<NN-slug>/    new data for a hack that is already deployed
street/<NN-slug>/     terminal task: task.toml, code.py, solution.py, also/
drone/                the drone's first code, a solution and other correct ones
case/                 the interrogation: evidence, questions, first code, a solution and other correct ones
rival/                note/ and guard/: first code, a solution and other correct ones
workshop/<NN-slug>/
    job.toml        ticket, lesson, commands, hints, diary entry
    files/          copied into the project when the job starts
    solution/       the files the fix changes
    check.py        hidden acceptance test
    broken/         optional: the old bug that the player's tests must catch
quest/
    server.py       local web server, answers only its own page on this computer
    game.py         rating, energy, emergency mode, save file
    levels.py       loads levels and runs player code in a separate process
    play_level.py   that process: runs player code and records every line it executes
    factory.py      helpers for world.py
    city.py         hacks and outages: test, deploy; courier runs, cassettes
    street.py       terminal tasks and the player's own script
    play_street.py  separate process that runs them on a snapshot of the street
    drone.py        the drone: missions, eval on a dev set, release on a test set, live flights
    play_drone.py   separate process that simulates its missions
    case.py         the interrogation: evidence, eval, hidden questions, accusation
    play_case.py    separate process that runs the player's search with toy embeddings
    rival.py        the rival drone: note(), guard(), their evals and the real attack
    play_rival.py   separate process that calls the player's note() and guard()
    workshop.py     the project on disk, terminal commands, CI
    web/            the page: city (city.js), its picture (art.js), drone (drone.js), investigation (case.js), rival drone (rival.js) and sound (audio.js), big map and pause (map.js), code editor (editor.js), canvas hall, timeline, line explanations
    gm.py           game master
gm/                 prompt, skill map, backlog, patch notes
state/              your save and telemetry (local, git-ignored)
```

On macOS your code runs under `sandbox-exec` with no network, no file writes outside a temporary folder (or the workshop project) and a time limit. On other systems it runs without that sandbox, as your own user.

## Commands

| command | what it does |
|---|---|
| `quest` | opens the game |
| `quest wish "..."` | tells the game master what you want |
| `quest selfcheck` | quality gate for all levels, hacks, outages, terminals, jobs and missions |
| `quest gm run \| report \| install \| uninstall` | game master |
| `quest mission`, `quest status`, `quest submit`, `quest hint`, `quest review` | the older terminal missions in `content/`: 15–40 minute tasks in your own editor, for later |
