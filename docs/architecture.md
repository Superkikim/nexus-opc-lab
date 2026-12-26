# Architecture

![Architecture](./architecture.svg)

Applications run on top of the stack, and rely on the same automation and monitoring.

## Layers

| Layer | Role |
|---|---|
| Bare metal | A single physical server, the lab host |
| Debian | Operating system of the lab host |
| Proxmox VE | Hypervisor: runs the virtual machines, with KVM |
| Virtual machines | Stand in for the physical servers of a larger deployment: Ceph nodes, OpenStack controller and compute nodes, single sign-on, monitoring |
| Ceph | Distributed storage for OpenStack: images, volumes and instance disks |
| OpenStack | Infrastructure as a Service (IaaS): self-service instances, networks and volumes, isolated by project |
| Kubernetes | Runs the applications in containers, on OpenStack instances |

Three sets of tools serve all the layers:

- **Automation:** OpenTofu creates the virtual machines and the OpenStack instances. Ansible installs and configures everything else; OpenStack is deployed with Kolla-Ansible.
- **Identity:** Keycloak holds the accounts of people, and their groups give their rights. Every web interface uses it: Proxmox VE, Grafana, OpenStack and Kubernetes with OpenID Connect, Ceph with SAML.
- **Monitoring:** Prometheus collects the metrics, Loki the logs. Grafana displays them.

## Hardware

> **The lab host is dedicated to the lab: the disks it uses are erased.**

[What you need](getting-started.md#the-lab-host) gives the requirements. The lab uses all that the lab host has, except some disks and network cards:

| Component | What the lab does with it |
|---|---|
| CPU | The virtual machines share the cores |
| Memory | Each virtual machine has its part. The rest goes to the applications (OpenStack compute node), where [Kubernetes](steps/kubernetes.md)' instances take 28 GiB |
| SSDs | The lab uses two, NVMe first, then the smallest. Bigger ones: more fast storage in Ceph. Additional ones of 500 GB or more are offered for `fast`, one per Ceph node without an SSD disk, with about 2 GB more memory each. Disks the lab does not use are not touched |
| HDDs | All are used: one Ceph node per HDD, about 4 GB of memory each |
| Network card | One is used |

The [lab host report](steps/boot.md#check) checks the lab host before anything is installed. It gives the memory your disks need.

The virtual machines are sized for a lab with a few accounts, from what they use at rest: see [`opentofu/sizing.json`](../opentofu/sizing.json). The minimum has not been tested on a real lab host yet.

Your computer, a separate one, runs nexus-seed, Ansible and OpenTofu: see [what it needs](getting-started.md#your-computer).

## Storage

### Which SSDs

Among the SSDs of 500 GB or more, NVMe come first, then the smallest. The first two are the system SSDs: Debian is mirrored on them. A mirror is as large as its smaller disk, so the larger ones stay free for Ceph.

The others are additional SSDs. `./deploy` offers them for `fast` storage, one per Ceph node without an SSD disk: at most the number of HDDs minus two. An accepted SSD is erased, and given whole to Ceph. A declined one is not touched, and the lab ignores it.

### Partitions

The two system SSDs are partitioned the same way:

| Partition | Size | Mirrored | Content |
|---|---|---|---|
| 1 | 1 GiB | No, one copy on each SSD | UEFI boot |
| 2 | 300 GiB | Yes | Debian, Proxmox VE and the virtual machines' system disks |
| 3 | The rest | No, Ceph keeps its own copies | Ceph: journals of the HDDs, and fast storage |

Each HDD is given whole to its own virtual machine, a Ceph node. Its journal, on an SSD, speeds up its writes.

The journal is what Ceph calls the BlueStore DB and WAL: the disk's index and its write-ahead log.

Applications choose between two storage classes:

| Class | Disks | Copies | Use |
|---|---|---|---|
| `fast` | SSDs | 2 | Databases |
| `standard` (default) | HDDs | 3 | Everything else |

Data does not move between the classes on its own.

## Network

The lab connects to an ordinary local network (LAN) through one network card. There is nothing to configure: no VLAN, no managed switch, no addresses to choose.

| Network | Connection | Use |
|---|---|---|
| LAN | Bridge on the network card | Access to the lab host and to Proxmox VE |
| Internal, `10.77.0.0/24` | Inside the lab host only | Everything else: virtual machines, Ceph, OpenStack and its instances |

The lab host is the router between the two:

- It gives the internal network access to the Internet, through NAT.
- Your computer reaches the lab's web pages through the lab host's own address, each on its own port. Nothing is added on your computer. See [Reach the lab](workflow.md#reach-the-lab).
- From the local network, it lets through only OpenStack's public address, the floating IPs, Grafana and Keycloak (port 443), Ceph's web interface (port 8443) and ping. See [Security](security.md#access).

| Addresses | Use |
|---|---|
| `10.77.0.1` | The lab host |
| `10.77.0.9`, `10.77.0.10` | OpenStack: for itself, and to reach it |
| `10.77.0.11` to `10.77.0.99` | Virtual machines |
| `10.77.0.100` to `10.77.0.199` | OpenStack instances (floating IPs) |

## Going further

- [Workflow](workflow.md): how the lab is deployed
- [Security](security.md): how the lab host is protected
- [Decisions](decisions.md): why it is built this way
