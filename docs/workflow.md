# Workflow

One command builds the lab on one machine, from bare metal to Kubernetes.

> **Status:** steps 0 to 4 are available. The others are planned.

```mermaid
flowchart TD
    subgraph you [You]
        A["Run ./deploy"] --> B["Boot the machine on the USB key"]
        B --> C["Type the approval code"]
    end
    subgraph auto [Automatic]
        D["Debian and Proxmox VE"] --> E["Virtual machines"]
        E --> F["Ceph"]
        F --> G["OpenStack"]
        G --> H["Monitoring"]
        H --> I["Kubernetes"]
    end
    C --> D
```

## Steps

| Step | What happens | Result |
|---|---|---|
| 0 | [Boot the machine](steps/boot.md) | The machine is reachable over SSH |
| 1 | [Install Debian and Proxmox VE](steps/debian-proxmox.md) | The Proxmox VE web interface answers |
| 2 | [Create the virtual machines](steps/virtual-machines.md) | Servers for Ceph and OpenStack |
| 3 | [Install Ceph](steps/ceph.md) | Storage |
| 4 | [Install OpenStack](steps/openstack.md) | A private cloud |
| 5 | [Install the monitoring](steps/monitoring.md) | One page shows how the lab is doing |
| 6 | Install Kubernetes | Applications can be deployed |

Steps without a link are not documented yet.

## Reach the lab

When it ends, `./deploy` shows the addresses of the lab's web pages. They are on the lab's own [network](architecture.md#network), to which it connects your computer. It may ask for your computer's password.

After your computer restarts, connect it again:

```sh
./deploy --connect
```

## If it stops

Run it again. It continues where it stopped:

```sh
./deploy
```

To start from scratch, with the USB key:

```sh
./deploy --reinstall
```

**This erases everything on the machine.**

## Where your data goes

Everything specific to your lab goes into one data directory: `local_resources/data` by default, ignored by Git.

To move it, create `local_resources/.env`:

```sh
DATA_DIR=/path/to/my-lab
```

**Keep this directory as long as the machine runs:** it holds its passwords and SSH keys, and what OpenTofu knows of its virtual machines.

For a second machine, use another data directory.

---

Next: [Boot the machine](steps/boot.md)
