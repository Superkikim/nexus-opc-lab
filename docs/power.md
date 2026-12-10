# Power off and on

One button turns the whole lab off, or on. Each part waits for what it needs.

## Turn it off

Press the machine's power button, **once**. Or, in the Proxmox VE web interface, choose *Shutdown* on the node.

It takes a few minutes. The machine turns off by itself.

**Do not hold the button:** that cuts the power, and nothing shuts down properly.

## Turn it on

Press the power button. Everything starts by itself. Allow about ten minutes before using OpenStack.

Then, if your computer restarted in the meantime, [connect it again](workflow.md#reach-the-lab):

```sh
./deploy --connect
```

## The order

Each level needs those under it. The lab starts from the bottom, and stops from the top.

| Starts | Stops | What | Needs |
|---|---|---|---|
| 1 | 6 | The machine: Proxmox VE and the network | Power |
| 2 | 5 | `monitoring` | The machine. It starts first, to watch the others. |
| 3 | 4 | Ceph: `ceph1` to `ceph5` | The machine |
| 4 | 3 | `controller`: OpenStack's services | Ceph, which holds the images and volumes |
| 5 | 2 | `compute` | The controller, and Ceph |
| 6 | 1 | OpenStack's instances | `compute`, and their disks in Ceph |

The number of Ceph virtual machines depends on the number of HDDs.

## How the signal travels

1. **The button** asks Debian, on the machine, to shut down.
2. **Proxmox VE** asks the virtual machines to shut down, group by group, and waits for each group.
3. **`compute`** first shuts down the instances, and waits for them.
4. **In each virtual machine**, systemd stops the containers: OpenStack's, Ceph's, or those of monitoring.
5. **The machine** turns off.

At start, the same path in reverse. The instances that were running start again.

| Group | Time to shut down, at most | Wait before the next group starts |
|---|---|---|
| `monitoring` | 2 minutes | none |
| Ceph | 3 minutes | 1 minute |
| `controller` | 3 minutes | 2 minutes |
| `compute`, with its instances | 7 minutes | none |

A virtual machine that takes longer is cut off. An instance has 5 minutes.

The order and these times are `power_order`, in [`ansible/vars.yml`](../ansible/vars.yml).

## Kubernetes

Planned, with step 6: its nodes are instances, so they shut down with them. Each node will then stop its applications first.

## Check

After a start:

- [Grafana](steps/monitoring.md#check) shows no problem. Give it ten minutes.
- To see what happened during the last shutdown, on the machine:

  ```sh
  ssh -F local_resources/data/ssh/config <machine address> sudo journalctl -b -1 -u pve-guests
  ```
