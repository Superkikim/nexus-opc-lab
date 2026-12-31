"""One command at a time changes the lab: a file says which one, while it runs.

Usage: python3 lock.py take FILE PID COMMAND

take makes the file for the program PID. If another one holds it, it says which, and
fails. A program that died without a word holds nothing.

Python 3 standard library only.
"""

import json
import os
import subprocess
import sys
import time


def holder(path):
    """What holds the lock: its pid, its command, and since when. None if nothing."""
    try:
        with open(path) as file:
            found = json.load(file)
        os.kill(found["pid"], 0)
    except (OSError, ValueError, KeyError):
        return None
    # The number of a dead program can be given to another one.
    running = subprocess.run(["ps", "-p", str(found["pid"]), "-o", "command="], stdout=subprocess.PIPE, universal_newlines=True).stdout
    return found if "nol" in running else None


def described(found):
    return "./nol %s, since %s" % (found["command"], time.strftime("%H:%M", time.localtime(found["started"])))


def take(path, pid, command):
    """Make the file at once, with its content. Returns what holds the lock instead, or
    None."""
    new = "%s.%d" % (path, pid)
    with open(new, "w") as file:
        json.dump({"pid": pid, "command": command, "started": time.time()}, file)
    try:
        for _ in range(2):
            try:
                os.link(new, path)
                return None
            except FileExistsError:
                found = holder(path)
                if found:
                    return found
                os.unlink(path)
        return holder(path)
    finally:
        os.unlink(new)


def main():
    if len(sys.argv) != 5 or sys.argv[1] != "take":
        sys.exit(__doc__)
    found = take(sys.argv[2], int(sys.argv[3]), sys.argv[4])
    if found:
        print(described(found))
        sys.exit(1)


if __name__ == "__main__":
    main()
