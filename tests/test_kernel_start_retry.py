"""`execute_notebook` retries a kernel that never started, and nothing else."""

from __future__ import annotations

import pytest

from tests.conftest import execute_notebook

NEVER_STARTED = "Kernel died before replying to kernel_info"


class _Client:
    """Stands in for nbclient's NotebookClient: fails as told, then succeeds."""

    def __init__(self, failures):
        self.failures = list(failures)
        self.calls = 0
        self.km = "first manager"
        self.kc = "first client"

    def execute(self):
        self.calls += 1
        if self.failures:
            raise self.failures.pop(0)
        return "executed"


@pytest.mark.parametrize("message", [NEVER_STARTED, "Kernel didn't respond in 60 seconds"])
def test_a_kernel_that_never_started_is_started_again_with_a_new_manager(message):
    client = _Client([RuntimeError(message)])
    assert execute_notebook(client) == "executed"
    assert client.calls == 2
    assert client.km is None and client.kc is None


def test_it_gives_up_after_the_last_attempt():
    client = _Client([RuntimeError(NEVER_STARTED)] * 3)
    with pytest.raises(RuntimeError, match=NEVER_STARTED):
        execute_notebook(client)
    assert client.calls == 3


@pytest.mark.parametrize(
    "error",
    [
        RuntimeError("Kernel died"),
        RuntimeError("Kernel didn't respond to heartbeats in 60 seconds and timed out"),
        TimeoutError("cell timed out"),
        ValueError("a cell raised"),
    ],
)
def test_any_other_failure_is_raised_at_once(error):
    client = _Client([error])
    with pytest.raises(type(error)):
        execute_notebook(client)
    assert client.calls == 1
    assert client.km == "first manager"
