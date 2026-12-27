# Step 1: Install Debian and Proxmox VE

**Result:** the lab host runs Proxmox VE, ready to host virtual machines.

## What it is

Debian is the Linux system of the lab host. Proxmox VE is installed on it: a *hypervisor*, software that divides a computer into virtual machines, and a web interface to manage them. The next steps put every part of the lab in a virtual machine, so the lab host itself runs almost nothing else.

You can find why these two in the [“Debian”](../decisions.md#debian) and [“Proxmox VE”](../decisions.md#proxmox-ve-and-the-virtual-machines) sections of Decisions.

## Before you start

- [ ] [Step 0](boot.md) is done
- [ ] The lab host has Internet access
- [ ] **Nothing to keep on the disks the lab uses: they are erased**

## Run

Nothing to run: `./deploy` continues from step 0, and this step asks nothing. What it needs to know, `./deploy` asks just before, at the end of step 0:

1. After the lab host report: press Enter to install Debian, or Ctrl-C to stop.
2. Only if the lab host has additional SSDs: whether Ceph should use them.
3. Only if the disks to use hold data: it lists them, then you type `ERASE`.

The first question:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ❓ THE MACHINE IS READY. INSTALL DEBIAN?

 Read the report above first.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Enter to continue, Ctrl-C to stop >
```

### Additional SSDs

The system takes two SSDs. Any other SSD of 500 GB or more is an *additional* one: Ceph can use it for its `fast` storage. `./deploy` then asks, here for an example machine:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ❓ ADD THE ADDITIONAL SSDs TO CEPH'S FAST STORAGE?

   sdf       1000 GB  Example SSD 1TB                  S0000000001

 Added, they are ERASED. Otherwise they are left untouched.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 y to add them, Enter to leave them >
```

| Your answer | What happens to the SSDs listed |
|---|---|
| `y` | They are erased, and given whole to Ceph. Each one needs about 2 GB more memory |
| Enter | They are not touched, and the lab ignores them |

- One answer is for all the SSDs listed.
- Each one goes to a Ceph virtual machine that has no SSD yet. So the list holds at most the number of hard disks minus two: one SSD with three hard disks.
- `./deploy` only asks while it installs the lab. To change your answer later, you redeploy from scratch.

A third SSD for `fast` lets Ceph repair that storage by itself. You can find why in the [“When does Ceph repair itself?” section of Decisions](../decisions.md#when-does-ceph-repair-itself).

### Disks that hold data

The last question, here for an example machine:

![The question before the disks are erased: a red frame lists each disk with its size, model and serial number, and waits for ERASE](../images/erase-question.svg)

## Check

Open `https://<lab host address>:8006` in a browser, and accept its certificate: the Proxmox VE login page appears.

The user is `opc`. For the realm, which says where the account is kept, choose **Linux PAM**: the accounts of Debian itself. The password is the entry **Proxmox VE** of [the vault](../workflow.md#passwords-and-keys). After step 3, you can use [single sign-on](identity.md) instead.

## How it works

Ansible does this step. It is a tool that connects to a computer over SSH, and brings it to the state described in a file, a *playbook*.

1. At the end of step 0, Ansible reads the lab host's description and looks at the disks. `scripts/ask` asks you the questions above: your answers are written in the log.
2. It selects two SSDs of 500 GB or more, NVMe first, then the smallest. With fewer than two, it stops and says why.
3. It partitions them, mirrors the system on both SSDs, and installs Debian. You can find the partitions in the [“Partitions” section of Architecture](../architecture.md#partitions).
4. The lab host restarts on Debian.
5. Ansible installs Proxmox VE, and the lab host restarts, so that Proxmox VE's services start as they will at every boot, among them the one that starts and stops the virtual machines in order.
6. Ansible secures the lab host.

Proxmox VE is installed and upgraded only once. Later runs leave its updates to you. You can find how the lab host is protected in the [“Protection of the lab host” section of Security](../security.md#protection-of-the-lab-host).

The lab host keeps the gateway, DNS server and domain it received from DHCP when it booted on the USB key. If they change, it does not follow.

---

Next: [Create the virtual machines](virtual-machines.md)
