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

    def _take(self, everything: bool) -> dict | None:
        """The next target to run: namespaces last, because they are slow and a lost evidence link needs a person to repair
        it, then by due time. The rest stays, so it isn't lost when eval stops."""
        now = time.monotonic()
        with self._lock:
            ready = [k for k, (due, _) in self._due.items() if everything or due <= now]
            if not ready:
                return None
            key = min(ready, key=lambda k: (self._due[k][1]["kind"] == "Namespace", self._due[k][0]))
            return self._due.pop(key)[1]

    def _handle(self, target: dict) -> None:
        try:
            self.handle(target)
        except Exception:
            log.exception("rescoring %s failed; the rescore verb repairs it", ref_key(target))

    def flush(self) -> None:
        """Run all that waits, due or not."""
        while target := self._take(everything=True):
            self._handle(target)

    def start(self) -> None:
        if self._thread:
            return
        self._stop.clear()

        def loop():
            while not self._stop.wait(min(0.1, max(self.delay / 2, 0.01))):
                while not self._stop.is_set() and (target := self._take(everything=False)):
                    self._handle(target)

        self._thread = threading.Thread(target=loop, name="eval-debouncer", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 50.0) -> None:
        """Start nothing new, and wait for the target that is running. The wait is shorter than the deployment's grace period,
        60 seconds, so that a flush can follow."""
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=timeout)
            self._thread = None
