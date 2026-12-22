# Step 5: Install OpenStack

**Result:** a private cloud, where you can start virtual machines: *instances*.

## Before you start

- [ ] [Step 4](ceph.md) is done

## Run

Nothing to run: `./deploy` continues from step 4. This is the longest step.

If it stops, run it again: it continues where it stopped.

## Check

`./deploy` shows OpenStack's address when it ends: `https://<lab host address>:7141`. Open it in a browser, and accept its certificate: the login page appears.

Choose **Single sign-on**, and sign in as [`labadmin`](identity.md). OpenStack also keeps its own account: choose **Keystone Credentials**, the user is `admin`, and its password is the entry **OpenStack** of [the vault](../workflow.md#passwords-and-keys).

There is also a command line, on the controller:

```sh
ssh -F local_resources/data/ssh/config controller sudo openstack service list
```

Or from your computer, with the OpenStack client (for example: `pipx install python-openstackclient`). `./deploy` saved its access, the cloud `lab`, in the data directory:

```sh
export OS_CLIENT_CONFIG_FILE=local_resources/data/openstack/clouds.yaml
openstack --os-cloud lab service list
```

## What is created

| For the instances | Name |
|---|---|
| Image | `debian` |
| Sizes (flavors) | `small`, `medium`, `large` |
| Network to reach them | `external` |
| Storage classes of the volumes (types) | `fast`, `standard` (default): see [Ceph](ceph.md#what-is-created) |

## First instance

In the web interface, or with the `openstack` command:

1. Create a network and a subnet for your project, and a router with its gateway on the `external` network.
2. In the `default` security group, allow SSH (TCP port 22) and ping (ICMP).
3. Import your SSH public key as a key pair.
4. Start an instance: image `debian`, a size, your network and your key pair.
5. Give it a floating IP: an address of the `external` network. Then connect: `ssh debian@<floating IP>`.

## How it works

1. Ansible prepares the controller and the compute node, and gives OpenStack an account in Ceph.
2. Kolla-Ansible, on the controller, installs OpenStack's services in containers:

   | Service | Role | Runs on |
   |---|---|---|
   | Keystone | Accounts | `controller` |
   | Glance | Images | `controller` |
   | Neutron | Networks | `controller`, `compute` |
   | Cinder | Volumes | `controller` |
   | Nova | Instances | `controller`, `compute` |
   | Octavia | Load balancers | `controller` |
   | Horizon | Web interface | `controller` |

   Neutron uses OVN (Open Virtual Network): part of it runs on `compute`, next to the instances.

   Octavia uses its OVN driver: a load balancer is made of network rules, not of a virtual machine. It handles TCP and UDP, not HTTP. [Kubernetes](kubernetes.md) uses it.

3. Ansible creates what the instances need, and the [groups of single sign-on](identity.md#add-a-person), with their roles in the `admin` project.

When the lab host shuts down, the instances shut down first. They start again with it: see [Power off and on](../power.md).

If you [rebuild](virtual-machines.md#how-it-works) `compute`, the next `./deploy` installs OpenStack's services again: a full Kolla-Ansible run. Only the images of `compute` are downloaded again.

### The images are downloaded once

`./deploy` downloads OpenStack's images at the first installation only: later runs restart the services with the images already there. Kolla rebuilds them under the same tag (`2026.1-rocky-10`), so a new `compute` can get newer ones than `controller`. The download is recorded in `/etc/kolla/nexus-opc-lab-images` on `controller`.

---

Next: [Install monitoring](monitoring.md)
