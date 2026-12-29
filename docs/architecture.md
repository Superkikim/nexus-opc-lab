# Architecture

What the lab is made of, from the hardware up to the applications. You can find why it is built this way on the next page, [Decisions](decisions.md).

![The layers of the lab, with identity, automation and monitoring on the side](./architecture.svg)

Each layer uses the one below it, and hides its details from the one above. Applications run on top.

## The words of this documentation

A private cloud gives people computers, networks and disks on request, on hardware you own. This one runs on a single physical computer, so four kinds of computer appear in these pages:

| Word | What it is |
|---|---|
| **Your computer** | The one where you run `./deploy`, the command that installs the lab |
| **Lab host** | The physical computer that becomes the lab |
| **Virtual machine** | A computer made by software, inside the lab host. It has its own system, and a share of the processor, memory and disks |
| **Instance** | A virtual machine too, but one that the cloud makes on request |

Two more words come back often. A *cluster* is a group of computers that work as one, and each of them is a *node*.

## Layers

From the bottom up:

| Layer | What it is | In the lab |
|---|---|---|
| **Bare metal** | The hardware, before any software | The lab host |
| **Debian** | A Linux system | The system of the lab host |
| **Proxmox VE** | A *hypervisor*: software that runs virtual machines | Divides the lab host into virtual machines |
| **Virtual machines** | The servers of the lab | They play the part of the physical servers of a larger installation. Each has one role: you can find them in the [“What is created” section of Virtual machines](../steps/2-virtual-machines/README.md#what-is-created) |
| **Ceph** | Software that joins the disks of several servers into one storage, with the speed and redundancy required | Holds the disks and images of the cloud |
| **OpenStack** | Software that turns servers into a cloud | Makes instances, networks and disks on request. Each group of people works in its own project, isolated from the others |
| **Kubernetes** | Software that runs applications in *containers* (programs packed with everything they need) on several machines | Runs on instances of OpenStack |

Three sets of tools serve all the layers:

- **Identity:** Keycloak holds the accounts of people. One account opens every web page of the lab: this is [single sign-on](../steps/3-single-sign-on/README.md).
- **Automation:** OpenTofu creates the virtual machines and the instances. Ansible installs and configures what runs on them, and the lab host itself.
- **Monitoring:** Prometheus stores the metrics (numbers over time, such as the memory used), and Loki the logs (the messages of the programs). Grafana shows both, on one page for the whole lab, where what changes fast moves every second. Monitoring is installed before Ceph, OpenStack and Kubernetes, and each of them adds its own metrics when it is installed. You can find how to read it in the [“The plan” section of Monitoring](../steps/4-monitoring/README.md#the-plan).

### How the layers work together

An example: an application on Kubernetes needs a disk for its data.

1. The application asks Kubernetes for a disk.
2. Kubernetes asks OpenStack, as it would ask any cloud.
3. OpenStack creates a *volume*, a virtual disk, in Ceph, and attaches it to the instance where the application runs.
4. With the default kind of storage, Ceph writes each piece of data three times, on three virtual machines, each with its own hard disk.

The application only knows that it has a disk. If one of these hard disks fails, it does not notice.

## In a real cloud

Here, one computer plays a whole server room: Proxmox VE makes the machines that a real cloud would buy. This is what each part of the lab would be there:

| In the lab | In a real cloud |
|---|---|
| `ceph1` to `ceph5` | Physical servers, each with its disks |
| `compute` | Physical servers, often many |
| `controller` | Physical servers, usually three, so that one can fail |
| `monitoring` and `identity` | Often virtual machines, on a small platform of their own |
| Kubernetes' nodes | Instances of OpenStack, as here. Sometimes physical servers, for speed |

So Proxmox VE is not a layer of the cloud itself: it stands in for the hardware. The Lab dashboard groups the virtual machines that would be physical servers.

## Hardware

The lab host is dedicated to the lab. You can find its requirements in the [“The lab host” section of Getting started](getting-started.md#the-lab-host). This is what the lab does with it:

| Component | Use |
|---|---|
| Processor | The virtual machines share its cores |
| Memory | Each virtual machine has its own part. `compute`, which runs the instances, takes what is left |
| SSDs | Two of them hold the system and the fast parts of the storage. Ceph can use additional ones: `./deploy` asks you |
| Hard disks (HDDs) | They hold the data of Ceph. Each one makes a Ceph node, with 4 GB of memory, or 6 if it also has an SSD disk. You can find how many are used in the [“How many HDDs” section](#how-many-hdds) |
| Network card | One is used |

The virtual machines are sized for a lab with a few accounts, from what they use at rest. You can find the sizes in [`common/sizing.json`](../common/sizing.json). The minimum requirements have not been tested on a real lab host yet.

## Storage

### What Ceph offers

Whoever asks for a disk, a person or an application, chooses between two *storage classes*:

| Class | Disks | Copies | For |
|---|---|---|---|
| `standard` (default) | HDDs | 3 | Everything else |
| `fast` | SSDs | 2 | Databases |

Data does not move from one class to the other on its own.

### Partitions

The two system SSDs are divided the same way:

| Partition | Size | Mirrored | Content |
|---|---|---|---|
| 1 | 1 GiB | No, one copy on each SSD | What the lab host needs to start (UEFI boot) |
| 2 | 351 GiB with five HDDs | Yes | Debian, Proxmox VE, the virtual machines' system disks, and the journals of the HDDs (see below) |
| 3 | The rest | No, Ceph keeps its own copies | Ceph: the `fast` class |

*Mirrored* means that both SSDs hold the same data, so that one can fail.

Each HDD is given whole to its own virtual machine, a Ceph node. Its *journal*, on the mirrored SSDs, holds the index of its data and its latest writes, and makes it faster. In Ceph's documentation, these are the DB and the WAL of BlueStore.

The size of partition 2 follows the number of HDDs: each one adds its node's system disk and its journal. The sizes are in [`common/sizing.json`](../common/sizing.json).

### How many HDDs

Each HDD needs room on the mirrored SSDs, for the system disk of its Ceph node and for its journal. So the size of the system SSDs limits the number of HDDs: six with SSDs of 500 GB, more with larger ones.

With more HDDs than that, `./deploy` uses the biggest, then the least worn, and says which ones it leaves. It does not erase them, and the lab ignores them.

### Which SSDs

Only SSDs of 500 GB or more count. The lab takes two of them as system SSDs: NVMe first, then the smallest. A mirror is as large as its smaller disk, so the larger ones stay free for Ceph.

The others are additional SSDs. `./deploy` offers them for the `fast` class: one per Ceph node that has no SSD disk yet, so at most the number of HDDs minus two. Each one needs about 2 GB more memory.

- **Accepted,** an SSD is erased, and given whole to a Ceph node, as an HDD is: it is not partitioned.
- **Declined,** it is not touched, and the lab ignores it.

## Network

The lab connects to your local network with one cable. There is nothing to configure: no VLAN, no managed switch, no addresses to choose.

| Network | Where | Who is on it |
|---|---|---|
| Local network | Your home or office | Your computer, the lab host |
| Internal, `10.77.0.0/24` | Inside the lab host only | The virtual machines, and the addresses that make instances reachable |
| Networks of the cloud | Inside OpenStack only | The instances: each project makes its own. That of Kubernetes is `10.78.0.0/24` |

The lab host is the router between the first two:

- **From the lab to the Internet:** everything passes, under the lab host's own address (NAT, as on a home router).
- **From your computer to the lab:** the web pages are on the lab host's address, each on its own port. The lab host passes the connection on to the right virtual machine. You can find how to connect in the [“Reach the lab” section of Workflow](workflow.md#reach-the-lab).
- **The rest is filtered.** You can find what is open in the [“Access” section of Security](security.md#access).

OpenStack is the router between the last two. An instance is reached from outside its network through a *floating IP*, an address of the internal network that OpenStack gives it on request.

| Addresses on the internal network | Use |
|---|---|
| `10.77.0.1` | The lab host |
| `10.77.0.9`, `10.77.0.10` | OpenStack: the first for itself, the second to reach it |
| `10.77.0.11` to `10.77.0.99` | Virtual machines |
| `10.77.0.100` to `10.77.0.199` | Floating IPs |

---

Next: [Decisions](decisions.md)
