from __future__ import annotations

import pytest

from classic.state_machine import InvalidStateTransitionError, transition_state, validate_transition


def test_valid_mainline_state_flow() -> None:
    state = "waiting"
    state = transition_state(state, "downloading")
    state = transition_state(state, "downloaded")
    state = transition_state(state, "archive_detecting")
    state = transition_state(state, "archive_validating")
    state = transition_state(state, "extracting")
    state = transition_state(state, "completed")
    assert state == "completed"


def test_archive_incomplete_can_resume_after_missing_parts_are_filled() -> None:
    validate_transition("archive_detecting", "archive_incomplete")
    validate_transition("archive_incomplete", "archive_detecting")
    validate_transition("archive_detecting", "archive_validating")


def test_invalid_transition_is_blocked() -> None:
    with pytest.raises(InvalidStateTransitionError):
        validate_transition("downloading", "extracting")


def test_downloaded_cannot_jump_directly_to_completed() -> None:
    with pytest.raises(InvalidStateTransitionError):
        validate_transition("downloaded", "completed")
