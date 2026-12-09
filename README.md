# nexus-opc-lab

**Nexus Open Private Cloud lab**: a private cloud on a single physical machine, built only with open source software.

The goal is an automated deployment, from bare metal to a Kubernetes cluster ready to run applications, documented so that anyone can rebuild it.

> **Status:** early stage. The deployment is being built step by step: it reaches OpenStack.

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
| 3 | Ceph storage cluster | Ansible | Available |
| 4 | OpenStack cloud, using Ceph for storage | Kolla-Ansible | Available |
| 5 | Monitoring with Prometheus, Loki and Grafana | Ansible | Available |
| 6 | Kubernetes cluster, on OpenStack instances | OpenTofu, Ansible | Planned |

## License

[MIT](LICENSE)
