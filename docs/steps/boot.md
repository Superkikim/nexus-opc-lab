# Step 0: Boot the machine

**Result:** the machine runs a temporary system, reachable over SSH. Nothing is written to its disks.

## Before you start

- [ ] **A machine dedicated to the lab: the next steps erase all its disks**
- [ ] A USB key that can be erased
- [ ] An authenticator app on your phone
- [ ] A screen and a keyboard on the machine
- [ ] The machine and your computer on the same network, with a cable on the machine
- [ ] A fixed address for the machine: a free one of your network, that its DHCP server does not assign
- [ ] At least 8 addresses in a row for OpenStack, chosen the same way
- [ ] In the machine's firmware (BIOS/UEFI): UEFI boot on, Secure Boot off, virtualization on

## Run

1. On your computer:

   ```sh
   ./deploy --ip 192.168.1.50 --openstack-ips 192.168.1.200-192.168.1.220
   ```

   Use the addresses you chose. Without `--ip`, the machine keeps the address it receives from DHCP: reserve it on your DHCP server.

   The machine is named `nexus-opc-lab`. To choose another name, add `--name my-lab`.

2. Follow the instructions to create the USB key and scan the QR code.
3. Boot the machine on the USB key.
4. Type the code from your app on the machine.

## Check

The machine's screen shows `APPROVED`. Your computer then shows the **machine report**: whether the machine meets the [requirements](../architecture.md#hardware), and the health of its disks. It is saved as `machine-report.md` in the [data directory](../workflow.md#where-your-data-goes).

The report only advises. This is a lab: old or worn disks are welcome.

Leave the USB key plugged in until Debian is installed.

To continue after an error, without booting the machine again, use `./deploy --skip-boot`.

## How it works

This step runs [nexus-seed](https://github.com/Superkikim/nexus-seed). Once the machine is approved, it saves the machine's description (address, disks, network cards) as `receiver/approved.json` in the [data directory](../workflow.md#where-your-data-goes), then stops. The next step reads that file.

---

Next: [Install Debian and Proxmox VE](debian-proxmox.md)
