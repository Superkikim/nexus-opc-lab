# Workflow

How to use `./nol` once you know the lab: its commands, how to follow a run, find out why it stopped, update the lab, reach it and find its passwords. You can find how to install the lab for the first time on the [Getting started page](getting-started.md).

| You want to | See |
|---|---|
| Use the menu, or type a command | [The commands](#the-commands) |
| Know what a run does | [What a run does](#what-a-run-does) |
| Read what it shows | [What it shows](#what-it-shows), [The log and the pages](#the-log-and-the-pages) |
| Repair a run that stopped | [If it stops](#if-it-stops) |
| Continue, or apply a change | [Run it again](#run-it-again) |
| Erase the lab and start over | [Reinstall the lab](#reinstall-the-lab) |
| Get a newer version of the lab | [Update the lab](#update-the-lab) |
| Install Debian's updates | [Update the servers](#update-the-servers) |
| Open a page or run a command | [Reach the lab](#reach-the-lab) |
| Find a password | [Passwords and keys](#passwords-and-keys) |
| Know what to keep, and where it is | [Where your data goes](#where-your-data-goes) |

To turn the lab off and on, you can find the steps on the [Power off and on page](power.md).

## The commands

Everything goes through one program, `./nol`, in the folder of the lab. Alone, it opens a menu:

```sh
./nol
```

The menu shows where the lab stands, and only offers what this state allows. For an installed lab that is on:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 nexus-opc-lab                                ● ON   <lab host address>
 Last deployment: 8 steps of 8. No alert.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

 ❯ Apply changes  Bring the lab up to your code. Nothing is erased
   Status         See the steps, the versions and the alerts
   Report         Open the report of a run in the browser

   Restart        Restart the lab host, and follow it until all is ready
   Shutdown       Stop everything in order, and turn the lab host off

   Reinstall      ERASE the lab, and install a new one

   Help           Show the commands
   Quit           Leave the menu

 ↑ ↓ to move, → for options, Enter to choose
 Same as: ./nol deploy
```

- Move with the arrows, or with the first letter of a line. Choose with Enter.
- The first line of an installed lab that is on is **Apply changes**. It is **Install** without a lab, and **Continue** if the installation stopped. All three run `./nol deploy`, which does what the lab needs. The right arrow shows its options.
- `q` leaves the menu.
- The last line shows the command that does the same.

**Shutdown** and **Restart** ask you to confirm in the menu. Typed as commands, they do not ask, so they work in a scheduled task. Without a terminal, `./nol` alone shows the help. A command can also run without a question: see [Answer in advance](#answer-in-advance).

| Command | What it does |
|---|---|
| `./nol deploy` | Install the lab, continue an installation that stopped, or apply your changes to an installed lab, which it does not erase. If the lab is off, it turns it on first, and waits until everything is ready. |
| `./nol reinstall` | Erase the lab, and install a new one, with the same USB key. You type ERASE before the disks are erased, unless you give --erase. |
| `./nol wake` | Turn the lab host on through the network, and follow its start until everything is ready. |
| `./nol shutdown` | Stop everything in order, turn the lab host off, and wait until it no longer answers. Refused while a deployment runs. |
| `./nol restart` | Restart the lab host, and follow its start until everything is ready. Refused while a deployment runs. |
| `./nol status` | Show whether the lab is on, its installed steps, its versions and its alerts. It changes nothing. |
| `./nol report` | Ask which run, then open its report in the browser. |
| `./nol help` | Show this help. --help does the same, also after a command. |

| Option | Of | What it does |
|---|---|---|
| `--ip ADDRESS` | `deploy`, `reinstall` | Fixed address of the lab host: a free one of the local network, that its DHCP server does not assign. Remembered for the next runs. By default, the address received from DHCP, to reserve on the DHCP server. |
| `--name NAME` | `deploy`, `reinstall` | Name of the lab host, set when it is installed. Remembered for the next runs. By default, nexus-opc-lab. |
| `--verbose` | `deploy`, `reinstall` | Show the result of every task, not only what changed, failed or warns. |
| `--new-seed` | `reinstall` | Make a new USB key, with a new code to scan. The current key stops working. |
| `--erase` | `deploy`, `reinstall` | Erase the disks to use without asking. They are still listed. |
| `--extra-ssds ANSWER` | `deploy`, `reinstall` | yes or no: whether Ceph uses the additional SSDs, which are then erased. Otherwise, it is asked. |
| `--vault-password-file FILE` | `deploy`, `reinstall` | File whose first line is the password of the vault, if you changed it. Otherwise, it is asked. |
| `--last` | `report` | Open the report of the last run, without asking which one. |

Only one of `deploy`, `reinstall`, `shutdown` and `restart` works at a time. A second one is refused, and names the first. `wake`, `shutdown` and `restart` are explained on the [Power off and on page](power.md).

## What a run does

A *run* is one `./nol deploy` or `./nol reinstall`. You boot and approve the lab host, and the run does the rest, one layer after the other:

```mermaid
flowchart TD
    subgraph you [You]
        A["Run ./nol deploy"] --> B["Boot the lab host on the USB key"]
        B --> C["Type the approval code"]
        C --> C2["Confirm the installation"]
    end
    subgraph auto [Automatic]
        D["Debian and Proxmox VE"] --> E["Virtual machines"]
        E --> S["Single sign-on"]
        S --> F["Monitoring"]
        F --> G["Ceph"]
        G --> H["OpenStack"]
        H --> I["Kubernetes"]
    end
    C2 --> D
```

Booting the lab host is step 0, and each automatic box is a step too. You can find the page of each step in the [“The steps” section of the README](../README.md#the-steps). A first run takes about an hour, depending on your hardware and Internet bandwidth, mostly for OpenStack, Ceph and Kubernetes.

### What it asks you

On an installed lab, `./nol deploy` asks nothing. To install a lab, it asks:

1. The first time only: which USB key to erase, then to scan a QR code with your authenticator app. You can find more on the [Boot the lab host page](../steps/0-boot/README.md).
2. On the lab host: the code from your app.
3. Only if there are additional SSDs: whether Ceph should use them.
4. It lists the disks to use. If they hold data, you type `ERASE`. If they hold none, you press Enter.

A question is framed, in color, and waits after `>`. The page in your browser then says **Your turn**. While the lab host starts on the USB key, the page says what is waited for: the start, then your code. Your answers are written in the log.

After the confirmation, nothing is asked until the end, unless you [change the password of the vault](#use-the-vault-during-a-run) meanwhile.

### Answer in advance

An option can answer each question of `./nol`. What an option answers is not asked. The rest is asked in the terminal, and without a terminal, the run stops and names the option that is missing.

| Question | Option |
|---|---|
| Erase these disks, or install on these empty ones? | `--erase` |
| Add the additional SSDs to Ceph? | `--extra-ssds yes` or `--extra-ssds no` |
| The password of the vault, if you changed it | `--vault-password-file FILE` |
| Which run, for `./nol report` | `--last` |

For example, to reinstall the lab without a question in the terminal:

```sh
./nol reinstall --erase --extra-ssds no
```

**`--erase` erases the disks without a last look at the list.** On an installed lab, `./nol deploy --erase` still erases nothing: only an installation does.

Two things always need you: making a USB key, and typing the code of your app on the lab host. This code proves that someone is in front of the right machine.

Keep the file of the vault's password private: `chmod 600 <file>`. The password is not an option itself, because the list of processes would show it.

## What it shows

A run shows in two places: a page in your browser, to follow it, and the terminal, with the details.

### The page that follows the run

Once a run has nothing more to ask in the terminal, it opens a page in your browser. On an installed lab, this is at once. Before an installation, this is when the USB key is made, or while the lab host starts on it. The page updates by itself: keep it open, the same page shows how the run ended. It needs no server and works offline. Its address does not change: `deploy_data/lab/logs/live.html`. Without a terminal, in a scheduled task for example, the page is written but not opened.

It shows:

| Part | What |
|---|---|
| On top | Where the run stands: the step being installed, **Your turn** when the terminal asks a question, what failed, or that nothing was heard from `./nol` for a while |
| **Start here** | Once [the vault](#passwords-and-keys) is made: where it is, and where its password is |
| **The lab's pages** | A card for each web page of the lab, with its address and the account to sign in with. A card opens once its step is ready |
| **Steps** | All of them: to come, in progress with the task running now, ready, failed, or installed before. The first one holds **Your choices**: the command, chosen in the menu or typed, and your answers. After an installation, it also holds the report of the lab host |

While it runs, you can open each web page as soon as its card is ready, and watch Grafana fill. **Look, but change nothing before the end:** no password, no setting.

### The terminal

Each step has a title, `STEP 5/7: Ceph` for example. Under it, each title says which tool is working, with that tool's own words: **OpenTofu creates** the virtual machines and the instances of Kubernetes, **Ansible configures** them, and the lab host too.

```
18:47:38 ANSIBLE TASK [Look for the cluster]
-------------------------------------------
         changed: [ceph1]

18:52:02 TOFU APPLY [Instances of Kubernetes]
---------------------------------------------
         Plan: 31 to add, 0 to change, 0 to destroy.
         openstack_compute_instance_v2.node["control-1"]: Creating...
         openstack_compute_instance_v2.node["control-1"]: Creation complete after 34s
```

For Ansible, only what **changed**, **failed** or **warns** is shown. A task that finds everything in order shows its title and nothing else. To see every result, run `./nol deploy --verbose`. For OpenTofu, each resource it creates, changes or destroys is shown.

When a run ends, `./nol` shows a report:

- success or failure, and what failed
- when it started and ended, and how long each step took
- the number of errors and of warnings, and the warnings themselves
- where the log and the report page of the run are
- after a success, the lab's web pages, and how to reach the lab host

For example, its beginning:

```
==============================================================================
  nexus-opc-lab: SUCCESS
==============================================================================

  Started    2026-01-15 18:30:00
  Finished   2026-01-15 19:35:00
  Duration   1 h 05 min
  Errors     0
  Warnings   0
  Log        …/deploy_data/lab/logs/2026-01-15_18-30-00_SUCCESS/console.log
  Page       …/deploy_data/lab/logs/2026-01-15_18-30-00_SUCCESS/report.html

  Step                      Duration   Status   Changes, by tool
  Boot on the USB key          6 min   ok       Ansible 1
  Debian and Proxmox VE       10 min   ok       Ansible 45
  Virtual machines             3 min   ok       Ansible 11, OpenTofu 10
  Single sign-on               2 min   ok       Ansible 13
  Monitoring                   3 min   ok       Ansible 86
  Ceph                         7 min   ok       Ansible 21
  OpenStack                   25 min   ok       Ansible 27
  Kubernetes                   9 min   ok       Ansible 71, OpenTofu 31
```

Each run also has its own **report page**, which stays as it is. To open the one of a run, whatever its result:

```sh
./nol report
```

It lists the runs, and opens the one you choose: the last one by default. No lab is needed.

### Waits and downloads

A wait shows the stage it is at, such as `Keycloak 2/4`. If it fails, the message names the stage and shows the logs of what is stuck. A download that fails is tried again, five times in all.

If a service of the Internet still does not answer, the report and the page name it, with what it said:

```
  quay.io, on the Internet, did not answer as it should: HTTP 503, Service
  Unavailable.
  Before you run ./nol deploy again, check on the Internet that this service is
  available. If it is, check your Internet connection.
```

The lab is not the cause then, and running it again before the service is back stops at the same place. Many services have a status page: search for the name of the service with “status”.

## The log and the pages

Everything a run shows, from step 1, is also kept: in `logs`, in the [data directory](#where-your-data-goes). Each run has its own folder, which says how it ended:

```
deploy_data/lab/logs/
  live.html         the page that follows a run
  live.js           what it shows, written again as the run goes on
  live-log/         its log, in parts
  2026-12-11_10-52-03_FAILED/
  2026-12-11_18-46-54_SUCCESS/
    report.html     the report page of the run
    console.log     what was shown, as text
    events.jsonl    every event of the run, one per line, with its time
    services.json   the lab's web pages, as they were
    page.json       the steps, for the pages
  latest            the last run
  runs.js           the list of the runs, for the pages
```

The report page is one file: it has its data inside, needs no server, and works offline. The page that follows a run and the report pages look the same: the menu in the top right leads to the other runs, and they have three tabs:

| Tab | What it shows |
|---|---|
| Lab | **Start here**, the cards of the lab's web pages, and the steps, as in [the page that follows the run](#the-page-that-follows-the-run). |
| Report | Duration, errors, warnings and changes; each step with its duration and the changes each tool made; what failed or warned. |
| Log | Two views: the events, in a table that scrolls, filtered by step, tool, host or status and searched; or the console text, searched. |

`console.log` starts with the commit of the code that ran. `events.jsonl` has everything, `--verbose` or not: each step, when it starts and when it is done, each question and your answer, each task of Ansible and its result on each host, and each resource OpenTofu created, changed or destroyed.

None of these files holds a password, but they hold your network's addresses: they stay in the data directory, which Git ignores.

What step 0 shows is not in `console.log`, as it has a QR code: the log starts with your choices, then step 1. A run that stops before step 1 installed nothing, and leaves no folder: only `live.html` shows how it ended.

## If it stops

Run it again: it continues where it stopped. The report and the page name the command to type. It is `./nol deploy`, or `./nol reinstall` if the lab to reinstall is not erased yet.

To find out why it stopped:

- The page in your browser and the report in the terminal name the step and the task that failed. You can find an example of the report in [“The terminal” section](#the-terminal).
- If they name a service of the Internet, the lab only waits for it. You can find what to do in the [“Waits and downloads” section](#waits-and-downloads).
- Ansible shows the error, above the report. It is also in the [log](#the-log-and-the-pages). For a long task, `./nol` also shows the last lines of its log.
- The full log of the long tasks is `/var/log/lab-install.log`, on the server that ran the task: the lab host or a virtual machine. Only root reads it. For example, on `ceph1`:

  ```sh
  ssh -F deploy_data/lab/ssh/config ceph1 sudo tail -n 50 /var/log/lab-install.log
  ```

- For OpenStack, the full log of Kolla-Ansible is `/var/log/kolla-ansible.log`, on `controller`:

  ```sh
  ssh -F deploy_data/lab/ssh/config controller sudo tail -n 50 /var/log/kolla-ansible.log
  ```

## Run it again

```sh
./nol deploy
```

It does what the lab needs, and never erases an installed lab:

| The lab | What `./nol deploy` does |
|---|---|
| Not installed | Installs it |
| Its installation stopped | Continues where it stopped |
| Installed | Applies your changes, to the Ansible files for example. It asks nothing |
| Off | Turns it on, waits until everything is ready, then does the same |

To turn the lab host on, it uses [Wake on LAN](power.md#turn-it-on). If the lab host started less than 15 minutes ago, it also waits for the virtual machines, the web pages and the alerts of the start, as `./nol wake` does. What still does not start does not stop it: running it again may repair that.

## Reinstall the lab

```sh
./nol reinstall
```

It erases the lab, and installs a new one, with the same USB key. The only confirmation is to type `ERASE`, once the disks are known. Without a terminal, [`--erase`](#answer-in-advance) confirms it. The passwords, keys and state of the lab go with it, and the new lab has its own. The options and the logs stay.

An installed lab host starts on its SSDs first. `./nol` restarts it on the USB key, for this time only: at once if the key is in it, otherwise as soon as you put the key in. If the lab host does not answer, or if you prefer to do it yourself, choose the key in the firmware's boot menu. If the lab host starts on its SSDs all the same, `./nol` says so and what to do. You can find more in the [“If it does not start on the USB key” section of Boot the lab host](../steps/0-boot/README.md#if-it-does-not-start-on-the-usb-key). Then type the code from your app: `./nol` says when.

To change the key too:

```sh
./nol reinstall --new-seed
```

It first makes a new USB key, with a new QR code to scan. The current key stops working at once: `./nol` says which entry to remove from your authenticator app. You can find how to make a key in the [“Run” section of Boot the lab host](../steps/0-boot/README.md#run).

If you stop a reinstallation once the lab host runs on the USB key, `./nol deploy` goes on with it. It still asks you to type `ERASE`.

## Update the lab

```sh
git pull --recurse-submodules
./nol deploy
```

It adds what is new, and keeps the lab host and its data.

**Ceph, OpenStack and Kubernetes keep the version they were installed with.** If the new code has another one, `./nol deploy` stops before it changes anything, and names the versions. You then have two choices:

- **Keep the lab:** go back to the code that installed it. The first line of the log of its installation, [`console.log`](#the-log-and-the-pages), names the commit: `git checkout <commit>`, then `git submodule update`.
- **Take the new versions:** [reinstall the lab](#reinstall-the-lab).

You can find why in the [“Why does an installed lab keep its versions?” section of Decisions](decisions.md#why-does-an-installed-lab-keep-its-versions).

## Update the servers

`./nol` updates a server once, when it is new. After that, the **Updates** dashboard of Grafana shows what waits, and you install it when it suits you, for example on `identity`:

```sh
ssh -F deploy_data/lab/ssh/config identity
sudo apt update
sudo apt full-upgrade
```

If the dashboard then says that the server must restart, run `sudo reboot` there.

> [!IMPORTANT]
> Do one server at a time, and look at the **Lab** dashboard before the next one: everything must be green again. An update can restart the services of a server, and a restart stops all that runs on it: for `compute`, all the instances. On `controller` and `compute`, an update of Docker (`docker-ce`) restarts all the containers of OpenStack.

The lab host installs Debian's security updates by itself, but not those of Proxmox VE. You can find more in the [“Protection of the lab host” section of Security](security.md#protection-of-the-lab-host).

## Reach the lab

The lab's web pages are on the lab host's own address, each on its own port. **Nothing is added on your computer:** open them in a browser, and accept their certificates, which are the lab's own.

`./nol deploy` shows the web addresses when it ends. You can also find them in the [“Sign in” section of Getting started](getting-started.md#5-sign-in). Every page accepts `labadmin`, through [single sign-on](../steps/3-single-sign-on/README.md). For the day it is down, each service keeps another account. You can find them in the [“Get in without single sign-on” section of Single sign-on](../steps/3-single-sign-on/README.md#get-in-without-single-sign-on).

SSH to the virtual machines goes through the lab host. Use their name, such as `ceph1`:

```sh
ssh -F deploy_data/lab/ssh/config ceph1
```

### The tunnel, for the rest

Some things are not reachable this way: the APIs of OpenStack and Kubernetes, which their command lines use, the console of an instance, and what runs in the instances. For these, open a *tunnel*: SSH carries the connections of an application to the lab host, which makes them from inside the lab. It lasts as long as this command runs:

```sh
ssh -F deploy_data/lab/ssh/config -D 1080 -N <lab host address>
```

Then tell the application to send its connections there, to the *SOCKS proxy* `localhost:1080`. A browser has a setting for it. For a command, use `https_proxy=socks5h://localhost:1080`.

## Passwords and keys

`./nol` puts every password and key you may need in one **vault**, a KeePass database: `vault.kdbx`, in the [data directory](#where-your-data-goes). Open it with [KeePassXC](https://keepassxc.org/download/) ([Windows](https://keepassxc.org/download/#windows), [Linux](https://keepassxc.org/download/#linux), [macOS](https://keepassxc.org/download/#mac)).

Its password is `vault_password` in `secrets.json`, next to it. It is the only password `./nol` gives you.

> [!IMPORTANT]
> Do not change any password of the lab until it is successfully deployed: the steps to come use them. Only [the password of the vault itself](#use-the-vault-during-a-run) can change meanwhile.

| In the vault | What |
|---|---|
| Top | [Single sign-on](../steps/3-single-sign-on/README.md), the account to use |
| Rescue accounts | The account of each service, for the day single sign-on is down |
| Internal, never typed | What the services use between themselves |
| Keys and files | The lab's SSH key, the access files of OpenTofu, OpenStack and Kubernetes, the keys of the USB key |

**Change the vault's password** in KeePassXC if you wish: `./nol` then asks for it, and `secrets.json` does not keep it. If you lose it, you lose the lab's passwords: [reinstall the lab](#reinstall-the-lab).

Changing a password in the vault does not change it in the service. Once the lab is deployed, change it in the service first, then in the vault. You can add your own entries: `./nol` leaves them alone, unless you erase the lab.

**A limit of the lab:** the vault does not protect the whole data directory. The SSH key, `clouds.yaml` and OpenTofu's token are still there as plain files, as `ssh`, `openstack` and `./nol` use them.

### It fills step by step

`./nol` makes the vault at the end of step 0, once you confirmed the disks. Then, at each step:

1. **When the step starts,** its passwords are made and written in the vault, before any service gets them. If the step fails, they are there: the next run uses the same ones.
2. **When it ends,** the keys and files it made are added, and the addresses of its web pages.

So an entry appears when its service does. You can find what each step brings in its `step.yml`, such as [the one of Single sign-on](../steps/3-single-sign-on/step.yml).

### Use the vault during a run

You can open the vault in KeePassXC as soon as step 0 is done, and leave it open. `./nol` reads it again before each change, and replaces the file at once: your own entries stay, with their attached files.

- **When a step adds something,** KeePassXC sees that the file changed and loads it again: the new entries appear. This is its default setting, *Automatically reload the database when modified externally*. If it asks whether to load the changes, or to merge them with yours, accept.
- **Save your own changes at once.** KeePassXC does so by default, after each one.
- **If you change the password of the vault,** `./nol` asks for the new one in the terminal, at the next step that starts or ends, and waits:

  ```
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ❓ THE PASSWORD OF THE VAULT CHANGED

   Type the one you chose for vault.kdbx.
   nol forgets it at the end of this run.
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   Password of the vault >
  ```

  Nothing shows while you type. The option [`--vault-password-file`](#answer-in-advance) answers for you. After three wrong passwords, or without a terminal nor this option, `./nol` stops. Run it again: it continues, with the same passwords for the lab.

## Where your data goes

One clone of this repository is one lab. `./nol` puts everything it makes in `deploy_data`, ignored by Git:

| Folder | What | Keep it? |
|---|---|---|
| `lab` | The data directory: the vault, the keys, what OpenTofu knows of the virtual machines, the list of the installed steps with the versions they keep (`steps.json`), and the `logs` of your runs | **As long as the lab exists** |
| `tools` | Ansible and OpenTofu | No: `./nol deploy` installs them again |

For a second lab host, use a second clone.

To keep the data directory elsewhere, on an encrypted disk for example, create a file `.env` at the root of the clone:

```sh
DATA_DIR=/path/to/my-lab
```

Then use this path instead of `deploy_data/lab` in the commands of this documentation.

---

Next: [Power off and on](power.md)
