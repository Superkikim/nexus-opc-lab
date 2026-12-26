# nexus-opc-lab

**Nexus Open Private Cloud lab**: a private cloud on a single physical lab host, built only with open source software.

One command, `./deploy`, goes from bare metal to a Kubernetes cluster ready to run applications.

![Architecture](docs/architecture.svg)

## Before you start

You need:

- **a computer to dedicate to the lab, whose disks are erased:** 8 cores, 96 GB of memory, two SSDs and three hard disks at least
- your own computer, with macOS or Linux, on the same network
- a USB key, and an authenticator app on your phone

The installation takes a bit over an hour, almost all of it without you.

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
| 4 | [Ceph](docs/steps/ceph.md) | Storage, in several copies |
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
