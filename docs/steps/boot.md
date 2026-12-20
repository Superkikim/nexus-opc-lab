# Step 0: Boot the machine

**Result:** the machine runs a temporary system, reachable over SSH. Nothing is written to its disks.

## Before you start

- [ ] Your computer is ready, with the lab's code: see [What you need](../../README.md#what-you-need)
- [ ] **A machine dedicated to the lab: the next steps erase the disks it uses**
- [ ] A USB key that can be erased
- [ ] An authenticator app on your phone
- [ ] A screen and a keyboard on the machine
- [ ] The machine and your computer on the same network, with a cable on the machine
- [ ] In the machine's firmware (BIOS/UEFI): UEFI boot on, Secure Boot off, virtualization on

## Run

1. On your computer, in the `nexus-opc-lab` folder:

   ```sh
   ./deploy
   ```

2. Follow the instructions to create the USB key and scan the QR code.
3. Boot the machine on the USB key.
4. Type the code from your app on the machine.

## Check

The machine's screen shows `APPROVED`. Your computer then shows the **host report**:

- Whether the machine meets the [requirements](../architecture.md#hardware): CPU cores and level, memory, SSDs, HDDs, virtualization, UEFI and Internet access.
- The health of its disks, from SMART. A disk with many replaced or any unreadable sectors is to be watched. One that reports itself as failing is shown in red: replace it.

It is saved as `machine-report.md` in the [data directory](../workflow.md#where-your-data-goes).

The report only advises. This is a lab: old or worn disks are welcome.

Leave the USB key plugged in until Debian is installed.

The machine keeps the address it receives from DHCP: reserve it on your DHCP server.

If `./deploy` stops, run it again: see [If it stops](../workflow.md#if-it-stops).

## Options

| To choose | Add | Default |
|---|---|---|
| The machine's address: a free one that your DHCP server does not assign | `--ip 192.168.1.50` | The one received from DHCP |
| Its name | `--name my-lab` | `nexus-opc-lab` |

`./deploy` remembers them: give them only once.

`--name` only works before Debian is installed, or with `--reinstall`.

## How it works

This step runs [nexus-seed](https://github.com/Superkikim/nexus-seed). Once the machine is approved, it saves the machine's description (address, disks, network cards) as `receiver/approved.json` in the [data directory](../workflow.md#where-your-data-goes), then stops. The next step reads that file.

---

Next: [Install Debian and Proxmox VE](debian-proxmox.md)
