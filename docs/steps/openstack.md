# Step 4: Install OpenStack

**Result:** a private cloud, where you can start virtual machines: *instances*.

## Before you start

- [ ] [Step 3](ceph.md) is done

## Run

Nothing to run: `./deploy` continues from step 3. This is the longest step: up to an hour.

If it stops, run it again: it continues where it stopped.

## Check

`./deploy` shows OpenStack's address when it ends. Open it in a browser, and accept its certificate: the login page appears. Your computer must be [connected to the lab](../workflow.md#reach-the-lab).

The user is `admin`. Its password is `openstack_password` in `secrets.json`, in the [data directory](../workflow.md#where-your-data-goes).

There is also a command line, on the controller:

```sh
ssh -F local_resources/data/ssh/config controller sudo openstack service list
```

## What is created

| For the instances | Name |
|---|---|
| Image | `debian` |
| Sizes (flavors) | `small`, `medium`, `large` |
| Network to reach them | `external` |
| Storage classes of the volumes (types) | `fast`, `standard` (default): see [Ceph](ceph.md#what-is-created) |

To reach an instance, give it a floating IP: an address of the `external` network.

## How it works

1. Ansible prepares the controller and the compute node, and gives OpenStack an account in Ceph.
2. Kolla-Ansible, on the controller, installs OpenStack's services in containers:

   | Service | Role | Runs on |
   |---|---|---|
   | Keystone | Accounts | `controller` |
   | Glance | Images | `controller` |
   | Neutron | Networks | `controller` |
   | Cinder | Volumes | `controller` |
   | Nova | Instances | `controller`, `compute` |
   | Horizon | Web interface | `controller` |

3. Ansible creates what the instances need.

---

Next: [Install the monitoring](monitoring.md)
