# Getting started

## Requirements

**The machine** (all its disks are erased):

- min. 16 cores, x86-64-v3, with virtualization
- min. 128 GB of memory
- 2 SSDs of 500 GB or larger
- Additional SDDs if you want more "fast" space
- 3 HDDs or more (each drive require xGB or RAM)
- A network cable, on a network with DHCP and Internet
- UEFI or BIOS boot, Secure Boot off

**Your computer**, on the same network:

- macOS or Linux
- `git` and Python 3.13 or later

**Also:**

- A USB key (it is erased)
- An authenticator (TOTP) app on your phone

## Install and run

```sh
git clone https://github.com/Superkikim/nexus-opc-lab
cd nexus-opc-lab
./deploy
```

### 1. Make the USB key

1. Plug in the USB key and choose it.
2. Scan the QR code with your authenticator app.

> Screenshot to add: the QR code, blurred (or not).

### 2. Boot the machine

![Your computer needs to accept incoming trafic on random port from the host. The host needs to accept port 22 incoming trafic for the rest of the process. <à valider et corriger par claude>]

1. Plug the key into the machine and turn it on.
2. In the boot menu (F8, F11 or F12 depending on your hardware), select the key.
3. When requested, type the code from your TOTP app.

The machine shows `APPROVED`.

### 3. Confirm

Back on your computer:

1. Read the host report. It should say **Good to go**.
2. Press **Enter**.
3. If asked, type `ERASE`.

The full process is then automatic and takes about one hour. If it stops, run `./deploy` again. In case of issue, it's a good troubleshooting exercise. And you can then open an issue at https://

## Sign in

When the run finishes, the terminal get back to the prompt, and a web page opens on your browser. 

This page gives you the path to a Keepass vault with all credentials, and the path to the password of this vault.

1. Open the vault with your favorite Keepass2 cmopatible application
2. Copy the password of `labadmin`: this is a Single Sign-on account and works on every administration console.

You can then open any administration console. I suggest you start with Grafana, which will give you a lab view and links to the other consoles.

![The Lab dashboard: one layer per part of the lab, with a coloured dot for its state](images/dashboard.png)

## Next steps

- [Turn the lab off and on](power.md)
- [If something fails](workflow.md#if-it-stops)
- [Update the lab](workflow.md#update-an-installed-lab)
- [How it is built](architecture.md)
