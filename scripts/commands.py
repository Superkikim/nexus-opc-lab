"""The commands of nol and their options, as commands.json describes them: the help,
the menu and what is accepted all come from there.

Usage: python3 commands.py help
       python3 commands.py parse [ARGUMENT...]

help   shows the help
parse  prints what was asked, one KEY=VALUE per line: command, which is "menu" if
       none is given, then the options. Exit status 2: it is not one of nol.

Python 3 standard library only.
"""

import json
import re
import sys
import textwrap
from pathlib import Path

WIDTH = 78
DESCRIBED = json.loads(Path(__file__).with_name("commands.json").read_text(encoding="utf-8"))
COMMANDS = {command["name"]: command for command in DESCRIBED["commands"]}
OPTIONS = DESCRIBED["options"]
HELP = ("-h", "--help")


def accepts(option, value):
    """Whether an option can have this value."""
    return re.fullmatch(OPTIONS[option]["pattern"], value) is not None


def shown(option):
    """An option, with what follows it."""
    return " ".join(filter(None, [option, OPTIONS[option].get("value")]))


def usage():
    lines = ["Usage: ./nol [COMMAND] [OPTION...]", ""]
    lines += textwrap.wrap(DESCRIBED["about"], WIDTH)

    def described(title, rows):
        lines.extend(["", title])
        for name, text in rows:
            lines.extend(textwrap.wrap(text, WIDTH, initial_indent="  %-14s" % name, subsequent_indent=" " * 16))

    described("Commands:", [(name, command["help"]) for name, command in COMMANDS.items()])
    for name, command in COMMANDS.items():
        if command.get("options"):
            lines += ["", "Options of %s: %s" % (name, ", ".join(shown(option) for option in command["options"]))]
    described("Options:", [(shown(option), option_["help"]) for option, option_ in OPTIONS.items()])
    return "\n".join(lines + ["", "You can find more in docs/workflow.md."])


def refuse(why):
    print("nol: %s\n\n%s" % (why, usage()), file=sys.stderr)
    sys.exit(2)


def parse(arguments):
    """What was asked: the command, and its options by name."""
    if any(argument in HELP for argument in arguments):
        return "help", {}
    if not arguments:
        return "menu", {}
    name, *rest = arguments
    if name not in COMMANDS:
        refuse("unknown command '%s'" % name)
    given = {}
    while rest:
        option = rest.pop(0)
        if option not in COMMANDS[name].get("options", []):
            refuse("%s has no option '%s'" % (name, option))
        if "value" not in OPTIONS[option]:
            given[option] = "1"
            continue
        value = rest.pop(0) if rest else ""
        if not accepts(option, value):
            refuse("%s needs %s" % (option, OPTIONS[option]["needs"]))
        given[option] = value
    return name, given


def main():
    if sys.argv[1:] == ["help"]:
        print(usage())
    elif sys.argv[1:2] == ["parse"]:
        name, given = parse(sys.argv[2:])
        print("command=" + name)
        for option, value in given.items():
            print("%s=%s" % (option[2:].replace("-", "_"), value))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
