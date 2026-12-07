# Decisions

Why the lab is built this way.

## Architecture

| Decision | Why |
|---|---|
| Virtual machines stand in for servers | Ceph and OpenStack usually run on physical servers. In virtual machines, they can be broken and rebuilt without reinstalling the host. The price: OpenStack instances are nested virtual machines, which are slower. |
| Ceph is a separate cluster | It can be rebuilt or studied without OpenStack. Kubernetes gets its persistent volumes from OpenStack, which stores them in Ceph. |
| A single machine | A lab should fit on one computer. Ceph survives the loss of one of its nodes, but nothing survives the loss of the machine. |
| A simple network, no Spine-Leaf | Spine-Leaf is too heavy for a lab. One network card and an ordinary local network are enough. |

## Deployment

| Decision | Why |
|---|---|
| nexus-seed boots the machine | It already brings a bare machine under control over SSH. It stays a separate project, used as a dependency. |
| One command, few questions | The only manual part is booting and approving the machine. |
| The repository is universal | Anyone can clone it and deploy the same lab. Configuration, secrets and state stay out of Git, in a data directory. |
| One data directory = one lab = one machine | Nothing to choose, nothing overwritten. A second machine uses another directory. |
| Rebuild rather than repair | Starting again from the USB key gives the same lab. |
