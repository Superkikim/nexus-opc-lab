"""Judge the health of a disk from its SMART data: what the disk itself records
about its wear and its errors, as "smartctl --json=c -a" gives it.

The lab host report, before the installation, and the collector of the
monitoring, after it, use these same rules: what you are told on the first day is
what is watched on the next ones.

The age of a disk is not judged here. The report mentions it, the monitoring
shows it, and it is never a problem.
Python 3 standard library only.
"""

MANY_REPLACED = 50      # replaced sectors: more, and the disk is wearing out
NVME_WORN = 80          # percent of the life its maker expects

# The monitoring reports a problem from WEAK on.
GOOD, AGING, WEAK, FAILING = range(4)


def readable(smart):
    """Whether the disk says how it is."""
    return bool(smart.get("smart_status"))


def counts(smart):
    """What the disk counts, by name: only what its kind of disk has."""
    nvme = smart.get("nvme_smart_health_information_log", {})
    raw = {a["id"]: a["raw"]["value"] for a in smart.get("ata_smart_attributes", {}).get("table", [])}
    found = {
        "replaced_sectors": raw.get(5),
        # Those that wait for a new try, and those that a check of the disk found.
        "unreadable_sectors": max(raw.get(197, 0), raw.get(198, 0)) if raw else None,
        "data_errors": nvme.get("media_errors"),
        "life_used_percent": nvme.get("percentage_used"),
        "power_on_hours": smart.get("power_on_time", {}).get("hours"),
    }
    return {name: value for name, value in found.items() if value is not None}


def plural(count, word):
    return "%d %s%s" % (count, word, "" if count == 1 else "s")


def health(smart):
    """The state of a disk: level, and the reasons for it."""
    if not readable(smart):
        return AGING, ["its health cannot be read"]
    found, notes = counts(smart), []
    if not smart["smart_status"].get("passed", True):
        notes.append((FAILING, "the disk itself reports that it is failing"))
    if found.get("data_errors"):
        notes.append((WEAK, plural(found["data_errors"], "data error")))
    if found.get("life_used_percent", 0) >= NVME_WORN:
        notes.append((AGING, "%d%% of its expected life used" % found["life_used_percent"]))
    if found.get("unreadable_sectors"):
        notes.append((WEAK, plural(found["unreadable_sectors"], "unreadable sector")))
    replaced = found.get("replaced_sectors", 0)
    if replaced:
        notes.append((WEAK if replaced > MANY_REPLACED else AGING, plural(replaced, "replaced sector")))
    return max([level for level, _ in notes], default=GOOD), [reason for _, reason in notes]


def watched_level(smart):
    """The level for the monitoring. A worn NVMe drive is good enough to start a
    lab, so the report only mentions it. Once the lab writes on it every day, it
    is a problem: it has to be replaced before it stops accepting data."""
    level, _ = health(smart)
    worn = counts(smart).get("life_used_percent", 0) >= NVME_WORN
    return max(level, WEAK) if worn else level
