# Step 1: Install Debian and Proxmox VE

**Result:** the lab host runs Proxmox VE, ready to host virtual machines.

## Before you start

- [ ] [Step 0](boot.md) is done
- [ ] The lab host has Internet access
- [ ] **Nothing to keep on the disks the lab uses: they are erased**

## Run

Nothing to run: `./deploy` continues from step 0.

It asks you to confirm, twice:

1. After the lab host report: press Enter to install Debian, or Ctrl-C to stop.
2. Only if the disks hold data: it lists them, then you type `ERASE`. The questions are asked by `scripts/ask`, once `confirm.yml` has looked at the disks. They are not recorded: deploy writes your answers in the log instead.

The first question:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ❓ THE MACHINE IS READY. INSTALL DEBIAN?

 Read the report above first.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Enter to continue, Ctrl-C to stop >
```

The second one, here for an example machine:

![The question before the disks are erased: a red frame lists each disk with its size, model and serial number, and waits for ERASE](../images/erase-question.svg)

## Check

Open `https://<lab host address>:8006` in a browser, and accept its certificate: the Proxmox VE login page appears.

The user is `opc`, in the realm **Linux PAM**. Its password is the entry **Proxmox VE** of [the vault](../workflow.md#passwords-and-keys).

## How it works

1. Ansible reads the lab host's description, saved in step 0.
2. It selects two SSDs of 500 GB or more, NVMe first, then the smallest. With fewer than two, it stops and says why. If there are other SSDs of that size, it asks whether Ceph should use them too.
3. It [partitions them](../architecture.md#storage), mirrors the system and installs Debian.
4. The lab host restarts on Debian.
5. Ansible installs Proxmox VE, and the lab host restarts, so that Proxmox VE's services start as they will at every boot, among them the one that starts and stops the virtual machines in order.
6. Ansible [secures the lab host](../security.md).

Proxmox VE is installed and upgraded only once. Later runs leave its updates to you: see [Security](../security.md#protection).

The lab host keeps the gateway, DNS server and domain it received from DHCP when it booted on the USB key. If they change, it does not follow.

---

Next: [Create the virtual machines](virtual-machines.md)
