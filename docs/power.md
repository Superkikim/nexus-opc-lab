# Power off and on

One command, or one button, turns the whole lab off, or on. Each part waits for what it needs.

## Turn it off

On your computer:

```sh
./nol shutdown
```

It stops everything in order, turns the lab host off, and waits until it no longer answers on the network. It cannot see the power itself: the lab host turns off within seconds after that. It is refused while a deployment runs.

You can also press the lab host's power button, **once**. Or, in the Proxmox VE web interface, choose *Shutdown* on the node. A screen plugged into the lab host shows what is being stopped.

It takes a few minutes.

**Do not hold the button:** that cuts the power, and nothing shuts down properly.

## Turn it on

On your computer:

```sh
./nol wake
```

It turns the lab host on through the network, then follows the start until the virtual machines run, the web pages answer and the alerts of the start are gone. You can also press the power button. Either way, everything starts by itself. Allow about ten minutes before using OpenStack.

`./nol wake` uses *Wake-on-LAN*: the network card stays awake while the rest is off, and starts the computer when it receives a special message, the *magic packet*.

- **Turn Wake-on-LAN on in the lab host's firmware.** You do this once. The installation sets up the Linux side.
- Your computer must be on the same network as the lab host: the message does not cross a router.

If the lab host stays off, press its power button: `./nol wake` keeps waiting, and follows the start.

## Restart it

In the Proxmox VE web interface, choose *Reboot* on the node, after a new kernel for example. Everything stops in order, then starts again. To follow the start, run `./nol wake` once the lab host is back.

## See how it is

```sh
./nol status
```

It shows whether the lab is on, the ID of its seed, its installed steps, its versions and its alerts. A red alert says that something is broken. An orange one, marked *(warning)*, says that all still works, but that you should look at it. Under each one: what it means, where to look and what to do. The seed is the USB key that the lab host was installed with. Your authenticator app shows the same ID: `nexus-seed: <ID>`.

## Reinstall it

To [reinstall the lab](workflow.md#reinstall-the-lab), someone has to be at the lab host, to type the code on its screen.

## The order

Each level needs those under it. The lab starts from the bottom, and stops from the top.

| Starts | Stops | What | Needs |
|---|---|---|---|
| 1 | 6 | The lab host: Proxmox VE and the network | Power |
| 2 | 5 | `monitoring`, `identity` | The lab host. They start first: one watches the others, the other lets you in. |
| 3 | 4 | Ceph: `ceph1`, `ceph2` and so on, one per HDD | The lab host |
| 4 | 3 | `controller`: OpenStack's services | Ceph, which holds the images and volumes |
| 5 | 2 | `compute` | The controller, and Ceph |
| 6 | 1 | OpenStack's instances | `compute`, and their disks in Ceph |

## Inside a virtual machine

A virtual machine that is on is not ready yet: its services need each other too. Each one starts only once what it needs answers, and stops before it. The waiting is done by the script [`lab-wait-for`](../common/files/wait-for), for ten minutes at most. A service that waits writes why in its log: `journalctl -u <service>`.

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

1. **`./nol shutdown`, or the button,** asks Debian, on the lab host, to shut down.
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
