# Decisions

Why the lab is built this way. This page starts with the hardware and goes up, one layer at a time: each layer relies on the ones before it. Read [Architecture](architecture.md) first. You can find the words this page uses in the [“The words of this documentation” section of Architecture](architecture.md#the-words-of-this-documentation).

When a choice also has a drawback, it comes last, after **The price**.

The layers, from the bottom up:

| Layer | What it does |
|---|---|
| [The lab host](#the-lab-host) | Provides the processor, the memory and the disks |
| [Debian](#debian) | The system of the lab host |
| [Proxmox VE](#proxmox-ve-and-the-virtual-machines) | Divides the lab host into virtual machines |
| [Network](#network) | Connects them to each other, to the Internet and to you |
| [Ceph](#ceph) | Data storage that balances speed and redundancy as required |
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

The lab host report checks both before anything is installed. You can find what it looks like in the [“Check” section of Boot the lab host](../steps/0-boot/README.md#check).

### Why 96 GB of memory, and 128 GB if possible?

Unlike cores, memory is not shared: each virtual machine keeps its part. With three hard disks, in GiB (memory sold as 96 GB has 96 GiB):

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

Two, because the system of the lab is *mirrored*: it is written on both SSDs, and survives if one fails. The rest is not. You can find why in the [“Why is only the system mirrored?” section](#why-is-only-the-system-mirrored). On each one:

| Part | Size |
|---|---|
| The mirrored system, with the virtual machines' own systems and the *journals*, a small fast area that each hard disk needs. You can find why in the [“Why put the journals on the SSDs?” section](#why-put-the-journals-on-the-ssds) | 351 GiB with five hard disks, about 38 GiB less for each disk fewer |
| Fast storage | The rest: about 110 GiB with five hard disks |

Larger SSDs give more fast storage.

### Why at least three hard disks?

The default storage keeps three copies of the data, each on another hard disk. Three copies, so three disks. Old ones are welcome: the lab host report shows their health.

### Why UEFI on, and Secure Boot off?

UEFI is the modern way for a computer to start its system, and the only one the installation sets up. Secure Boot only starts systems with a recognized signature, which the one on the installation's USB key does not have.

You can find all the requirements in the [“What you need” section of Getting started](getting-started.md#what-you-need).

## Debian

Debian is a Linux distribution: the operating system of the lab host.

### Why Debian?

Because the next layer, Proxmox VE, is built on it: you can find this in the [“Installation” chapter of the Proxmox VE guide](https://pve.proxmox.com/pve-docs/chapter-pve-installation.html). The virtual machines use it too, so there is one system to learn.

### Why install it before Proxmox VE?

Proxmox VE has its own installer, which includes Debian. Installing Debian first lets the lab divide the disks its own way: one part for the system, the other for the storage. For that case, you can find the method on the [“Install Proxmox VE on Debian 13” page of the Proxmox wiki](https://pve.proxmox.com/wiki/Install_Proxmox_VE_on_Debian_13_Trixie).

### Why is only the system mirrored?

The storage layer, Ceph, already keeps its own copies. On a mirror, it would write everything twice, and waste space.

The journals of the hard disks are the exception: they are mirrored. On a real cluster, each server has its own SSD, and Ceph never puts two copies on one server. Here, several Ceph nodes share an SSD, which Ceph does not know: one SSD that fails could take every copy of some data with it.

**The price:** the journals are written twice, and an SSD that fails still takes its fast storage with it.

You can find the partitions in the [“Partitions” section of Architecture](architecture.md#partitions).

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

As on real servers, a problem in one role then stays away from the others. The roles are storage (one virtual machine per hard disk), `controller`, `compute`, `monitoring` and `identity`. You can find their sizes in the [“What is created” section of Virtual machines](../steps/2-virtual-machines/README.md#what-is-created).

## Network

### Why is one network card enough?

A data center joins its many servers with several layers of switches. Here, all the servers are inside one computer. One cable to an ordinary local network, with DHCP to give the lab host its address, is enough.

### Why does the lab have its own network?

The virtual machines need addresses. On your local network, you would have to find free ones. The lab has its own network instead, `10.77.0.0/24`, which only exists inside the lab host and is the same in every lab. The lab host is the router between the two.

### Why does the lab host give the time?

Several services compare their clocks. Ceph warns as soon as two of its servers are more than 50 ms apart. If each server takes its time from the Internet, each one from another source, they drift apart. Here, only the lab host asks the Internet, and the other servers ask the lab host, about once a minute. They stay together, even without the Internet.

### Why does each web page have its own port?

So that nothing changes on your computer. You open every page on the lab host's address, such as `https://<lab host address>:7140` for the monitoring. The lab host passes the connection on to the right virtual machine.

The usual alternatives do not suit the lab. One name per page would need an entry for each in your computer's DNS. One path per page (`/ceph`, `/openstack`) breaks the web interfaces of OpenStack and Ceph.

You can find how to connect in the [“Reach the lab” section of Workflow](workflow.md#reach-the-lab).

### Why does the lab add its own firewall rules?

Your local network must only reach what is meant for people. Proxmox VE has a firewall, but it only filters what is addressed to the lab host itself, not what the lab host passes on to the virtual machines. The lab filters that with its own rules, in nftables, the firewall of Linux. They are kept apart, so that Proxmox VE's rules stay untouched.

You can find the rules in the [“Access” section of Security](security.md#access).

## Ceph

Ceph joins the disks of several servers into one storage, and keeps several copies of the data. If a server stops, the others still have it. The servers that work together are a *cluster*, and each one is a *node*.

### Why one node per hard disk?

Ceph puts each copy on another node. With one hard disk per node, losing a virtual machine or a hard disk loses one copy only, and the storage still works.

### Why two kinds of storage?

Hard disks are large and slow, SSDs are small and fast. The lab does not mix them: it offers each as a *storage class*, which you choose when you ask for a disk. You can find the two classes in the [“What Ceph offers” section of Architecture](architecture.md#what-ceph-offers).

**The price:** the `fast` class keeps only two copies. That saves space on the SSDs, but when one is lost, only one is left. Production clusters keep three.

### When does Ceph repair itself?

When a copy is lost, Ceph makes a new one, if it finds a node that does not have one yet:

- `standard` has three copies, so it needs a fourth node: a fourth hard disk.
- `fast` has two copies, so it needs a third node with an SSD: an additional SSD.

Otherwise, the storage works with a copy missing until the node is back. You can find how to try it in the [“See it handle a failure” section of Ceph](../steps/5-ceph/README.md#see-it-handle-a-failure).

### Why put the journals on the SSDs?

A hard disk is slow at small writes. Its *journal* holds its index and its latest writes. On an SSD, it makes the hard disk faster.

**The price:** the journal is not a spare copy. Without it, the data of the hard disk cannot be read, so it is [mirrored](#why-is-only-the-system-mirrored).

### Why is Ceph separate from OpenStack?

So that you can study it or rebuild it on its own. OpenStack is its client: it stores its images, its volumes (the disks it gives on request) and the disks of its instances there. Kubernetes gets its disks from OpenStack, so they are in Ceph too.

The lab installs Ceph with cephadm, the installer that Ceph recommends: you can find this on the [installation page of the Ceph documentation](https://docs.ceph.com/en/latest/install/).

## OpenStack

OpenStack turns servers into a cloud. People ask for instances, networks and volumes, and get them without an administrator. Each group of people works in its own *project*, isolated from the others.

### Why install it with Kolla-Ansible?

OpenStack is not one program, but many services. [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/), from the OpenStack project, installs each one in a *container*: a program packed with everything it needs.

### Why ready-made images?

A container starts from an *image*, the file that holds the packed program. The Kolla project publishes images ready to use, which saves hours.

**The price:** it publishes them for tests only. A production cloud builds its own.

### Why Rocky Linux images on Debian servers?

An image brings its own system, so it can differ from the server's. Kolla publishes images made with Debian and with Rocky Linux, another distribution. The lab needs the second ones, for OpenStack to connect to Ceph.

To connect to Ceph, a program needs a key, which works like a password. New Ceph clusters use a new type of key (AES-256), because of a flaw in the older one: you can find its description in the [OpenStack security note OSSN-0108](https://docs.openstack.org/security-notes/OSSN-0108.html). The Debian images do not know this type yet.

### Why are load balancers not virtual machines?

A *load balancer* is one address that shares the traffic between several servers. The OpenStack service that makes them, Octavia, can do it in several ways. The lab uses OVN, the software that already makes OpenStack's networks: a load balancer is then a few more network rules. One virtual machine for each would be too much for a single lab host.

**The price:** they work with connections (TCP and UDP), and do not understand web requests (HTTP). In Kubernetes, another tool does that: Cilium.

## Kubernetes

Kubernetes runs applications in containers, on several machines. It chooses where each one runs, restarts it if it fails, and gives it a network and disks.

### Why on instances of OpenStack?

This is how it runs on a public cloud: its nodes are machines of the cloud, and it asks the cloud for load balancers and disks. The lab shows the same thing, on your own cloud. It installs Kubernetes with kubeadm, the project's own installer.

### Why one control plane and three workers?

The *control plane* is the node that decides. The *workers* are the nodes that run the applications. Three workers are enough to empty one, and see its applications move to the others.

Production clusters have several control planes, to survive the loss of one. Here, all of them would be on the same lab host, and would stop with it.

### Why its own project in OpenStack?

To ask the cloud for something, Kubernetes needs a credential, which is stored in the cluster. If someone takes it, they reach the project of Kubernetes, and nothing else.

You can find what is created and how to use it on the [Kubernetes page](../steps/7-kubernetes/README.md).

## Single sign-on

With single sign-on, a person has one account for every web page of the lab. Each page sends them to one place to sign in.

### Why Keycloak?

Keycloak is that place: it holds the accounts, and says who signs in. Each account is in a group, such as `lab-admins`, which gives its rights. A page asks it "who is this?" in one of two standard languages: OpenID Connect, which Proxmox VE, OpenStack, Kubernetes and Grafana understand, and SAML, for Ceph.

**The price:** Ceph does not read the groups. Each person also needs an account there. You can find how to create it in the [“Add a person” section of Single sign-on](../steps/3-single-sign-on/README.md#add-a-person).

### Why does each service bring its own client?

Keycloak answers a service only if it knows it: this is a *client*, with its secret and the addresses of its pages. The step that installs a service creates its client. The step of Keycloak then knows nothing of the services to come, and a new service adds itself without changing it.

### Why does it have its own virtual machine?

If it shared the one of the monitoring, a disk full of logs would block every login. The accounts are also safer away from a machine that receives data from every server. There is one Keycloak, without a spare: it is a lab.

### Why does it have two addresses?

Your browser is outside the lab, so it reaches Keycloak through the lab host. The lab's servers are inside: they call Keycloak directly, instead of going out and coming back. Keycloak gives each the addresses that suit it.

### Why does each service keep its own administrator?

Single sign-on can fail like the rest, and you must still get in to repair it. You can find how in the [“Get in without single sign-on” section of Single sign-on](../steps/3-single-sign-on/README.md#get-in-without-single-sign-on).

## Passwords and accounts

### Why a vault, on your computer?

The installation makes many passwords and keys. It puts those you may need in one encrypted file, a *vault*, in the format of KeePass, which is open and has free applications. The vault is on your computer because you need it most when the lab is down.

**The price:** the vault does not protect everything. Some keys are also plain files next to it, for the commands that use them. Whoever has that folder controls the lab.

You can find what the vault holds in the [“Passwords and keys” section of Workflow](workflow.md#passwords-and-keys).

### Why does the vault fill step by step?

An entry then means that its service is installed, or being installed. At the first installation, a step only receives the passwords of the steps up to its own: a step that needs something that comes later fails at once.

A password is written in the vault, and read back from it, before a service gets it. If the installation stops in between, no service has a password that nobody knows.

### Why `opc`, and not root?

On Linux, root may do everything. Nobody can sign in as root from the network. You sign in as `opc`, which runs a command as root with `sudo`, and each one is logged.

**The price:** `sudo` does not ask `opc` for a password, so that the installation can work alone. Whoever has the key of `opc` controls the lab host.

## Monitoring

Three tools share the work: Prometheus stores the metrics (numbers over time, such as the memory used), Loki stores the logs (the messages of the programs), and Grafana shows both.

### Why outside OpenStack?

You need it most when something fails. On an instance, it would stop with the cloud, and could not show why. It has its own virtual machine instead.

### Why before Ceph?

Its virtual machine needs neither Ceph nor OpenStack, so it can come first. You then see the other layers arrive, one by one. If the installation of one fails, the metrics and logs of its servers are already in Grafana, to find out why.

Monitoring cannot know what is not there yet. So each step brings what there is to watch in its layer, and adds it when the layer works. Until then, the layer is grey on the plan, and nothing is reported as a problem.

**The price:** what concerns monitoring is in several places. You can find how the parts fit together in the [“Each step brings its own monitoring” section of Monitoring](../steps/4-monitoring/README.md#each-step-brings-its-own-monitoring).

### Why does the first page only show the present?

You open it to know how the lab is doing now. A period to choose would raise a doubt: is this disk full, or was it an hour ago? So it has none. The past is in the other dashboards, one click away, where curves show it better.

### Why two ways to send the metrics?

Prometheus reads each metric every 15 seconds, and the page asks for it after that. This is right for a state, a problem or a curve. It is too slow to watch a thread at 100 %, or a memory that does not empty: you act, and want to see the effect at once.

Reading everything every second would make Prometheus store 15 times more, to show one moment. So the few values that change fast go straight to the browser, through Grafana Live, and nothing stores them. Prometheus keeps the rest, and stays the only one that says what is up or down.

**The price:** each server runs a second agent, Telegraf, as Alloy cannot write the format that Grafana Live reads. It takes about 40 MB of memory of its own, 130 MB more for its program, which the system can take back, and 330 MB of disk.

### Why is a silent server red after 45 seconds?

When a server stops sending, Prometheus goes on giving its last value for 5 minutes, and the server would stay green all that time. The plan waits for 45 seconds instead: three readings missed in a row. One late reading is not a failure, and turns nothing red.

### Why is an old disk not a problem?

Age does not say that a disk is about to fail: some work for more than ten years. What it records about itself says more. So the plan shows the age of a disk, but only its errors and its wear turn it orange.

A few replaced sectors are common, and a disk can live with them for years. It is orange, so that you know. It becomes a problem when their number grows, as a disk that keeps losing sectors often ends up failing. A problem that is always there would hide the next one.

You can find each case in the [“The health of the disks” section of Monitoring](../steps/4-monitoring/README.md#the-health-of-the-disks).

### Why do the servers not update themselves?

An update can restart the service it corrects, and a new kernel needs a restart of the server. Debian installs its updates at an hour of its own, on every server at about the same time: Ceph could lose several servers at once, and the applications with them. In a real cloud, an administrator chooses the moment, and takes one server after the other.

So the virtual machines and Kubernetes' nodes only show what waits, on the **Updates** dashboard. The lab host is different: it is the one that your local network reaches, and it installs Debian's security updates every day.

**The price:** a security problem stays open until you install its update. The plan of the lab turns orange when one has waited for 14 days.

### Why draw the lab with a plugin?

The first page of Grafana is a plan of the whole lab, with the state of each part. Every lab host has other disks and other network cards, and Grafana's own drawing tool only places fixed boxes. The plugin draws what the lab host really has.

You can find what it shows in the [“The plan” section of Monitoring](../steps/4-monitoring/README.md#the-plan).

## Deployment

### Why does it start with a USB key?

A new computer has no system, so nothing can control it from the network. The key starts a temporary one, made by [nexus-seed](https://github.com/Superkikim/nexus-seed). Once you approve the lab host, your computer controls it over SSH, and does the rest. nexus-seed is a separate project, which can be used for something else.

### Why both OpenTofu and Ansible?

They do two different jobs:

- **OpenTofu creates** the virtual machines and the instances. It compares what exists with a description of what should, and creates what is missing.
- **Ansible configures** the servers. It connects to each one over SSH, then installs and sets up what it runs.

### Why one command?

`./nol deploy` runs all the steps in order. You make the key, start the lab host, approve it, and confirm. The rest is automatic. If something fails, you run the same command again, and it continues. It only erases an installed lab if you choose to reinstall it, and confirm. The same program turns the lab off and on, so you have one thing to learn.

You can find what a run does in the [“What a run does” section of Workflow](workflow.md#what-a-run-does).

### Why so few questions?

A question with only one sensible answer teaches you to press Enter without reading. Then the one that matters goes by too. So `./nol` only asks for a real choice, such as the use of additional SSDs, or to protect you from a loss that cannot be undone, such as erased disks. The rest comes from the command you type.

### Why is nothing about your lab in the repository?

So that anyone can copy it and build the same lab. What belongs to yours (settings, passwords, state) is in a folder that Git ignores.

Each copy of the repository manages one lab, on one lab host. There is nothing to choose, and nothing to overwrite by mistake. For a second lab host, make a second copy.

### Why rebuild rather than repair?

You can break the lab to learn. The code describes all of it, so `./nol deploy --same-seed` can erase it and install a new one, with new passwords and keys. You always come back to a state you know. You can find how in the [“Reinstall the lab” section of Workflow](workflow.md#reinstall-the-lab).

### Why does an installed lab keep its versions?

Ceph, OpenStack and Kubernetes each have their own way to go from one version to the next: in a given order, one server after the other, with checks in between. `./nol` installs them, and does not know these ways. Putting another version on all the servers at once would stop the service, or damage it.

So `./nol` remembers the versions it installed, and refuses to change them on an installed lab. The rest follows the code: Grafana or Keycloak, for example, are replaced in place.

### Why is a new server updated and restarted at once?

The image a server starts from is weeks old. It gets the latest updates before anything runs on it, and restarts, because a new kernel only runs after a restart. At that moment, nobody uses the server.

After that, `./nol` never updates nor restarts it: running `./nol deploy` again must not stop a lab that works.

## Power

### Why one button for the whole lab?

The layers need each other, so they must stop in order, from the top down. You have nothing to remember: type `./nol shutdown`, or press the lab host's power button once. Each level passes the order on with its own tools: Proxmox VE to the virtual machines, then systemd, which manages the services of Linux, to the containers.

### Why fixed waits between the starts?

Proxmox VE starts the virtual machines one group after the other. It does not see whether Ceph or OpenStack is ready inside them, so it waits for a set time. Inside each virtual machine, the services do better: each one waits until what it needs answers.

You can find the details on the [Power off and on page](power.md).

## Making it easy to follow

This part is for people who change the lab. A step that fails must say where and why, without anyone having to search. These are the rules for every wait of `./nol`:

- **A wait follows the stages of what it waits for.** The message then says where to look, not only that time ran out.
- **A wait first says what it waits for.** Even a check of a few seconds does, such as looking for a lab host that may be off: without a word, `./nol` seems stuck.
- **Each stage has its own proof and its own diagnosis.** The proof checks that the stage is reached, instead of guessing it from the final result. If it is not, the diagnosis shows what concerns that stage only: state, logs, settings.
- **The limit is on the lack of progress.** A slow step that moves on is not stopped, and a stuck one is not waited for until the end. A total limit remains, as a safety net.
- **Waiting stops once it is useless.** A service that failed, or a container that restarts again and again, will not recover by waiting.
- **A stale state is read again.** For minutes, Ceph keeps what it last saw of its services and disks: an old failure would look like a current one.
- **The log of the run has the time of each stage.** Limits can be set on what was measured, and a stage that slows down shows before it fails.
- **A virtual machine that starts is watched from the lab host.** Before its SSH server answers, only the lab host sees it: its state, what it sends, its address, its port.
- **The waits of Ansible share one mechanism,** [`common/templates/watch.sh.j2`](../common/templates/watch.sh.j2). A task only lists its stages.
- **A download that fails names the service.** [`scripts/outage.py`](../scripts/outage.py) reads what the tool said, and finds the service of the Internet that did not answer. A task that downloads has nothing to add. For a new tool, add one of its messages to [`tests/outages.json`](../tests/outages.json).
- **The name of a task starts with its only verb,** as in “Give each disk its place”. The page that follows the run shows it as what goes on, “Giving each disk its place”: otherwise, it would read as an order to the person who installs. The log keeps the name as it is.
- **Some waits only have the limit of their tool.** Kolla-Ansible is followed by what it changes, because each of its steps is one long command. OpenTofu, the image upload, the downloads and the stop of the instances cannot be split into stages.

---

Next: [Boot the lab host](../steps/0-boot/README.md)
