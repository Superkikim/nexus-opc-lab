# Step 4: Install Ceph

**Result:** a storage cluster, ready for OpenStack.

## Before you start

- [ ] [Step 3](identity.md) is done

## Run

Nothing to run: `./deploy` continues from step 3.

If it stops, run it again: it continues where it stopped.

## Check

```sh
ssh -F deploy_data/lab/ssh/config ceph1 sudo ceph -s
```

Look for `HEALTH_OK`.

Ceph also has a web interface, the dashboard. `./deploy` shows its address when it ends: `https://<lab host address>:8443`, which leads to `ceph1`. Accept its certificate. If `ceph1` is not the active manager, the dashboard redirects to `ceph2`, which your computer cannot reach: use `ssh -D`, see [Reach the lab](../workflow.md#reach-the-lab).

It sends you to [single sign-on](identity.md): sign in as `labadmin`.

Ceph also keeps its own account, for the day Keycloak is down: see [Get in without single sign-on](identity.md#get-in-without-single-sign-on). Its user is `opc`. Its password is the entry **Ceph** of [the vault](../workflow.md#passwords-and-keys). It is set when the cluster is created.

If the page does not load, use `ceph2`'s address: `https://10.77.0.42:8443`, through `ssh -D`: single sign-on only works through the lab host's address. The dashboard runs on `ceph1` or `ceph2`, and moves to the other if one stops.

## Single sign-on in Ceph

Ceph's dashboard works differently from the other services:

- **It does not read the groups of Keycloak.** Each person also needs an account in Ceph, with the same name and their own role. `./deploy` creates the one of `labadmin`; for the others, see [Add a person](identity.md#add-a-person).
- **Its own login form is off.** If Keycloak is down, turn it back on, then sign in as `opc`:

  ```sh
  ssh -F deploy_data/lab/ssh/config ceph1 sudo ceph dashboard sso disable
  ```

  The next `./deploy` turns single sign-on on again.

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
5. Ceph gives its metrics, for [monitoring](monitoring.md).

To see Ceph handle a failure:

1. Stop `ceph3` in Proxmox VE, then run the check again. It shows `HEALTH_WARN`: some data is *degraded*, with one copy missing. The storage still works.
2. Start `ceph3` again. Ceph catches up, and returns to `HEALTH_OK`.

With three HDDs, Ceph has nowhere else to make the missing copy. With four or more, it makes the one of `standard` again by itself, on another virtual machine. For `fast`, that takes a third one with an SSD: see [When does Ceph repair itself?](../decisions.md#when-does-ceph-repair-itself)

---

Next: [Install OpenStack](openstack.md)
