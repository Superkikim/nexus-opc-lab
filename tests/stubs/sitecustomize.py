"""Loaded by every Python of a simulated deploy: the lab host's SSH port always
answers, and nothing connects anywhere else than this computer."""

import socket


class _Open:
    def close(self):
        pass


_connect, _create = socket.socket.connect, socket.create_connection


def create_connection(address, *args, **kwargs):
    if address[1] == 22:
        return _Open()
    return _create(address, *args, **kwargs)


def connect(self, address):
    if isinstance(address, tuple) and not address[0].startswith("127.") and address[0] != "::1":
        raise OSError("simulate: no network: %s" % (address,))
    return _connect(self, address)


socket.create_connection = create_connection
socket.socket.connect = connect
