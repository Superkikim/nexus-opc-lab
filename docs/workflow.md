# Workflow

One command builds the lab on one machine, from bare metal to Kubernetes (planned).

> **Status:** steps 0 to 6 are available. Step 7, Kubernetes, is planned.

```mermaid
flowchart TD
    subgraph you [You]
        A["Run ./deploy"] --> B["Boot the machine on the USB key"]
        B --> C["Type the approval code"]
        C --> C2["Confirm the installation"]
    end
    subgraph auto [Automatic]
        D["Debian and Proxmox VE"] --> E["Virtual machines"]
        E --> S["Single sign-on"]
        S --> F["Ceph"]
        F --> G["OpenStack"]
        G --> H["Monitoring"]
        H --> I["Kubernetes (planned)"]
    end
    C2 --> D
```

## Before you start

Your computer runs `./deploy`. It needs:

- [ ] macOS or Linux. Not Windows.
- [ ] `git`, `ssh` and `curl`
- [ ] `python3`, with its `venv` module (package `python3-venv` on Debian and Ubuntu)
- [ ] The right to use `sudo`: nexus-seed may ask for your password, to write the USB key
- [ ] Internet access
- [ ] A firewall that lets nexus-seed's receiver accept incoming TCP connections, on ports 49152 to 65535. On macOS, allow `python3` when asked.
- [ ] To stay on and awake during the whole run: turn off sleep

nexus-seed also needs a few tools. It offers to install them; on macOS, it needs [Homebrew](https://brew.sh). See [nexus-seed's installation](https://github.com/Superkikim/nexus-seed/blob/0.1.1/docs/installation.md).

The machine has its own checklist: see [step 0](steps/boot.md#before-you-start).

Get the lab:

```sh
git clone https://github.com/Superkikim/nexus-opc-lab
cd nexus-opc-lab
```

The first time, `./deploy` downloads nexus-seed, Ansible and OpenTofu into the project.

## Steps

| Step | What happens | Result |
|---|---|---|
| 0 | [Boot the machine](steps/boot.md) | The machine is reachable over SSH |
| 1 | [Install Debian and Proxmox VE](steps/debian-proxmox.md) | The Proxmox VE web interface answers |
| 2 | [Create the virtual machines](steps/virtual-machines.md) | Servers for Ceph and OpenStack |
| 3 | [Install single sign-on](steps/identity.md) | One account for every web interface |
| 4 | [Install Ceph](steps/ceph.md) | Storage |
| 5 | [Install OpenStack](steps/openstack.md) | A private cloud |
| 6 | [Install monitoring](steps/monitoring.md) | One page shows how the lab is doing |
| 7 | Install Kubernetes (planned) | Applications can be deployed |

Steps without a link are not documented yet.

## What it asks you

In this order:

1. The first time only: nexus-seed may offer to install its tools, then asks which USB key to erase. It may ask for your computer's password.
2. The first time only: scan the QR code with your authenticator app.
3. Boot the machine on the USB key: choose it in the firmware's boot menu, often with F11 or F12.
4. Type the code from your app on the machine.
5. Read the machine report, then press Enter to install Debian.
6. Only if the disks hold data: it lists them, then you type `ERASE`. This conversation is not recorded; your answers are written in the log.

After the confirmation, nothing is asked until the end. A first run takes about an hour, mostly for OpenStack and Ceph. It depends on the machine and the Internet connection.

## What it shows

Each step has a title, `STEP 4/6: Ceph` for example. Under it, each task shows the time it started, and its results:

```
18:47:38 TASK [Look for the cluster]
-----------------------------------
         changed: [ceph1]
```

Only what **changed**, **failed** or **warns** is shown. A task that finds everything in order shows its title and nothing else. To see every result, run `./deploy --verbose`.

When it ends, `./deploy` shows a report:

- success or failure, and what failed
- when it started and ended, and how long each step took
- the number of errors and of warnings, and the warnings themselves
- where the log and the page of the run are
- after a success, the lab's web pages, and how to reach the machine

It then opens the **page of the run** in your browser. To open the page of a run later, whatever its result:

```sh
./deploy --report
```

It lists the runs, and opens the one you choose: the last one by default. No lab is needed.

## The log and the page

Everything `./deploy` shows, from step 1, is also kept: in `logs`, in the [data directory](#where-your-data-goes). Each run has its own folder, which says how it ended:

```
local_resources/data/logs/
  2026-12-11_10-52-03_FAILED/
  2026-12-11_18-46-54_SUCCESS/
    report.html     the page of the run
    console.log     what was shown, as text
    events.jsonl    every event of the run, one per line, with its time
    services.json   the lab's web pages, as they were
  latest            the last run
  runs.js           the list of the runs, for the pages
```

The page is one file: it has its data inside, needs no server, and works offline. Its menu in the top right leads to the other runs. It has three tabs:

| Tab | What it shows |
|---|---|
| Lab | Cards for the lab's web pages: click to open one. Each tells its user, and the entry of [the vault](#passwords-and-keys) that holds its password. Links to download KeePassXC. |
| Report | Duration, errors, warnings and changes; each step with its duration, and what failed or warned. |
| Log | Two views: the events, in a table that scrolls, filtered by step, machine or status and searched; or the console text, searched. |

`console.log` starts with the commit of the code that ran. `events.jsonl` has everything, `--verbose` or not: each step, each task, and its result on each machine.

None of these files holds a password, but they hold your network's addresses: they stay in the data directory, which Git ignores.

The USB key's step is not in them: it shows a QR code. Neither is what you are asked before the installation, the disks to erase: deploy writes your answers at the top of the log, as the first lines of step 1.

## Reach the lab

The lab's web pages are on the machine's own address, each on its own port. **Nothing is added on your computer:** open them in a browser, and accept their certificates, which are the lab's own.

| Page | Address | Account |
|---|---|---|
| Proxmox VE | `https://<machine address>:8006` | `opc` |
| Grafana | `https://<machine address>:7140` | `opc` |
| OpenStack | `https://<machine address>:7141` | `admin` |
| Ceph | `https://<machine address>:8443` | `opc` |
| Keycloak | `https://<machine address>:7143/admin/lab/console/` | `labadmin` |

Every page also accepts `labadmin`, through [single sign-on](steps/identity.md). The accounts above stay, for the day it is down.

The report gives these addresses, with the machine's own, and the entry of [the vault](#passwords-and-keys) that holds each password. SSH to the virtual machines goes through the machine: see [Security](security.md#access).

Some things are not reachable this way: OpenStack's command line and API from your computer, the console of an instance, and what runs in the instances. For these, open a tunnel through the machine, which only lasts as long as the command runs:

```sh
ssh -F local_resources/data/ssh/config -D 1080 -N <machine address>
```

Then tell the application to use `localhost:1080` as a SOCKS proxy: a browser, or `https_proxy=socks5h://localhost:1080` for a command.

## Turn it off and on

Press the machine's power button, once. The lab shuts down in order. Press it again to start it: everything comes back by itself.

See [Power off and on](power.md).

## Waits and downloads

A wait is not a bare time limit. It shows what is still missing, and asks for a stale state to be read again. It stops early when waiting is useless, such as a container that restarts again and again, or when nothing changes for a few minutes. It then writes what it saw, and the logs of the service, in the log of the run.

A download that fails is tried again a few times.

The limits are next to each wait, in the playbooks of `ansible/`, and the mechanism is [`ansible/templates/watch.sh.j2`](../ansible/templates/watch.sh.j2).

## If it stops

Run it again. It continues where it stopped:

```sh
./deploy
```

To find out why it stopped:

- The [report](#what-it-shows) names the step and the task that failed.
- Ansible shows the error, above the report. It is also in the [log](#the-log). For a long task, `./deploy` also shows the last lines of its log.
- The full log of the long tasks is `/var/log/lab-install.log`, on the server that ran the task: the machine or a virtual machine. Only root reads it. For example, on `ceph1`:

  ```sh
  ssh -F local_resources/data/ssh/config ceph1 sudo tail -n 50 /var/log/lab-install.log
  ```

- For OpenStack, the full log of Kolla-Ansible is `/var/log/kolla-ansible.log`, on `controller`:

  ```sh
  ssh -F local_resources/data/ssh/config controller sudo tail -n 50 /var/log/kolla-ansible.log
  ```

To start from scratch, with the USB key:

```sh
./deploy --reinstall
```

**This erases everything on the machine.**

Then boot the machine on the USB key again: choose it in the firmware's boot menu, as the machine now starts on its SSDs first. The same USB key and app code work again.

## Passwords and keys

`./deploy` puts every password and key of the lab in one **vault**, a KeePass database: `vault.kdbx`, in the [data directory](#where-your-data-goes). Open it with [KeePassXC](https://keepassxc.org/download/) ([Windows](https://keepassxc.org/download/#windows), [Linux](https://keepassxc.org/download/#linux), [macOS](https://keepassxc.org/download/#mac)).

Its password is `vault_password` in `secrets.json`, next to it. It is the only password `./deploy` gives you.

| In the vault | What |
|---|---|
| Top | [Single sign-on](steps/identity.md), the account to use |
| Rescue accounts | The account of each service, for the day single sign-on is down |
| Internal, never typed | What the services use between themselves |
| Keys and files | The lab's SSH key, OpenStack's and OpenTofu's access, the keys of the USB key |

**Change the vault's password** in KeePassXC if you wish: `./deploy` then asks for it, and `secrets.json` no longer keeps it. If you lose it, you lose the lab's passwords: install it again, with another data directory.

Changing a password in the vault does not change it in the service. You can add your own entries: `./deploy` leaves them alone.

**A limit of the lab:** the vault does not protect the whole data directory. The SSH key, `clouds.yaml` and OpenTofu's token are still there as plain files, as `ssh`, `openstack` and `./deploy` use them.

## Where your data goes

Everything specific to your lab goes into one data directory: `local_resources/data` by default, ignored by Git.

To move it, create `local_resources/.env`:

```sh
DATA_DIR=/path/to/my-lab
```

In the commands of this documentation, `local_resources/data` stands for your data directory: if you moved it, use its path instead.

**Keep this directory as long as the machine runs:** it holds its vault and SSH keys, and what OpenTofu knows of its virtual machines. Its `logs` are the history of your runs.

For a second machine, use another data directory.

---

Next: [Boot the machine](steps/boot.md)
