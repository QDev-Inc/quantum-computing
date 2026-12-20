"""Tests for the generated content manifest — the single source of truth.

``scripts/validate_runnable.py --write-manifest`` emits
``web/src/lib/content-manifest.json``: the one place the curriculum catalog
(section slugs, titles, notebook counts, per-notebook runnable status, the
qcsim wheel name, and the canonical repo URL) is defined. The web app derives
``sections.ts`` and the "Run in browser" gate from it, so these tests guard the
invariants that keep the four former hand-maintained copies from drifting.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import validate_runnable as vr  # noqa: E402

REPO_URL = "https://github.com/QDev-Inc/quantum-computing"


def test_build_content_manifest_lists_every_section_in_order():
    manifest = vr.build_content_manifest()
    slugs = [s["slug"] for s in manifest["sections"]]
    assert slugs == vr.SECTION_DIRS


def test_section_titles_match_guide_h1():
    """Title is derived from the GUIDE.md H1 so the two can never disagree."""
    manifest = vr.build_content_manifest()
    for section in manifest["sections"]:
        guide = (REPO_ROOT / section["dirName"] / "GUIDE.md").read_text(encoding="utf-8")
        h1 = next(line[2:].strip() for line in guide.splitlines() if line.startswith("# "))
        assert section["title"] == h1


def test_section_notebook_counts_match_disk():
    manifest = vr.build_content_manifest()
    for section in manifest["sections"]:
        nb_dir = REPO_ROOT / section["dirName"] / "notebooks"
        real = len(sorted(nb_dir.glob("*.ipynb"))) if nb_dir.is_dir() else 0
        assert section["notebookCount"] == real
        assert len(section["notebooks"]) == real


def test_notebook_titles_are_the_notebook_h1():
    """A lesson's notebook card is titled with the notebook's own H1.

    Filename labels ("qft", "qpe", "grovers search") were all the cards had, and
    CSS truncation cut them to two letters in Spanish. The heading the author
    wrote is the title, so it is read from the notebook rather than kept here.
    """
    manifest = vr.build_content_manifest()
    for section in manifest["sections"]:
        for nb in section["notebooks"]:
            path = REPO_ROOT / section["dirName"] / "notebooks" / nb["filename"]
            data = json.loads(path.read_text(encoding="utf-8"))
            h1 = next(
                line[2:].strip()
                for cell in data["cells"]
                if cell["cell_type"] == "markdown"
                for line in "".join(cell["source"]).splitlines()
                if line.startswith("# ")
            )
            assert nb["title"] == h1, path
            assert nb["title"].strip(), path


def test_notebook_title_falls_back_to_the_filename_stem(tmp_path):
    untitled = tmp_path / "09-untitled.ipynb"
    untitled.write_text(
        json.dumps({"cells": [{"cell_type": "markdown", "source": ["No heading here"]}]}),
        encoding="utf-8",
    )
    assert vr._notebook_title(untitled) == "09-untitled"


def test_runnable_flags_match_the_static_contract():
    """A notebook is runnable in the manifest iff it passes the AST contract."""
    manifest = vr.build_content_manifest()
    runnable_from_sections = {
        f"{s['dirName']}/notebooks/{nb['filename']}"
        for s in manifest["sections"]
        for nb in s["notebooks"]
        if nb["runnable"]
    }
    assert runnable_from_sections == set(vr.runnable_notebook_paths())


def test_manifest_declares_repo_url_and_wheel():
    manifest = vr.build_content_manifest()
    assert manifest["repoUrl"] == REPO_URL
    assert manifest["wheel"].startswith("qcsim-")
    assert manifest["wheel"].endswith("-py3-none-any.whl")


def test_committed_content_manifest_is_in_sync():
    committed = json.loads(vr.CONTENT_MANIFEST_PATH.read_text(encoding="utf-8"))
    assert committed == vr.build_content_manifest(), (
        "content-manifest.json is stale; regenerate with "
        "`python scripts/validate_runnable.py --write-manifest`"
    )


def test_check_flag_exits_zero_when_manifests_are_in_sync():
    result = subprocess.run(
        [sys.executable, str(REPO_ROOT / "scripts" / "validate_runnable.py"), "--check"],
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stdout + result.stderr
