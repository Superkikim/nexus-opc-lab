# nexus-opc-lab

**Nexus Open Private Cloud lab**: a private cloud on a single physical machine, built only with open source software.

The goal is an automated deployment, from bare metal to a Kubernetes cluster ready to run applications, documented so that anyone can rebuild it.

> **Status:** steps 0 to 6 are available. Kubernetes is planned.

![Architecture](docs/architecture.svg)

## Documentation

| Page | Content |
|---|---|
| [Workflow](docs/workflow.md) | **Start here:** the deployment, step by step |
| [Architecture](docs/architecture.md) | Layers, hardware, network |
| [Security](docs/security.md) | How the machine is protected |
| [Decisions](docs/decisions.md) | Why the lab is built this way |

## Roadmap

| Step | Result | Tool | Status |
|---|---|---|---|
| 0 | Machine booted on a live system, reachable over SSH | [nexus-seed 0.1.1](https://github.com/Superkikim/nexus-seed/releases/tag/0.1.1) | Available |
| 1 | Debian and Proxmox VE installed, remotely over SSH | Ansible | Available |
| 2 | Virtual machines created | OpenTofu, Ansible | Available |
| 3 | Single sign-on with Keycloak, for every web interface | Ansible | Available |
| 4 | Ceph storage cluster | Ansible | Available |
| 5 | OpenStack cloud, using Ceph for storage | Kolla-Ansible | Available |
| 6 | Monitoring with Prometheus, Loki and Grafana | Ansible | Available |
| 7 | [Kubernetes cluster](docs/steps/kubernetes.md), on OpenStack instances | kubeadm, OpenTofu, Ansible | Planned |

## Built with

- [Debian](https://www.debian.org) and [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment)
- [Ceph](https://ceph.io)
- [OpenStack](https://www.openstack.org), installed with [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/)
- [Keycloak](https://www.keycloak.org), with [PostgreSQL](https://www.postgresql.org)
- [OpenTofu](https://opentofu.org) and [Ansible](https://www.ansible.com)
- [Kubernetes](https://kubernetes.io), with [containerd](https://containerd.io), [Cilium](https://cilium.io), [Helm](https://helm.sh), [Headlamp](https://headlamp.dev) and the [OpenStack provider](https://github.com/kubernetes/cloud-provider-openstack)
- [nginx](https://nginx.org)
- [Prometheus](https://prometheus.io), [Loki](https://grafana.com/oss/loki/), [Grafana](https://grafana.com/oss/grafana/) with its [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, and [Alloy](https://grafana.com/docs/alloy/latest/)
- [nexus-seed](https://github.com/Superkikim/nexus-seed)
- [KeePass](https://keepass.info)'s format for the vault, with [pykeepass](https://github.com/libkeepass/pykeepass)

Exact versions are pinned in the code, mostly in [`ansible/vars.yml`](ansible/vars.yml).

## License

[MIT](LICENSE)
