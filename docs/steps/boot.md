# Step 0: Boot the lab host

**Result:** the lab host runs a temporary system, reachable over SSH. Nothing is written to its disks.

## What it is

A new computer has no system, so your computer has nothing to connect to. [nexus-seed](https://github.com/Superkikim/nexus-seed) solves this: it makes a USB key that starts a small Linux system in the lab host's memory.

This system accepts orders only once you approve the lab host, on its own keyboard, with a code from your phone. That proves that you are in front of the right computer: the next step erases its disks. The key itself holds no secret.

## Before you start

- [ ] Your computer is ready, with the lab's code. You can find how in the [“Your computer” section of Getting started](../getting-started.md#your-computer)
- [ ] **A lab host dedicated to the lab: the next steps erase the disks it uses**
- [ ] A USB key that can be erased
- [ ] An authenticator app on your phone. You can find suggestions in the [“A USB key and an authenticator app” section of Getting started](../getting-started.md#a-usb-key-and-an-authenticator-app)
- [ ] A screen and a keyboard on the lab host
- [ ] The lab host and your computer on the same network, with a cable on the lab host
- [ ] In the lab host's firmware (BIOS/UEFI): UEFI boot on, Secure Boot off, virtualization on

## Run

1. On your computer, in the `nexus-opc-lab` folder:

   ```sh
   ./deploy
   ```

2. Follow the instructions to create the USB key and scan the QR code.
3. Boot the lab host on the USB key.
4. Type the code from your app on the lab host.

## Check

The lab host's screen shows `APPROVED`. Your computer then shows the **lab host report**. Here, for an example machine:

![The lab host report: a verdict, the requirements with what was found on a colored background, the memory, the disks and their health, then recommendations](../images/lab-host-report.svg)

It says:

- Whether the lab host meets the requirements: CPU cores and level, memory, SSDs, HDDs, virtualization, UEFI and Internet access. You can find them in the [“The lab host” section of Getting started](../getting-started.md#the-lab-host).
- The health of its disks, from SMART, what each disk records about its own wear and errors. A disk with many replaced or any unreadable sectors is to be watched. One that reports itself as failing is shown in red: replace it.

It is saved as `lab-host-report.md` in the [data directory](../workflow.md#where-your-data-goes).

The report only advises: you decide whether to continue. This is a lab: old or worn disks are welcome.

Leave the USB key plugged in until Debian is installed.

The lab host keeps the address it receives from DHCP: reserve it on your DHCP server.

If `./deploy` stops, run it again. You can find more in the [“If it stops” section of Workflow](../workflow.md#if-it-stops).

## Options

| To choose | Add | Default |
|---|---|---|
| The lab host's address: a free one that your DHCP server does not assign | `--ip 192.168.1.50` | The one received from DHCP |
| Its name | `--name my-lab` | `nexus-opc-lab` |

`./deploy` remembers them: give them only once.

`--name` only works before Debian is installed, or when you choose to [redeploy from scratch](../workflow.md#run-it-again).

## How it works

Once the lab host is approved, nexus-seed saves the lab host's description (address, disks, network cards) as `receiver/approved.json` in the [data directory](../workflow.md#where-your-data-goes), then stops. The next step reads that file.

---

Next: [Install Debian and Proxmox VE](debian-proxmox.md)
