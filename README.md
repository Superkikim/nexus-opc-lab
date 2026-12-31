# nexus-opc-lab

**Nexus Open Private Cloud lab**: build a private cloud on a single computer, with open source software only, and learn how it works.

A private cloud gives people computers, networks and disks on request, as a public cloud does, but on hardware you own. One command, `./nol deploy`, installs all of it on an empty computer, up to Kubernetes, which runs your applications.

![Architecture](docs/architecture.svg)

## Before you start

**1. A computer to dedicate to the lab,** called the *lab host*. **The disks the lab uses are erased.**

| | Minimum | Recommended |
|---|---|---|
| Processor | 8 cores | 16 cores |
| Memory | 96 GB | 128 GB |
| SSDs | 2, of 500 GB each | Larger ones, or more of them |
| Hard disks | 3 | |

**2. Your own computer,** with macOS or Linux, on the same network. You run the installation from it.

**3. A USB key** that can be erased, and an authenticator app on your phone.

You can find the complete list of requirements in the [“What you need” section of Getting started](docs/getting-started.md#what-you-need).

The installation takes about an hour, depending on your hardware and Internet bandwidth, almost all of it without you.

**[Get started](docs/getting-started.md)**

## Documentation

In reading order. You need no knowledge of the software to begin.

| | Page | What it answers |
|---|---|---|
| 1 | [Getting started](docs/getting-started.md) | What do I need, and how do I install the lab? |
| 2 | [Architecture](docs/architecture.md) | What did I install? |
| 3 | [Decisions](docs/decisions.md) | Why is it built this way? |
| 4 | [The installation steps](#the-steps) | What does each step do, and how do I check it? |
| 5 | [Workflow](docs/workflow.md) | What are its commands, and how do I update it or find out why it stopped? |
| 6 | [Power off and on](docs/power.md) | How do I turn it off, and what happens then? |
| 7 | [Security](docs/security.md) | How is it protected, and what are its limits? |

### The steps

`./nol deploy` installs the lab in eight steps. Each one has its page:

| Step | | What happens | Details |
|---|:-:|---|---|
| 0 | ✋ | You make the USB key, start the lab host on it, approve it and confirm the installation | [USB key and boot](steps/0-boot/README.md) |
| 1 | ⚙️ | Debian and Proxmox VE are installed on the lab host | [Debian and Proxmox VE](steps/1-debian-proxmox/README.md) |
| 2 | ⚙️ | The virtual machines, which are the servers of the lab, are created | [Virtual machines](steps/2-virtual-machines/README.md) |
| 3 | ⚙️ | Keycloak is installed: one account for every web page | [Single sign-on](steps/3-single-sign-on/README.md) |
| 4 | ⚙️ | Prometheus, Loki and Grafana are installed: one view of the whole lab | [Monitoring](steps/4-monitoring/README.md) |
| 5 | ⚙️ | Ceph is installed: redundant, multi-tier storage | [Ceph](steps/5-ceph/README.md) |
| 6 | ⚙️ | OpenStack is installed: a private cloud | [OpenStack](steps/6-openstack/README.md) |
| 7 | ⚙️ | Kubernetes is installed: a platform for your applications | [Kubernetes](steps/7-kubernetes/README.md) |

✋ Interactive · ⚙️ Automated

### How the repository is organised

`./nol deploy` installs the lab step by step, and the repository follows the same cut:

```
nol          the command: it installs the lab, turns it off and on
steps/       one folder for each step
common/      what several steps use
scripts/     the programs that nol runs on your computer, and its functions (scripts/lib)
docs/        the pages that are not about one step
tests/       the checks that need no lab
```

The folder of a step is named after its number and its subject, such as `steps/5-ceph`: `./nol` finds the steps by these names, and runs them in this order. It holds what belongs to this step:

| In the folder of a step | What it is |
|---|---|
| `README.md` | Its page of this documentation |
| `step.yml` | What it brings: its title, its passwords, files and web pages, and the versions that an installed lab keeps |
| `run.sh` | What `./nol deploy` does during this step |
| `vars.yml` | Its versions and settings |
| `*.yml` (the other ones) | Its *playbooks*: the lists of tasks that Ansible, the tool that configures the servers, runs |
| `templates`, `files`, `tasks`, `opentofu`, `filter_plugins` | What its playbooks use, when it has some. [OpenTofu](https://opentofu.org) is the tool that creates the virtual machines |
| `monitoring` | What there is to watch in what the step installs, when it has something |

One rule keeps the steps apart: a step only uses what is in `common`, and what the steps with a lower number bring.

## Built with

- [Debian](https://www.debian.org) and [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment)
- [Ceph](https://ceph.io)
- [OpenStack](https://www.openstack.org), installed with [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/)
- [Keycloak](https://www.keycloak.org), with [PostgreSQL](https://www.postgresql.org)
- [OpenTofu](https://opentofu.org) and [Ansible](https://www.ansible.com)
- [Kubernetes](https://kubernetes.io), with [containerd](https://containerd.io), [Cilium](https://cilium.io), [Helm](https://helm.sh), [Headlamp](https://headlamp.dev) and the [OpenStack provider](https://github.com/kubernetes/cloud-provider-openstack)
- [nginx](https://nginx.org)
- [Prometheus](https://prometheus.io), [Loki](https://grafana.com/oss/loki/), [Grafana](https://grafana.com/oss/grafana/) with its [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, [Alloy](https://grafana.com/docs/alloy/latest/), [Telegraf](https://www.influxdata.com/time-series-platform/telegraf/), the [Blackbox exporter](https://github.com/prometheus/blackbox_exporter) and [kube-state-metrics](https://github.com/kubernetes/kube-state-metrics)
- [nexus-seed](https://github.com/Superkikim/nexus-seed)
- [KeePass](https://keepass.info)'s format for the vault, with [pykeepass](https://github.com/libkeepass/pykeepass)

Exact versions are pinned in the code, mostly in the `vars.yml` file of each step, in [`steps`](steps).

## License

[MIT](LICENSE)
