# Step 4: Install OpenStack

**Result:** a private cloud, where you can start virtual machines: *instances*.

## Before you start

- [ ] [Step 3](ceph.md) is done

## Run

Nothing to run: `./deploy` continues from step 3. This is the longest step: up to an hour.

To start again from here later:

```sh
./deploy --skip-boot
```

If your lab was installed before this step existed, add `--openstack-ips`: see [step 0](boot.md#run).

## Check

`./deploy` shows OpenStack's address when it ends. Open it in a browser, and accept its certificate: the login page appears.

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
| Network to reach them from the local network | `lan` |
| Storage classes of the volumes (types) | `fast`, `standard` (default): see [Ceph](ceph.md#what-is-created) |

The addresses given with `--openstack-ips` are used in order: the controller, OpenStack itself, then the instances (floating IPs).

## How it works

1. Ansible connects the controller to the local network, and gives OpenStack an account in Ceph.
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

Back to the [workflow](../workflow.md)
