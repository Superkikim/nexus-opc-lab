# Power off and on

One button turns the whole lab off, or on. Each part waits for what it needs.

## Turn it off

Press the lab host's power button, **once**. Or, in the Proxmox VE web interface, choose *Shutdown* on the node.

It takes a few minutes. The lab host turns off by itself. A screen plugged into it shows what is being stopped.

**Do not hold the button:** that cuts the power, and nothing shuts down properly.

## Turn it on

Press the power button. Everything starts by itself. Allow about ten minutes before using OpenStack.

### From another computer

A computer on the same network can also do both. `ssh` turns the lab off:

```sh
ssh -F deploy_data/lab/ssh/config <lab host address> sudo systemctl poweroff
```

To turn it on, the lab host needs *Wake on LAN*: its network card stays awake while the rest is off, and starts the computer when it receives a special message, the *magic packet*. Turn this on in its firmware.

The message carries the MAC address of the network card, the number that identifies it. Take the card that has the cable, while the lab host is on: `ssh -F deploy_data/lab/ssh/config <lab host address> ip -br link`. For example, with the address `aa:bb:cc:dd:ee:ff`, written without its colons:

```sh
python3 -c 'import socket as s; m=bytes.fromhex("aabbccddeeff"); k=s.socket(s.AF_INET, s.SOCK_DGRAM); k.setsockopt(s.SOL_SOCKET, s.SO_BROADCAST, 1); k.sendto(b"\xff"*6 + m*16, ("255.255.255.255", 9))'
```

The lab host answers `ping` after about a minute, and the lab starts as above. The packet is a broadcast: it does not cross a router. To turn the lab on from elsewhere, send it from a computer that stays on, inside the network.

Redeploying from scratch still needs someone at the lab host, to type the code on its screen. The lab host can restart on the USB key by itself. You can find how in the [“Run it again” section of Workflow](workflow.md#run-it-again).

## The order

Each level needs those under it. The lab starts from the bottom, and stops from the top.

| Starts | Stops | What | Needs |
|---|---|---|---|
| 1 | 6 | The lab host: Proxmox VE and the network | Power |
| 2 | 5 | `monitoring`, `identity` | The lab host. They start first: one watches the others, the other lets you in. |
| 3 | 4 | Ceph: `ceph1` to `ceph5` | The lab host |
| 4 | 3 | `controller`: OpenStack's services | Ceph, which holds the images and volumes |
| 5 | 2 | `compute` | The controller, and Ceph |
| 6 | 1 | OpenStack's instances | `compute`, and their disks in Ceph |

The number of Ceph virtual machines depends on the number of HDDs.

## Inside a virtual machine

A virtual machine that is on is not ready yet: its services need each other too. Each one starts only once what it needs answers, and stops before it. [`lab-wait-for`](../common/files/wait-for) does the waiting, for ten minutes at most. A service that waits writes why in its log: `journalctl -u <service>`.

These are the services of OpenStack. MariaDB is its database, RabbitMQ carries the messages between its services, and Keystone checks who may do what: almost all the others need them. ProxySQL passes the requests on to the database. In Nova, which runs the instances, the scheduler chooses where each one goes. It asks Placement, which knows the room left.

| Where | Starts after | Waits for |
|---|---|---|
| `controller`: MariaDB, RabbitMQ, the addresses and the load balancer | | Nothing |
| `controller`: ProxySQL | the ones above | MariaDB |
| `controller`: Keystone | ProxySQL | The database, RabbitMQ |
| `controller`: the other services | Keystone | Keystone's answer |
| `controller`: the scheduler and the conductor of Nova | the other services | Placement's answer |
| `compute`: the Nova service | | Keystone's and Nova's answers |
| `monitoring`: OpenStack's exporter | | Keystone's answer |

The waits of OpenStack's containers are `openstack_start`, in [`steps/6-openstack/vars.yml`](../steps/6-openstack/vars.yml).

## How the signal travels

1. **The button** asks Debian, on the lab host, to shut down.
2. **Proxmox VE** asks the virtual machines to shut down, group by group, and waits for each group.
3. **`compute`** first shuts down the instances, and waits for them.
4. **In each virtual machine**, systemd, which manages the services of Linux, stops the containers: OpenStack's, in the reverse order of its start, Ceph's, or those of monitoring and Keycloak.
5. **The lab host** turns off.

At start, the same path in reverse. The instances that were running start again.

| Group | Time to shut down, at most | Wait before the next group starts |
|---|---|---|
| `monitoring`, `identity` | 2 minutes | none |
| Ceph | 3 minutes | 1 minute |
| `controller` | 3 minutes | 2 minutes |
| `compute`, with its instances | 7 minutes | none |

A virtual machine that takes longer is cut off. An instance has 5 minutes.

The order and these times are `power_order`, in [`common/vars.yml`](../common/vars.yml).

## Kubernetes

The nodes of Kubernetes are instances: they shut down and start with the other instances. Each node first stops its pods, which have a minute (`kubernetes_shutdown`, in [`steps/7-kubernetes/vars.yml`](../steps/7-kubernetes/vars.yml)).

After a start, the ended pods stay listed, and a volume can take a few minutes to move to another node. You can find more in the [“Stops and restarts” section of Kubernetes](../steps/7-kubernetes/README.md#stops-and-restarts).

## Check

After a start:

- Grafana shows no problem. Give it ten minutes. You can find how to open it in the [“Check” section of Monitoring](../steps/4-monitoring/README.md#check).
- To see what happened during the last shutdown, on the lab host:

  ```sh
  ssh -F deploy_data/lab/ssh/config <lab host address> sudo journalctl -b -1 -u pve-guests
  ```

---

Next: [Security](security.md)
