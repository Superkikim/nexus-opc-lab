# nexus-opc-lab

**Nexus Open Private Cloud lab**: build a private cloud on a single computer, with open source software only, and learn how it works.

A private cloud gives people computers, networks and disks on request, as a public cloud does, but on hardware you own. One command, `./deploy`, installs all of it on an empty computer, up to Kubernetes, which runs your applications.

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
| 4 | [The steps](#the-steps) | How does each layer work, and how do I use it? |
| 5 | [Workflow](docs/workflow.md) | How do I run it again, update it, or find out why it stopped? |
| 6 | [Power off and on](docs/power.md) | How do I turn it off, and what happens then? |
| 7 | [Security](docs/security.md) | How is it protected, and what are its limits? |

### The steps

`./deploy` installs the lab in eight steps. Each one has its page:

| Step | Page | Result |
|---|---|---|
| 0 | [Boot the lab host](docs/steps/boot.md) | The lab host can be controlled from your computer |
| 1 | [Debian and Proxmox VE](docs/steps/debian-proxmox.md) | It can run virtual machines |
| 2 | [Virtual machines](docs/steps/virtual-machines.md) | The servers of the lab |
| 3 | [Single sign-on](docs/steps/identity.md) | One account for every web page |
| 4 | [Ceph](docs/steps/ceph.md) | Redundant, multi-tier storage |
| 5 | [OpenStack](docs/steps/openstack.md) | A private cloud |
| 6 | [Monitoring](docs/steps/monitoring.md) | One page shows how the lab is doing |
| 7 | [Kubernetes](docs/steps/kubernetes.md) | Applications can run |

## Built with

- [Debian](https://www.debian.org) and [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment)
- [Ceph](https://ceph.io)
- [OpenStack](https://www.openstack.org), installed with [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/)
- [Keycloak](https://www.keycloak.org), with [PostgreSQL](https://www.postgresql.org)
- [OpenTofu](https://opentofu.org) and [Ansible](https://www.ansible.com)
- [Kubernetes](https://kubernetes.io), with [containerd](https://containerd.io), [Cilium](https://cilium.io), [Helm](https://helm.sh), [Headlamp](https://headlamp.dev) and the [OpenStack provider](https://github.com/kubernetes/cloud-provider-openstack)
- [nginx](https://nginx.org)
- [Prometheus](https://prometheus.io), [Loki](https://grafana.com/oss/loki/), [Grafana](https://grafana.com/oss/grafana/) with its [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, [Alloy](https://grafana.com/docs/alloy/latest/), the [Blackbox exporter](https://github.com/prometheus/blackbox_exporter) and [kube-state-metrics](https://github.com/kubernetes/kube-state-metrics)
- [nexus-seed](https://github.com/Superkikim/nexus-seed)
- [KeePass](https://keepass.info)'s format for the vault, with [pykeepass](https://github.com/libkeepass/pykeepass)

Exact versions are pinned in the code, mostly in [`ansible/vars.yml`](ansible/vars.yml).

## License

[MIT](LICENSE)
