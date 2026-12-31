"""Find, in what a failed command says, the services of the Internet that did not
answer as they should: their name, and how.

Usage, from the scripts of nol:
    python3 outage.py <TEXT

During a run, each service found is added to its events, for the report and the
page: see lablog.py. Before it, what to do is shown.

Only what blames the service, or the way to it, counts: an HTTP error 5xx or 429,
no answer, an unknown name. A file that is not there (404), or not the expected
one, does not: checking the service would not help. The servers of the lab, known
by their address, do not count either. Python 3 standard library only.
"""

import os
import re
import signal
import sys
from http.client import responses

from lablog import outage_lines, record

# The most services named: beyond, the Internet connection is to blame.
MOST = 3
# How far from the error the address may be, in lines, when a tool does not give
# both together.
NEAR = 3

HOST = r"([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)"
# Where a line names the server, the surest first.
NAMED = [re.compile(pattern) for pattern in (
    r"lookup " + HOST,
    r"[Rr]esolv(?:e host:|e|ing) '?" + HOST,
    r"\bhost='" + HOST,
    r"\b[Cc]onnect(?:ion)? to " + HOST,
    r"\bfromImage=" + HOST,
    r"\b(?:https?|docker)://" + HOST,
    r"\bimage \"" + HOST + "/",
)]
# Names that only exist on a local network, or in Kubernetes.
LOCAL = ("lan", "local", "internal", "home", "arpa", "localdomain", "svc")

# What says that nothing came, and how to say it.
SILENT = [(re.compile(pattern, re.I), reason) for pattern, reason in (
    (r"could not resolve|temporary failure (?:in name resolution|resolving)|name or service not known|"
     r"nodename nor servname|no such host|\blookup \S+(?: on \S+)?: ", "its name was not found"),
    (r"timed out|timeout\b", "no answer in time"),
    (r"connection refused", "connection refused"),
    (r"network is unreachable|no route to host|can't connect to", "it cannot be reached"),
    (r"connection reset|remote end closed|unexpected eof", "the connection was cut"),
    (r"failed getting release file", "the download failed"),
)]
TOO_MANY = re.compile(r"toomanyrequests|\brate limit", re.I)
CODE = r"(429|5\d\d)\b"
CODES = re.compile(
    r"(?:HTTP(?: error| code| status(?: code)?)?:?|returned error:|unexpected status(?: code)?:?|too many) " + CODE +
    r"|\b" + CODE + r"\s+(?:Too Many Requests|Internal Server Error|Bad Gateway|Service Unavailable|Gateway Time-?out)", re.I)
# The tools that do not give the address on the line of the error.
ELSEWHERE = re.compile(r"^\s*curl: \(|urlopen error|HTTP Error \d", re.I)


def reason_of(line):
    """What a line says went wrong with a service, or nothing."""
    for pattern, reason in SILENT:
        if pattern.search(line):
            return reason
    codes = [first or second for first, second in CODES.findall(line)]
    if codes:
        # Docker passes on the answer of a registry after its own.
        code = int(codes[-1])
        return "HTTP %d, %s" % (code, responses[code]) if code in responses else "HTTP %d" % code
    return "too many requests" if TOO_MANY.search(line) else None


def names(line):
    return [name for pattern in NAMED for name in pattern.findall(line)]


def public(line):
    """The server of the Internet a line names, or nothing."""
    for name in names(line):
        last = name.rsplit(".", 1)[-1].lower()
        if last.isalpha() and last not in LOCAL:
            # Docker Hub answers under several names.
            return "docker.io" if name.endswith(".docker.io") or name == "www.docker.com" else name.lower()
    # pip names the package, not its index.
    if re.search(r"\bRetrying \(", line) and "/simple/" in line:
        return "pypi.org"
    return None


def find(text):
    """The services that did not answer: {name: reason}, the last reason of each."""
    lines, found = text.splitlines(), {}
    for number, line in enumerate(lines):
        reason = reason_of(line)
        if not reason:
            continue
        name = public(line)
        if not name and ELSEWHERE.search(line) and not names(line):
            near = lines[number + 1:number + 1 + NEAR] + lines[max(0, number - NEAR):number][::-1]
            name = next(filter(None, map(public, near)), None)
        if name:
            found[name] = reason
    return dict(list(found.items())[:MOST])


def said_by(result):
    """What the failed result of a task of Ansible says, as text."""
    said = []
    for one in [result] + [item for item in result.get("results") or [] if isinstance(item, dict) and item.get("failed")]:
        if one.get("url"):
            said.append(" ".join(str(one.get(key) or "") for key in ("url", "msg", "response")))
        said += [str(one.get(key) or "") for key in ("msg", "stderr", "stdout")]
    return "\n".join(said)


if __name__ == "__main__":
    # Ctrl-C stops it without a word.
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    if len(sys.argv) > 1:
        sys.exit(__doc__)
    services = find(sys.stdin.read())
    if os.environ.get("LAB_EVENTS"):
        for service, why in services.items():
            record("outage", service=service, reason=why)
    else:
        for line in outage_lines(services):
            print(line, file=sys.stderr)
