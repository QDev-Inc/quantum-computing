"""Finalize the emitted JupyterLite output: lock it same-origin, and brand it.

Four jobs, all post-processing what ``jupyter lite build`` just wrote into
``../public/lab``, and all ASSERTED at the end so a jupyterlite (or Pyodide)
bump cannot silently revert them.

1. Same-origin lock
   PyodideAddon — driven by the well-known ``static/pyodide`` staged in build.sh
   step 1c — should have rewritten the kernel's ``pyodideUrl`` to
   ``./static/pyodide/pyodide.js``. Assert that (no jsdelivr left), then set
   ``disablePyPIFallback`` so piplite never reaches pypi.org: comm and every boot
   package now resolve from the same-origin index/distribution.

2. Branding + theme ground
   The lab is the platform's headline surface and shipped with none of the
   site's identity: the tab read "JupyterLite" and carried JupyterLite's own
   favicon, so a learner who clicked "Run in browser" landed in a tab they
   could not identify. We set ``appName`` and ``faviconUrl`` on every emitted
   config, stage the site's own favicon beside them, and rewrite the pre-boot
   ``<title>`` in the emitted app HTML.

   That covers the single-document Notebook app (``notebooks/``) too, which a
   phone opens instead of the lab (web/src/lib/notebook-launch.ts). Its stock
   title is "Jupyter Notebook - Notebooks", not "JupyterLite", so the title
   pattern takes any stock Jupyter title. Its top bar also carries the
   JupyterLite wordmark as ``#jp-NotebookLogo``; a small stylesheet injected
   into each Notebook-style app hides the wordmark and draws the site's own
   mark (``brand-mark.svg``, copied from web/src/app/icon.svg) and name in its
   place. CSS only: the logo's link and its place in the bar are unchanged.

   The site is light by default (the Quantum Design System's website theme),
   so the lab is too. JupyterLite's stock pre-boot ground is already white,
   which is what JupyterLab Light settles on, so it is left as emitted and
   only ASSERTED: the first frame and the themed frame agree, with no flash.

   The theme itself is set by ``overrides.json`` (jupyterlite-core's
   SettingsAddon copies it into the output and merges it into
   ``jupyter-lite.json`` as ``settingsOverrides``); this module only asserts it
   landed, since a settings override that silently stops applying looks exactly
   like a working build.

   Honest scoping note: JupyterLab has no hook for following ANOTHER app's
   theme. Its ``adaptive-theme`` follows the OS, which is not what the site does
   (next-themes with ``defaultTheme="light"`` and no system setting renders
   light regardless of OS), and true sync would mean shipping a custom theme
   extension — new scope. So the lab takes a fixed light default matching the
   site's ground, and a learner who prefers dark can still switch it in
   Settings, which persists.

3. Lesson links follow the lab's own origin
   prepare_notebooks.py writes each staged notebook's link back to its lesson
   as an absolute URL on the canonical site, because JupyterLab treats a
   root-relative ``/learn/...`` as a path inside the lab's own files. A lab
   served from anywhere else (an Amplify preview, a local build) should send
   learners to ITS lesson, not production's, so every app page gets a small
   script that swaps the canonical origin for ``location.origin`` at click
   time. On the canonical site it does nothing. Asserted like the rest.

4. A cell run before the kernel exists waits for it
   JupyterLab drops such a run without a word. ``run_when_ready.js`` (which says
   why, and how it plugs in) is copied into the lab output and listed as a
   prebuilt extension in the root config, which every app merges.

Usage::

    python finalize_lab.py [<lab-output-dir>]
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path

KERNEL_PLUGIN = "@jupyterlite/pyodide-kernel-extension:kernel"
THEMES_PLUGIN = "@jupyterlab/apputils-extension:themes"

DEFAULT_OUT = Path("../public/lab")
SITE_TS = Path("../src/lib/site.ts")
SITE_FAVICON = Path("../src/app/favicon.ico")
SITE_MARK = Path("../src/app/icon.svg")

#: Staged beside the emitted configs. An ABSOLUTE url is required: config-utils.js
#: resolves a "./"-prefixed *Url against the config's OWN directory, and the per-app
#: configs (edit/, consoles/, notebooks/) live at different depths.
BRAND_FAVICON_NAME = "brand-favicon.ico"
BRAND_FAVICON_URL = "/lab/brand-favicon.ico"
BRAND_MARK_NAME = "brand-mark.svg"
BRAND_MARK_URL = "/lab/brand-mark.svg"

#: The Notebook-style apps (single document, file tree, editor, console) share
#: the Notebook shell and its #jp-NotebookLogo. The lab has its own logo slot.
NOTEBOOK_STYLE_APPS = ("notebooks", "tree", "edit", "consoles")
BRAND_STYLE_ID = "ql-brand-logo"

#: Must match overrides.json. JupyterLab Light is the built-in theme; the site's
#: ground is light by default (web/src/app/layout.tsx ThemeProvider defaultTheme).
EXPECTED_THEME = "JupyterLab Light"

#: The pre-boot ground JupyterLite emits, before JupyterLab's theme manager
#: runs: white, which is what JupyterLab Light settles on. It is left alone and
#: asserted, so a jupyterlite bump that changed it would fail the build.
_LIGHT_BODY_RE = re.compile(r"body\s*\{\s*background-color:\s*#fff;\s*color:\s*#000;\s*\}")
#: Every stock title jupyterlite emits: "JupyterLite" (lab) and
#: "Jupyter Notebook - <App>" (notebooks, tree, edit, consoles). REPLite is a
#: separate embeddable console and keeps its name.
_TITLE_RE = re.compile(r"<title>(?:JupyterLite|Jupyter Notebook - [^<]*)</title>")
_DARK_BODY_TAG_RE = re.compile(r"<body[^>]*\bjp-mod-dark\b")

#: JupyterLite's loading spinner is bright yellow. The site has one ink, so the
#: spinner takes it: the design system's satin on the light ground, and its
#: gray-50 under the stylesheet's own dark rule, for a learner who switches the
#: lab's theme.
STOCK_SPINNER = "#FFDC00"
_SPINNER_RULE_RE = re.compile(
    r"(body\.jp-mod-dark \.jupyterlite-loading-indicator-spinner\s*\{[^}]*?border-top:\s*6px solid )#FFDC00"
)
SPINNER_LIGHT = "#0F1013"
SPINNER_DARK = "#F3F5F7"


#: Marks the injected script, so a re-run never adds it twice and the assertion can find it.
LESSON_LINKS_ID = "ql-lesson-links"


#: The extension that keeps a cell run asked for before the kernel exists. The
#: name is the one run_when_ready.js registers itself under.
RUN_WHEN_READY = Path(__file__).resolve().parent / "run_when_ready.js"
RUN_WHEN_READY_NAME = "quantum-learner-lab"
RUN_WHEN_READY_ENTRY = {
    "name": RUN_WHEN_READY_NAME,
    "extension": "./extension",
    "load": "static/run_when_ready.js",
}


def lesson_links_script(canonical: str) -> str:
    """The click-time script that points canonical lesson links at this origin."""
    return (
        f'    <script id="{LESSON_LINKS_ID}">\n'
        "      // Lesson links in the course notebooks name the canonical site. When this lab\n"
        "      // is served from another origin (a preview, a local build), follow that origin.\n"
        "      (function () {\n"
        f'        var canonical = "{canonical}";\n'
        "        if (location.origin === canonical) return;\n"
        "        function follow(event) {\n"
        "          var el = event.target;\n"
        "          var a = el && el.closest && el.closest('a[href^=\"' + canonical + '/learn/\"]');\n"
        '          if (a) a.href = location.origin + a.getAttribute("href").slice(canonical.length);\n'
        "        }\n"
        '        document.addEventListener("click", follow, true);\n'
        '        document.addEventListener("auxclick", follow, true);\n'
        "      })();\n"
        "    </script>\n"
    )


def site_url(site_ts: Path = SITE_TS) -> str:
    """SITE_URL from web/src/lib/site.ts (the origin prepare_notebooks.py bakes into links)."""
    match = re.search(r'SITE_URL\s*=\s*"([^"]+)"', site_ts.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"  ERROR: could not parse SITE_URL from {site_ts}")
    return match.group(1).rstrip("/")


def site_name(site_ts: Path = SITE_TS) -> str:
    """Read SITE_NAME from web/src/lib/site.ts so the lab cannot drift from the site.

    Same idiom build.sh uses for PYODIDE_VERSION: parse the one declaration
    rather than keeping a second copy of the string here.
    """
    match = re.search(r'SITE_NAME\s*=\s*"([^"]+)"', site_ts.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"  ERROR: could not parse SITE_NAME from {site_ts}")
    return match.group(1)


def lite_configs(out: Path) -> list[Path]:
    return sorted(out.rglob("jupyter-lite.json"))


def _settings(data: dict) -> dict:
    return data.get("jupyter-config-data", data)


def lock_and_brand_configs(out: Path, app_name: str) -> int:
    """Assert same-origin pyodideUrl, set disablePyPIFallback, and brand every config.

    Returns the number of configs that carried the pyodide kernel settings.
    """
    kernel_configs = 0
    for cfg in lite_configs(out):
        data = json.loads(cfg.read_text(encoding="utf-8"))
        settings = _settings(data)

        kernel = settings.get("litePluginSettings", {}).get(KERNEL_PLUGIN)
        if isinstance(kernel, dict):
            url = kernel.get("pyodideUrl", "")
            if "jsdelivr" in url or not url.startswith("./") or "pyodide.js" not in url:
                raise SystemExit(f"  ERROR: {cfg} pyodideUrl is not same-origin: {url!r}")
            kernel_configs += 1
            kernel["disablePyPIFallback"] = True
            print(f"  {cfg.relative_to(out)}: pyodideUrl={url} disablePyPIFallback=True")

        settings["appName"] = app_name
        settings["faviconUrl"] = BRAND_FAVICON_URL
        cfg.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    return kernel_configs


def stage_brand_favicon(out: Path, source: Path = SITE_FAVICON) -> Path:
    """Copy the site's own favicon into the lab output (the tab-identity fix)."""
    if not source.exists():
        raise SystemExit(f"  ERROR: site favicon missing at {source}")
    dest = out / BRAND_FAVICON_NAME
    shutil.copyfile(source, dest)
    return dest


def stage_brand_mark(out: Path, source: Path = SITE_MARK) -> Path:
    """Copy the site's mark into the lab output, for the Notebook app's top bar."""
    if not source.exists():
        raise SystemExit(f"  ERROR: site mark missing at {source}")
    dest = out / BRAND_MARK_NAME
    shutil.copyfile(source, dest)
    return dest


def install_run_when_ready(out: Path, source: Path = RUN_WHEN_READY) -> Path:
    """Copy the run-when-ready extension in and list it in the root config, once."""
    dest = out / "extensions" / RUN_WHEN_READY_NAME / RUN_WHEN_READY_ENTRY["load"]
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, dest)

    root = out / "jupyter-lite.json"
    data = json.loads(root.read_text(encoding="utf-8"))
    settings = _settings(data)
    others = [
        entry
        for entry in settings.get("federated_extensions", [])
        if entry.get("name") != RUN_WHEN_READY_NAME
    ]
    settings["federated_extensions"] = [*others, dict(RUN_WHEN_READY_ENTRY)]
    root.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    return dest


def assert_run_when_ready(out: Path) -> None:
    """The extension is served and listed, and the lab still has the plugin it replaces."""
    settings = _settings(json.loads((out / "jupyter-lite.json").read_text(encoding="utf-8")))
    if RUN_WHEN_READY_ENTRY not in settings.get("federated_extensions", []):
        raise SystemExit(f"  ERROR: {RUN_WHEN_READY_NAME} is not listed in jupyter-lite.json")
    served = out / "extensions" / RUN_WHEN_READY_NAME / RUN_WHEN_READY_ENTRY["load"]
    if not served.is_file():
        raise SystemExit(f"  ERROR: {served} is missing")
    # A jupyterlite bump that renamed the token or stopped sharing the package
    # would leave the extension with nothing to provide.
    built = "".join(p.read_text(encoding="utf-8") for p in sorted((out / "build").rglob("*.js")))
    for needed in ("@jupyterlab/notebook:INotebookCellExecutor", '"@jupyterlab/notebook"'):
        if needed not in built:
            raise SystemExit(f"  ERROR: the lab no longer carries {needed}, which {served} needs")


def brand_logo_style(app_name: str) -> str:
    """The stylesheet that puts the site's mark and name where the wordmark was.

    The name is drawn as generated content in uppercase with the lockup's
    +0.05em tracking. The lab loads none of the site's fonts, so it uses the
    system sans; nothing moves (no transition), as the design system asks.
    Below 480px only the mark shows, so the notebook's own title keeps the bar.
    """
    name = app_name.replace("\\", "\\\\").replace('"', '\\"')
    return (
        f'<style id="{BRAND_STYLE_ID}">'
        "#jp-NotebookLogo{display:flex;align-items:center;gap:8px;"
        "text-decoration:none;color:var(--jp-ui-font-color0,#0F1013)}"
        "#jp-NotebookLogo>*{display:none!important}"
        '#jp-NotebookLogo::before{content:"";flex:none;width:20px;height:20px;'
        f"background:url({BRAND_MARK_URL}) center/contain no-repeat}}"
        f'#jp-NotebookLogo::after{{content:"{name}";white-space:nowrap;'
        "font:500 12px/1 system-ui,-apple-system,'Segoe UI',sans-serif;"
        "text-transform:uppercase;letter-spacing:.05em}"
        "@media (max-width:479.98px){#jp-NotebookLogo::after{content:none}}"
        "</style>"
    )


def brand_app_html(out: Path, title: str, canonical: str | None = None) -> int:
    """Rewrite the pre-boot title and spinner colour in every emitted app index.html,
    and add the lesson-link script when given the canonical origin.

    Returns the number of files changed. These are the frames a learner sees
    while 31 MB of Pyodide loads, long before any JupyterLab setting applies.
    """
    changed = 0
    for html_path in sorted(out.glob("*/index.html")):
        original = html_path.read_text(encoding="utf-8")
        patched = _TITLE_RE.sub(f"<title>{title}</title>", original)
        # The dark rule first, by its selector; whatever is left is the light one.
        patched = _SPINNER_RULE_RE.sub(rf"\g<1>{SPINNER_DARK}", patched)
        patched = patched.replace(STOCK_SPINNER, SPINNER_LIGHT)
        if html_path.parent.name in NOTEBOOK_STYLE_APPS and BRAND_STYLE_ID not in patched:
            patched = patched.replace("</head>", f"{brand_logo_style(title)}\n  </head>", 1)
        if canonical and f'id="{LESSON_LINKS_ID}"' not in patched:
            patched = patched.replace("</head>", lesson_links_script(canonical) + "  </head>", 1)
        if patched != original:
            html_path.write_text(patched, encoding="utf-8")
            changed += 1
    return changed


def assert_lesson_links(out: Path, canonical: str) -> None:
    """Every app page that can show a notebook carries the origin-following script."""
    pages = sorted(out.glob("*/index.html"))
    if not pages:
        raise SystemExit(f"  ERROR: no app index.html under {out}")
    script = lesson_links_script(canonical)
    for page in pages:
        if script not in page.read_text(encoding="utf-8"):
            raise SystemExit(
                f"  ERROR: {page} does not carry the lesson-link script for {canonical}"
            )


def assert_branding(out: Path, app_name: str, title: str) -> None:
    """Fail the build if any piece of the branding/theme wiring did not land."""
    if not (out / BRAND_FAVICON_NAME).is_file():
        raise SystemExit(f"  ERROR: {BRAND_FAVICON_NAME} was not staged into {out}")

    for cfg in lite_configs(out):
        settings = _settings(json.loads(cfg.read_text(encoding="utf-8")))
        if settings.get("appName") != app_name:
            raise SystemExit(f"  ERROR: {cfg} appName is {settings.get('appName')!r}")
        if settings.get("faviconUrl") != BRAND_FAVICON_URL:
            raise SystemExit(f"  ERROR: {cfg} faviconUrl is {settings.get('faviconUrl')!r}")

    # The theme arrives via overrides.json -> SettingsAddon -> settingsOverrides on
    # the ROOT config; config-utils.js merges it down into every app.
    root = _settings(json.loads((out / "jupyter-lite.json").read_text(encoding="utf-8")))
    theme = root.get("settingsOverrides", {}).get(THEMES_PLUGIN, {}).get("theme")
    if theme != EXPECTED_THEME:
        raise SystemExit(
            f"  ERROR: settingsOverrides[{THEMES_PLUGIN}].theme is {theme!r}, "
            f"expected {EXPECTED_THEME!r} — is overrides.json still being applied?"
        )

    lab_html = (out / "lab" / "index.html").read_text(encoding="utf-8")
    if f"<title>{title}</title>" not in lab_html:
        raise SystemExit("  ERROR: lab/index.html still carries the stock <title>")
    if not _LIGHT_BODY_RE.search(lab_html):
        raise SystemExit("  ERROR: lab/index.html no longer paints the white pre-boot ground")
    # The stylesheet itself mentions jp-mod-dark (it carries rules for a body
    # that has the class), so look at the body TAG, not the whole page.
    if _DARK_BODY_TAG_RE.search(lab_html):
        raise SystemExit("  ERROR: lab/index.html marks its pre-boot body as dark")
    if STOCK_SPINNER in lab_html:
        raise SystemExit("  ERROR: lab/index.html still draws the stock yellow spinner")

    # The single-document app a phone opens. Its title and logo are what a
    # learner on a phone sees in place of the lab's.
    if not (out / BRAND_MARK_NAME).is_file():
        raise SystemExit(f"  ERROR: {BRAND_MARK_NAME} was not staged into {out}")
    notebook_html = (out / "notebooks" / "index.html").read_text(encoding="utf-8")
    if f"<title>{title}</title>" not in notebook_html:
        raise SystemExit("  ERROR: notebooks/index.html still carries the stock <title>")
    if f'id="{BRAND_STYLE_ID}"' not in notebook_html:
        raise SystemExit("  ERROR: notebooks/index.html does not replace the JupyterLite logo")
    if STOCK_SPINNER in notebook_html:
        raise SystemExit("  ERROR: notebooks/index.html still draws the stock yellow spinner")


def main(argv: list[str]) -> int:
    out = Path(argv[0]) if argv else DEFAULT_OUT
    app_name = f"{site_name()} Lab"

    kernel_configs = lock_and_brand_configs(out, app_name)
    if not kernel_configs:
        raise SystemExit(
            "  ERROR: no emitted jupyter-lite.json carried the pyodide kernel "
            "settings — the self-hosted Pyodide was not wired in"
        )
    print(f"  locked {kernel_configs} lab config(s) to same-origin")

    stage_brand_favicon(out)
    stage_brand_mark(out)
    canonical = site_url()
    changed = brand_app_html(out, app_name, canonical)
    print(f"  branded as {app_name!r} ({changed} app page(s), favicon, {EXPECTED_THEME})")

    assert_branding(out, app_name, app_name)
    print("  OK: branding + theme override verified in the emitted output")
    assert_lesson_links(out, canonical)
    print(f"  OK: lesson links follow this lab's origin (canonical {canonical})")

    install_run_when_ready(out)
    assert_run_when_ready(out)
    print("  OK: a cell run before the kernel exists waits for it")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
