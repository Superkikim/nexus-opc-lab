# Step 2: Create the virtual machines

**Result:** the servers of the lab are running, ready for what they run.

## What it is

Ceph and OpenStack are made to run on several servers. This step creates these servers, as virtual machines. Each one has its own Debian, and one role, so that you can break or rebuild one without the others.

You can find why the lab uses virtual machines in the [“Why virtual machines?” section of Decisions](../../docs/decisions.md#why-virtual-machines).

## Before you start

- [ ] [Step 1](../1-debian-proxmox/README.md) is done

## Run

This step runs automatically, after step 1 succeeds.

## Check

Connect to one of them:

```sh
ssh -F deploy_data/lab/ssh/config ceph1
```

They also appear in the Proxmox VE web interface. To group them by role, replace **Server View** with **Tag View**, at the top left.

## What is created

| Virtual machine | Role | vCPUs | Memory | System disk |
|---|---|---|---|---|
| `ceph1`, `ceph2` | Storage: an HDD and an SSD each | 2 | 6 GiB | 16 GiB |
| `ceph3` and more | Storage: an HDD each | 2 | 4 GiB | 16 GiB |
| `controller` | OpenStack control | 4 | 16 GiB | The space left, 40 GiB or more |
| `compute` | OpenStack instances | 3/4 of the cores | The memory left | 32 GiB |
| `monitoring` | Prometheus, Loki and Grafana | 2 | 3 GiB | 40 GiB |
| `identity` | Keycloak, for single sign-on | 2 | 2 GiB | 12 GiB |

Each Ceph virtual machine also has a journal of 20 GiB for its HDD, on the mirrored SSDs.

There is one Ceph virtual machine per HDD. A *vCPU* is a virtual core: the virtual machines share the real ones, so together they can have more. Memory is not shared.

## How it works

Two tools share the work. OpenTofu creates what is described in its files, and remembers what it created. Ansible configures what exists.

1. Ansible prepares Proxmox VE: the space for Ceph on the SSDs, and a limited account for OpenTofu.
2. OpenTofu creates the virtual machines from a Debian image. They start with their address and the lab's SSH key.
3. Ansible sets what the local network reaches on the internal network: only what is meant for people. You can find the list in the [“Access” section of Security](../../docs/security.md#access).
4. Ansible gives each HDD, and each additional SSD, whole to its Ceph virtual machine.
5. Ansible tells Proxmox VE in which order to start and stop them. You can find this order in the [“The order” section of Power off and on](../../docs/power.md#the-order).
6. Ansible waits until each virtual machine is ready. It installs the latest updates on the new ones and restarts them, so that they run the latest kernel. Then it sets their clocks on the lab host's, and checks their disks.

The hardware is read once, the first time: if a disk fails later, the virtual machines stay as they are.

OpenTofu never erases a virtual machine. To rebuild one, remove it in Proxmox VE, then run `./nol deploy`. This does not work for the Ceph virtual machines: they hold data.

---

Next: [Install single sign-on](../3-single-sign-on/README.md)
