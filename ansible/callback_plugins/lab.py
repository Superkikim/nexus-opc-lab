"""Ansible's usual output, easier to read: each task shows the time it starts,
its results are indented under it, and titles are 80 characters wide.

For deploy's final report, it also writes what changed, and what failed, in
the file named by LAB_EVENTS.
"""

import os
import time

from ansible.plugins.callback.default import CallbackModule as Default

DOCUMENTATION = """
name: lab
type: stdout
short_description: Ansible's usual output, easier to read
description: Ansible's usual output, easier to read.
extends_documentation_fragment:
  - default_callback
  - result_format_callback
"""

# Width of a title, its stars included.
WIDTH = 80
TIME = "%H:%M:%S "
# The titles that start a task.
TASKS = ("TASK [", "RUNNING HANDLER [")


class CallbackModule(Default):
    CALLBACK_VERSION = 2.0
    CALLBACK_TYPE = "stdout"
    CALLBACK_NAME = "lab"

    task_name = ""
    # What is put before each line: spaces, under a task.
    indent = ""

    def __init__(self):
        super().__init__()
        banner, display = self._display.banner, self._display.display

        def title(message, *args, **kwargs):
            task = message.startswith(TASKS)
            if task:
                message = time.strftime(TIME) + message
            self.indent = ""
            # Ansible fills the line with stars up to this column, after a
            # space. It also sets it again when the window is resized.
            self._display.columns = WIDTH - 1
            banner(message, *args, **kwargs)
            if task:
                self.indent = " " * len(time.strftime(TIME))

        def indented(message, *args, **kwargs):
            if self.indent:
                message = "\n".join(self.indent + line if line else line for line in str(message).split("\n"))
            display(message, *args, **kwargs)

        self._display.banner = title
        self._display.display = indented

    def v2_playbook_on_task_start(self, task, is_conditional):
        self.task_name = task.get_name().strip()
        super().v2_playbook_on_task_start(task, is_conditional)

    def v2_runner_on_failed(self, result, ignore_errors=False):
        super().v2_runner_on_failed(result, ignore_errors)
        if not ignore_errors:
            self.record("failed", self.task_name)

    def v2_runner_on_unreachable(self, result):
        super().v2_runner_on_unreachable(result)
        self.record("failed", self.task_name)

    def v2_playbook_on_stats(self, stats):
        super().v2_playbook_on_stats(stats)
        self.record("changed", sum(stats.changed.values()))

    def record(self, kind, value):
        path = os.environ.get("LAB_EVENTS")
        if path:
            with open(path, "a") as file:
                file.write("%s\t%s\n" % (kind, value))
