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
from pathlib import Path

DESCRIBED = json.loads(Path(__file__).with_name("commands.json").read_text(encoding="utf-8"))
COMMANDS = {command["name"]: command for command in DESCRIBED["commands"]}
GROUPS = DESCRIBED["groups"]
OPTIONS = {name: dict(option, of=group["of"]) for group in GROUPS for name, option in group["options"].items()}
HELP = ("-h", "--help", "help")


def options_of(command):
    return [name for name, option in OPTIONS.items() if option["of"] == command]


def shown(option):
    """An option, with what follows it."""
    value = OPTIONS[option].get("value")
    return "%s <%s>" % (option, value) if value else option


def usage():
    lines = ["Usage: ./nol [command] [options]", "", DESCRIBED["about"], "", "Commands:"]
    for name, command in COMMANDS.items():
        for number, text in enumerate(command["help"]):
            lines.append("  %-11s %s" % ("" if number else name, text))
    for command in COMMANDS:
        groups = [group for group in GROUPS if group["of"] == command]
        if groups:
            lines += ["", "Options for %s:" % command]
        for group in groups:
            if "title" in group:
                lines += ["", "  " + group["title"]]
            lines += ["  %-25s %s" % (shown(name), option["help"]) for name, option in group["options"].items()]
    return "\n".join(lines + ["", "Documentation: docs/workflow.md"])


def refuse(why):
    print("nol: %s\nSee ./nol --help." % why, file=sys.stderr)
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
        if option not in options_of(name):
            refuse("%s has no option '%s'" % (name, option))
        if "value" not in OPTIONS[option]:
            given[option] = "1"
            continue
        value = rest.pop(0) if rest else ""
        if not re.fullmatch(OPTIONS[option]["pattern"], value):
            refuse("%s needs %s" % (option, OPTIONS[option]["needs"]))
        given[option] = value
    for group in GROUPS:
        chosen = [option for option in group["options"] if option in given]
        if group.get("one") and len(chosen) > 1:
            refuse("choose one of %s" % ", ".join(chosen))
    return name, given


def main():
    if sys.argv[1:] == ["help"]:
        print(usage())
    elif sys.argv[1:2] == ["parse"]:
        name, given = parse(sys.argv[2:])
        print("command=" + name)
        for option, value in given.items():
            print("%s=%s" % (OPTIONS[option].get("variable", option[2:].replace("-", "_")), value))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
