# Step 1: Install Debian and Proxmox VE

**Result:** the lab host runs Proxmox VE, ready to host virtual machines.

## What it is

Debian is the Linux system of the lab host. Proxmox VE is installed on it: a *hypervisor*, software that divides a computer into virtual machines, and a web interface to manage them. The next steps put every part of the lab in a virtual machine, so the lab host itself runs almost nothing else.

You can find why these two in the [“Debian”](../../docs/decisions.md#debian) and [“Proxmox VE”](../../docs/decisions.md#proxmox-ve-and-the-virtual-machines) sections of Decisions.

## Before you start

- [ ] [Step 0](../0-boot/README.md) is done
- [ ] The lab host has Internet access
- [ ] **Nothing to keep on the disks the lab uses: they are erased**

## Run

This step runs automatically, after step 0 succeeds. The system goes on two SSDs. What happens to additional SSDs depends on your answer at step 0:

| Your answer | In this step |
|---|---|
| `y` | They are erased. [Step 2](../2-virtual-machines/README.md) gives each one whole to Ceph |
| Enter | They are not touched |

## Check

Open `https://<lab host address>:8006` in a browser, and accept its certificate: the Proxmox VE login page appears.

The user is `opc`. For the realm, which says where the account is kept, choose **Linux PAM**: the accounts of Debian itself. The password is the entry **Proxmox VE** of [the vault](../../docs/workflow.md#passwords-and-keys). After step 3, you can use [single sign-on](../3-single-sign-on/README.md) instead.

## How it works

Ansible does this step. It is a tool that connects to a computer over SSH, and brings it to the state described in a file, a *playbook*.

1. Ansible reads the lab host's description, saved in step 0, and your answers.
2. It takes two SSDs of 500 GB or more for the system: NVMe first, then the smallest.
3. It partitions them, mirrors the system on both SSDs, and installs Debian. You can find the partitions in the [“Partitions” section of Architecture](../../docs/architecture.md#partitions).
4. The lab host restarts on Debian.
5. Ansible creates the account `opc` and the lab's internal network. Then it installs Proxmox VE, and the lab host restarts, so that Proxmox VE's services start as they will at every boot, among them the one that starts and stops the virtual machines in order.
6. Ansible secures the lab host.

Ansible also sets up *Wake-on-LAN* on the network card, so that [`./nol wake`](../../docs/power.md#turn-it-on) can turn the lab host on. And the lab host gives the time to the other servers: you can find why in the [“Why does the lab host give the time?” section of Decisions](../../docs/decisions.md#why-does-the-lab-host-give-the-time).

Proxmox VE is installed and upgraded only once. Later runs leave its updates to you. You can find how the lab host is protected in the [“Protection of the lab host” section of Security](../../docs/security.md#protection-of-the-lab-host).

The lab host keeps the gateway, DNS server and domain it received from DHCP when it booted on the USB key. If they change, it does not follow.

---

Next: [Create the virtual machines](../2-virtual-machines/README.md)
