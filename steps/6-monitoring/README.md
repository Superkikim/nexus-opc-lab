# Step 6: Install monitoring

**Result:** one page shows how the whole lab is doing, and leads to everything in it.

## What it is

Monitoring answers two questions: is something wrong, and why? It collects two things from every server and service:

- **Metrics:** numbers over time, such as the memory used or the free space of a disk. They show that something changes. Prometheus stores them.
- **Logs:** the messages that programs write. They often say why. Loki stores them.

Grafana shows both, on pages called *dashboards*. All of it runs in its own virtual machine, so that it still works when OpenStack does not. You can find the reasons in the [“Monitoring” section of Decisions](../../docs/decisions.md#monitoring).

## Before you start

- [ ] [Step 5](../5-openstack/README.md) is done

## Run

This step runs automatically, after step 5 succeeds.

## Check

`./deploy` shows Grafana's address when it ends: `https://<lab host address>:7140`. Open it in a browser, and accept its certificate.

Click **Sign in with single sign-on**, as [`labadmin`](../3-single-sign-on/README.md). If Keycloak is down, Grafana's own account still works: the user is `opc`, and its password is the entry **Grafana** of [the vault](../../docs/workflow.md#passwords-and-keys).

The first page is the **Lab** dashboard. If no dot on it is orange or red, everything is fine.

## What is created

| In Grafana | What it shows |
|---|---|
| **Lab** | How the whole lab is doing: see below |
| **Node Exporter Full** | Everything about one server: the community's [Node Exporter Full](https://grafana.com/grafana/dashboards/1860) dashboard |
| **Ceph** (folder) | Ceph's own dashboards, with one of their bugs corrected: you can find it in the [Red Hat bug report 2380071](https://bugzilla.redhat.com/show_bug.cgi?id=2380071) |
| **OpenStack** (folder) | Instances, the hypervisor's capacity, volumes, networks, floating IPs, images and agents; then its database (MariaDB) and its queue (RabbitMQ) |
| **Kubernetes** (folder) | The cluster: nodes, volumes, API server and etcd; and its pods, with their logs. Empty until [step 7](../7-kubernetes/README.md) is done |
| **Identity** (folder) | Keycloak, with its logins and failures |
| **Monitoring** (folder) | Which pages and APIs answer and when their certificates expire; how Prometheus, Loki and Grafana are doing |
| *Drilldown > Logs* | The logs of all the servers, in one place |

The **Lab** dashboard is the plan of the lab, and nothing else: its boxes lead to the metrics, the problems and the errors.

### The plan

The plan draws the lab as the layers of its architecture, from the hardware up to Kubernetes, with monitoring on the side. You can find these layers in the [“Layers” section of Architecture](../../docs/architecture.md#layers). To read the plan:

| Sign | Meaning |
|---|---|
| A dot | The state: green, fine; orange, a problem; red, down; grey, not used |
| A tank | How full it is: orange above 80 %, red above 90 % |
| The errors in the logs | Counted over the last 5 minutes: their dot turns orange above 100 |

| Layer | What it shows |
|---|---|
| Kubernetes | Each node: its state, processor and memory |
| OpenStack | Instances, processors and memory used, volumes, floating IPs, images |
| Ceph storage | Its health, its daemons, and how full each storage class is |
| Virtual machines | Each one, with its processor, its memory and one line for each of its disks: how full it is (for a journal, what Ceph has written on it), and its path on a click |
| Proxmox VE | What is given to the virtual machines, their disks, the bridges |
| Debian | The storage as Debian holds it, one line for each disk and each mirror, by path: partitions, mirror, filesystems. What Proxmox VE or a virtual machine takes is only named |
| Bare metal | Every disk (space used, temperature of the SSDs, activity), the processor, the memory, and every network card |

Click a layer or a box: a menu opens, to manage it in its web interface, or to open its dashboards and logs. On the side, **Keycloak** and **Pages and APIs** say whether single sign-on and the lab's pages answer. The web interfaces open on the lab host's address, and each asks you to sign in. You can find more in the [“Access” section of Security](../../docs/security.md#access).

The plan takes the height it needs: only the page scrolls.

Disks and network cards are not written down anywhere: a collector on the lab host, [`lab-inventory`](files/lab-inventory), finds them every 30 seconds. A lab host with 20 disks shows 20 disks.

The lab uses one network card. Another one shows in grey, as not used. A card becomes used once you give it something to do (a bridge, a bond or an address): it is then green, or red if its cable is out.

The plan is drawn by [`lab-panel.js`](files/lab-panel.js), in Grafana's [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, which `./deploy` installs. Grafana's own panels cannot draw it.

Metrics are kept for 30 days, up to 10 GB. Logs are kept for two weeks.

## How it works

Everything runs in containers, in the `monitoring` virtual machine:

| Tool | Role |
|---|---|
| Prometheus | Stores the metrics, and looks for problems |
| Loki | Stores the logs |
| Grafana | Shows both |

1. Ansible installs them.
2. It installs an *agent*, Alloy, on every server: a small program that sends the server's metrics and logs.
3. Proxmox VE sends its own metrics. Prometheus collects those of Ceph, OpenStack, Keycloak and the monitoring itself.
4. A fourth container, the Blackbox exporter, asks every page and API of the lab whether it answers.

OpenStack's database and queue give their metrics on the controller, ports 9104 and 15692. For the database, MariaDB, it takes an *exporter*, a program that turns the state of another one into metrics: Kolla-Ansible installs it. The queue, RabbitMQ, gives its own. Kolla-Ansible's own Prometheus server is not installed.

Prometheus and Loki have no password: they accept data only from the lab host and the virtual machines, not from OpenStack's instances.

### The metrics of Kubernetes

The nodes of Kubernetes are instances. They send theirs to another entry, which only receives them, with a password. You can find how it is protected in the [“Monitoring” section of Security](../../docs/security.md#monitoring). Their metrics have the job `kubernetes`, and the logs of their pods the source `kubernetes`. Once the cluster exists, they also send what Kubernetes says of itself: its objects ([kube-state-metrics](https://github.com/kubernetes/kube-state-metrics)), its containers, its volumes, its API server and etcd. Only the metrics that the dashboards and the problems use are kept, every 30 seconds.

### Problems

Problems are shown, not sent: the lab sends no mail. They cover the servers, Ceph, OpenStack and its database and queue, Kubernetes, single sign-on, the pages and APIs (with their certificates, 14 days before they expire) and the monitoring itself. **Problems**, on the Lab dashboard, counts them: click it to see each one, with a link to where to look.

---

Next: [Install Kubernetes](../7-kubernetes/README.md)
