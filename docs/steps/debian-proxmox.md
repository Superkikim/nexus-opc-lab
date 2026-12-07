# Step 1: Install Debian and Proxmox VE

**Result:** the machine runs Proxmox VE, ready to host virtual machines.

> **Status:** planned.

## Before you start

- [ ] [Step 0](boot.md) is done
- [ ] The machine has Internet access
- [ ] **Nothing to keep on the machine: all its disks are erased**

## Run

Nothing to run: `./deploy` continues from step 0.

It asks for a confirmation only if the disks are not empty.

## Check

Open `https://<machine address>:8006` in a browser: the Proxmox VE login page appears.

## How it works

1. Ansible reads the machine's description, saved in step 0.
2. It selects the two system SSDs. If the choice is not obvious, it stops and says why.
3. It [partitions them](../architecture.md#storage), mirrors the system and installs Debian.
4. The machine restarts on Debian.
5. Ansible installs Proxmox VE and restarts the machine again.

---

Back to the [workflow](../workflow.md)
