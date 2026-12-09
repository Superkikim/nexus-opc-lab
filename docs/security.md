# Security

How the lab is protected: the best that stays simple, for a lab on a home network.

## Access

| Account | SSH | Web interface | Machine's console |
|---|---|---|---|
| `opc`, the administrator | With the lab's key only | With its password | With its password |
| `root` | No | No | With its password, as a last resort |

`opc` becomes root with `sudo`, without password.

The key and the passwords are in the [data directory](workflow.md#where-your-data-goes): **whoever has it controls the machine.**

To connect:

```sh
ssh -F local_resources/data/ssh/config 192.168.1.50
```

The virtual machines also have an `opc` account, which only accepts the lab's key.

The virtual machines, Ceph and OpenStack are on the lab's own network. The machine is its router, and does not filter: **anyone on the local network can reach it by adding a route.** SSH keys and passwords protect what is there.

OpenStack's web interface and API are encrypted. The password of `admin` is in the data directory.

Grafana is encrypted, and its password is in the data directory. Prometheus and Loki, which have no password, only answer to the lab's network. The agent on each server can read all its logs, but is not root. Ansible and Kolla-Ansible do not copy what their tasks receive, passwords included, to the servers' logs.

Ceph has its own SSH key, to manage its virtual machines. The password of its web interface is in the data directory.

OpenTofu has its own account in Proxmox VE, limited to virtual machines. Its token is in the data directory.

## Protection

| What | How |
|---|---|
| Firewall | On the machine itself, only SSH and Proxmox VE (web interface and consoles) are reachable, from the local network only. The machine also answers to ping. |
| Failed logins | After 5 failed logins to the web interface, the address is banned for 10 minutes. |
| Updates | Debian's security updates are installed every day. |

Proxmox VE is not updated automatically: choose when, in its web interface or with `sudo apt full-upgrade`.

## What is left out

- **Disk encryption:** it would ask for a passphrase at every start.
- **Two-factor authentication:** Proxmox VE has it. To turn it on, see *Datacenter > Permissions > Two Factor*.
