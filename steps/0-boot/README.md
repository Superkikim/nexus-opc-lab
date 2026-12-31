# Step 0: Boot the lab host

**Result:** the lab host runs a temporary system, reachable over SSH. Nothing is written to its disks.

## What it is

A new computer has no system, so your computer has nothing to connect to. A separate project, [nexus-seed](https://github.com/Superkikim/nexus-seed), solves this: it makes a USB key that starts a small Linux system in the lab host's memory.

This system accepts orders only once you approve the lab host, on its own keyboard, with a code from your phone. That proves that you are in front of the right computer: the next step erases its disks. The key itself holds no secret.

## Before you start

- [ ] Your computer is ready, with the lab's code. You can find how in the [“Your computer” section of Getting started](../../docs/getting-started.md#your-computer)
- [ ] **A lab host dedicated to the lab: the next steps erase the disks it uses**
- [ ] A USB key that can be erased
- [ ] An authenticator app on your phone. You can find suggestions in the [“A USB key and an authenticator app” section of Getting started](../../docs/getting-started.md#a-usb-key-and-an-authenticator-app)
- [ ] A screen and a keyboard on the lab host
- [ ] The lab host and your computer on the same network, with a cable on the lab host
- [ ] In the lab host's firmware (BIOS/UEFI): UEFI boot on, Secure Boot off, virtualization on

## Run

1. On your computer, in the `nexus-opc-lab` folder:

   ```sh
   ./nol deploy
   ```

2. Follow the instructions to create the USB key and scan the QR code.
3. Boot the lab host on the USB key. `./nol` waits for it: `WAITING for a machine to boot on the USB key...`
4. When it says `BOOTED`, type the code from your app on the lab host. The page in your browser follows this too.
5. Read the lab host report, then answer the questions. You can find them in the [“Confirm the installation” section](#confirm-the-installation) below.

## Check

The lab host's screen shows `APPROVED`. Your computer then shows the **lab host report**. Here, for an example machine:

![The lab host report: a verdict, the requirements with what was found on a colored background, the memory, the disks and their health, then recommendations](../../docs/images/lab-host-report.svg)

It says:

- Whether the lab host meets the requirements: CPU cores and level, memory, SSDs, HDDs, virtualization, UEFI and Internet access. You can find them in the [“The lab host” section of Getting started](../../docs/getting-started.md#the-lab-host).
- The health of its disks, from SMART, what each disk records about its own wear and errors. A disk with many replaced or any unreadable sectors is to be watched. One that reports itself as failing is shown in red: replace it. Once the lab is installed, monitoring watches them. You can find how in the [“The health of the disks” section of Monitoring](../4-monitoring/README.md#the-health-of-the-disks).

It is saved as `lab-host-report.md` in the [data directory](../../docs/workflow.md#where-your-data-goes).

The report only advises: you decide whether to continue. This is a lab: old or worn disks are welcome.

Leave the USB key plugged in until Debian is installed.

The lab host keeps the address it receives from DHCP: reserve it on your DHCP server. To choose another one, you can find `--ip` in the [“Options” section](#options) below.

### If it does not start on the USB key

To [reinstall the lab](../../docs/workflow.md#reinstall-the-lab), `./nol` restarts the lab host on the key. The lab host first stops its virtual machines, which takes a few minutes. Leave the key in it.

If it starts on its installed system instead, `./nol` says so, and why:

| What `./nol` says | What to do |
|---|---|
| The lab host does not see the key | Unplug the key and plug it in again, in another port if you can. The lab host then restarts on it by itself |
| The key is in the lab host, but its firmware did not start on it | Restart the lab host, and choose the key in the firmware's boot menu |

Nothing is erased meanwhile.

## Confirm the installation

After the report, `./nol` asks one or two questions:

1. Only if the lab host has additional SSDs: whether Ceph should use them.
2. It lists the disks to use. If they hold data, you type `ERASE`. If they hold none, you press Enter.

The options `--extra-ssds` and `--erase` answer them in advance: you can find how in the [“Answer in advance” section of Workflow](../../docs/workflow.md#answer-in-advance).

Read the report before you answer: the installation erases the disks. Ctrl-C stops. After that, nothing is asked until the end.

### Additional SSDs

The system takes two SSDs. Any other SSD of 500 GB or more is an *additional* one: Ceph can use it for its `fast` storage. `./nol` then asks, here for an example machine:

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
- `./nol` only asks while it installs the lab. To change your answer later, [reinstall the lab](../../docs/workflow.md#reinstall-the-lab).

A third SSD for `fast` lets Ceph repair that storage by itself. You can find why in the [“When does Ceph repair itself?” section of Decisions](../../docs/decisions.md#when-does-ceph-repair-itself).

### More hard disks than the lab can take

The system SSDs limit the number of HDDs: you can find why in the [“How many HDDs” section of Architecture](../../docs/architecture.md#how-many-hdds). With more, the lab host report shows how many are used, and `./nol` names the others before it erases anything. They are not erased.

### The disks to use

If they hold data, here for an example machine:

![The question before the disks are erased: a red frame lists each disk with its size, model and serial number, and waits for ERASE](../../docs/images/erase-question.svg)

When you reinstall a lab, the frame also says that the passwords and keys of the previous lab are erased.

If they hold no data:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ❓ INSTALL DEBIAN ON THESE DISKS?

   nvme0n1   1000 GB  Example NVMe 1TB                 EXAMPLE0001
   nvme1n1   1000 GB  Example NVMe 1TB                 EXAMPLE0002
   sda       4000 GB  Example HDD 4TB                  EXAMPLE0004
   sdb       4000 GB  Example HDD 4TB                  EXAMPLE0005
   sdc       4000 GB  Example HDD 4TB                  EXAMPLE0006

 They hold no data. Read the report of the lab host above first.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Enter to install, Ctrl-C to stop >
```

## Options

| To choose | Add | Default |
|---|---|---|
| The lab host's address: a free one that your DHCP server does not assign | `--ip 192.168.1.50` | The one received from DHCP |
| Its name | `--name my-lab` | `nexus-opc-lab` |

Add them to `./nol deploy` or `./nol reinstall`. `./nol` remembers them: give them only once.

`--name` only works when the lab host is installed: the first time, or when you [reinstall the lab](../../docs/workflow.md#reinstall-the-lab).

## How it works

When the lab host starts on the key, it says so to nexus-seed, which waits on your computer and writes `receiver/booted.json`: `./nol` then knows that only your code is missing. Meanwhile, it asks the installed system, if there is one, for the identifier Linux gives to each start: a new one means that the lab host did not start on the key.

Once the lab host is approved, nexus-seed saves the lab host's description (address, disks, network cards) as `receiver/approved.json` in the [data directory](../../docs/workflow.md#where-your-data-goes), then stops. The rest of the installation reads that file.

Ansible then looks at the disks, and `scripts/ask` asks you the questions: your answers are written in the log. With fewer than two SSDs of 500 GB or more, it stops and says why.

Once the disks are confirmed, `./nol` makes the lab's vault, which will hold its passwords, and puts the files of the USB key in it. You can find how it fills in the [“Passwords and keys” section of Workflow](../../docs/workflow.md#passwords-and-keys).

---

Next: [Install Debian and Proxmox VE](../1-debian-proxmox/README.md)
