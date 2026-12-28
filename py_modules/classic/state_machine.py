from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Set


ARCHIVE_PIPELINE_STATES = {
    "waiting",
    "downloading",
    "paused",
    "download_failed",
    "downloaded",
    "archive_detecting",
    "archive_incomplete",
    "archive_validating",
    "archive_validation_failed",
    "extracting",
    "extract_failed",
    "completed",
}


ALLOWED_TRANSITIONS: Dict[str, Set[str]] = {
    "waiting": {"downloading", "paused"},
    "downloading": {"paused", "download_failed", "downloaded"},
    "paused": {"downloading", "archive_detecting"},
    "download_failed": {"waiting", "downloading", "paused"},
    "downloaded": {"archive_detecting"},
    "archive_detecting": {"archive_incomplete", "archive_validating"},
    "archive_incomplete": {"archive_detecting", "archive_validating", "paused"},
    "archive_validating": {"archive_validation_failed", "extracting"},
    "archive_validation_failed": {"archive_detecting", "archive_validating", "paused"},
    "extracting": {"extract_failed", "completed"},
    "extract_failed": {"archive_detecting", "archive_validating", "extracting", "paused"},
    "completed": set(),
}


class InvalidStateTransitionError(ValueError):
    """非法状态跳转。"""


@dataclass
class StateTransition:
    from_state: str
    to_state: str


def validate_transition(from_state: str, to_state: str) -> StateTransition:
    source = str(from_state or "").strip()
    target = str(to_state or "").strip()
    if source not in ARCHIVE_PIPELINE_STATES:
        raise InvalidStateTransitionError(f"未知状态: {source}")
    if target not in ARCHIVE_PIPELINE_STATES:
        raise InvalidStateTransitionError(f"未知状态: {target}")
    if target not in ALLOWED_TRANSITIONS.get(source, set()):
        raise InvalidStateTransitionError(f"非法状态跳转: {source} -> {target}")
    return StateTransition(from_state=source, to_state=target)


def transition_state(current_state: str, next_state: str) -> str:
    validate_transition(current_state, next_state)
    return str(next_state)


def is_terminal_state(state: str) -> bool:
    normalized = str(state or "").strip()
    return normalized in {"download_failed", "archive_validation_failed", "extract_failed", "completed"}
