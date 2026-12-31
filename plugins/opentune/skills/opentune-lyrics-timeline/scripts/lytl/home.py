# SPDX-License-Identifier: MIT
"""Where the venv and the models live, and which model size to use. Standard library only."""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys

ASR_REPOS = {"0.6B": "Qwen/Qwen3-ASR-0.6B", "1.7B": "Qwen/Qwen3-ASR-1.7B"}
ALIGNER_REPO = "Qwen/Qwen3-ForcedAligner-0.6B"
# Approximate download sizes in bytes (weights only), used for the plan and the consent text.
APPROX_BYTES = {"Qwen/Qwen3-ASR-0.6B": 1_880_000_000, "Qwen/Qwen3-ASR-1.7B": 4_700_000_000, ALIGNER_REPO: 1_840_000_000}


HOME_ENV = "OPENTUNE_LYRICS_HOME"
# The default data folder, below the user's home folder: short, without spaces, the same in every MCP client.
DEFAULT_HOME = (".opentune-mcp", "lyrics-timeline")
HOME_HELP = (
    "the data folder (Python environment and models); normally not needed. Default: OPENTUNE_LYRICS_HOME, else "
    ".opentune-mcp/lyrics-timeline in the user's home folder"
)
# Set for the run that run_in_venv starts, so that it can never start another one.
IN_VENV_ENV = "OPENTUNE_LYRICS_IN_VENV"


class HomeError(RuntimeError):
    pass


def _unreplaced(value: str) -> bool:
    """Whether the value is a variable reference that neither the shell nor the client replaced."""
    return re.fullmatch(r"\$\{?[A-Za-z_][A-Za-z0-9_]*\}?|%[A-Za-z_][A-Za-z0-9_]*%", value) is not None


def _folder(value: str) -> str:
    """The absolute path of a given folder. A quoted ``~/`` reaches the script as it is, so it is expanded here."""
    if re.match(r"~(?:[/\\]|$)", value) is None:
        return os.path.abspath(value)
    folder = os.path.expanduser(value)
    if folder.startswith("~"):
        raise HomeError(f"The home folder of the user is not known, so {value} cannot be used. Give an absolute path.")
    return os.path.abspath(folder)


def _plugin_data_folders(user_home: str) -> list[str]:
    """The data folders of this plugin in Claude Code, where earlier versions of the skill installed.

    CLAUDE_PLUGIN_DATA counts only when it names a folder of this plugin: a shell can carry the value of
    another plugin, and the models must never land in a stranger's folder.
    """

    def own(name: str) -> bool:
        return re.match(r"opentune(-|$)", name, re.IGNORECASE) is not None

    given = os.environ.get("CLAUDE_PLUGIN_DATA", "").strip()
    folders = [os.path.abspath(given)] if given and own(os.path.basename(os.path.abspath(given))) else []
    config = os.environ.get("CLAUDE_CONFIG_DIR", "").strip() or os.path.join(user_home, ".claude")
    base = os.path.join(os.path.abspath(config), "plugins", "data")
    try:
        folders += [os.path.join(base, name) for name in sorted(os.listdir(base)) if own(name)]
    except OSError:
        pass  # Claude Code is not used here
    return folders


def data_home(option: str | None = None) -> str:
    """The data folder: ``option`` (--home), then OPENTUNE_LYRICS_HOME, then the default folder.

    While the default folder holds no environment, a data folder of the plugin that does hold one is used, so
    an install made by an earlier version keeps working. Nothing is created here.
    """
    for value in ((option or "").strip(), os.environ.get(HOME_ENV, "").strip()):
        if value and not _unreplaced(value):
            return _folder(value)
    user_home = os.path.expanduser("~")
    if not os.path.isabs(user_home):
        raise HomeError(
            "The home folder of the user is not known, so there is no default data folder. Choose a short "
            "folder with ASCII characters only (for example C:/OpenTuneLyrics) and pass it as --home."
        )
    home = os.path.join(user_home, *DEFAULT_HOME)
    if not os.path.isfile(venv_python(home)):
        for earlier in _plugin_data_folders(user_home):
            if os.path.isfile(venv_python(earlier)):
                return earlier
    return home


def installed(home: str) -> bool:
    """Whether setup.py finished in this folder: the environment, the chosen model size and both models."""
    size = selected_size(home)
    return (
        os.path.isfile(venv_python(home))
        and size is not None
        and all(os.path.isdir(model_dir(repo, home)) for repo in (ASR_REPOS[size], ALIGNER_REPO))
    )


def utf8_output() -> None:
    """Write UTF-8 whatever the code page of the console is: a folder name may hold characters it cannot encode."""
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]


def run_in_venv(script: str, argv: list[str]) -> int | None:
    """Run ``script`` again with the Python of the environment that setup.py made, and return its exit code.

    So the script can be started with any Python 3, with the same command in every shell. None means: go on in
    this process (it is that Python already, or a test back end is used, or there is no finished install but
    this Python has the packages).
    """
    ap = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
    ap.add_argument("--home")
    ap.add_argument("--backend")
    known, _ = ap.parse_known_args(argv)
    if known.backend == "fake" or os.environ.get(IN_VENV_ENV) == "1":
        return None
    try:
        home = data_home(known.home)
    except HomeError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    python = venv_python(home)
    if installed(home):
        return subprocess.call([python, "-I", script, *argv], env={**os.environ, IN_VENV_ENV: "1"})
    if importlib.util.find_spec("qwen_asr") is not None:
        return None
    setup = os.path.join(os.path.dirname(script), "setup.py")
    # An interrupted setup leaves an environment without packages, or without all models.
    state = "was not finished" if os.path.isfile(python) else "is not there"
    print(
        f"error: the lyrics timeline is not installed: its setup in {home} {state}. Run {setup} with --plan, tell the "
        "user the size and ask for consent before running it with --yes; it keeps the files that are already there.",
        file=sys.stderr,
    )
    return 3


def models_dir(home: str | None = None) -> str:
    return os.path.join(home or data_home(), "models")


def venv_python(home: str | None = None) -> str:
    base = os.path.join(home or data_home(), "venv")
    return os.path.join(base, "Scripts", "python.exe") if sys.platform == "win32" else os.path.join(base, "bin", "python")


def has_nvidia_gpu() -> bool:
    exe = shutil.which("nvidia-smi")
    if not exe:
        return False
    try:
        r = subprocess.run([exe, "-L"], capture_output=True, text=True, timeout=15, check=False)
    except (OSError, subprocess.SubprocessError):
        return False
    return r.returncode == 0 and "GPU" in r.stdout


def model_dir(repo: str, home: str | None = None) -> str:
    return os.path.join(models_dir(home), repo.split("/")[-1])


def selected_size(home: str | None = None) -> str | None:
    """The size chosen by setup, if any."""
    try:
        with open(os.path.join(models_dir(home), "selected.json"), encoding="utf-8") as fh:
            size = json.load(fh).get("asr")
    except (OSError, ValueError):
        return None
    return size if size in ASR_REPOS else None
