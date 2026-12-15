# Decisions

Why the lab is built this way.

## Architecture

| Decision | Why |
|---|---|
| Virtual machines stand in for servers | Ceph and OpenStack usually run on physical servers. In virtual machines, they can be broken and rebuilt without reinstalling the machine. The price: OpenStack instances are nested virtual machines, which are slower. |
| Ceph is a separate cluster | It can be rebuilt or studied without OpenStack. Kubernetes gets its persistent volumes from OpenStack, which stores them in Ceph. |
| Keycloak holds the accounts of people | One account and its group, instead of one account per service. It speaks OpenID Connect, which Proxmox VE, Grafana, OpenStack and Kubernetes understand; Ceph uses SAML. One instance, without high availability: a lab. |
| Browsers and servers use different addresses for single sign-on | Your browser is outside the lab and reaches Keycloak through the machine. The servers are inside it: they call Keycloak directly, so nothing goes out and comes back. Keycloak answers each with the addresses that suit it. |
| The services keep their own administrators | Single sign-on is one more thing that can fail, and you must still get in to repair it. |
| Keycloak has its own virtual machine | A full disk or memory in the monitoring must not block every login, and the accounts should not sit next to what receives data from every server. |
| A single machine | A lab should fit on one computer. Ceph survives the loss of one of its nodes, but nothing survives the loss of the machine. |
| The machine is dedicated to the lab | All its disks can be used, with nothing to preserve and no risk of erasing the wrong one. |
| Only the system is mirrored on the SSDs | Ceph keeps its own copies: mirroring its part would waste space and write everything twice. The price: losing an SSD also loses the HDDs whose journal it holds, and Ceph may have to be rebuilt. |
| Monitoring is outside OpenStack | It must still work when OpenStack does not. |
| One Ceph node per HDD | Every HDD adds capacity. With four nodes or more, Ceph repairs itself when one is lost. |
| A simple network, no Spine-Leaf | Spine-Leaf, a two-layer data-center switch design, is too heavy for a lab. One network card and an ordinary local network are enough. |
| The lab has its own network, always the same | No addresses to find on the local network. |
| The web pages are on the machine's address, each on its own port | Nothing is changed on the computer that runs `./deploy`: no route, no password to type. A reverse proxy by name would need DNS entries on that computer, and one by path breaks Horizon and Ceph. The machine only passes the connection on, with nftables, so the pages keep their own certificates. |
| The machine filters what it routes with its own nftables table | Proxmox VE's firewall only filters what reaches the machine itself, not what it routes to the lab. A separate table leaves its rules untouched. |
| One power button for the whole lab | Each level passes the shutdown to the next with its own tools: Proxmox VE, then systemd, then the containers. No script to run, nothing to remember. |
| Waits between the starts are fixed times | Proxmox VE cannot see whether Ceph or OpenStack is ready. Their services keep trying until what they need answers. |

## Deployment

| Decision | Why |
|---|---|
| nexus-seed boots the machine | It already brings a bare machine under control over SSH. It stays a separate project, used as a dependency. |
| One command, few questions | The only manual part is booting and approving the machine. If something fails, the same command continues. It never installs the machine again unless asked to. |
| The repository is universal | Anyone can clone it and deploy the same lab. Configuration, secrets and state stay out of Git, in a data directory. |
| One data directory = one lab = one machine | Nothing to choose, nothing overwritten. A second machine uses another directory. |
| Every password and key is in a KeePass vault, on your computer | One place to look, in an open format, with a free client. On your computer, not in the lab: a rescue password locked inside a lab that is down is useless. |
| `opc` administers the machine, not root | Root cannot be reached from the network, and what `opc` does with `sudo` is logged. Its `sudo` needs no password, for Ansible. |
| OpenStack uses ready-made images | Kolla publishes them for tests only: a production cloud builds its own. For a lab, they save hours. |
| These images are Rocky Linux's, on Debian servers | A new Ceph cluster only accepts AES-256 keys, because of [a flaw](https://docs.openstack.org/security-notes/OSSN-0108.html) in the older ones. The Ceph client of the Debian images does not know them yet. |
| The machine needs a CPU of level x86-64-v3 | The OpenStack images are built on Rocky Linux 10, which needs it: most CPUs since 2015 have it. `scripts/machine-report` checks it before installing. |
| The plan of the lab is drawn by a plugin of Grafana | One page shows the whole lab and leads to everything in it, with whatever disks and cards the machine has. Grafana's Canvas panel only places fixed boxes. |
| Rebuild rather than repair | `./deploy --reinstall` gives the same lab, from the USB key. |
