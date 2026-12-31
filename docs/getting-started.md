# Getting started

This page takes you from an empty computer to a running private cloud. You prepare a USB key, start the lab host on it and answer a few questions. The rest takes about an hour, depending on your hardware and Internet bandwidth, without you.

## What you need

### The lab host

This is the computer that becomes the lab.

> [!WARNING]
> **Use a computer that you can dedicate to the lab: the disks it uses are erased.**

| | Minimum | Recommended |
|---|---|---|
| Processor | 8 cores, of level x86-64-v3 (a set of instructions, in most processors since 2015), with virtualization | 16 cores |
| Memory | 96 GB | 128 GB |
| SSDs | Two, of 500 GB or more | Larger ones, or additional ones: more fast storage |
| Hard disks (HDDs) | Three. Each one above three needs about 4 GB more memory. Two system SSDs of 500 GB take six at most | |
| Network | A cable to a local network with DHCP and Internet access | |
| Firmware (BIOS/UEFI): the settings you open with a key when the computer starts, often F2 or Del | UEFI boot on, Secure Boot off, virtualization on. To turn the lab on from your computer, also Wake-on-LAN | |
| For the installation | A screen and a keyboard | |

Not sure about yours? Once the lab host starts on the USB key, a report checks its processor, memory, disks, virtualization, UEFI and Internet access, before anything is erased. You can find the reason for each requirement in the [“The lab host” section of Decisions](decisions.md#the-lab-host).

### Your computer

A separate one, on the same network. You run the installation from it.

- macOS or Linux, not Windows
- `git`, `ssh` and `curl`
- Python 3.13 or later: check with `python3 --version`. On Debian, also install `python3-venv`. On macOS, the Python of the system is too old: install [Homebrew](https://brew.sh), then run `brew install git python`
- `sudo` rights, to write the USB key
- Internet access

> [!IMPORTANT]
> During the installation, the lab host connects to your computer, to ask it for its approval. The firewall of your computer must accept incoming TCP connections on ports 49152 to 65535. On macOS, allow `python3` when asked. Also turn sleep off.

### A USB key and an authenticator app

- **A USB key** that can be erased.
- **An authenticator app** on your phone, for 6-digit codes that change every 30 seconds (TOTP). With such a code, you approve the lab host. Open source and working offline: [Aegis](https://getaegis.app) on Android, [Tofu 2](https://www.tofuauth.com) on iPhone. Any other one works too.

## 1. Get the lab

On your computer:

```sh
git clone https://github.com/Superkikim/nexus-opc-lab
cd nexus-opc-lab
./nol deploy
```

The first time, `./nol` downloads its tools into this folder. If others are missing, it offers to install them: answer `y`. `sudo` may ask for your password.

The lab host takes the address your DHCP server gives it. `./nol deploy` shows this address when it ends: reserve it on your DHCP server, so that it does not change. To choose a fixed address instead, run `./nol deploy --ip <free address>`.

`./nol` alone opens a menu with what you can do with the lab. You can find it in the [“The commands” section of Workflow](workflow.md#the-commands).

## 2. Make the USB key

`./nol` starts [nexus-seed](https://github.com/Superkikim/nexus-seed), which writes the key:

1. Plug the USB key into your computer, and choose it. **It is erased:** check its name and size, then answer `y`.
2. When it is written, press **Enter** to eject it.
3. Scan the QR code with your authenticator app, and check that the app shows a code. Only then, answer `y`: the QR code is never shown again.

![Choosing the USB key, then the QR code to scan](images/usb-key.svg)

Leave `./nol` running: it waits for the lab host.

It now opens a page in your browser, which follows the installation to its end: keep it open. It says where the run stands, and when it waits for your answer in the terminal. You can find what it shows in the [“The page that follows the run” section of Workflow](workflow.md#the-page-that-follows-the-run).

## 3. Boot the lab host

1. Plug the USB key into the lab host and turn it on.
2. In the firmware's boot menu (often F8, F11 or F12), choose the key.
3. At `Approval code:`, type the code of your authenticator app.

`./nol` says when it is time:

![The terminal says the lab host has booted on the key and waits for the code](images/key-booted.svg)

The lab host shows `APPROVED`. Leave the key plugged in until Debian is installed.

## 4. Confirm the installation

Back on your computer:

1. Read the lab host report, in the terminal or on the page. It should say **Good to go**. Otherwise, it says what to fix: press Ctrl-C to stop, fix it, then run `./nol deploy` again.

   ![The lab host report: what was found against what is needed, ending with Good to go](images/lab-host-report.svg)

2. If there are additional SSDs, answer `y` to use them: they are erased. Otherwise, they are not touched.
3. Check the list of the disks. If they hold data, type `ERASE`. If they hold none, press **Enter**.

   ![The disks about to be erased, and the ERASE confirmation](images/erase-question.svg)

Nothing else is asked. While it runs, you can find what is being installed on the [Architecture page](architecture.md).

**If it stops, run `./nol deploy` again and choose Continue:** it goes on where it stopped. You can find more in the [“If it stops” section of Workflow](workflow.md#if-it-stops). Still stuck? [Open an issue](https://github.com/Superkikim/nexus-opc-lab/issues).

## 5. Sign in

The run ends with `nexus-opc-lab: SUCCESS`, and the page in your browser says **The lab is installed**. It shows where your passwords are, and leads to every web page of the lab. Each web page is ready before the end: you can sign in and look around as soon as its card opens. Change no password until the end.

1. Your passwords are in a vault, the file `deploy_data/lab/vault.kdbx`. Open it with [KeePassXC](https://keepassxc.org/download/), or another application for KeePass files. To find its password, open the file `deploy_data/lab/secrets.json`: it is the value after `vault_password`.
2. Copy the password of the entry **Single sign-on, for every web interface**. Its user, `labadmin`, opens every page.
3. Open a page: click it, or type its address from the table below. `<lab host address>` is the one `./nol deploy` shows when it ends. Your browser warns about its certificate: it is the lab's own, accept it.

| Page | Address | To sign in |
|---|---|---|
| Grafana: how the lab is doing | `https://<lab host address>:7140` | **Sign in with single sign-on** |
| Headlamp: Kubernetes | `https://<lab host address>:7145` | **Sign in** |
| OpenStack | `https://<lab host address>:7141` | Choose **Single sign-on** |
| Ceph | `https://<lab host address>:8443` | Automatic |
| Proxmox VE | `https://<lab host address>:8006` | Choose the realm **sso** |
| Keycloak: the accounts | `https://<lab host address>:7143/admin/lab/console/` | `labadmin` |

> [!IMPORTANT]
> Keep the folder `deploy_data/lab` as long as the lab exists: it holds its passwords, its keys and its state.

## 6. Check

Open Grafana. Its first page, **Lab**, shows the whole lab. All is well when no dot is orange or red. Right after a start, give it ten minutes.

![The Lab dashboard: one layer per part of the lab, with a coloured dot for its state](images/dashboard.png)

## 7. Turn it off and on

```sh
./nol shutdown
./nol wake
```

The first command shuts the lab down in order. The second one turns it on again, through the network. The lab host's power button does both too: press it **once**. You can find the details on the [Power off and on page](power.md).

---

Next: [Architecture](architecture.md)
