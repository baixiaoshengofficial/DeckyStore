"""Supply the Decky host API for offline tests."""
import logging
from pathlib import Path
import sys
import types
from tools.build_native import build_native

build_native()

sys.modules.setdefault("decky", types.SimpleNamespace(
    DECKY_PLUGIN_DIR=str(Path(__file__).parent),
    logger=logging.getLogger("DeckyStore.test"),
))
