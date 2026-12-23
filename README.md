# nexus-opc-lab

**Nexus Open Private Cloud lab**: a private cloud on a single physical lab host, built only with open source software.

One command, `./deploy`, goes from bare metal to a Kubernetes cluster ready to run applications.

![Architecture](docs/architecture.svg)

## Quickstart

### What you need

**A lab host dedicated to the lab. The disks it uses are erased.**

| The lab host | Minimum | Recommended |
|---|---|---|
| CPU | 8 cores, x86-64-v3 (most CPUs since 2015), with virtualization | 16 cores |
| Memory | 96 GB | 128 GB |
| SSDs | At least two, each 500 GB or larger. Additional ones are offered for Ceph's `fast` storage; if you decline, they are not touched | |
| HDDs | At least three. All are used; each one above three needs about 4 GB more memory | |
| Network | A cable to a local network with DHCP and Internet access | |
| Firmware (BIOS/UEFI) | UEFI boot on, Secure Boot off, virtualization on | |
| For the installation | A screen and a keyboard | |

**Your computer**, a separate one on the same network:

- macOS or Linux (not Windows)
- `git`, `ssh`, `curl`
- Python **3.13 or later**, with its `venv` module (`python3-venv` on Debian). Check with `python3 --version`: the one macOS provides is too old
- On macOS: [Homebrew](https://brew.sh), which also gives a recent Python (`brew install python`)
- `sudo` rights, to write the USB key
- Internet access
- A firewall that accepts incoming TCP connections on ports 49152 to 65535
- Sleep turned off during the installation

**And:** a USB key that can be erased, and an [authenticator app](docs/getting-started.md#requirements) on your phone.

### 1. Get the lab

```sh
git clone https://github.com/Superkikim/nexus-opc-lab
cd nexus-opc-lab
./deploy
```

The first time, `./deploy` downloads its tools into the project.

The lab host takes the address your DHCP server gives it: reserve it there. To set a fixed one instead, run `./deploy --ip <free address>`.

### 2. Make the USB key

`./deploy` starts [nexus-seed](https://github.com/Superkikim/nexus-seed):

1. If tools are missing, it offers to install them: answer `y`. `sudo` may ask for your password.
2. Plug the USB key into your computer, and choose it. **It is erased:** check its name and size, then answer `y`.
3. When the key is written, press **Enter** to eject it.
4. It shows a QR code: scan it with your authenticator app, then answer `y`. It is shown only once.

It then waits for the lab host: leave it running.

On macOS, allow `python3` to accept incoming connections.

### 3. Boot the lab host

1. Plug the USB key into the lab host and turn it on.
2. Choose the key in the firmware's boot menu (often F11 or F12).
3. At `Approval code:`, type the code of your app.

The lab host shows `APPROVED`. Leave the key plugged in until Debian is installed.

### 4. Confirm

On your computer:

1. Read the **lab host report**: it says whether the lab host meets the requirements.
2. Press **Enter** to install Debian.
3. If the disks hold data, type `ERASE`.

Nothing else is asked. A first run takes a bit over an hour, depending on the lab host and the Internet connection.

**If it stops, run `./deploy` again:** it continues where it stopped. See [If it stops](docs/workflow.md#if-it-stops).

### 5. Sign in

The run ends with `nexus-opc-lab: SUCCESS`, the addresses of the web pages, and a report that opens in your browser.

1. The passwords are in `deploy_data/lab/vault.kdbx`. Open it with [KeePassXC](https://keepassxc.org/download/). Its password is `vault_password`, in `deploy_data/lab/secrets.json`.
2. The first entry is `labadmin`: it signs in to every web page.
3. Open a page and accept its certificate, which is the lab's own.

| Page | Address | To sign in |
|---|---|---|
| Grafana | `https://<lab host address>:7140` | **Sign in with single sign-on** |
| Kubernetes (Headlamp) | `https://<lab host address>:7145` | **Sign in** |
| OpenStack | `https://<lab host address>:7141` | Choose **Single sign-on** |
| Ceph | `https://<lab host address>:8443` | Automatic |
| Proxmox VE | `https://<lab host address>:8006` | Choose the realm **sso** |
| Keycloak (accounts) | `https://<lab host address>:7143/admin/lab/console/` | `labadmin` |

### 6. Check

Open Grafana, `https://<lab host address>:7140`. The lab is fine when no dot on the **Lab** dashboard is orange or red. Right after a start, give it ten minutes.

### 7. Turn it off and on

Press the lab host's power button **once**: the lab shuts down in order. Press it again to start it: everything comes back by itself. See [Power off and on](docs/power.md).

**Keep `deploy_data/lab` as long as the lab exists:** it holds its passwords, its keys and its state.

**To get a newer version of the lab,** see [Update an installed lab](docs/workflow.md#update-an-installed-lab).

## Documentation

| Page | Content |
|---|---|
| [Workflow](docs/workflow.md) | The deployment step by step, logs, passwords, troubleshooting |
| [Architecture](docs/architecture.md) | Layers, hardware, storage, network |
| [Power off and on](docs/power.md) | Start and stop order |
| [Security](docs/security.md) | How the lab host is protected |
| [Decisions](docs/decisions.md) | Why the lab is built this way |

The steps: [0. Boot](docs/steps/boot.md) · [1. Debian and Proxmox VE](docs/steps/debian-proxmox.md) · [2. Virtual machines](docs/steps/virtual-machines.md) · [3. Single sign-on](docs/steps/identity.md) · [4. Ceph](docs/steps/ceph.md) · [5. OpenStack](docs/steps/openstack.md) · [6. Monitoring](docs/steps/monitoring.md) · [7. Kubernetes](docs/steps/kubernetes.md)

## Built with

- [Debian](https://www.debian.org) and [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment)
- [Ceph](https://ceph.io)
- [OpenStack](https://www.openstack.org), installed with [Kolla-Ansible](https://docs.openstack.org/kolla-ansible/latest/)
- [Keycloak](https://www.keycloak.org), with [PostgreSQL](https://www.postgresql.org)
- [OpenTofu](https://opentofu.org) and [Ansible](https://www.ansible.com)
- [Kubernetes](https://kubernetes.io), with [containerd](https://containerd.io), [Cilium](https://cilium.io), [Helm](https://helm.sh), [Headlamp](https://headlamp.dev) and the [OpenStack provider](https://github.com/kubernetes/cloud-provider-openstack)
- [nginx](https://nginx.org)
- [Prometheus](https://prometheus.io), [Loki](https://grafana.com/oss/loki/), [Grafana](https://grafana.com/oss/grafana/) with its [Business Text](https://grafana.com/grafana/plugins/marcusolsson-dynamictext-panel/) plugin, [Alloy](https://grafana.com/docs/alloy/latest/), the [Blackbox exporter](https://github.com/prometheus/blackbox_exporter) and [kube-state-metrics](https://github.com/kubernetes/kube-state-metrics)
- [nexus-seed](https://github.com/Superkikim/nexus-seed)
- [KeePass](https://keepass.info)'s format for the vault, with [pykeepass](https://github.com/libkeepass/pykeepass)

Exact versions are pinned in the code, mostly in [`ansible/vars.yml`](ansible/vars.yml).

## License

[MIT](LICENSE)
