# Architecture

This page describes the target architecture. See the [roadmap](../README.md#roadmap) for what is available.

![Architecture](./architecture.svg)

Applications run on top of the stack, and rely on the same automation and monitoring.

## Layers

| Layer | Role |
|---|---|
| Bare metal | A single physical machine |
| Debian | Host operating system |
| Proxmox VE | Hypervisor: runs the virtual machines, with KVM |
| Virtual machines | Stand in for the physical servers of a larger deployment: Ceph nodes, OpenStack controller and compute nodes |
| Ceph | Distributed storage for OpenStack: images, volumes and instance disks |
| OpenStack | Infrastructure as a Service (IaaS): self-service instances, networks and volumes, isolated by project |
| Kubernetes | Runs the applications in containers, on OpenStack instances |

Two sets of tools cover all the layers:

- **Automation:** OpenTofu creates the virtual machines and the OpenStack instances. Ansible installs and configures everything else; OpenStack is deployed with Kolla-Ansible.
- **Monitoring:** Prometheus collects the metrics. Grafana displays them.

## Hardware

| Component | Requirement | Use |
|---|---|---|
| CPU | x86-64 with nested virtualization, 16 cores or more | Virtual machines |
| Memory | 64 GB | Virtual machines |
| SSDs | Two, mirrored | Debian, Proxmox VE and the virtual machines' system disks |
| HDDs | Three or more | Ceph, each disk dedicated to one Ceph node |
| Network card | One | See [Network](#network) |

These are estimates, to be confirmed as the lab is built.

A separate computer, the deployment machine, runs nexus-seed, Ansible and OpenTofu.

## Network

The lab connects to an ordinary local network (LAN) through one network card, without VLANs or a managed switch. The only requirement is a small range of addresses that the LAN's DHCP server does not assign.

| Network | Connection | Use |
|---|---|---|
| LAN | Bridge on the network card | Access to the host and to Proxmox VE, OpenStack API and dashboard, floating IPs of the instances |
| Internal | Inside the host only | Administration of the virtual machines, OpenStack internal traffic, Ceph |

- The host gives the internal network access to the Internet through NAT.
- The deployment machine reaches the virtual machines over SSH, using the host as a jump host.
- The OpenStack API has its address on the LAN, so that both the deployment machine and the Kubernetes instances can reach it.

## Going further

- [Workflow](workflow.md): how the lab is deployed
- [Decisions](decisions.md): why it is built this way
