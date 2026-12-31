"""The lab, as this computer sees it: what is installed, whether it is on, its web
pages and its alerts. Shared by menu, status and follow.

Usage: python3 lab.py stopped

stopped  prints where the installation stopped, or nothing if it is complete

It reads where things are in the environment, which scripts/lib/paths.sh sets.
Nothing is changed. Python 3 standard library only.
"""

import concurrent.futures
import json
import os
import re
import signal
import socket
import ssl
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import NamedTuple

import lock
from frame import GREEN, ORANGE, RED, YELLOW
from lablog import events

STEPS = Path(__file__).resolve().parent.parent / "steps"
SSH_PORT = 22
# Seconds: to reach a port of the lab host, to connect through SSH, for a page to
# answer, and for a command there.
REACH, CONNECT, ANSWER, COMMAND = 1.5, 5, 10, 30


def read_json(path, default):
    try:
        found = json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default
    return found if isinstance(found, type(default)) else default


def scalar(path, name):
    """A plain value of a YAML file of the repository: no library is needed for it."""
    found = re.search(r"(?m)^%s:[ \t]*(.*?)[ \t]*$" % re.escape(name), path.read_text(encoding="utf-8"))
    return found[1].strip("'\"") if found else ""


def step_folders():
    """The folders of the steps, by number."""
    return {int(path.name.split("-")[0]): path for path in sorted(STEPS.glob("[0-9]*-*"))}


def reach(address, port, timeout=REACH):
    try:
        socket.create_connection((address, port), timeout).close()
        return True
    except OSError:
        return False


class Lab:
    def __init__(self):
        where = os.environ
        self.address = self.text(where["LAB_ADDRESS_FILE"])
        self.name = self.text(Path(where["LAB_OPTIONS_DIR"]) / "name")
        self.ip = self.text(Path(where["LAB_OPTIONS_DIR"]) / "ip")
        self.ssh_config = where["LAB_SSH"]
        self.admin = where["LAB_ADMIN_USER"]
        self.monitoring = where["LAB_MONITORING_VM"]
        self.keys = sorted(path.stem for path in Path(where["LAB_KEYS_DIR"]).glob("*.json"))
        # The USB key that the lab host started on: its name in the authenticator app.
        self.seed = read_json(where["LAB_APPROVED_FILE"], {}).get("seed_id", "")
        self.logs = Path(where["LAB_LOGS_DIR"])
        self.steps = {number: scalar(folder / "step.yml", "name") for number, folder in step_folders().items()}
        kept = read_json(where["LAB_STEPS_FILE"], {})
        self.done = [number for number in kept.get("done", []) if number in self.steps]
        self.versions = kept.get("versions", {})
        self.vms = sorted(read_json(where["LAB_VMS_FILE"], {}))
        self.services = read_json(where["LAB_SERVICES_FILE"], {})
        self.holder = lock.holder(where["LAB_LOCK_FILE"])

    @staticmethod
    def text(path):
        try:
            return Path(path).read_text().strip()
        except OSError:
            return ""

    # --- What is installed -------------------------------------------------------

    @property
    def complete(self):
        return len(self.done) == len(self.steps)

    def installed(self):
        """What is installed, in a few words."""
        if self.complete:
            return "Last deployment: %d steps of %d." % (len(self.done), len(self.steps))
        number = min(set(self.steps) - set(self.done))
        return "The installation stopped at step %d of %d: %s." % (number, max(self.steps), self.steps[number])

    def runs(self):
        """The folders of the runs, the newest first."""
        if not self.logs.is_dir():
            return []
        return sorted((path for path in self.logs.iterdir() if not path.is_symlink() and (path / "events.jsonl").is_file()), reverse=True)

    def running(self):
        """The command that changes the lab at this moment, and its step."""
        said = lock.described(self.holder)
        run = next(iter(self.runs()), None)
        if self.holder["command"] == "deploy" and run:
            started = [event for event in events(run / "events.jsonl") if event["kind"] == "step"]
            if started:
                said += ", step %d of %d: %s" % (started[-1]["number"], max(self.steps), started[-1]["name"])
        return said + "."

    # --- The lab host --------------------------------------------------------------

    def ssh(self, *command, host=None, user=None, config=None):
        """What a command prints on a server, or None if it fails."""
        # The user of another configuration than the lab's is always given.
        arguments = ["ssh", "-n", "-F", config or self.ssh_config, "-o", "BatchMode=yes", "-o", "ConnectTimeout=%d" % CONNECT]
        try:
            done = subprocess.run([*arguments, "-l", user or self.admin, host or self.address, *command], stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL, universal_newlines=True, timeout=COMMAND)
        except subprocess.TimeoutExpired:
            return None
        return done.stdout if done.returncode == 0 else None

    def looking(self):
        """What to say before "state", which takes seconds if the lab host is off."""
        return "Looking for the lab host%s..." % (" at " + self.address if self.address else "")

    def on(self):
        """Whether the installed lab host answers. If Debian was just installed, only
        root can connect."""
        return bool(self.address) and reach(self.address, SSH_PORT) and any(
            self.ssh("true", user=user) is not None for user in (self.admin, "root"))

    def on_key(self):
        """Whether the lab host runs from the USB key, and was approved."""
        address = read_json(os.environ["LAB_APPROVED_FILE"], {}).get("address")
        return bool(address) and reach(address, SSH_PORT) and self.ssh(
            "sudo", "-n", "true", host=address, user=os.environ["LAB_SEED_USER"], config=os.environ["LAB_SEED_SSH"]) is not None

    def state(self):
        """Where the lab stands: one of the states that commands.json names."""
        if self.holder:
            return "running"
        if self.on():
            return "installed" if self.complete else "stopped"
        if self.on_key():
            return "key"
        if not self.address:
            return "empty"
        return "off" if self.complete else "off_stopped"

    def running_vms(self):
        """The names of the virtual machines that run, or None if it is not known."""
        listed = self.ssh("sudo", "-n", "qm", "list")
        if listed is None:
            return None
        rows = [line.split() for line in listed.splitlines()[1:]]
        return {row[1] for row in rows if len(row) > 2 and row[2] == "running"}

    # --- Its pages and its alerts ----------------------------------------------------

    def pages(self):
        """The web pages that are installed. A page gets the name of its entry of the
        vault when its step ends."""
        return [page for page in self.services.get("pages", []) if "entry" in page]

    def url(self, page):
        return "https://%s:%s%s" % (self.address, page["lan_port"], page.get("path", ""))

    def side_by_side(self, function):
        """The titles of the pages for which this is true."""
        pages = self.pages()
        with concurrent.futures.ThreadPoolExecutor(max(1, len(pages))) as pool:
            return {page["title"] for page, true in zip(pages, pool.map(function, pages)) if true}

    def answering(self):
        """The pages that answer. Their certificates are the lab's own."""
        context = ssl._create_unverified_context()

        def answers(page):
            try:
                urllib.request.urlopen(self.url(page), timeout=ANSWER, context=context).close()
                return True
            except urllib.error.HTTPError as error:
                return error.code < 500
            except (OSError, ValueError):
                return False
        return self.side_by_side(answers)

    def reachable(self):
        """The pages whose port is open: quicker than their answer."""
        return self.side_by_side(lambda page: reach(self.address, int(page["lan_port"])))

    def watched(self):
        """Whether the monitoring is installed."""
        folder = self.monitoring_folder()
        return folder is not None and folder[0] in self.done

    @staticmethod
    def monitoring_folder():
        return next(((number, folder) for number, folder in step_folders().items() if folder.name.endswith("-monitoring")), None)

    def alerts(self):
        """The alerts of the monitoring, as the plan of the lab counts them, or None if
        it does not answer: what is broken first, then the warnings."""
        port = scalar(self.monitoring_folder()[1] / "vars.yml", "prometheus_port")
        said = self.ssh("curl", "-s", "--max-time", str(ANSWER), "http://localhost:%s/api/v1/alerts" % port, host=self.monitoring)
        try:
            found = json.loads(said or "")["data"]["alerts"]
        except (ValueError, KeyError, TypeError):
            return None
        # Several can say the same: one is enough.
        alerts = {}
        for alert in found:
            if alert["state"] == "firing":
                labels, said = alert["labels"], alert.get("annotations", {})
                key = labels.get("severity") == "warning", "%s: %s" % (labels["alertname"], labels.get("where", "-"))
                alerts[key] = Alert(*key, tuple(said[name] for name in EXPLAINED if name in said))
        return [alerts[key] for key in sorted(alerts)]


# How an alert explains itself, in its annotations: what it means, where to look, what
# to do.
EXPLAINED = ("summary", "check", "action")


class Alert(NamedTuple):
    """An alert. For a warning, all still works: see common/tasks/monitor.yml."""
    warning: bool
    text: str
    explained: tuple = ()

    def __str__(self):
        return self.text + (" (warning)" if self.warning else "")

    @property
    def color(self):
        return ORANGE if self.warning else RED


def count(alerts):
    """How many alerts, in words."""
    if alerts is None:
        return "The monitoring does not answer."
    return "No alert." if not alerts else "1 alert." if len(alerts) == 1 else "%d alerts." % len(alerts)


def color(alerts):
    """The color of all the alerts together: the worst one's, which comes first."""
    if alerts is None:
        return YELLOW
    return alerts[0].color if alerts else GREEN


def when(run):
    """When a run started, and how it ended, from the name of its folder."""
    stamp, _, result = run.name.partition("_")[2].partition("_")
    return "%s %s" % (run.name.partition("_")[0], stamp.replace("-", ":")[:5]), result or "not finished"


if __name__ == "__main__":
    # Ctrl-C stops it without a word.
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    if sys.argv[1:] != ["stopped"]:
        sys.exit(__doc__)
    here = Lab()
    if not here.complete:
        print(here.installed())
