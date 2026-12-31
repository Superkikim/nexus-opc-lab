# Step 4: Install monitoring

**Result:** one page shows how the whole lab is doing, and leads to everything in it.

## What it is

Monitoring answers two questions: is something wrong, and why? It collects two things from every server and service:

- **Metrics:** numbers over time, such as the memory used or the free space of a disk. They show that something changes. Prometheus stores them.
- **Logs:** the messages that programs write. They often say why. Loki stores them.

Grafana shows both, on pages called *dashboards*. All of it runs in its own virtual machine, so that it still works when OpenStack does not. It comes before Ceph, OpenStack and Kubernetes: you watch each of them arrive. You can find the reasons in the [“Monitoring” section of Decisions](../../docs/decisions.md#monitoring).

## Before you start

- [ ] [Step 3](../3-single-sign-on/README.md) is done

## Run

This step runs automatically, after step 3 succeeds.

## Check

`./nol deploy` shows Grafana's address when it ends: `https://<lab host address>:7140`. Open it in a browser, and accept its certificate.

Click **Sign in with single sign-on**, as [`labadmin`](../3-single-sign-on/README.md). If Keycloak is down, Grafana's own account still works: the user is `opc`, and its password is the entry **Grafana** of [the vault](../../docs/workflow.md#passwords-and-keys).

The first page is the **Lab** dashboard. If no dot on it is orange or red, everything is fine. Until their steps are done, Ceph, OpenStack and Kubernetes are grey, with the words *not installed yet*.

## What is created

| In Grafana | Comes with | What it shows |
|---|---|---|
| **Lab** | This step | How the whole lab is doing: see below |
| **Virtual machines** | This step | Every virtual machine in detail: see below |
| **Problems** | This step | What is wrong now, and what to do about it: see below |
| **Updates** | This step | The updates that wait for each server: see below |
| **Node Exporter Full** | This step | Everything about one server: the community's [Node Exporter Full](https://grafana.com/grafana/dashboards/1860) dashboard |
| **Ceph** (folder) | [Step 5](../5-ceph/README.md) | Ceph's own dashboards, with one of their bugs corrected: you can find it in the [Red Hat bug report 2380071](https://bugzilla.redhat.com/show_bug.cgi?id=2380071) |
| **OpenStack** (folder) | [Step 6](../6-openstack/README.md) | Instances, the hypervisor's capacity, volumes, networks, floating IPs, images and agents; then its database (MariaDB) and its queue (RabbitMQ) |
| **Kubernetes** (folder) | [Step 7](../7-kubernetes/README.md) | The cluster: nodes, volumes, API server and etcd (the cluster's database); and its pods, with their logs |
| **Identity** (folder) | This step | Keycloak, with its logins and failures |
| **Monitoring** (folder) | This step | Which pages and APIs answer and when their certificates expire; how Prometheus, Loki and Grafana are doing |
| *Drilldown > Logs* | This step | The logs of all the servers, in one place |

The **Lab** dashboard is the plan of the lab at this moment, and nothing else: it has no period to choose. It shows what `./nol` creates, and leads to the other dashboards, which show the past, the details and anything else.

### The plan

The plan draws the lab, with monitoring on the side:

| Row | What it shows |
|---|---|
| The services | Ceph: its health, and how full each storage class is. OpenStack: instances, processors and memory given, volumes, floating IPs, images. Kubernetes: how many nodes, each of them under the pointer. Identity: Keycloak, with the logins and the failed ones of the last 24 hours |
| Virtual machines | One box for each, with a standing level for its processor (**C**), its memory (**R**) and each of its disks. The letter of a disk, and its colour, say what kind of disk of the lab host holds it: **N** for NVMe, **S** for SSD, **H** for hard disk |
| Proxmox VE | The processors and memory given to the virtual machines, how full their disks' storage is, and the two bridges |
| Lab host | Every disk (its kind, its health, the space used, its activity), with what is on the disks of the mirror drawn above them; the processor with one gauge for each thread; the memory, with its modules; and every network card |

The virtual machines are in two groups. Those on the left would be physical servers in a real cloud: you can find why in the [“In a real cloud” section of Architecture](../../docs/architecture.md#in-a-real-cloud).

To read it:

| Sign | Meaning |
|---|---|
| A dot | The state: green, fine; orange, a problem; red, down; grey, not used, or not installed yet |
| A tank or a level | How full it is: orange from 80 %, red from 90 % |
| *full in 3 h* | At the pace of the last minutes, this disk will be full then. It only shows when that is less than a day away |
| The errors in the logs | Counted over the last 5 minutes: their dot turns orange above 100 |
| *Updates* | How many packages wait, without a dot: it is normal that some do. It turns orange when one has waited for 14 days, or when a server cannot look for its updates any more |

The plan knows every part from the start. A service turns from grey to colour when its step ends. From then on, one that stops answering is red, not grey: its step leaves a mark in Prometheus, the metric `lab_layer_installed`.

To use it:

| Gesture | What it does |
|---|---|
| Point at something | Shows its details, and lights what it is linked to: what it rests on, and what runs on it. **Problems** lights only what has a problem |
| Click | Keeps that light while the pointer moves elsewhere. A click on anything lit releases it |
| Right-click | Opens its menu: its web interface, its dashboards, its logs. It closes when the pointer leaves it |
| The switch, top left | Turns the lighting off or on, for this browser |

The web interfaces open on the lab host's address, and each asks you to sign in. You can find more in the [“Access” section of Security](../../docs/security.md#access).

The plan takes the height it needs: only the page scrolls.

Everything on it follows the lab, each thing at its own pace:

| What | How soon it shows |
|---|---|
| The processor of each server and each thread of the lab host, the memory, the activity of the lab host's disks and network cards | Every second |
| How full the lab host's disks are | Every 5 seconds |
| A server that stops | After 45 seconds |
| The health of the lab host's disks | Every 30 minutes: it changes over days |
| The rest | Within 15 to 30 seconds |

Kubernetes' nodes are among the rest: they are instances, and cannot reach Grafana.

Disks, network cards and memory modules are not written down anywhere: a collector on the lab host, [`lab-inventory`](files/lab-inventory), finds them. A lab host with 20 disks shows 20 disks, 12 on a line. A disk that the lab does not use is grey.

The lab uses one network card. Another one shows in grey, as not used. A card becomes used once it is part of a bridge (which connects virtual machines to it) or of a bond (which joins it to another card), or once it has an address. It is then green, or red if its cable is out.

### The health of the disks

A disk records its own wear and its errors: this is called SMART. The collector reads it, and judges it with the same rules as [the lab host report](../0-boot/README.md#check). Point at a disk to see what it says:

| What the disk says | Its dot | Counted as a problem |
|---|---|---|
| It has replaced a few *sectors*, up to 50. A sector is a small piece of the disk: it keeps spare ones, for those that go bad | Orange | Only if it replaced more in the last week |
| It has replaced more than 50 of them | Orange | Yes |
| It has sectors that it can no longer read | Orange | Yes |
| For an NVMe drive: it had data errors, or has used 80 % of the life its maker expects | Orange | Yes |
| It reports that it is failing | Red | Yes: replace it |
| Nothing: its health cannot be read | Orange | No |
| Its age, whatever it is | Green | No |

- A disk that stops answering turns orange, and what it said last still counts: one that was failing stays red.
- The health of a disk that the lab does not use shows under the pointer, but its dot stays grey and it is never a problem.
- A disk that sleeps is not woken up to be read, except the first time after the lab host starts.

You can find why age does not count in the [“Why is an old disk not a problem?” section of Decisions](../../docs/decisions.md#why-is-an-old-disk-not-a-problem).

To see everything a disk says, with the serial number that is printed on its label, here for `sda`:

```sh
ssh -F deploy_data/lab/ssh/config <lab host address> sudo smartctl -a /dev/sda
```

### The virtual machines

The **Virtual machines** dashboard shows every virtual machine that Proxmox VE runs, five in a row: those of `./nol` first, then any other. Each card has the curves of its processor and memory, on a scale from 0 to 100 % so that they compare, over the period chosen at the top right (the last hour, at first). Point at a curve to read a value. Then come its disks, how full they are, and links to Proxmox VE, its metrics and its logs. A virtual machine that `./nol` did not create has no agent inside: it shows what Proxmox VE sees of it.

The plan leads there from **+N other VMs**, under *Virtual machines*, when there are some, and from that title's menu.

The plan, this page and the one of [the problems](#problems) are drawn by [`lab-panel.js`](files/lab-panel.js), [`vms-panel.js`](files/vms-panel.js) and [`problems-panel.js`](files/problems-panel.js), with what they share in [`panel-common.js`](files/panel-common.js), in Grafana's [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, which `./nol` installs. Grafana's own panels cannot draw them.

### The updates

Debian publishes updates of its packages all the time, some of them to correct security problems. The **Updates** dashboard shows those that wait, on the lab host, the virtual machines and Kubernetes' nodes. Its two tables show:

| Table | What it shows |
|---|---|
| **Servers** | For each server: how many packages wait, how many of them for security, for how long, and whether it must restart. A new kernel only runs after a restart. Click a server to see its packages only |
| **Packages** | For each package: the version installed and the new one, on how many servers, and for how long |

The virtual machines and the nodes install nothing by themselves: you decide when. You can find how in the [“Update the servers” section of Workflow](../../docs/workflow.md#update-the-servers), and why in the [“Why do the servers not update themselves?” section of Decisions](../../docs/decisions.md#why-do-the-servers-not-update-themselves).

Each server downloads the list of the new packages once a day, and compares it with what it has every 15 minutes: an update that you install leaves the table by then. The program that does it, [`lab-updates`](../../common/files/lab-updates), installs nothing. The versions that the lab pins, such as those of Ceph and Kubernetes, are not in the table: they come with [a newer version of the lab](../../docs/workflow.md#update-the-lab).

### How long the data stays

Metrics are kept for 30 days, up to 10 GB. Logs are kept for two weeks.

## How it works

Everything runs in containers, in the `monitoring` virtual machine:

| Tool | Role |
|---|---|
| Prometheus | Stores the metrics, and looks for problems |
| Loki | Stores the logs |
| Grafana | Shows both |

1. Ansible installs them, and creates Grafana's client in Keycloak, for single sign-on.
2. It installs an *agent*, Alloy, on every server: a small program that sends the server's metrics and logs.
3. It installs a second one, Telegraf, on the same servers. It sends what changes fast: see below.
4. Proxmox VE sends its own metrics. Prometheus collects those of Keycloak and of the monitoring itself.
5. Another container, the Blackbox exporter, asks every page and API whether it answers.
6. Ceph, OpenStack and Kubernetes add theirs at the end of their own steps.

Prometheus and Loki have no password: they accept data only from the lab host and the virtual machines, not from OpenStack's instances.

### What changes fast

A metric in Prometheus is like a photograph, taken every 15 seconds and kept. What changes every second takes another way, closer to a phone call: nothing is kept, and only those who listen hear it.

1. Telegraf reads the processor, the memory, and the activity of the lab host's disks and network cards, every second.
2. It sends them to Grafana, with an account that serves only for this, `live`.
3. **Grafana Live**, a part of Grafana, passes them on at once to each browser that shows the plan.

The state of the servers, the problems and the past do not depend on it: they come from Prometheus. If the live values stop, the plan shows those of Prometheus instead, and the problem **Live values missing** appears after 5 minutes.

To see what Telegraf says on a server:

```sh
ssh -F deploy_data/lab/ssh/config compute sudo journalctl -u telegraf -n 20
```

### Each step brings its own monitoring

What there is to watch in a layer is written with the step that installs it, in its `monitoring` folder:

| In the folder | What it holds |
|---|---|
| `sources.yml` | Where Prometheus reads the metrics |
| `probes.yml` | The pages and APIs to ask |
| `rules.yml` | What counts as a problem |
| `dashboards/` | The dashboards, in their Grafana folder |
| `*.alloy` | What the agents of its servers send besides their own metrics and logs |

A step has only the ones it needs. This step installs its own, and those of steps 1 and 3, which come before it. Steps 5, 6 and 7 install their own.

They all do it with the same tasks, [`common/tasks/monitor.yml`](../../common/tasks/monitor.yml). These check the files before Prometheus reads them, then wait until each new source sends its metrics and each new page answers. A step whose metrics do not arrive fails, and says which one is missing. You can run this step again on a complete lab: what the other steps added stays.

To see what Prometheus reads, and whether it answers:

```sh
ssh -F deploy_data/lab/ssh/config monitoring sudo lab-sources list
```

### Problems

Problems are shown, not sent: the lab sends no mail. They cover the servers, the disks of the lab host, Ceph, OpenStack and its database and queue, Kubernetes, single sign-on, the pages and APIs (with their certificates, 14 days before they expire) and the monitoring itself. The problems of a layer come with its step: nothing is reported because a later step is not done. **Problems**, on the Lab dashboard, counts them: right-click it to see each one with what it means, and a link to where to look. It is orange if there are only warnings: all works, but something needs a look, such as a disk that fills up. It is red if something is broken.

Each problem explains itself: what it means, where to look and what to do. You can read it in two places: the **Problems** dashboard, which the menu of **Problems** leads to, and `./nol status`. On the dashboard, what is broken comes first, then the oldest: start with that one, as it is often the cause of the others. The texts are in the `rules.yml` of its step, next to what sets it off.

### When the lab must grow

Some problems say that nothing is broken, but that room will soon be missing. They are orange, and come early enough to choose what to do: remove what you no longer need, or make the lab grow.

| Problem | What runs out | It appears above |
|---|---|---|
| **OpenStack capacity almost full** | The memory or the processors that `compute` can give to instances | 90 %, for 10 minutes |
| **Kubernetes almost full** | The memory or the processors that the pods can reserve on the workers | 90 %, for 15 minutes |
| **Storage class almost full** | The room in Ceph, for `fast` or `standard` | 75 %, for 15 minutes |
| **Virtual machine storage almost full** | The room for the system disks of the virtual machines, on the SSDs | 85 %, for 10 minutes |
| **Application volume almost full** | The room in the volume of an application | 90 %, for 10 minutes |
| **Memory almost full** | The memory that a server really uses | 95 %, for 10 minutes |
| **Processor very busy** | The processor that a server really uses | 90 %, for 30 minutes |

What is *given* and what is *used* differ. An instance of 8 GB takes 8 GB from OpenStack's count even if it does nothing, as a table booked in a restaurant is taken before anyone sits down. So OpenStack or Kubernetes can be full while the server is almost idle.

---

Next: [Install Ceph](../5-ceph/README.md)
