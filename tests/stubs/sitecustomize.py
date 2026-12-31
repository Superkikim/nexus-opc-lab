"""Loaded by every Python of a simulated run: the ports of the lab host answer as long
as it is on, a magic packet turns it on, and nothing connects anywhere else than this
computer."""

import json
import os
import socket
import sys
from pathlib import Path

STATE = Path(os.environ.get("SIM", "/nonexistent")) / "state.json"
LAB_HOST = "192.0.2.10"


class _Open:
    def close(self):
        pass


_connect, _create = socket.socket.connect, socket.create_connection


def state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def create_connection(address, *args, **kwargs):
    if address[0] == LAB_HOST:
        if state().get("off"):
            raise OSError("simulate: the lab host is off")
        return _Open()
    return _create(address, *args, **kwargs)


def connect(self, address):
    if self.type == socket.SOCK_DGRAM and address[0] == LAB_HOST:
        return None
    if isinstance(address, tuple) and not address[0].startswith("127.") and address[0] != "::1":
        raise OSError("simulate: no network: %s" % (address,))
    return _connect(self, address)


def sendto(self, content, *where):
    """The magic packet: it holds sixteen times the address of the network card."""
    now = state()
    if content == b"\xff" * 6 + bytes.fromhex("020000000001") * 16 and now.get("off"):
        STATE.write_text(json.dumps(dict(now, off=False, starts=now.get("starts", 1) + 1)))
    return len(content)


socket.create_connection = create_connection
socket.socket.connect = connect
socket.socket.sendto = sendto

# The web pages, for the program that waits for them.
if any(argument.endswith("scripts/follow") for argument in getattr(sys, "orig_argv", [])):
    import urllib.request

    def urlopen(url, **_):
        return create_connection((url.split("/")[2].split(":")[0], 443))

    urllib.request.urlopen = urlopen
