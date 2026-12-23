# Security

How the lab is protected: the best that stays simple, for a lab on a home network.

## Access

| Account | SSH | Web interface | Lab host's console |
|---|---|---|---|
| `opc`, the administrator | With the lab's key only | With its password | With its password |
| `root` | No | No | With its password, as a last resort |

`opc` becomes root with `sudo`, without password.

For people, [single sign-on](steps/identity.md) adds `labadmin`: an administrator of every web interface and of Keycloak's `lab` realm, with its own password. It has no SSH access. The accounts above stay, for the day Keycloak is down.

The passwords are in [the vault](workflow.md#passwords-and-keys), in the [data directory](workflow.md#where-your-data-goes), with copies of the keys. The keys are also there as plain files: **whoever has this directory controls the lab host.**

To connect:

```sh
ssh -F local_resources/data/ssh/config <lab host address>
```

The virtual machines also have an `opc` account, which only accepts the lab's key.

The virtual machines, Ceph and OpenStack are on the internal network, and the lab host is its router. The local network reaches only what is meant for people: the lab's web pages. The lab host passes each one on from its own address, on a port of its own:

| Page | On the lab host | Passed on to |
|---|---|---|
| Grafana | 7140 | The `monitoring` virtual machine, 443 |
| Kubernetes (Headlamp) | 7145 | The cluster's front door, 443 |
| OpenStack | 7141 | Its public address, `10.77.0.10`, 443 |
| Keystone, for single sign-on | 7144 | OpenStack's public address, `10.77.0.10`, 7144 |
| Ceph | 8443 | `ceph1`, 8443 |
| Proxmox VE | 8006 | The lab host itself |
| Keycloak | 7143 | The `identity` virtual machine, 443 |

The ports 7140 to 7149 are not assigned by IANA, and no common software uses them. Ceph keeps its own port: behind another one, it refuses what Keycloak sends. They are in `web_pages`, in [`ansible/vars.yml`](../ansible/vars.yml), where the firewall and the report take them from.

Anyone on the local network can also add a route to the internal network, and then reaches, besides these pages:

| What | Where | Ports |
|---|---|---|
| Grafana | The `monitoring` virtual machine | 443 |
| OpenStack: web interface and API | Its public address, `10.77.0.10` | All |
| OpenStack's instances | Their floating IPs, `10.77.0.100` to `10.77.0.199` | All: their security groups filter |
| Ceph's web interface | `ceph1` and `ceph2` | 8443 |
| Keycloak | The `identity` virtual machine | 443 |

Ping also gets through, to any address. Nothing else of the internal network can be reached from the local network: not OpenStack's own services and databases, nor Prometheus and Loki. SSH to the virtual machines goes through the lab host. The internal network itself reaches the local network and the Internet freely.

`./deploy` adds no route on your computer.

Browsers reach Keycloak on the lab host's address, port 7143, and OpenStack's Keystone on port 7144. The lab's own servers do not go out to the lab host and back: they call Keycloak on its own address inside the lab, and Keystone's internal address. Keycloak's certificate covers both addresses. Only the lab host itself uses its own address, for Proxmox VE, which accepts only one: a rule passes it on to Keycloak.

**A limit of the lab:** this filter only applies to the local network. OpenStack's instances are on the internal network, next to the lab's servers. An instance can reach OpenStack's own services, Ceph and Keycloak's sign-in pages, and not all of them have a password: among them, the metrics of OpenStack's database and queue, on the controller, ports 9104 and 15692. Run only instances you trust.

OpenStack's web interface and API are encrypted. The password of `admin` is in the vault. OpenStack trusts Keycloak's certificate.

Grafana is encrypted, and its password is in the vault. Its own metrics, on the same port, ask for another password of the vault. Prometheus and Loki, which have no password, only answer the lab's servers: the lab host and the virtual machines, not OpenStack's instances. [Kubernetes](steps/kubernetes.md)' nodes, which are instances, send theirs to another port, 9443: it is encrypted, asks for a password of its own, and only accepts metrics and logs. Nothing can be read there: a node taken over could add false data, not read the lab's. The agent on each server is not root, but can read every file there, without changing any: OpenStack's log files belong to its containers. On the lab host, the collector that describes its disks and network cards runs as root, as listing LVM volumes requires: it only reads, and writes one file. To read the cluster's metrics, each node holds the token of an account that may only read them, which does not expire. Proxmox VE's web interface also answers the `monitoring` virtual machine, which checks that it does. The `monitoring` virtual machine holds the password of OpenStack's `admin`: the OpenStack exporter needs an administrator to see the whole cloud.

Ansible and Kolla-Ansible do not copy what their tasks receive, passwords included, to the servers' logs. Only root can read the installation logs on the servers.

Keycloak is encrypted. It slows down who guesses passwords. Its database only answers Keycloak. Its console for all realms, `/admin/`, is reachable like the rest: its user is `admin`, and its password is in the vault. Proxmox VE trusts Keycloak's certificate, which `./deploy` adds to the lab host's.

Ceph has its own SSH key, to manage its virtual machines. The password of its web interface is in the vault.

OpenTofu has its own account in Proxmox VE, limited to virtual machines. Its token is in the data directory.

## Protection

| What | How |
|---|---|
| Firewall | On the lab host itself, only SSH and Proxmox VE (web interface and consoles) are reachable, from the local network only. The lab host also answers ping. What it routes from the local network to the internal network is filtered too: see above. |
| Failed logins | After 5 failed logins to the web interface, the address is banned for 10 minutes. |
| Updates | Debian's security updates are installed every day. |

Proxmox VE is not updated automatically: choose when, in its web interface or with `sudo apt full-upgrade`.

## What is left out

- **Disk encryption:** it would ask for a passphrase at every start.
- **Two-factor authentication:** Proxmox VE has it. To turn it on, see *Datacenter > Permissions > Two Factor*.
