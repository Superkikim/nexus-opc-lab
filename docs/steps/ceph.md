# Step 3: Install Ceph

**Result:** a storage cluster, ready for OpenStack.

## Before you start

- [ ] [Step 2](virtual-machines.md) is done

## Run

Nothing to run: `./deploy` continues from step 2.

If it stops, run it again: it continues where it stopped.

## Check

```sh
ssh -F local_resources/data/ssh/config ceph1 sudo ceph -s
```

Look for `HEALTH_OK`.

Ceph also has a web interface. `./deploy` shows its address when it ends. If the page does not load, use the one of `ceph2`: `10.77.0.42`.

## What is created

Two storage classes, each with its own disks:

| Class | Disks | Copies |
|---|---|---|
| `fast` | SSDs | 2 |
| `standard` | HDDs | 3 |

Two copies are never in the same virtual machine: the storage still works if one stops.

## How it works

1. Ansible downloads Ceph, which runs in containers, and `cephadm`, its installer.
2. `cephadm` creates the cluster on `ceph1`, then adds the other Ceph virtual machines.
3. Ceph takes its disks. Each disk is run by a process, an OSD.
4. Ansible creates the storage classes: in Ceph, pools.
5. Ceph gives its metrics, for the [monitoring](monitoring.md).

To see Ceph repair itself, stop `ceph3` in Proxmox VE, and run the check again from time to time.

---

Next: [Install OpenStack](openstack.md)
