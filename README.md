# Zakład 9 (AI Quest)

A graphical game that teaches Python and AI engineering from zero. You work the night shift in an underground data plant that was shut down in 1994 and is somehow still running. Documents ride a belt into a machine, and a few lines of Python decide where they end up. The machine is broken. You fix the code, press Run and watch what happens.

It is written for a .NET developer who wants to become an AI Engineer, so every level also shows the same idea in C#. The game text is in Polish. Programming terms stay in English, the way job offers use them.

## Play

Requires [uv](https://docs.astral.sh/uv/), which installs Python 3.12 for you.

```bash
git clone https://github.com/mczubala/ai-quest.git
cd ai-quest
uv run quest
```

The game opens in your browser at `http://localhost:8421`. Keep the terminal window open while you play.

1. Press **Uruchom** (Run) and see what goes wrong.
2. Change the code. Click any line to read what it does in plain Polish.
3. After a mistake, time rewinds to the line that decided it. Drag the timeline or use the arrow keys to step through your code and see every variable.
4. Press **Uruchom** again. Each fixed machine recovers a diary entry left by the previous operator and produces energy, even while you are away. Spend it on switching on more of the plant.

Fixed machines unlock **Tryb awaryjny** (emergency mode): the fault comes back, and you have 90 seconds, one attempt and no help. Three days after a fix, a machine you never fixed in emergency mode breaks down on its own (an incident): it produces no energy until you fix it from memory.

Each level teaches one new thing and needs one to three changed lines. The first twelve go from `return` and `elif` to a model threshold, RAG retrieval, retries, prompt injection and `asyncio.gather`. Each is rated out of three: fix it, fix it without looking at the solution, fix it in few lines.

## The game master

Every night (`uv run quest gm install`, 3:00 by default, via launchd) or on demand (`uv run quest gm run`), Claude looks at how you played and adds up to three levels. It needs macOS and the [Claude Code](https://claude.com/claude-code) CLI.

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
    world.py        feeds documents to the player's function and reports each trip
quest/
    server.py       local web server, answers only its own page on this computer
    game.py         rating, energy, emergency mode, save file
    levels.py       loads levels and runs player code in a separate process
    play_level.py   that process: runs player code and records every line it executes
    factory.py      helpers for world.py
    web/            the page: canvas hall, timeline, editor, line explanations
    gm.py           game master
gm/                 prompt, skill map, backlog, patch notes
state/              your save and telemetry (local, git-ignored)
```

On macOS your code runs under `sandbox-exec` with no network, no file writes outside a temporary folder and a six-second limit. On other systems it runs without that sandbox, as your own user.

## Commands

| command | what it does |
|---|---|
| `quest` | opens the game |
| `quest wish "..."` | tells the game master what you want |
| `quest selfcheck` | quality gate for all levels and missions |
| `quest gm run \| report \| install \| uninstall` | game master |
| `quest mission`, `quest status`, `quest submit`, `quest hint`, `quest review` | the older terminal missions in `content/`: 15–40 minute tasks in your own editor, for later |
