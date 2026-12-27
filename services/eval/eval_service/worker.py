"""Debounces rescoring: a burst of events about one target becomes one rescore, after `delay` seconds of quiet,
or after the delay given with the target."""

from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable

from .refs import ref_key

log = logging.getLogger("eval.worker")


class Debouncer:
    def __init__(self, delay: float, handle: Callable[[dict], object]):
        self.delay, self.handle = delay, handle
        self._due: dict[str, tuple[float, dict]] = {}
        self._lock = threading.Lock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def add(self, target: dict, delay: float | None = None) -> None:
        with self._lock:
            self._due[ref_key(target)] = (time.monotonic() + (self.delay if delay is None else delay), target)

    def pending(self) -> int:
        with self._lock:
            return len(self._due)

    def _take(self, everything: bool) -> list[dict]:
        now = time.monotonic()
        with self._lock:
            keys = [k for k, (due, _) in self._due.items() if everything or due <= now]
            return [self._due.pop(k)[1] for k in keys]

    def _run(self, targets: list[dict]) -> None:
        for t in targets:
            try:
                self.handle(t)
            except Exception:
                log.exception("rescoring %s failed; the rescore verb repairs it", ref_key(t))

    def flush(self) -> None:
        """Run all that waits, namespaces last: they are slow, and a lost evidence link needs a person to repair it."""
        self._run(sorted(self._take(everything=True), key=lambda t: t["kind"] == "Namespace"))

    def start(self) -> None:
        if self._thread:
            return
        self._stop.clear()

        def loop():
            while not self._stop.wait(min(0.1, max(self.delay / 2, 0.01))):
                self._run(self._take(everything=False))

        self._thread = threading.Thread(target=loop, name="eval-debouncer", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)
            self._thread = None
