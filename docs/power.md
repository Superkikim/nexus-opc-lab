# Power off and on

One button turns the whole lab off, or on. Each part waits for what it needs.

## Turn it off

Press the machine's power button, **once**. Or, in the Proxmox VE web interface, choose *Shutdown* on the node.

It takes a few minutes. The machine turns off by itself. A screen plugged into it shows what is being stopped.

**Do not hold the button:** that cuts the power, and nothing shuts down properly.

## Turn it on

Press the power button. Everything starts by itself. Allow about ten minutes before using OpenStack.

## The order

Each level needs those under it. The lab starts from the bottom, and stops from the top.

| Starts | Stops | What | Needs |
|---|---|---|---|
| 1 | 6 | The machine: Proxmox VE and the network | Power |
| 2 | 5 | `monitoring`, `identity` | The machine. They start first: one watches the others, the other lets you in. |
| 3 | 4 | Ceph: `ceph1` to `ceph5` | The machine |
| 4 | 3 | `controller`: OpenStack's services | Ceph, which holds the images and volumes |
| 5 | 2 | `compute` | The controller, and Ceph |
| 6 | 1 | OpenStack's instances | `compute`, and their disks in Ceph |

The number of Ceph virtual machines depends on the number of HDDs.

## Inside a virtual machine

A service that waits writes why in its log, each time it changes: `journalctl -u <service>`. Proxmox VE starts a virtual machine, not what runs in it: a service that starts too early reports an error, then recovers. So inside a virtual machine, a service starts only once what it needs answers, and stops before it. [`lab-wait-for`](../ansible/files/wait-for) does the waiting: it gives up after ten minutes.

| Where | Starts after | Waits for |
|---|---|---|
| `controller`: MariaDB, RabbitMQ, the addresses and the load balancer | | Nothing |
| `controller`: ProxySQL | the ones above | MariaDB |
| `controller`: Keystone | ProxySQL | The database, RabbitMQ |
| `controller`: the other services | Keystone | Keystone's answer |
| `controller`: the scheduler and the conductor of Nova | the other services | Placement's answer |
| `compute`: the Nova service | | Keystone's and Nova's answers |
| `monitoring`: OpenStack's exporter | | Keystone's answer: OpenStack starts after the monitoring |

The services of OpenStack are Kolla-Ansible's containers, each with its systemd service: a service waits through a drop-in, `lab.conf`, next to it. The groups, and what each waits for, are `openstack_start`, in [`ansible/vars.yml`](../ansible/vars.yml). The exporter has its own service, `lab-openstack-exporter`.

Kolla-Ansible starts the containers one role after the other: the install removes this waiting before it runs, and writes it back after.

## How the signal travels

1. **The button** asks Debian, on the machine, to shut down.
2. **Proxmox VE** asks the virtual machines to shut down, group by group, and waits for each group.
3. **`compute`** first shuts down the instances, and waits for them.
4. **In each virtual machine**, systemd stops the containers: OpenStack's, in the reverse order of its start, Ceph's, or those of monitoring and Keycloak.
5. **The machine** turns off.

At start, the same path in reverse. The instances that were running start again.

| Group | Time to shut down, at most | Wait before the next group starts |
|---|---|---|
| `monitoring`, `identity` | 2 minutes | none |
| Ceph | 3 minutes | 1 minute |
| `controller` | 3 minutes | 2 minutes |
| `compute`, with its instances | 7 minutes | none |

A virtual machine that takes longer is cut off. An instance has 5 minutes.

The order and these times are `power_order`, in [`ansible/vars.yml`](../ansible/vars.yml).

## Kubernetes

[Kubernetes](steps/kubernetes.md)' nodes are instances: they shut down with them, and start again with them. Each node first stops its applications: they have a minute (`kubernetes_shutdown`, in [`ansible/vars.yml`](../ansible/vars.yml)).

## Check

After a start:

- [Grafana](steps/monitoring.md#check) shows no problem. Give it ten minutes.
- To see what happened during the last shutdown, on the machine:

  ```sh
  ssh -F local_resources/data/ssh/config <machine address> sudo journalctl -b -1 -u pve-guests
  ```
