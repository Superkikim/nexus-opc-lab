#!/usr/bin/env python3
"""Choose the HDDs the lab uses, and size the mirrored partition for them.

The mirror holds Debian, then the virtual machines' system disks and one journal
per HDD: the system SSDs can only take so many HDDs. The sizes are in
common/sizing.json. The lab host report and the installation use this same
choice, so that what you are told is what is done.

Usage: disk_room.py, with a JSON object on its standard input: sizing (the path
of sizing.json), ssd_bytes (the smallest system SSD), hdds (name, size in bytes,
serial) and health (serial to level, 0 is good: may be empty). Prints hdds (the
names to use), left (the names not used) and system_gib.
Python 3 standard library only.
"""

import json
import math
import sys

GIB = 1024 ** 3
BOOT_GIB = 1            # the partition the lab host starts from
# Proxmox VE gives the virtual machines 95 % of what Debian leaves of the mirror.
# The GiB added to the partition is for what the mirror keeps for itself.
SHARE = 0.95
MARGIN_GIB = 1


def system_gib(disk, hdds):
    """The size of the mirrored partition for this number of HDDs."""
    fixed = sum(disk[name] for name in ("identity", "compute", "controller", "monitoring"))
    return disk["root"] + MARGIN_GIB + math.ceil((fixed + hdds * (disk["ceph"] + disk["journal"])) / SHARE)


def room(disk, ssd_bytes):
    """How many HDDs the system SSDs can take, with room left for fast storage."""
    most = ssd_bytes / GIB - BOOT_GIB - disk["ssd_minimum"]
    hdds = 0
    while system_gib(disk, hdds + 1) <= most:
        hdds += 1
    return hdds


def choose(disk, ssd_bytes, hdds, health):
    """The biggest first, then the least worn. A disk without a serial number
    cannot be told to be left alone: it goes before the others."""
    def rank(hdd):
        serial = (hdd.get("serial") or "").strip()
        return (bool(serial), -hdd["size"], health.get(serial, 0), hdd["name"])

    ranked = [hdd["name"] for hdd in sorted(hdds, key=rank)]
    kept = ranked[:room(disk, ssd_bytes)]
    return {"hdds": sorted(kept), "left": sorted(ranked[len(kept):]), "system_gib": system_gib(disk, len(kept))}


def main():
    given = json.load(sys.stdin)
    with open(given["sizing"]) as file:
        disk = json.load(file)["disk_gib"]
    json.dump(choose(disk, given["ssd_bytes"], given["hdds"], given.get("health") or {}), sys.stdout)


if __name__ == "__main__":
    main()
