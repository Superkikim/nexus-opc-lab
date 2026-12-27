"""The vault of a simulated lab: what is in it, and what its owner does with it
in KeePassXC while deploy runs."""

import json
import os
from pathlib import Path

from pykeepass import PyKeePass

# The property of the entries of deploy: see scripts/vault.
MARK = "lab"
CHOSEN = "the password its owner chose"
OWN = "An entry of its owner"


def is_changed(sim):
    """Whether the owner changed the password of the vault."""
    return (Path(sim) / "password-changed").exists()


def open_vault(lab, sim):
    lab = Path(lab)
    password = CHOSEN if is_changed(sim) else json.loads((lab / "secrets.json").read_text())["vault_password"]
    return PyKeePass(str(lab / "vault.kdbx"), password=password), password


def entries(vault):
    """The entries of deploy, by their mark."""
    return {entry.get_custom_property(MARK): entry for entry in vault.entries if entry.get_custom_property(MARK)}


def own(vault):
    """The entry of the owner, as what must never change; None if there is none."""
    entry = vault.find_entries(title=OWN, first=True)
    return entry and [entry.username, entry.password, sorted((file.filename, file.data.decode()) for file in entry.attachments)]


def use(lab, sim, actions):
    """What the owner does: "entry" adds one, "password" changes the vault's."""
    vault, _ = open_vault(lab, sim)
    if "entry" in actions:
        entry = vault.add_entry(vault.root_group, OWN, "owner", "a password of its owner")
        # One is the same file as deploy's, which the next run replaces: KeePass
        # keeps it once for both.
        shared = entries(vault)["files: OpenTofu's access to Proxmox VE"].attachments[0]
        entry.add_attachment(shared.id, "copy")
        entry.add_attachment(vault.add_binary(b"notes"), "notes.txt")
    if "password" in actions:
        vault.password = CHOSEN
        (Path(sim) / "password-changed").write_text("")
    # As KeePassXC does: a new file takes the place of the vault.
    vault.save(filename=str(lab / "saved-by-its-owner"))
    os.replace(lab / "saved-by-its-owner", lab / "vault.kdbx")
