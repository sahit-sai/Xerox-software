#!/usr/bin/env python3
"""PrintQ kiosk agent.

Runs on the Raspberry Pi next to the printer. It reports printer health to the
PrintQ server, takes paid jobs one at a time in queue order, prints them through
CUPS and reports the result. The server refunds anything that fails.

Configuration comes from environment variables (see agent.env.example):

  PRINTQ_URL            https://your-printq-site
  PRINTQ_KIOSK_CODE     kiosk code from the owner dashboard
  PRINTQ_DEVICE_KEY     device key shown once when the kiosk was created
  PRINTQ_PRINTER        CUPS printer name (default: the CUPS default printer)
  PRINTQ_MOCK_PRINTER   set to 1 to simulate a printer (development only)
"""

from __future__ import annotations

import logging
import os
import signal
import sys
import tempfile
import threading
import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urljoin

import requests

VERSION = "2.0.0"
HEARTBEAT_SECONDS = 15
IDLE_POLL_SECONDS = 2
PROGRESS_SECONDS = 10
PAPER_WAIT_SECONDS = 15 * 60  # how long a paused job may wait for a refill

log = logging.getLogger("printq")


# ---------------------------------------------------------------------------
# Printers
# ---------------------------------------------------------------------------

@dataclass
class PrinterStatus:
    state: str  # ready | printing | paper_out | jam | offline | error
    message: Optional[str] = None

    @property
    def usable(self) -> bool:
        return self.state in ("ready", "printing")


@dataclass
class JobProgress:
    done: bool
    failed: bool
    sheets_completed: int
    message: Optional[str] = None


class CupsPrinter:
    """A real printer, through CUPS (pycups)."""

    JOB_PENDING, JOB_HELD, JOB_PROCESSING, JOB_STOPPED, JOB_CANCELED, JOB_ABORTED, JOB_COMPLETED = 3, 4, 5, 6, 7, 8, 9

    def __init__(self, name: Optional[str]):
        import cups  # noqa: imported lazily so mock mode needs no CUPS

        self.cups = cups
        self.conn = cups.Connection()
        self.name = name or self.conn.getDefault()
        if not self.name:
            printers = list(self.conn.getPrinters().keys())
            self.name = printers[0] if printers else None
        log.info("Using CUPS printer %r", self.name)

    def status(self) -> PrinterStatus:
        try:
            if not self.name:
                return PrinterStatus("offline", "No printer is set up in CUPS")
            attrs = self.conn.getPrinterAttributes(self.name, requested_attributes=[
                "printer-state", "printer-state-reasons", "printer-state-message", "printer-is-accepting-jobs"])
        except Exception as e:  # CUPS down, printer removed
            return PrinterStatus("offline", f"CUPS: {e}")
        reasons = [r.split("-report")[0].split("-warning")[0].split("-error")[0] for r in attrs.get("printer-state-reasons", [])]
        message = attrs.get("printer-state-message") or None
        if any(r in ("media-empty", "media-needed") for r in reasons):
            return PrinterStatus("paper_out", message or "Out of paper")
        if any(r.startswith("media-jam") for r in reasons):
            return PrinterStatus("jam", message or "Paper jam")
        if any(r in ("offline", "connecting-to-device", "shutdown") for r in reasons):
            return PrinterStatus("offline", message or "Printer is off or unplugged")
        if any(r in ("toner-empty", "marker-supply-empty", "door-open", "cover-open") for r in reasons):
            return PrinterStatus("error", message or ", ".join(reasons))
        if attrs.get("printer-state") == 5 or not attrs.get("printer-is-accepting-jobs", True):
            return PrinterStatus("error", message or "Printer is paused in CUPS")
        if attrs.get("printer-state") == 4:
            return PrinterStatus("printing", message)
        return PrinterStatus("ready", None)

    def submit(self, path: str, job: dict) -> int:
        options = {
            "copies": str(job["copies"]),
            "sides": "two-sided-long-edge" if job["duplex"] else "one-sided",
            "print-color-mode": "color" if job["colour"] else "monochrome",
            "media": "A4",
            "fit-to-page": "true",
        }
        if job.get("pageRange"):
            options["page-ranges"] = job["pageRange"]
        return self.conn.printFile(self.name, path, f"PrintQ #{job.get('token')}", options)

    def progress(self, job_id: int) -> JobProgress:
        a = self.conn.getJobAttributes(job_id, requested_attributes=[
            "job-state", "job-media-sheets-completed", "job-state-message"])
        state = a.get("job-state")
        sheets = int(a.get("job-media-sheets-completed") or 0)
        msg = a.get("job-state-message")
        if state == self.JOB_COMPLETED:
            return JobProgress(True, False, sheets, msg)
        if state in (self.JOB_CANCELED, self.JOB_ABORTED):
            return JobProgress(True, True, sheets, msg or "The printer cancelled the job")
        return JobProgress(False, False, sheets, msg)

    def cancel(self, job_id: int) -> None:
        try:
            self.conn.cancelJob(job_id, purge_job=False)
        except Exception as e:
            log.warning("Could not cancel CUPS job %s: %s", job_id, e)


class MockPrinter:
    """Pretends to print one sheet per second. PRINTQ_MOCK_FAIL_AT=n stops after n sheets."""

    def __init__(self):
        self.jobs: dict[int, dict] = {}
        self.next_id = 1
        self.fail_at = int(os.environ.get("PRINTQ_MOCK_FAIL_AT", "0") or 0)
        self.speed = float(os.environ.get("PRINTQ_MOCK_SHEETS_PER_SECOND", "1"))

    def status(self) -> PrinterStatus:
        busy = any(not j["done"] for j in self.jobs.values())
        return PrinterStatus("printing" if busy else "ready")

    def submit(self, path: str, job: dict) -> int:
        jid = self.next_id
        self.next_id += 1
        self.jobs[jid] = {"start": time.time(), "sheets": job["sheets"], "done": False}
        log.info("[mock] printing %s (%s sheets)", os.path.basename(path), job["sheets"])
        return jid

    def progress(self, job_id: int) -> JobProgress:
        j = self.jobs[job_id]
        sheets = min(j["sheets"], int((time.time() - j["start"]) * self.speed))
        if self.fail_at and sheets >= self.fail_at:
            j["done"] = True
            return JobProgress(True, True, self.fail_at, "Simulated paper jam")
        if sheets >= j["sheets"]:
            j["done"] = True
            return JobProgress(True, False, sheets)
        return JobProgress(False, False, sheets)

    def cancel(self, job_id: int) -> None:
        self.jobs[job_id]["done"] = True


# ---------------------------------------------------------------------------
# Server API
# ---------------------------------------------------------------------------

class Api:
    def __init__(self, base: str, code: str, key: str):
        self.base = base.rstrip("/") + "/"
        self.http = requests.Session()
        self.http.headers.update({
            "Authorization": f"Bearer {key}",
            "X-Kiosk-Code": code,
            "User-Agent": f"printq-agent/{VERSION}",
        })
        self.lock = threading.Lock()  # requests.Session is not thread-safe

    def post(self, path: str, body: Optional[dict] = None, timeout: float = 15) -> dict:
        with self.lock:
            r = self.http.post(urljoin(self.base, path.lstrip("/")), json=body or {}, timeout=timeout)
        if r.status_code == 401:
            raise PermissionError("The server rejected this kiosk's code or device key")
        if r.status_code >= 400:
            raise RuntimeError(f"{path}: HTTP {r.status_code} {r.text[:200]}")
        return r.json()

    def download(self, url: str, dest: str) -> None:
        url = urljoin(self.base, url)
        with requests.get(url, stream=True, timeout=60) as r:  # signed URL: no auth headers
            r.raise_for_status()
            with open(dest, "wb") as f:
                for chunk in r.iter_content(1 << 16):
                    f.write(chunk)


# ---------------------------------------------------------------------------
# Agent
# ---------------------------------------------------------------------------

class Agent:
    def __init__(self, api: Api, printer):
        self.api = api
        self.printer = printer
        self.stopping = threading.Event()
        self.status = PrinterStatus("unknown")

    def heartbeat_loop(self) -> None:
        while not self.stopping.is_set():
            self.heartbeat()
            self.stopping.wait(HEARTBEAT_SECONDS)

    def heartbeat(self) -> None:
        self.status = self.printer.status()
        try:
            self.api.post("/api/agent/heartbeat", {
                "printerState": self.status.state, "message": self.status.message, "version": VERSION})
        except PermissionError as e:
            log.error("%s. Check /etc/printq/agent.env.", e)
        except Exception as e:
            log.warning("Heartbeat failed: %s", e)

    def run(self) -> None:
        threading.Thread(target=self.heartbeat_loop, daemon=True).start()
        log.info("PrintQ agent %s started", VERSION)
        while not self.stopping.is_set():
            try:
                if not self.printer.status().usable:
                    self.stopping.wait(5)
                    continue
                job = self.api.post("/api/agent/claim").get("job")
                if job:
                    self.process(job)
                    continue
            except PermissionError as e:
                log.error("%s. Retrying in 60s.", e)
                self.stopping.wait(60)
                continue
            except Exception as e:
                log.warning("Claim failed: %s", e)
                self.stopping.wait(5)
                continue
            self.stopping.wait(IDLE_POLL_SECONDS)

    def process(self, job: dict) -> None:
        jid = job["id"]
        log.info("Job #%s: %s, %s sheets (attempt %s)", job.get("token"), job.get("fileName"), job.get("sheets"), job.get("attempt"))
        fd, path = tempfile.mkstemp(prefix="printq-", suffix=".pdf")
        os.close(fd)
        try:
            # 1. Download, with retries for flaky networks.
            for attempt in range(3):
                try:
                    self.api.download(job["downloadUrl"], path)
                    break
                except Exception as e:
                    if attempt == 2:
                        return self.fail(jid, f"Could not download the file: {e}", 0, None)
                    time.sleep(2 * (attempt + 1))

            # 2. Hand it to the printer.
            status = self.printer.status()
            if not status.usable:
                return self.fail(jid, status.message or status.state, 0, status.state)
            try:
                cups_id = self.printer.submit(path, job)
            except Exception as e:
                return self.fail(jid, f"The printer refused the job: {e}", 0, "error")
            self.safe_post(f"/api/agent/jobs/{jid}/progress", {"submitted": True})

            # 3. Follow it until it finishes.
            sheets = int(job.get("sheets") or 1)
            deadline = time.time() + 120 + sheets * 10
            paused_since: Optional[float] = None
            last_report = 0.0
            last_sheets = 0
            while True:
                p = self.printer.progress(cups_id)
                if p.done and not p.failed:
                    self.safe_post(f"/api/agent/jobs/{jid}/complete")
                    log.info("Job #%s printed", job.get("token"))
                    return
                if p.done and p.failed:
                    return self.fail(jid, p.message or "Printer error", p.sheets_completed, self.printer.status().state)

                status = self.printer.status()
                if status.state in ("paper_out", "jam"):
                    # CUPS pauses the job; give the owner time to fix it.
                    paused_since = paused_since or time.time()
                    deadline = max(deadline, time.time() + 60)
                    if time.time() - paused_since > PAPER_WAIT_SECONDS:
                        self.printer.cancel(cups_id)
                        return self.fail(jid, status.message or status.state, p.sheets_completed, status.state)
                else:
                    paused_since = None

                if time.time() > deadline:
                    self.printer.cancel(cups_id)
                    return self.fail(jid, "The printer took too long", p.sheets_completed, status.state)

                if time.time() - last_report >= PROGRESS_SECONDS or p.sheets_completed != last_sheets:
                    if self.safe_post(f"/api/agent/jobs/{jid}/progress", {"printedSheets": p.sheets_completed}) is False:
                        # The server no longer considers this job ours (owner cancelled it).
                        self.printer.cancel(cups_id)
                        return
                    last_report = time.time()
                    last_sheets = p.sheets_completed
                time.sleep(1)
        finally:
            try:
                os.remove(path)
            except OSError:
                pass

    def fail(self, jid: str, reason: str, printed: int, printer_state: Optional[str]) -> None:
        log.warning("Job %s failed after %s sheets: %s", jid, printed, reason)
        self.safe_post(f"/api/agent/jobs/{jid}/fail", {"reason": reason, "printedSheets": printed, "printerState": printer_state})

    def safe_post(self, path: str, body: Optional[dict] = None):
        """Post, retrying for up to a minute. Returns False if the server says the job is no longer printing."""
        for attempt in range(6):
            try:
                return self.api.post(path, body)
            except RuntimeError as e:
                if "HTTP 409" in str(e):
                    return False
                log.warning("%s (retrying)", e)
            except Exception as e:
                log.warning("%s: %s (retrying)", path, e)
            time.sleep(min(10, 2 ** attempt))
        return None


def main() -> int:
    logging.basicConfig(level=os.environ.get("PRINTQ_LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
    url, code, key = (os.environ.get(k, "").strip() for k in ("PRINTQ_URL", "PRINTQ_KIOSK_CODE", "PRINTQ_DEVICE_KEY"))
    if not (url and code and key):
        log.error("PRINTQ_URL, PRINTQ_KIOSK_CODE and PRINTQ_DEVICE_KEY must be set")
        return 2
    printer = MockPrinter() if os.environ.get("PRINTQ_MOCK_PRINTER") == "1" else CupsPrinter(os.environ.get("PRINTQ_PRINTER") or None)
    agent = Agent(Api(url, code.upper(), key), printer)
    signal.signal(signal.SIGTERM, lambda *_: agent.stopping.set())
    try:
        agent.run()
    except KeyboardInterrupt:
        agent.stopping.set()
    return 0


if __name__ == "__main__":
    sys.exit(main())
