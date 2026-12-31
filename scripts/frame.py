"""How nol shows a question on the terminal, so that it is seen.

Python 3 standard library only.
"""

import os
import sys

WIDTH = 72
BOLD, DIM, REVERSED, RED, GREEN, YELLOW, CYAN = "1", "2", "7", "31", "32", "33", "36"
ORANGE = "38;5;208"    # one of the 256 colors: the 16 basic ones have no orange


def style(text, *codes, stream=sys.stdin):
    if not codes or not stream.isatty() or os.environ.get("NO_COLOR"):
        return text
    return "\033[%sm%s\033[0m" % (";".join(codes), text)


def output_style(text, *codes):
    """The same, for what is only shown: it can go to a file."""
    return style(text, *codes, stream=sys.stdout)


def frame(color, title, lines):
    """What is asked, between two rules."""
    rule = style("━" * WIDTH, BOLD, color)
    return "\n".join(["", rule, " " + style(title, BOLD, color), "", *(" " + line for line in lines), rule])


def prompt(color, expected):
    """What to type, just before the answer."""
    return " %s %s " % (expected, style(">", BOLD, color))
