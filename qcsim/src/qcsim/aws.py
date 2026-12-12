"""Placeholders for ``braket.aws``, which needs an AWS account.

Section 06 scripts import ``AwsQuantumJob`` and ``AwsDevice`` at the top, as
real algorithm scripts do, and only call them behind an explicit
``RUN_ON_AWS`` switch. In the browser there is no AWS account to call, so the
import succeeds and any USE fails at once with a message that says what to
do instead. Nothing here pretends to reach AWS.
"""

from __future__ import annotations


class AwsUnavailableError(RuntimeError):
    """Raised when browser code tries to use an AWS-backed Braket class."""


def _refuse(what: str, instead: str) -> AwsUnavailableError:
    return AwsUnavailableError(
        f"{what} needs an AWS account, and this kernel runs in your browser with none. "
        f"{instead} To run on AWS, open the notebook locally with the real "
        "amazon-braket-sdk and credentials."
    )


class AwsQuantumJob:
    """Stands in for ``braket.aws.AwsQuantumJob``; every use is refused."""

    TERMINAL_STATES = frozenset({"COMPLETED", "FAILED", "CANCELLED"})

    def __init__(self, *args: object, **kwargs: object) -> None:
        raise _refuse(
            "AwsQuantumJob",
            "Use lib.jobs.SimulatedJob.create(...) with the same arguments to run the "
            "entry point here.",
        )

    @classmethod
    def create(cls, *args: object, **kwargs: object) -> AwsQuantumJob:
        raise _refuse(
            "AwsQuantumJob.create",
            "Use lib.jobs.SimulatedJob.create(...) with the same arguments to run the "
            "entry point here.",
        )


class AwsDevice:
    """Stands in for ``braket.aws.AwsDevice``; every use is refused."""

    def __init__(self, *args: object, **kwargs: object) -> None:
        raise _refuse(
            "AwsDevice",
            "Use braket.devices.LocalSimulator() for a free simulator that runs here.",
        )


class AwsSession:
    """Stands in for ``braket.aws.AwsSession``; every use is refused."""

    def __init__(self, *args: object, **kwargs: object) -> None:
        raise _refuse("AwsSession", "Nothing in the browser can sign in to AWS.")


__all__ = ["AwsDevice", "AwsQuantumJob", "AwsSession", "AwsUnavailableError"]
