"""Instance-price parity: the Hybrid Jobs lesson is the one source for instance prices.

The lesson's cost widget prices the classical instance from ``INSTANCES`` in
``web/src/components/quantum/hybrid.ts``. The lesson prose quotes the hourly band
those prices fall in, and notebook 07's cost estimator needs a concrete
``ml.m5.large`` rate for its arithmetic. Every other 06-hybrid-jobs notebook points
to the lesson instead of quoting a price. This test holds all of that to INSTANCES:

- every ``instance_rate_per_hr=<n>`` in notebook 07 equals the lesson's ml.m5.large
  price, apart from one named round teaching figure;
- every hourly dollar figure in notebook 07 names an instance and equals its price;
- the band in both GUIDE locales contains every INSTANCES price;
- notebooks 01, 03, 04, 05 and 06 quote no hourly dollar figure at all.

``tests/test_pricing_prose.py`` only checks that a figure is in its allowed set; it
cannot tell that the notebook's 0.115 is ml.m5.large's price. This test binds them.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

HYBRID_TS = REPO_ROOT / "web" / "src" / "components" / "quantum" / "hybrid.ts"
NB_DIR = REPO_ROOT / "06-hybrid-jobs" / "notebooks"
NB_07 = NB_DIR / "07-production-patterns.ipynb"
GUIDES = [REPO_ROOT / "06-hybrid-jobs" / "GUIDE.md", REPO_ROOT / "06-hybrid-jobs" / "GUIDE.es.md"]
POINTER_NOTEBOOKS = [
    "01-first-hybrid-job.ipynb",
    "02-parametric-compilation.ipynb",
    "03-monitoring-metrics.ipynb",
    "04-checkpointing.ipynb",
    "05-custom-containers.ipynb",
    "06-pennylane-jobs.ipynb",
]

DEFAULT_INSTANCE = "ml.m5.large"

# instance_rate_per_hr values in notebook 07 that are NOT an instance price, each
# tied to text its cell must also contain, so the exclusion covers that one cell.
# 1.0: cell 4's arithmetic check ("instance = 1.0/hr * 1.0 hr = 1.00"), a round
# figure chosen so the expected totals are exact. A 1.0 in any other cell is
# checked like every other rate. Add nothing else here without the same kind of
# reason.
TEACHING_RATES = {(1.0, "1.0/hr * 1.0 hr")}

# Hourly figures a pointer notebook may still carry: (notebook, figure, where).
# Notebook 05's Exercise 3 check says "one hour on a $1/hr instance is $1.00", a
# round teaching figure that tests/test_pricing_prose.py allowlists too. It is
# allowed only inside a check cell.
ALLOWED_POINTER_FIGURES = {("05-custom-containers.ipynb", "$1/hr", "# Check Exercise")}

INSTANCES_LITERAL = re.compile(
    r"export\s+const\s+INSTANCES\s*=\s*\{(?P<body>.*?)\}\s*as\s+const\s*;", re.DOTALL
)
# One entry per line, a plain numeric literal and nothing else ("0.115", ".05").
# An entry this cannot read (an expression, a second key on the line) leaves the
# entry count short of the key count, and lesson_instances() fails on that.
INSTANCE_ENTRY = re.compile(
    r"""^\s*["'](?P<name>[\w.]+)["']\s*:\s*(?P<price>\d*\.?\d+)\s*,?\s*(?://.*)?$""", re.MULTILINE
)
INSTANCE_KEY = re.compile(r"""["'][^"']+["']\s*:""")
RATE_KWARG = re.compile(r"instance_rate_per_hr\s*=\s*(?P<rate>\d+(?:\.\d+)?)")
# An hourly dollar figure, single or a range: "$0.115/hour", "\\$1 / hr", "$2 per hour",
# "~$0.12/h", "$0.10-$0.30/hr", "$0.10-0.30/hr", "$0.115 per instance-hour",
# "0.115 USD/hr", "$0.10/hora". Markdown may escape the $. The figure must carry a
# currency mark ($ before or USD after) so that cell 4's "1.0/hr * 1.0 hr" is not one.
_NUM = r"\d*\.?\d+"
_RANGE_TAIL = rf"(?:\s*[-–]\s*\\?\$?\s*(?P<high>{_NUM}))?"
_PER_HOUR = r"(?:/|per\s+|an\s+|a\s+|por\s+)\s*(?:instance[\s-]*)?(?:hours?|hrs?|horas?|h)\b"
HOURLY_FIGURE = re.compile(
    rf"(?:\\?\$\s*(?P<amount>{_NUM}){_RANGE_TAIL}\s*(?:USD\s*)?"
    rf"|(?P<usd_amount>{_NUM})(?:\s*[-–]\s*(?P<usd_high>{_NUM}))?\s*USD\s*)"
    rf"{_PER_HOUR}",
    re.IGNORECASE,
)


def hourly_amounts(m: re.Match) -> list[float]:
    """Every number in one HOURLY_FIGURE match: one, or two for a range."""
    return [float(m[g]) for g in ("amount", "high", "usd_amount", "usd_high") if m[g]]


# "\$0.10–\$3.85/hour" (EN) and "\$0.10–\$3.85/hora" (ES).
GUIDE_BAND = re.compile(
    r"\\?\$(?P<low>\d+(?:\.\d+)?)\s*[–-]\s*\\?\$(?P<high>\d+(?:\.\d+)?)\s*/\s*(?:hour|hora)\b",
    re.IGNORECASE,
)


def rel(path: Path) -> str:
    """A path for messages: repo-relative when it is in the repo."""
    return str(path.relative_to(REPO_ROOT)) if path.is_relative_to(REPO_ROOT) else str(path)


def lesson_instances() -> dict[str, float]:
    text = HYBRID_TS.read_text(encoding="utf-8")
    m = INSTANCES_LITERAL.search(text)
    assert m, f"could not find `export const INSTANCES = {{...}} as const;` in {HYBRID_TS}"
    entries = {e["name"]: float(e["price"]) for e in INSTANCE_ENTRY.finditer(m["body"])}
    assert entries, f"INSTANCES in {HYBRID_TS} parsed to no entries"
    keys = INSTANCE_KEY.findall(m["body"])
    assert len(entries) == len(keys), (
        f"INSTANCES in {HYBRID_TS} has {len(keys)} keys but only {len(entries)} read as "
        f"'\"name\": <number>,' on a line of its own: {sorted(entries)}. Write each price "
        "as a plain number, one entry per line, or teach this test the new shape."
    )
    assert DEFAULT_INSTANCE in entries, f"INSTANCES has no {DEFAULT_INSTANCE!r} entry: {entries}"
    return entries


def cells(path: Path) -> list[dict]:
    nb = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for c in nb["cells"]:
        src = c.get("source", "")
        out.append(
            {"type": c["cell_type"], "source": "".join(src) if isinstance(src, list) else src}
        )
    return out


def test_instances_literal_parses():
    prices = lesson_instances()
    assert all(p > 0 for p in prices.values()), prices


def test_notebook_07_estimator_rates_are_the_lesson_price():
    price = lesson_instances()[DEFAULT_INSTANCE]
    checked, wrong = [], []
    for i, c in enumerate(cells(NB_07)):
        if c["type"] != "code":
            continue
        for m in RATE_KWARG.finditer(c["source"]):
            rate = float(m["rate"])
            if any(rate == r and marker in c["source"] for r, marker in TEACHING_RATES):
                continue
            checked.append(rate)
            if rate != price:
                wrong.append(f"cell {i}: instance_rate_per_hr={m['rate']}")
    assert checked, f"no instance_rate_per_hr literals found in {NB_07.name}; the scan is broken"
    assert not wrong, (
        f"{NB_07.name} prices {DEFAULT_INSTANCE} differently from the lesson "
        f"(INSTANCES[{DEFAULT_INSTANCE!r}] = {price}):\n  " + "\n  ".join(wrong)
    )


def test_notebook_07_hourly_figures_name_an_instance_and_match_it():
    prices = lesson_instances()
    seen_in_markdown, wrong = 0, []
    for i, c in enumerate(cells(NB_07)):
        for line in c["source"].splitlines():
            figures = list(HOURLY_FIGURE.finditer(line))
            if not figures:
                continue
            named = [name for name in prices if name in line]
            if len(named) != 1:
                wrong.append(
                    f"cell {i}: hourly figure without exactly one instance named: {line.strip()!r}"
                )
                continue
            for m in figures:
                if c["type"] == "markdown":
                    seen_in_markdown += 1
                amounts = hourly_amounts(m)
                if amounts != [prices[named[0]]]:
                    wrong.append(
                        f"cell {i}: {m.group(0)} for {named[0]} (lesson: {prices[named[0]]})"
                    )
    assert seen_in_markdown, (
        f"no hourly instance figure found in {NB_07.name}'s markdown; the scan is broken"
    )
    assert not wrong, f"{NB_07.name} hourly figures disagree with INSTANCES:\n  " + "\n  ".join(
        wrong
    )


def test_guide_band_contains_every_instance_price():
    prices = lesson_instances()
    bands = {}
    for guide in GUIDES:
        matches = list(GUIDE_BAND.finditer(guide.read_text(encoding="utf-8")))
        assert matches, f"no hourly instance band ($low–$high/hour) found in {rel(guide)}"
        for m in matches:
            low, high = float(m["low"]), float(m["high"])
            outside = {n: p for n, p in prices.items() if not low <= p <= high}
            assert not outside, (
                f"{rel(guide)} band {m.group(0).replace(chr(92), '')} leaves out {outside}"
            )
        bands[guide.name] = {(float(m["low"]), float(m["high"])) for m in matches}
    assert len({frozenset(b) for b in bands.values()}) == 1, (
        f"the locales quote different bands: {bands}"
    )


def test_pointer_notebooks_quote_no_instance_hour_price():
    offenders = []
    for name in POINTER_NOTEBOOKS:
        for i, c in enumerate(cells(NB_DIR / name)):
            for m in HOURLY_FIGURE.finditer(c["source"]):
                figure = m.group(0).replace("\\", "")
                if any(
                    name == n and figure == f and c["source"].lstrip().startswith(where)
                    for n, f, where in ALLOWED_POINTER_FIGURES
                ):
                    continue
                offenders.append(f"{name} cell {i}: {m.group(0)!r}")
    assert not offenders, (
        "These notebooks point to the lesson for instance prices "
        "(https://learn.quantumdev.io/learn/06-hybrid-jobs#keeping-the-bill-in-check) "
        "and must not quote one:\n  " + "\n  ".join(offenders)
    )


def test_hourly_figure_pattern_sees_the_shapes_it_guards():
    """Canary: the extractor must catch the forms that were removed, so a regex
    regression cannot make the pointer test pass by matching nothing."""
    for text, amounts in (
        ("ml.m5.large ~ $0.10-$0.30/hr", [0.10, 0.30]),
        ("ml.m5.large ~ $0.10-0.30/hr", [0.10, 0.30]),
        ("ml.m5.large ~ $0.10 – $0.30 per hour", [0.10, 0.30]),
        ("**$0.115/hour**", [0.115]),
        (r"\$3.85/hour", [3.85]),
        ("$1/hr instance", [1.0]),
        ("$2 per hour", [2.0]),
        ("$0.115 per instance-hour", [0.115]),
        ("$0.115/instance hour", [0.115]),
        ("(~$0.12/h)", [0.12]),
        ("$.12/hr", [0.12]),
        ("(0.115 USD/hr)", [0.115]),
        ("0.10-0.30 USD per hour", [0.10, 0.30]),
        ("$0.115 USD/hr", [0.115]),
        (r"\$0.115/hora", [0.115]),
        ("$0.115 por hora", [0.115]),
    ):
        m = HOURLY_FIGURE.search(text)
        assert m, text
        assert hourly_amounts(m) == amounts, (text, hourly_amounts(m))
    for text in (
        "instance ($/hr)",
        "instance = 1.0/hr * 1.0 hr            = 1.00",
        "$0.30 per task",
        "$0.075 per minute",
        "$0.30 per task + $0.08 per shot",
        "1.0 hr",
        "$5 holds",
    ):
        assert not HOURLY_FIGURE.search(text), text
