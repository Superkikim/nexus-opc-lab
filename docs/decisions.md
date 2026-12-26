# Decisions

Why the lab is built this way. This page starts with the hardware and goes up, one layer at a time: each layer relies on the ones before it. No knowledge of the software is needed.

When a choice also has a drawback, it comes last, after **The price**.

## Before you start

A private cloud gives people computers, networks and disks on request, on hardware you own. This one runs on a single physical computer, so four kinds of computer appear on this page:

| Word | What it is |
|---|---|
| **Your computer** | The one where you run `./deploy`, the command that installs the lab |
| **Lab host** | The physical computer that becomes the lab |
| **Virtual machine** | A computer made by software, inside the lab host. It has its own system, and a share of the processor, memory and disks |
| **Instance** | A virtual machine too, but one that the cloud makes on request |

The layers, from the bottom up:

| Layer | What it does |
|---|---|
| [The lab host](#the-lab-host) | Provides the processor, the memory and the disks |
| [Debian](#debian) | The system of the lab host |
| [Proxmox VE](#proxmox-ve-and-the-virtual-machines) | Divides the lab host into virtual machines |
| [Network](#network) | Connects them to each other, to the Internet and to you |
| [Ceph](#ceph) | Stores the data, in several copies |
| [OpenStack](#openstack) | The cloud: makes instances, networks and disks on request |
| [Kubernetes](#kubernetes) | Runs applications on instances of the cloud |

Then, what serves all of them: [single sign-on](#single-sign-on), [passwords and accounts](#passwords-and-accounts), [monitoring](#monitoring), [deployment](#deployment) and [power](#power). The last part, [Making it easy to follow](#making-it-easy-to-follow), is for people who change the lab.

## The lab host

### Why a single computer, only for the lab?

A lab should fit on one computer. It is dedicated because the installation erases the disks it uses. It does not touch the others.

**The price:** the lab survives the loss of some of its parts, but not the loss of the lab host.

### Why 8 cores, and 16 if possible?

Each virtual machine has its own number of virtual cores. Together, they have more than the lab host has real ones: that works because they are rarely all busy at once.

With three hard disks, the virtual machines have 20 virtual cores on a lab host with 8 cores, and 26 on one with 16. The more real cores there are, the less they wait for each other. Most of the difference goes to `compute`, the virtual machine that runs the instances: it gets three quarters of the real cores.

### What must the processor support?

- **Virtualization, even inside a virtual machine:** instances are virtual machines, and they run inside `compute`, which is one too.
- **The level x86-64-v3,** a set of instructions that most processors since 2015 have. OpenStack's programs come in Rocky Linux 10, a Linux system that needs it.

The [lab host report](steps/boot.md#check) checks both before anything is installed.

### Why 96 GB of memory, and 128 GB if possible?

Unlike cores, memory is not shared: each virtual machine keeps its part. With three hard disks:

| For | GiB |
|---|---|
| The lab host itself | 4 |
| Storage: three virtual machines | 16 |
| `controller`: the services of the cloud | 16 |
| `monitoring` | 3 |
| `identity`: the accounts | 2 |
| **Total** | **41** |

`compute` takes the rest, for the instances, in steps of 4 GiB. For example, 96 less 41 leaves 55, so it gets 52:

| Memory of the lab host | For `compute` | Of which Kubernetes | Left for your own instances |
|---|---|---|---|
| 96 GB | 52 GiB | 28 GiB | 24 GiB |
| 128 GB | 84 GiB | 28 GiB | 56 GiB |

Each hard disk above three needs 4 GiB more. The lab host report calculates the minimum for your disks: 73 GiB with three of them, which leaves almost nothing beside Kubernetes.

### Why two SSDs of 500 GB?

Two, because the system of the lab is *mirrored*: everything is written on both SSDs, so that one can fail. On each one:

| Part | Size |
|---|---|
| The mirrored system, with the virtual machines' own systems | 300 GiB |
| The *journals*, a small fast area that each hard disk needs: see [Ceph](#why-put-the-journals-on-the-ssds) | 20 GiB per hard disk, spread over the two SSDs |
| Fast storage | The rest: about 120 GiB with three or four hard disks |

Larger SSDs give more fast storage.

### Why at least three hard disks?

The default storage keeps three copies of the data, each on another hard disk. Three copies, so three disks. Old ones are welcome: the lab host report shows their health.

### Why UEFI on, and Secure Boot off?

UEFI is the modern way for a computer to start its system, and the only one the installation sets up. Secure Boot only starts systems with a recognized signature, which the one on the installation's USB key does not have.

See [What you need](getting-started.md#what-you-need) for all the requirements.

## Debian

Debian is a Linux distribution: the operating system of the lab host.

### Why Debian?

Because the next layer, Proxmox VE, is [built on it](https://pve.proxmox.com/pve-docs/chapter-pve-installation.html). The virtual machines use it too, so there is one system to learn.

### Why install it before Proxmox VE?

Proxmox VE has its own installer, which includes Debian. Installing Debian first lets the lab divide the disks its own way: one part for the system, the other for the storage. Proxmox [documents this method](https://pve.proxmox.com/wiki/Install_Proxmox_VE_on_Debian_13_Trixie) for that case.

### Why is only the system mirrored?

The storage layer, Ceph, already keeps its own copies. On a mirror, it would write everything twice, and waste space.

**The price:** an SSD that fails takes with it the hard disks whose journals it holds. With three hard disks, that can be two of the three copies: the storage stops, and Ceph may have to be rebuilt.

See [Storage](architecture.md#storage) for the partitions.

## Proxmox VE and the virtual machines

Proxmox VE is a *hypervisor*: it runs virtual machines. It uses KVM, the part of Linux made for that.

### Why virtual machines?

The next layers, Ceph and OpenStack, usually run on several physical servers. Here, virtual machines stand in for these servers. If you break one, you rebuild it without reinstalling the lab host, except those of Ceph, which hold the data.

**The price:** an instance is a virtual machine inside another one, which is slower.

### Why Proxmox VE?

It gives the lab all it needs to manage them:

- a web interface, to see and control them
- an API, a way for programs to give it orders: the installation creates the virtual machines through it, with an account limited to that
- an order in which to start and stop them

### Why one role for each?

As on real servers, a problem in one role then stays away from the others. The roles are storage (one virtual machine per hard disk), `controller`, `compute`, `monitoring` and `identity`: see [What is created](steps/virtual-machines.md#what-is-created).

## Network

### Why is one network card enough?

A data center joins its many servers with several layers of switches. Here, all the servers are inside one computer. One cable to an ordinary local network, with DHCP to give the lab host its address, is enough.

### Why does the lab have its own network?

The virtual machines need addresses. On your local network, you would have to find free ones. The lab has its own network instead, `10.77.0.0/24`, which only exists inside the lab host and is the same in every lab. The lab host is the router between the two.

### Why does each web page have its own port?

So that nothing changes on your computer. You open every page on the lab host's address, such as `https://<lab host address>:7140` for the monitoring. The lab host passes the connection on to the right virtual machine.

The usual alternatives do not suit the lab. One name per page would need an entry for each in your computer's DNS. One path per page (`/ceph`, `/openstack`) breaks the web interfaces of OpenStack and Ceph.

See [Reach the lab](workflow.md#reach-the-lab).

### Why does the lab add its own firewall rules?

Your local network must only reach what is meant for people. Proxmox VE has a firewall, but it only filters what is addressed to the lab host itself, not what the lab host passes on to the virtual machines. The lab filters that with its own rules, in nftables, the firewall of Linux. They are kept apart, so that Proxmox VE's rules stay untouched.

See [Security](security.md#access).

## Ceph

Ceph joins the disks of several servers into one storage, and keeps several copies of the data. If a server stops, the others still have it. The servers that work together are a *cluster*, and each one is a *node*.

### Why one node per hard disk?

Ceph puts each copy on another node. With one hard disk per node, losing a virtual machine or a hard disk loses one copy only, and the storage still works.

### Why two kinds of storage?

Hard disks are large and slow, SSDs are small and fast. The lab does not mix them: it offers each as a *storage class*, which you choose when you ask for a disk.

| Class | Disks | Copies | For |
|---|---|---|---|
| `standard` (default) | Hard disks | 3 | Everything else |
| `fast` | SSDs | 2 | Databases |

**The price:** two copies save space on the SSDs, but when one is lost, only one is left. Production clusters keep three.

### When does Ceph repair itself?

When a copy is lost, Ceph makes a new one, if it finds a node that does not have one yet:

- `standard` has three copies, so it needs a fourth node: a fourth hard disk.
- `fast` has two copies, so it needs a third node with an SSD: an additional SSD.

Otherwise, the storage works with a copy missing until the node is back. You can [try it](steps/ceph.md#how-it-works).

### Why put the journals on the SSDs?

A hard disk is slow at small writes. Its *journal* holds its index and its latest writes. On an SSD, it makes the hard disk faster.

**The price:** the journal is not a spare copy. Without it, the data of the hard disk cannot be read.

### Why is Ceph separate from OpenStack?

So that you can study it or rebuild it on its own. OpenStack is its client: it stores its images, its volumes (the disks it gives on request) and the disks of its instances there. Kubernetes gets its disks from OpenStack, so they are in Ceph too.

The lab installs Ceph with cephadm, the installer that [Ceph recommends](https://docs.ceph.com/en/latest/install/).

## OpenStack

OpenStack turns servers into a cloud. People ask for instances, networks and volumes, and get them without an administrator. Each group of people works in its own *project*, isolated from the others.

### Why install it with Kolla-Ansible?

OpenStack is not one program, but many services. [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/), from the OpenStack project, installs each one in a *container*: a program packed with everything it needs.

### Why ready-made images?

A container starts from an *image*, the file that holds the packed program. The Kolla project publishes images ready to use, which saves hours.

**The price:** it publishes them for tests only. A production cloud builds its own.

### Why Rocky Linux images on Debian servers?

An image brings its own system, so it can differ from the server's. Kolla publishes images made with Debian and with Rocky Linux, another distribution. The lab needs the second ones, for OpenStack to connect to Ceph.

To connect to Ceph, a program needs a key, which works like a password. New Ceph clusters use a new type of key (AES-256), because of [a flaw](https://docs.openstack.org/security-notes/OSSN-0108.html) in the older one. The Debian images do not know this type yet.

### Why are load balancers not virtual machines?

A *load balancer* is one address that shares the traffic between several servers. The OpenStack service that makes them, Octavia, can do it in several ways. The lab uses OVN, the software that already makes OpenStack's networks: a load balancer is then a few more network rules. One virtual machine for each would be too much for a single lab host.

**The price:** they work with connections (TCP and UDP), and do not understand web requests (HTTP). In Kubernetes, another tool does that: Cilium.

## Kubernetes

Kubernetes runs applications in containers, on several machines. It chooses where each one runs, restarts it if it fails, and gives it a network and disks.

### Why on instances of OpenStack?

This is how it runs on a public cloud: it asks the cloud for its machines, its load balancers and its disks. The lab shows the same thing, on your own cloud. It installs Kubernetes with kubeadm, the project's own installer.

### Why one control plane and three workers?

The *control plane* is the node that decides. The *workers* are the nodes that run the applications. Three workers are enough to empty one, and see its applications move to the others.

Production clusters have several control planes, to survive the loss of one. Here, all of them would be on the same lab host, and would stop with it.

### Why its own project in OpenStack?

To ask the cloud for something, Kubernetes needs a credential, which is stored in the cluster. If someone takes it, they reach the project of Kubernetes, and nothing else.

See [Kubernetes](steps/kubernetes.md) for what is created and how to use it.

## Single sign-on

With single sign-on, a person has one account for every web page of the lab. Each page sends them to one place to sign in.

### Why Keycloak?

Keycloak is that place: it holds the accounts, and says who signs in. Each account is in a group, such as `lab-admins`, which gives its rights. Keycloak speaks the two usual languages between a page and the place to sign in: OpenID Connect, which Proxmox VE, OpenStack, Kubernetes and Grafana understand, and SAML, for Ceph.

**The price:** Ceph does not read the groups. Each person also needs [an account there](steps/identity.md#add-a-person).

### Why does it have its own virtual machine?

If it shared the one of the monitoring, a disk full of logs would block every login. The accounts are also safer away from a machine that receives data from every server. There is one Keycloak, without a spare: it is a lab.

### Why does it have two addresses?

Your browser is outside the lab, so it reaches Keycloak through the lab host. The lab's servers are inside: they call Keycloak directly, instead of going out and coming back. Keycloak gives each the addresses that suit it.

### Why does each service keep its own administrator?

Single sign-on can fail like the rest, and you must still get in to repair it. See [Get in without single sign-on](steps/identity.md#get-in-without-single-sign-on).

## Passwords and accounts

### Why a vault, on your computer?

The installation makes many passwords and keys. It puts them all in one encrypted file, a *vault*, in the format of KeePass, which is open and has free applications. The vault is on your computer because you need it most when the lab is down.

**The price:** the vault does not protect everything. Some keys are also plain files next to it, for the commands that use them. Whoever has that folder controls the lab.

See [Passwords and keys](workflow.md#passwords-and-keys).

### Why `opc`, and not root?

On Linux, root may do everything. Nobody can sign in as root from the network. You sign in as `opc`, which runs a command as root with `sudo`, and each one is logged.

**The price:** `sudo` does not ask `opc` for a password, so that the installation can work alone. Whoever has the key of `opc` controls the lab host.

## Monitoring

Three tools share the work: Prometheus stores the metrics (numbers over time, such as the memory used), Loki stores the logs (the messages of the programs), and Grafana shows both.

### Why outside OpenStack?

You need it most when something fails. On an instance, it would stop with the cloud, and could not show why. It has its own virtual machine instead.

### Why draw the lab with a plugin?

The first page of Grafana is a plan of the whole lab, with the state of each part. Every lab host has other disks and other network cards, and Grafana's own drawing tool only places fixed boxes. The plugin draws what the lab host really has.

See [The plan](steps/monitoring.md#the-plan).

## Deployment

### Why does it start with a USB key?

A new computer has no system, so nothing can control it from the network. The key starts a temporary one, made by [nexus-seed](https://github.com/Superkikim/nexus-seed). Once you approve the lab host, your computer controls it over SSH, and does the rest. nexus-seed is a separate project, which can be used for something else.

### Why both OpenTofu and Ansible?

They do two different jobs:

- **OpenTofu creates** the virtual machines and the instances. It compares what exists with a description of what should, and creates what is missing.
- **Ansible configures** the servers. It connects to each one over SSH, then installs and sets up what it runs.

### Why one command?

`./deploy` runs all the steps in order. You make the key, start the lab host, approve it, and confirm. The rest is automatic. If something fails, you run the same command again, and it continues. It never erases an installed lab unless you ask.

See the [workflow](workflow.md).

### Why is nothing about your lab in the repository?

So that anyone can copy it and build the same lab. What belongs to yours (settings, passwords, state) is in a folder that Git ignores.

Each copy of the repository manages one lab, on one lab host. There is nothing to choose, and nothing to overwrite by mistake. For a second lab host, make a second copy.

### Why rebuild rather than repair?

You can break the lab to learn. The code describes all of it, so `./deploy` can erase it and [install a new one](workflow.md#run-it-again), with new passwords and keys. You always come back to a state you know.

## Power

### Why one button for the whole lab?

The layers need each other, so they must stop in order, from the top down. You have nothing to remember: press the lab host's power button once. Each level passes the order on with its own tools: Proxmox VE to the virtual machines, then systemd, which manages the services of Linux, to the containers.

### Why fixed waits between the starts?

Proxmox VE starts the virtual machines one group after the other. It does not see whether Ceph or OpenStack is ready inside them, so it waits for a set time. Inside each virtual machine, the services do better: each one waits until what it needs answers.

See [Power off and on](power.md).

## Making it easy to follow

This part is for people who change the lab. A step that fails must say where and why, without anyone having to search. These are the rules for every wait of `./deploy`:

- **A wait follows the stages of what it waits for.** The message then says where to look, not only that time ran out.
- **Each stage has its own proof and its own diagnosis.** The proof checks that the stage is reached, instead of guessing it from the final result. If it is not, the diagnosis shows what concerns that stage only: state, logs, settings.
- **The limit is on the lack of progress.** A slow step that moves on is not stopped, and a stuck one is not waited for until the end. A total limit remains, as a safety net.
- **Waiting stops once it is useless.** A service that failed, or a container that restarts again and again, will not recover by waiting.
- **A stale state is read again.** For minutes, Ceph keeps what it last saw of its services and disks: an old failure would look like a current one.
- **The log of the run has the time of each stage.** Limits can be set on what was measured, and a stage that slows down shows before it fails.
- **A virtual machine that starts is watched from the lab host.** Before its SSH server answers, only the lab host sees it: its state, what it sends, its address, its port.
- **The waits of Ansible share one mechanism,** [`ansible/templates/watch.sh.j2`](../ansible/templates/watch.sh.j2). A task only lists its stages.
- **Some waits only have the limit of their tool.** Kolla-Ansible is followed by what it changes, because each of its steps is one long command. OpenTofu, the image upload, the downloads and the stop of the instances cannot be split into stages.
