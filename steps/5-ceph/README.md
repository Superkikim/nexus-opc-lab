# Step 5: Install Ceph

**Result:** a storage cluster, ready for OpenStack.

## What it is

Ceph joins the disks of several servers into one storage. It writes each piece of data on several of them: if a server or a disk stops, the others still have the data.

OpenStack, the next step, keeps everything it stores there: its images, its volumes and the disks of its instances. That is why Ceph comes first.

You can find why Ceph is built this way in the [“Ceph” section of Decisions](../../docs/decisions.md#ceph).

## Before you start

- [ ] [Step 4](../4-monitoring/README.md) is done

## Run

This step runs automatically, after step 4 succeeds.

## Check

```sh
ssh -F deploy_data/lab/ssh/config ceph1 sudo ceph -s
```

Look for `HEALTH_OK`.

Ceph also has a web interface, the *dashboard*: `https://<lab host address>:8443`. Accept its certificate: it sends you to [single sign-on](../3-single-sign-on/README.md), where you sign in as `labadmin`.

## What is created

Two *storage classes*. When you ask OpenStack or Kubernetes for a disk, you choose one:

| Class | Disks | Copies |
|---|---|---|
| `fast` | SSDs | 2 |
| `standard` | HDDs | 3 |

Two copies are never in the same virtual machine: the storage still works if one stops.

## See it handle a failure

1. Stop `ceph3` in Proxmox VE, then run the check again. It shows `HEALTH_WARN`: some data is *degraded*, with one copy missing. The storage still works.
2. Start `ceph3` again. Ceph catches up, and returns to `HEALTH_OK`.

With three HDDs, Ceph has nowhere else to make the missing copy. With four or more, it makes the one of `standard` again by itself, on another virtual machine. For `fast`, that takes a third one with an SSD. You can find more in the [“When does Ceph repair itself?” section of Decisions](../../docs/decisions.md#when-does-ceph-repair-itself).

## How it works

1. Ansible downloads Ceph, which runs in containers, and `cephadm`, its installer.
2. `cephadm` creates the cluster on `ceph1`, then adds the other Ceph virtual machines.
3. Ceph takes its disks. A program runs each one: an *OSD* (Object Storage Daemon).
4. Ansible creates the storage classes. In Ceph, each one is a *pool*: a space with its own disks and its own number of copies.
5. Ansible connects Ceph to [single sign-on](../3-single-sign-on/README.md): it creates Ceph's client in Keycloak, and the account of `labadmin` in Ceph.
6. Ansible adds Ceph to the [monitoring](../4-monitoring/README.md), and waits until its metrics arrive.

**Monitoring:** Ceph gives its own metrics, on each of its virtual machines. In Grafana, the **Ceph** folder holds Ceph's own dashboards. On the Lab dashboard, the layer **Ceph storage** and the disks of its virtual machines show how full they are. The logs of these virtual machines arrive from step 4 on: if this step fails, look there first.

## The dashboard in detail

- **It does not read the groups of Keycloak.** Each person also needs an account in Ceph, with the same name and their own role. `./nol` creates the one of `labadmin`; you can find how to create the others in the [“Add a person” section of Single sign-on](../3-single-sign-on/README.md#add-a-person).
- **If Keycloak is down,** turn its own login form back on:

  ```sh
  ssh -F deploy_data/lab/ssh/config ceph1 sudo ceph dashboard sso disable
  ```

  Then sign in as `opc`: the password is the entry **Ceph** of [the vault](../../docs/workflow.md#passwords-and-keys). The next `./nol deploy` turns single sign-on on again.
- **If the page does not load,** the dashboard may have moved from `ceph1` to `ceph2`: it runs on one of them, and changes if that one stops. Your computer has no route to `ceph2`. Open its address, `https://10.77.0.42:8443`, through the [tunnel](../../docs/workflow.md#reach-the-lab), and sign in as `opc`, after the command above: single sign-on only works through the lab host's address.

---

Next: [Install OpenStack](../6-openstack/README.md)
