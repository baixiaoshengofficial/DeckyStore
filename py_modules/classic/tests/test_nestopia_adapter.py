from __future__ import annotations

import configparser

from classic.emulator_adapters import (
    NESTOPIA_CORE_DEFAULTS,
    NESTOPIA_FRONTEND_DEFAULTS,
    NESTOPIA_LEGACY_INPUT_SECTION,
    NESTOPIA_PRIMARY_INPUT_SECTION,
    NESTOPIA_STEAM_DECK_INPUT_DEFAULTS,
    NestopiaEmulatorAdapter,
)


def _load_ini(path: str) -> configparser.RawConfigParser:
    parser = configparser.RawConfigParser(interpolation=None, strict=False)
    parser.optionxform = str
    parser.read(path, encoding="utf-8")
    return parser


def test_nestopia_write_configs_writes_primary_and_legacy_input_sections(tmp_path) -> None:
    adapter = NestopiaEmulatorAdapter()

    result = adapter.write_configs(str(tmp_path))

    config_parser = _load_ini(str(result["config_path"]))
    input_parser = _load_ini(str(result["input_config_path"]))

    assert result["config_written"] is True
    assert result["input_written"] is True

    for key, value in NESTOPIA_FRONTEND_DEFAULTS.items():
        assert config_parser.get("frontend", key) == value
    for key, value in NESTOPIA_CORE_DEFAULTS.items():
        assert config_parser.get("nestopia", key) == value

    for section in (NESTOPIA_PRIMARY_INPUT_SECTION, NESTOPIA_LEGACY_INPUT_SECTION):
        assert input_parser.has_section(section)
        for key, value in NESTOPIA_STEAM_DECK_INPUT_DEFAULTS.items():
            assert input_parser.get(section, key) == value


def test_nestopia_write_configs_is_idempotent(tmp_path) -> None:
    adapter = NestopiaEmulatorAdapter()

    adapter.write_configs(str(tmp_path))
    second = adapter.write_configs(str(tmp_path))

    assert second["config_written"] is False
    assert second["input_written"] is False
    assert second["config_backup_path"] == ""
    assert second["input_backup_path"] == ""
