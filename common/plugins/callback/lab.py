"""Ansible's usual output, easier to read: each task shows the time it starts,
titles start with "ANSIBLE" and are underlined, and the results are indented
under each task. Only what
changed, failed or warns is shown: with LAB_VERBOSE set, everything is.

For deploy's log and report, it also writes each event as one line of JSON in
the file named by LAB_EVENTS: nothing is left out of it, shown or not.
"""

import json
import os
import sys
import time
from pathlib import Path

from ansible.plugins.callback.default import CallbackModule as Default

# What recognizes the services of the Internet that do not answer.
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import outage  # noqa: E402

DOCUMENTATION = """
name: lab
type: stdout
short_description: Ansible's usual output, easier to read
description: Ansible's usual output, easier to read.
extends_documentation_fragment:
  - default_callback
  - result_format_callback
"""

TIME = "%H:%M:%S "
# The titles of Ansible, which its name precedes: OpenTofu's are shown too.
TITLES = ("PLAY [", "PLAY RECAP", "TASK [", "RUNNING HANDLER [")
# The titles that start a task.
TASKS = ("TASK [", "RUNNING HANDLER [")
# The warnings that Ansible shows.
WARNINGS = ("[WARNING]", "[DEPRECATION WARNING]")
# What a message of a result is cut to.
MESSAGE = 400


def action(task):
    """What a task does, without its collection: "debug", not "ansible.builtin.debug"."""
    return task.action.rsplit(".", 1)[-1]


class CallbackModule(Default):
    CALLBACK_VERSION = 2.0
    CALLBACK_TYPE = "stdout"
    CALLBACK_NAME = "lab"

    # What is put before each line: spaces, under a task.
    indent = ""
    verbose = bool(os.environ.get("LAB_VERBOSE"))

    def __init__(self):
        super().__init__()
        display = self._display.display

        # In place of Ansible's title, followed by stars.
        def title(message, color=None, **kwargs):
            task = message.startswith(TASKS)
            message = message.strip()
            if message.startswith(TITLES):
                message = "ANSIBLE " + message
            if task:
                message = time.strftime(TIME) + message
            self.indent = ""
            display("\n%s\n%s" % (message, "-" * len(message)), color=color)
            if task:
                self.indent = " " * len(time.strftime(TIME))

        def indented(message, *args, **kwargs):
            if str(message).startswith(WARNINGS):
                self.record("warning", message=str(message).strip())
            if self.indent:
                message = "\n".join(self.indent + line if line else line for line in str(message).split("\n"))
            display(message, *args, **kwargs)

        self._display.banner = title
        self._display.display = indented

    # --- What is recorded -----------------------------------------------------

    def record(self, kind, **fields):
        path = os.environ.get("LAB_EVENTS")
        if path:
            with open(path, "a") as file:
                file.write(json.dumps({"time": time.time(), "kind": kind, **fields}) + "\n")

    def outcome(self, status, result):
        """A task's result, on one host. Including a task is not one."""
        if "include" in action(result.task):
            return
        message = ""
        if status in ("failed", "ignored", "unreachable"):
            message = str(result.result.get("msg") or result.result.get("stderr") or "")[:MESSAGE]
        self.record("result", status=status, host=result.host.get_name(), task=result.task.get_name().strip(), message=message)
        if status == "failed":
            for service, reason in outage.find(outage.said_by(result.result)).items():
                self.record("outage", service=service, reason=reason)
        # How long each stage of a wait took: see templates/watch.sh.j2.
        for line in str(result.result.get("stderr") or "").splitlines():
            if status in ("ok", "changed") and line.startswith("Stages of "):
                self.record("note", message="%s: %s" % (result.host.get_name(), line))
                self._display.display("%s: %s" % (result.host.get_name(), line))

    def v2_playbook_on_play_start(self, play):
        self.record("play", name=play.get_name().strip())
        super().v2_playbook_on_play_start(play)

    def v2_playbook_on_task_start(self, task, is_conditional):
        self.record("task", name=task.get_name().strip())
        super().v2_playbook_on_task_start(task, is_conditional)

    def v2_playbook_on_handler_task_start(self, task):
        self.record("task", name=task.get_name().strip())
        super().v2_playbook_on_handler_task_start(task)

    # --- What is shown --------------------------------------------------------

    def v2_runner_on_ok(self, result):
        changed = result.result.get("changed", False)
        self.outcome("changed" if changed else "ok", result)
        # A message of a "debug" task is meant to be read.
        if self.verbose or changed or result.result.get("warnings") or action(result.task) == "debug":
            super().v2_runner_on_ok(result)

    def v2_runner_on_skipped(self, result):
        self.outcome("skipped", result)
        if self.verbose:
            super().v2_runner_on_skipped(result)

    def v2_runner_item_on_ok(self, result):
        if self.verbose or result.result.get("changed", False) or action(result.task) == "debug":
            super().v2_runner_item_on_ok(result)

    def v2_runner_item_on_skipped(self, result):
        if self.verbose:
            super().v2_runner_item_on_skipped(result)

    def v2_playbook_on_include(self, included_file):
        if self.verbose:
            super().v2_playbook_on_include(included_file)

    def v2_runner_on_failed(self, result, ignore_errors=False):
        self.outcome("ignored" if ignore_errors else "failed", result)
        self.without_script(result)
        super().v2_runner_on_failed(result, ignore_errors)

    def v2_runner_item_on_failed(self, result):
        self.without_script(result)
        super().v2_runner_item_on_failed(result)

    def without_script(self, result):
        """A failed wait says why in its error: its script would hide it."""
        if "give_up()" in str(result.result.get("cmd")):
            for key in ("cmd", "stderr", "stdout", "stdout_lines", "delta", "start", "end"):
                result.result.pop(key, None)

    def v2_runner_on_unreachable(self, result):
        self.outcome("unreachable", result)
        super().v2_runner_on_unreachable(result)
