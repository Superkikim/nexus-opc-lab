# Getting started

## Requirements

**The lab host** (the disks the lab uses are erased):

- 8 cores or more, x86-64-v3, with virtualization (16 recommended)
- 96 GB of memory or more (128 GB recommended)
- 2 SSDs of 500 GB or larger. Larger ones give more `fast` storage, and so do additional ones, if you accept
- 3 HDDs or more. Each one above three needs about 4 GB more memory
- A network cable, on a network with DHCP and Internet
- UEFI boot, Secure Boot off
- A screen and a keyboard, for the installation

**Your computer**, on the same network:

- macOS or Linux
- `git` and Python 3.13 or later (on macOS, with [Homebrew](https://brew.sh): `brew install git python`)
- `sudo` rights, to write the USB key

**Also:**

- A USB key (it is erased)
- An authenticator app on your phone, for 6-digit codes (TOTP). Open source and working offline: [Aegis](https://getaegis.app) on Android, [Tofu 2](https://www.tofuauth.com) on iPhone. Any other one works too.

> [!IMPORTANT]
> During the installation, the lab host connects back to your computer: your firewall must accept incoming TCP connections on ports 49152 to 65535 (on macOS, allow `python3` when asked). Turn sleep off too.

## Install and run

```sh
git clone https://github.com/Superkikim/nexus-opc-lab
cd nexus-opc-lab
./deploy
```

If tools are missing, `./deploy` offers to install them: answer `y`.

### 1. Make the USB key

1. Plug in the USB key and choose it. **It is erased.**
2. When it is written, press **Enter** to eject it.
3. Scan the QR code with your authenticator app, then answer `y`. It is shown only once.

Leave `./deploy` running.

![Choosing the USB key, then the QR code to scan](images/usb-key.svg)

### 2. Boot the lab host

1. Plug the key into the lab host and turn it on.
2. In the boot menu (often F8, F11 or F12), select the key.
3. When asked, type the code from your authenticator app.

Your computer's terminal says when it is time:

![The terminal says the lab host has booted on the key and waits for the code](images/key-booted.svg)

The lab host shows `APPROVED`. Leave the key plugged in until Debian is installed.

### 3. Confirm

Back on your computer:

1. Read the lab host report. It should say **Good to go**.
2. Press **Enter** to install.
3. If there are additional SSDs, answer `y` to use them: they are erased. Otherwise they are not touched.
4. If the disks hold data, type `ERASE`.

The report:

![The lab host report: what was found against what is needed, ending with Good to go](images/lab-host-report.svg)

The last question before the disks are erased:

![The disks about to be erased, and the ERASE confirmation](images/erase-question.svg)

The rest is automatic and takes a bit over an hour.

If it stops, run `./deploy` again: it continues where it stopped. It is a good troubleshooting exercise. Still stuck? [Open an issue](https://github.com/Superkikim/nexus-opc-lab/issues).

## Sign in

When the run finishes, the terminal returns to the prompt and a web page opens in your browser. It shows where the KeePass vault is, with all the credentials, and where the vault's password is.

1. Open the vault with a KeePass compatible application, such as [KeePassXC](https://keepassxc.org/download/).
2. Copy the password of `labadmin`: this single sign-on account works on every console.
3. Open Grafana. Your browser warns about the certificate: it is the lab's own, accept it.

Grafana shows the whole lab, and links to the other consoles.

![The Lab dashboard: one layer per part of the lab, with a coloured dot for its state](images/dashboard.png)

## Next steps

> Keep `deploy_data/lab` as long as the lab exists: it holds its passwords, keys and state.

- [Turn the lab off and on](power.md): press the lab host's power button once
- [If something fails](workflow.md#if-it-stops)
- [Update the lab](workflow.md#update-an-installed-lab)
- [How it is built](architecture.md)
