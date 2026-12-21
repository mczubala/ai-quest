# 🧪 AI Quest: an AI lab logbook

A terminal game that teaches Python and AI engineering to an experienced .NET backend developer. You learn on real code: every mission is a module you write, test and keep, so the code you leave in `player/` adds up to a portfolio.

A night **game master** (Claude) watches how you play and reshapes the game. It adds missions aimed at your weakest skills, adjusts difficulty to your ratings and writes patch notes for the morning.

The game text is in Polish. Programming terms stay in English, the way job offers and interviews use them.

## Why a game

Learning a new stack is hard when nothing uses it right away. AI Quest makes the code do something the moment you save it:

- **Instant feedback.** `quest watch` reruns the tests on every save and fills a progress bar.
- **Ports from C#.** Many missions start from C# you already know (LINQ, records, `Task.WhenAll`, minimal APIs, EF Core) with a C# → Python cheat sheet.
- **Real stakes.** A "job readiness" meter is weighted by how often Polish AI Engineer job offers ask for each skill.
- **Variable rewards.** XP, first-try bonuses, loot, level-ups and new missions every morning.
- **Spaced repetition in disguise.** Old skills come back as production incidents.

## Quick start

Requires [uv](https://docs.astral.sh/uv/) (it installs Python 3.12 for you) and, for hints, reviews and the game master, the [Claude Code](https://claude.com/claude-code) CLI.

```bash
git clone https://github.com/mczubala/ai-quest.git
cd ai-quest
uv run quest                     # status screen, patch notes, missions on your desk
uv run quest play                # takes the next mission, opens your editor, starts the live test screen
```

Write code in the editor. Tests rerun on every save. `quest play` opens VS Code or Cursor, whichever it finds first. Set `QUEST_EDITOR=cursor` (or any editor command) to change it.

When everything is green:

```bash
uv run quest submit              # visible + hidden tests → XP, loot, unlocks
uv run quest review              # Claude code review: pythonic score and C# habits
uv run quest rate fire "what you liked or found boring"
```

Tip: `alias quest="uv run --project /path/to/ai-quest quest"`. Set `QUEST_MUTE=1` to turn off sounds.

## Commands

| command | what it does |
|---|---|
| `quest` | status: level, job readiness, weekly goal, missions on your desk |
| `quest play` | one command to start: next (or active) mission + editor + live tests |
| `quest take <id>` | takes a mission and copies its starter code to `player/<id>/` |
| `quest watch` / `quest test` | live test screen on every save, or a single run |
| `quest submit` | visible + hidden tests. First try earns +50% XP |
| `quest hint` | three-level hint from Claude. Each costs 20% of the mission's XP |
| `quest review [id]` | code review of the last (or given) mission |
| `quest rate fire\|meh\|boring "..."` | feedback for the game master |
| `quest wish "..."` | adds a wish to `gm/BACKLOG.md` |
| `quest skills` | skill tree weighted by job offers |
| `quest selfcheck` | quality gate: starter code must load and fail, the reference solution must pass |
| `quest gm run \| report \| install \| uninstall` | game master, see below |

## Layout

```
quest/              game engine: deterministic XP, state, test runner, unlocks (cli.py, ui.py, gm.py)
content/<act>/<mission>/
    mission.toml    kind, XP, difficulty, skills, requirements
    README.md       the client's request, C# code, cheat sheet
    starter/        starter code copied to player/
    tests/          visible tests
    hidden_tests/   edge cases checked on submit
    solution/       reference solution (look only after you pass)
gm/
    GM_PROMPT.md    instructions for the game master
    skill_map.toml  skills from job offers with weights → job readiness meter
    BACKLOG.md      what to change in the game
    CHANGELOG.md    patch notes shown on the status screen
tests/              engine tests
state/              your save, telemetry and feedback (local, git-ignored)
player/             your code (local, git-ignored)
```

## The game master

Every night (`quest gm install`, 3:00 by default, via launchd) or on demand (`quest gm run`):

1. The engine builds a report from your play: time per mission, attempts, hints, ratings and skill gaps (`gm/REPORT.md`, local only).
2. In a separate git worktree, `claude -p --restricted` (file tools only, no shell, no web) with [`gm/GM_PROMPT.md`](gm/GM_PROMPT.md) adds missions, works through `gm/BACKLOG.md` and writes patch notes.
3. Quality gate, run by the engine under macOS `sandbox-exec` with no network and no writes outside the worktree: allowed paths only, a new `gm/CHANGELOG.md` entry, green `quest selfcheck` and `pytest tests`. Failures go back to Claude for up to three fixes.
4. On success the changes are committed and fast-forwarded into `main`, and a macOS notification tells you new missions are waiting. On failure nothing changes. The branch is kept as `gm-rejected/...` and the reason goes into the next night's report.

While it works, the game master cannot reach `player/` or `state/`, run commands or commit. Installing dependencies is the one step with network access. Once merged, its missions and engine changes run like any other code in the repo, so skim the diff if you want to be sure (`git log -p --author="AI Quest Game Master"`).

## Roadmap

- Act 1, production Python: typing, Pydantic, asyncio, FastAPI, httpx, SQLAlchemy, pytest
- Act 2, LLM evaluation: precision/recall, recall@k, LLM-as-judge, Langfuse
- Act 3, agents: a plain agent loop, LangGraph, Claude Agent SDK, FastMCP. From here the game's own hint engine runs on your code
- Act 4, cloud AI: Bedrock, Snowflake Cortex
- Act 5, ops and AI security: prompt-injection CTF, Kubernetes, Terraform, Streamlit
