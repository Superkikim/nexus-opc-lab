"""How deploy shows a question on the terminal, so that it is seen.

Python 3 standard library only.
"""

import os
import sys

WIDTH = 72
BOLD, RED, CYAN = "1", "31", "36"


def style(text, *codes):
    if not sys.stdin.isatty() or os.environ.get("NO_COLOR"):
        return text
    return "\033[%sm%s\033[0m" % (";".join(codes), text)


def frame(color, title, lines):
    """What is asked, between two rules."""
    rule = style("━" * WIDTH, BOLD, color)
    return "\n".join(["", rule, " " + style(title, BOLD, color), "", *(" " + line for line in lines), rule])


def prompt(color, expected):
    """What to type, just before the answer."""
    return " %s %s " % (expected, style(">", BOLD, color))
