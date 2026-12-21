"""Engine tests. The night game master must keep these green, together with `quest selfcheck`."""

from quest import state
from quest.missions import load_all
from quest.state import Completion, Save


def test_missions_load_and_requirements_exist():
    missions = load_all()
    assert missions
    for m in missions.values():
        assert all(r in missions for r in m.requires), f"{m.id} requires unknown mission"
        assert (m.starter / f"{m.module}.py").exists()
        assert (m.solution / f"{m.module}.py").exists()
        assert m.readme.exists()


def test_mission_skills_exist_in_skill_map():
    known = {s.key for s in state.load_skills()}
    for m in load_all().values():
        assert set(m.skills) <= known, f"{m.id} uses skills missing from gm/skill_map.toml"


def test_level_boundaries():
    assert state.level(0)[0] == 0
    assert state.level(99)[0] == 0
    assert state.level(100)[0] == 1
    assert state.level(10**6)[0] == len(state.LEVELS) - 1


def test_readiness_grows_with_completed_missions():
    missions = load_all()
    empty = Save()
    first = next(iter(missions))
    done = Save(completed={first: Completion("2026-01-01", 1, 0, True)})
    assert state.readiness(empty, missions) == 0
    assert 0 < state.readiness(done, missions) <= 1


def test_save_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(state, "STATE", tmp_path)
    monkeypatch.setattr(state, "SAVE", tmp_path / "save.json")
    save = Save(xp=42, completed={"x": Completion("2026-01-01", 2, 1, False)})
    save.store()
    loaded = Save.load()
    assert loaded.xp == 42 and loaded.completed["x"].attempts == 2


def test_only_real_play_counts_toward_weekly_goal(tmp_path, monkeypatch):
    monkeypatch.setattr(state, "STATE", tmp_path)
    monkeypatch.setattr(state, "SAVE", tmp_path / "save.json")
    save = Save()
    save.store()
    assert Save.load().play_days == []
    save.mark_played()
    save.mark_played()
    save.store()
    assert len(Save.load().play_days) == 1
