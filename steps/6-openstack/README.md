# Step 6: Install OpenStack

**Result:** a private cloud, where you can start virtual machines: *instances*.

## What it is

OpenStack turns servers into a cloud. Without one, someone has to create each virtual machine. With OpenStack, people ask for what they need, in a web page or with a command, and get it: instances, networks, disks. Each group of people works in its own *project*, and does not see the others.

It is not one program but a set of services, each with its own job. You can find them in the [“How it works” section](#how-it-works) below. It stores everything in Ceph, from the previous step. Kubernetes, the last step, runs on it.

You can find why it is installed this way in the [“OpenStack” section of Decisions](../../docs/decisions.md#openstack).

## Before you start

- [ ] [Step 5](../5-ceph/README.md) is done

## Run

This step runs automatically, after step 5 succeeds. It is the longest step.

## Check

`./nol deploy` shows OpenStack's address when it ends: `https://<lab host address>:7141`. Open it in a browser, and accept its certificate: the login page appears.

Choose **Single sign-on**, and sign in as [`labadmin`](../3-single-sign-on/README.md). OpenStack also keeps its own account: choose **Keystone Credentials**, the user is `admin`, and its password is the entry **OpenStack** of [the vault](../../docs/workflow.md#passwords-and-keys).

There is also a command line, on the controller:

```sh
ssh -F deploy_data/lab/ssh/config controller sudo openstack service list
```

Or from your computer, with the OpenStack client. Its API is inside the lab: open the [tunnel](../../docs/workflow.md#the-tunnel-for-the-rest). The client needs `pysocks` to go through it. For example, with `pipx`:

```sh
pipx install python-openstackclient
pipx inject python-openstackclient pysocks
```

`./nol` saved the access of the client, the cloud `lab`, in the data directory:

```sh
export OS_CLIENT_CONFIG_FILE=deploy_data/lab/openstack/clouds.yaml
https_proxy=socks5h://localhost:1080 openstack --os-cloud lab service list
```

## What is created

| For the instances | Name |
|---|---|
| Image: the system an instance starts from | `debian` |
| Sizes, called *flavors*: cores, memory and disk | `small`, `medium`, `large` |
| Network to reach them | `external` |
| Storage classes of the volumes (the disks you can add), called *types* | `fast`, `standard` (default). You can find the difference in the [“What is created” section of Ceph](../5-ceph/README.md#what-is-created) |

## First instance

In the web interface, or with the `openstack` command:

1. **A network.** Create a network and a subnet (its range of addresses) for your project. Add a router with its gateway on the `external` network: it links your network to the outside.
2. **What may come in.** A *security group* is the firewall of an instance. In the one named `default`, allow SSH (TCP port 22) and ping (ICMP).
3. **Your key.** Import your SSH public key as a key pair.
4. **The instance.** Start it: image `debian`, a size, your network and your key pair.
5. **An address to reach it.** Give it a *floating IP*, an address of the `external` network. This network is inside the lab, so connect through the lab host:

   ```sh
   ssh -o ProxyCommand="ssh -F deploy_data/lab/ssh/config -W %h:%p <lab host address>" debian@<floating IP>
   ```

   The first `ssh` uses your key, and the second one the lab's. If your key does not have a usual name, add `-i <your private key>`.

## How it works

1. Ansible prepares the controller and the compute node, gives OpenStack an account in Ceph, and creates its client in Keycloak, for single sign-on.
2. Kolla-Ansible, the OpenStack project's own set of playbooks for Ansible, runs on the controller. It installs OpenStack's services in containers:

   | Service | Role | Runs on |
   |---|---|---|
   | Keystone | Accounts | `controller` |
   | Glance | Images | `controller` |
   | Neutron | Networks | `controller`, `compute` |
   | Cinder | Volumes | `controller` |
   | Nova | Instances | `controller`, `compute` |
   | Placement | Keeps count of the room left for instances | `controller` |
   | Octavia | Load balancers | `controller` |
   | Horizon | Web interface | `controller` |

   For example, when you start an instance, Horizon passes your request on. Keystone checks who you are and what you may do. Nova chooses where the instance runs, Glance provides its image, Neutron connects it to your network, and Cinder adds a volume if you asked for one.

   Neutron makes the networks with OVN (Open Virtual Network): part of it runs on `compute`, next to the instances.

   A load balancer is one address that shares the traffic between several servers. Octavia makes them with OVN too: a load balancer is made of network rules, not of a virtual machine. It handles TCP and UDP, not HTTP. Kubernetes uses it.

3. Ansible creates what the instances need, and the groups of single sign-on, with their roles in the `admin` project. You can find these groups in the [“Add a person” section of Single sign-on](../3-single-sign-on/README.md#add-a-person).
4. It adds OpenStack to the [monitoring](../4-monitoring/README.md), and waits until its metrics arrive.

When the lab host shuts down, the instances shut down first. They start again with it. You can find the details on the [Power off and on page](../../docs/power.md).

If you rebuild `compute`, the next `./nol deploy` installs OpenStack's services again: a full Kolla-Ansible run. Only the images of `compute` are downloaded again. You can find how to rebuild a virtual machine in the [“How it works” section of Virtual machines](../2-virtual-machines/README.md#how-it-works).

### Its monitoring

OpenStack does not give metrics by itself. It takes an *exporter*, a program that turns the state of another one into metrics:

| What | Where its metrics come from |
|---|---|
| The cloud: instances, volumes, networks, images | The [OpenStack exporter](https://github.com/openstack-exporter/openstack-exporter), a container on the `monitoring` virtual machine. It asks OpenStack's APIs, as `admin` |
| The database, MariaDB | An exporter on the controller, port 9104, which Kolla-Ansible installs |
| The queue, RabbitMQ | RabbitMQ itself, on the controller, port 15692 |

Kolla-Ansible's own Prometheus server is not installed: the lab has one.

The logs of OpenStack's services are sent from the start of this step. If it fails, they are in Grafana, in *Drilldown > Logs*.

### The collections have two sources

Kolla-Ansible needs *collections*, sets of modules for Ansible. They come from [Ansible Galaxy](https://galaxy.ansible.com), where Ansible's community publishes them. If Galaxy does not answer, the step takes them from the `ansible` package of PyPI, the public index of Python packages, and continues.

Both give the same versions, listed in [`vars.yml`](vars.yml). To change them, choose a version of the `ansible` package whose collections are within the limits of Kolla-Ansible, then copy its versions: the comment there says where to find both.

### The images are downloaded once

`./nol` downloads OpenStack's images at the first installation only: later runs restart the services with the images already there. Kolla rebuilds them under the same tag (`2026.1-rocky-10`), so a new `compute` can get newer ones than `controller`. The download is recorded in `/etc/kolla/nexus-opc-lab-images` on `controller`.

---

Next: [Install Kubernetes](../7-kubernetes/README.md)
