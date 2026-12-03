"""Unit tests da amostragem e seleção de frames (research R7) — sem rede e sem FFmpeg."""

from tests.openrouter.media import Frame, candidate_timestamps, mean_abs_diff, select_distinct
from tests.openrouter.narration import fmt_mmss


def test_candidates_for_reference_video_are_capped_at_20():
    times = candidate_timestamps(41.57, 2.0, 20)
    assert len(times) == 20
    assert times == sorted(times)
    assert all(0 < t < 41.57 for t in times)


def test_candidates_for_short_video_follow_interval():
    assert candidate_timestamps(10, 2.0, 20) == [1, 3, 5, 7, 9]
    assert candidate_timestamps(0, 2.0, 20) == []


def frame(i, value):
    return Frame(index=i, timestamp_seconds=i * 2 + 1, timestamp_label=fmt_mmss(i * 2 + 1), thumb=bytes([value]) * 1024)


def test_select_distinct_compares_with_last_kept():
    frames = select_distinct([frame(0, 100), frame(1, 102), frame(2, 103), frame(3, 105), frame(4, 200)], 4.0)
    assert [f.kept for f in frames] == [True, False, False, True, True]
    assert frames[0].diff_from_previous_kept is None
    assert frames[3].diff_from_previous_kept == 5.0  # comparado ao frame 0 (último mantido), não ao 2


def test_mean_abs_diff():
    assert mean_abs_diff(b"\x10" * 4, b"\x10" * 4) == 0
    assert mean_abs_diff(b"\x00" * 4, b"\x04" * 4) == 4
    assert fmt_mmss(65.4) == "01:05"
