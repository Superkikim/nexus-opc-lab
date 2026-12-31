# Security

How the lab is protected: the best that stays simple, for a lab on a home network.

## In short

- **From your local network,** you can open the web pages, and connect to the lab host over SSH with the lab's key. Someone who adds a route on their computer also reaches OpenStack's API and the instances. A firewall blocks the rest.
- **Every web page** is encrypted, and asks for a password.
- **The passwords and keys you may need** are in a vault on your computer. Some keys are also plain files next to it: **whoever has the data directory controls the lab.**
- **Inside the lab,** the parts trust each other more: run only instances you trust. You can find why in the [“The limits” section](#the-limits) below.

## Access

### Who can sign in

| Account | SSH | Web pages | Lab host's keyboard and screen |
|---|---|---|---|
| `labadmin`, for every day | No | All, through [single sign-on](../steps/3-single-sign-on/README.md) | No |
| `opc`, the administrator of the lab host | With the lab's key only | Some, with a password for each, for the day single sign-on is down. You can find which in the [“Get in without single sign-on” section of Single sign-on](../steps/3-single-sign-on/README.md#get-in-without-single-sign-on) | With its password |
| `root` | No | No | With its password, as a last resort |

`opc` becomes root with `sudo`, without password. To connect to the lab host:

```sh
ssh -F deploy_data/lab/ssh/config <lab host address>
```

The virtual machines also have an `opc` account, which only accepts the lab's key. SSH to them goes through the lab host.

### What your local network reaches

The virtual machines, Ceph and OpenStack are on the internal network, and the lab host is its router. It passes on only what is meant for people. Each web page has a port on the lab host's own address:

| Page | On the lab host | Passed on to |
|---|---|---|
| Grafana | 7140 | The `monitoring` virtual machine, 443 |
| Kubernetes (Headlamp) | 7145 | The cluster's front door, 443 |
| OpenStack | 7141 | Its public address, `10.77.0.10`, 443 |
| Keystone, OpenStack's accounts, for single sign-on | 7144 | OpenStack's public address, `10.77.0.10`, 7144 |
| Ceph | 8443 | `ceph1`, 8443 |
| Proxmox VE | 8006 | The lab host itself |
| Keycloak | 7143 | The `identity` virtual machine, 443 |

The ports 7140 to 7149 are not assigned by IANA, which keeps the list of known ports, and no common software uses them. Ceph keeps its own port: behind another one, single sign-on fails, as Ceph refuses the answer of Keycloak. They are in `web_pages`, in [`common/vars.yml`](../common/vars.yml), where the firewall and the report take them from.

`./nol` adds no route on your computer. Someone on your local network can add one themselves, to send their traffic for the internal network through the lab host. The firewall then lets through these only:

| What | Where | Ports |
|---|---|---|
| Grafana | The `monitoring` virtual machine | 443 |
| OpenStack: web interface and API | Its public address, `10.77.0.10` | All |
| OpenStack's instances | Their floating IPs, `10.77.0.100` to `10.77.0.199` | All: their security groups filter |
| Ceph's web interface | `ceph1` and `ceph2` | 8443 |
| Keycloak | The `identity` virtual machine | 443 |
| Ping | Any address | |

The rest is blocked: OpenStack's own services and databases, Prometheus and Loki among others. In the other direction, the internal network reaches the local network and the Internet freely.

## Protection of the lab host

| What | How |
|---|---|
| Firewall | On the lab host itself, only SSH and Proxmox VE (web interface and consoles) are reachable, from the local network only. The lab host also answers ping, and gives the time to the internal network. What it passes on to the internal network is filtered too: see above. |
| Failed logins | After 5 failed logins to the web interface, the address is banned for 10 minutes. |
| Updates | Debian's security updates are installed every day. |

Proxmox VE is not updated automatically: choose when, in its web interface or with `sudo apt full-upgrade`.

The virtual machines and Kubernetes' nodes install no update by themselves. The **Updates** dashboard of Grafana shows what waits, security updates apart. You can find how to install them in the [“Update the servers” section of Workflow](workflow.md#update-the-servers).

## Protection of each service

### Keycloak

- It slows down who guesses passwords. Its database only answers Keycloak.
- Each service has its own *client* there, with its own secret: what it shows to ask who signs in. A client only sends browsers back to the pages of its service. It is created by the step that installs the service, so Keycloak only knows the services that exist.
- `labadmin` administers the accounts of the lab, the realm `lab`. Another account, `admin`, administers Keycloak itself, on the page `/admin/`, which is reachable like the rest. Its password is in the vault.
- Browsers reach Keycloak on the lab host's address, port 7143. The lab's servers call it on its own address inside the lab. Its certificate covers both. Proxmox VE accepts only the first one: a rule on the lab host passes its calls on to Keycloak.
- OpenStack and Proxmox VE trust its certificate, which `./nol` gives them.

### Proxmox VE

OpenTofu has its own account there, limited to virtual machines. Its token is in the data directory.

### Ceph

It has its own SSH key, to manage its virtual machines.

### OpenStack

Its web interface and API are encrypted.

### Monitoring

- **Grafana** is encrypted. Its own metrics, on the same port, ask for another password of the vault.
- **Prometheus and Loki** have no password. They only answer the lab host and the virtual machines, not OpenStack's instances.
- **Kubernetes' nodes** are instances, so they send their metrics and logs to another port, 9443. It is encrypted, asks for a password of its own, and only receives. A node taken over could add false data, not read the lab's.
- **The agent on each server** is not root, but can read every file there, without changing any: OpenStack's log files belong to its containers. On each node of Kubernetes, it holds a *token*, a password for programs, whose account may only read metrics. This token does not expire.
- **The live values** come from another program on each server, Telegraf, which is not root. It has its own account in Grafana, `live`, and checks Grafana's certificate. Only root can read its password there. Grafana lets no role lower than *Editor* send them: who becomes root on one of these servers could also change dashboards, and read the metrics and logs. This account is not in single sign-on, as only programs use it.
- **The collector on the lab host,** which describes its disks, their health and its network cards, runs as root, as listing LVM volumes and reading SMART require. It only reads, and writes one file. The serial numbers of the disks are not in it.
- **The list of the updates,** on each server, is made by a program that runs as root, as downloading the list of the packages requires. It installs nothing. Who can read the metrics sees which updates a server lacks.
- **The `monitoring` virtual machine** holds the password of OpenStack's `admin` once OpenStack is installed: its exporter, which reads the metrics of the cloud, needs an administrator to see all of it. It may also open Proxmox VE's web interface, to check that it answers.

### The installation

At the first installation, a step only receives the passwords of the steps up to its own. Ansible and Kolla-Ansible do not copy what their tasks receive, passwords included, to the servers' logs. `sudo` writes there each command it runs, so a password is never in the command: it goes through its standard input. Only root can read the installation logs on the servers.

## Passwords and keys

Those you may need are in [the vault](workflow.md#passwords-and-keys), which fills step by step, in the [data directory](workflow.md#where-your-data-goes) on your computer. The passwords that OpenStack's services use between themselves stay on `controller`. Some keys and access files are also there as plain files, because `ssh`, `openstack` and `./nol` use them. To protect them, keep this directory on an encrypted disk.

The password of the vault is in a plain file too, `secrets.json`, until you change it. During a run, `./nol` keeps it and the passwords in a temporary folder that only you can read, and removes it at the end.

## The limits

- **Instances are close to the lab's servers.** The firewall above filters the local network, not the instances: they are on the internal network. An instance can reach OpenStack's own services, Ceph and Keycloak's sign-in pages. Not all of them have a password: the metrics of OpenStack's database and queue have none (on the controller, ports 9104 and 15692). Run only instances you trust.
- **The lab's certificates are its own.** No known authority signs them, so your browser warns you the first time.
- **No disk encryption on the lab host:** it would ask for a passphrase at every start.
- **No two-factor authentication:** Proxmox VE has it. To turn it on, see *Datacenter > Permissions > Two Factor*.

---

Back to the [documentation](../README.md#documentation)
