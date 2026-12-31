"""What the scripts of the lab share about a run of nol: its events.

Usage, to add an event to the file named by LAB_EVENTS:
    python3 lablog.py KIND [FIELD VALUE]...

An events file has one event per line, as JSON, each with its "time" (seconds
since 1970) and its "kind":

    step     number, name       a step of the installation starts
    play     name               a play starts
    task     name               a task starts
    result   status, host, task, message
                                the result of a task on a host: ok, changed,
                                skipped, ignored, failed or unreachable. With tool
                                "OpenTofu": a resource it changed, as task
    done     number             a step is finished, and checked
    choice   message            the command that was typed, then what was chosen in the menu
    ask      message            nol waits for an answer on the terminal: which one
    wait     you, title, message
                                where the wait of the last "ask" stands, and what
                                to do. you is empty if it is not your turn
    answer   message            what was answered, in words: never a code nor a password
    note     message            something worth reading, such as how long a wait took
    warning  message            a warning of Ansible
    error    message            what stopped nol itself
    again    command            the command that goes on with this run, if it stops
    outage   service, reason    a service of the Internet that did not answer as it
                                should, when something failed: see outage.py
    lab_host verdict, requirements
                                what the report of the lab host says: see
                                steps/0-boot/files/lab-host-report

Python 3 standard library only.
"""

import json
import os
import re
import signal
import sys
import time

# Who does the work of a step: Ansible, unless a result says otherwise.
ANSIBLE = "Ansible"

# How a duration is shown, and a message of a warning.
SHORT = 100


def record(kind, **fields):
    """Add an event to the file of the run, if nol gave one."""
    path = os.environ.get("LAB_EVENTS")
    if path:
        with open(path, "a") as file:
            file.write(json.dumps({"time": time.time(), "kind": kind, **fields}) + "\n")


def events(path):
    """The events of a file, in order. A line cut off by a crash is ignored."""
    found = []
    with open(path) as file:
        for line in file:
            try:
                found.append(json.loads(line))
            except ValueError:
                pass
    return found


def steps(found):
    """The steps, in order, with what happened in each.

    A step that starts again, after nol ran again, goes on with the same one."""
    steps = []
    for event in found:
        if event["kind"] == "step":
            if not steps or steps[-1]["name"] != event["name"]:
                steps.append({"name": event["name"], "number": event["number"], "start": event["time"],
                              "changes": 0, "tools": {}, "tasks": 0, "failures": [], "warnings": [], "outages": {}})
        elif not steps:
            continue
        elif event["kind"] == "task":
            steps[-1]["tasks"] += 1
        elif event["kind"] == "result":
            tools, tool = steps[-1]["tools"], event.get("tool", ANSIBLE)
            tools.setdefault(tool, 0)
            if event["status"] == "changed":
                steps[-1]["changes"] += 1
                tools[tool] += 1
            elif event["status"] in ("failed", "unreachable"):
                steps[-1]["failures"].append(failure(event))
        elif event["kind"] == "error":
            steps[-1]["failures"].append(event["message"])
        elif event["kind"] == "outage":
            steps[-1]["outages"][event["service"]] = event["reason"]
        elif event["kind"] == "warning":
            steps[-1]["warnings"].append(event["message"])
    return steps


def how_to_go_on(found):
    """What to do when a run stopped."""
    command = next((event["command"] for event in reversed(found) if event["kind"] == "again"), "./nol deploy --rerun")
    return "Run %s: it continues where it stopped." % command


def annotated(found):
    """The events, each with the name of the step it happened in."""
    step = ""
    for event in found:
        if event["kind"] == "step":
            step = event["name"]
        if event["kind"] == "result":
            event = {"tool": ANSIBLE, **event}
        yield {**event, "step": step}


def by_tool(step):
    """The changes of a step, by the tool that made them."""
    return ", ".join("%s %d" % item for item in step["tools"].items()) or "-"


def failure(event):
    """What a failed result says, on one line."""
    text = "%s, on %s" % (event["task"], event["host"])
    if event["message"]:
        text += ": " + " ".join(event["message"].split())
    return text


def outage_lines(services):
    """What to do when services of the Internet did not answer: {name: reason}."""
    if not services:
        return []
    one = len(services) == 1
    return ["%s, on the Internet, did not answer as it should: %s." % item for item in services.items()] + [
        "Before you try again, check on the Internet that %s available. If %s, check your Internet connection."
        % (("this service is", "it is") if one else ("these services are", "they are"))]


def ongoing(name):
    """The name of a task, as what goes on by itself: "Give each disk its place"
    becomes "Giving each disk its place". As it is, it reads as an order to you.
    Only the first word changes: a name has one verb, see tests/run."""
    verb, space, rest = name.partition(" ")
    if re.fullmatch(r"[^aeiou]*[aeiou][^aeiouwxy]|format", verb.lower()):    # Set, Stop
        verb += verb[-1]
    elif verb.endswith("e") and not verb.endswith("ee"):
        verb = verb[:-1]
    return verb + "ing" + space + rest


def first_line(message):
    """A warning, without its details, and not too long."""
    line = message.split("\n")[0]
    return line if len(line) <= SHORT else line[:SHORT - 1] + "…"


def duration(seconds):
    if seconds < 60:
        return "%d s" % seconds
    minutes = round(seconds / 60)
    if minutes < 60:
        return "%d min" % minutes
    return "%d h %02d min" % divmod(minutes, 60)


def date(seconds):
    return time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(seconds))


if __name__ == "__main__":
    # Ctrl-C stops it without a word.
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    if len(sys.argv) < 2 or len(sys.argv) % 2:
        sys.exit(__doc__)
    given = dict(zip(sys.argv[2::2], sys.argv[3::2]))
    if "number" in given:
        given["number"] = int(given["number"])
    record(sys.argv[1], **given)
