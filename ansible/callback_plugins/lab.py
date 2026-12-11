"""Ansible's usual output, with the time at which each task starts.

For deploy's final report, it also writes what changed, and what failed, in
the file named by LAB_EVENTS.
"""

import os
import time

from ansible.plugins.callback.default import CallbackModule as Default

DOCUMENTATION = """
name: lab
type: stdout
short_description: Ansible's usual output, with the time of each task
description: Ansible's usual output, with the time of each task.
extends_documentation_fragment:
  - default_callback
  - result_format_callback
"""


class CallbackModule(Default):
    CALLBACK_VERSION = 2.0
    CALLBACK_TYPE = "stdout"
    CALLBACK_NAME = "lab"

    task_name = ""

    def _print_task_banner(self, task):
        banner = self._display.banner

        def timed(message, *args, **kwargs):
            banner(time.strftime("%H:%M:%S ") + message, *args, **kwargs)

        self._display.banner = timed
        try:
            super()._print_task_banner(task)
        finally:
            del self._display.banner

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
