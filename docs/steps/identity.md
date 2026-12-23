# Step 3: Install single sign-on

**Result:** one account, `labadmin`, administers every web interface, and you can add others.

## Before you start

- [ ] [Step 2](virtual-machines.md) is done

## Run

Nothing to run: `./deploy` continues from step 2.

If it stops, run it again: it continues where it stopped.

## Check

The password of `labadmin` is the first entry of [the vault](../workflow.md#passwords-and-keys).

| Page | How to sign in |
|---|---|
| Grafana, `https://<lab host address>:7140` | **Sign in with single sign-on** |
| Headlamp (Kubernetes), `https://<lab host address>:7145` | **Sign in** |
| OpenStack, `https://<lab host address>:7141` | Choose **Single sign-on** |
| Ceph, `https://<lab host address>:8443` | It sends you to Keycloak by itself |
| Proxmox VE, `https://<lab host address>:8006` | Choose the realm **sso**, then log in |
| Keycloak, `https://<lab host address>:7143/admin/lab/console/` | To manage the accounts |

The browser warns about each certificate: accept it. OpenStack also sends you through port 7144, with a certificate to accept.

## Add a person

In Keycloak's console:

1. *Users > Add user*: fill in the name and the email, then give a password in *Credentials*.
2. *Groups > Join group*: choose one.

| Group | Proxmox VE | OpenStack | Grafana | Kubernetes | Keycloak |
|---|---|---|---|---|---|
| `lab-admins` | Administrator | `admin` of the `admin` project | Administrator | `cluster-admin`: everything | Manages the accounts |
| `lab-viewers` | Auditor: sees, changes nothing | `reader` of the `admin` project | Viewer | `view`: reads the applications, not their secrets | Nothing |
| None | Can log in, sees nothing | No access | No access | Can log in, sees nothing | Nothing |

**Ceph does not read the groups.** Give the person an account in Ceph, with the same name and a role (`administrator` or `read-only`):

```sh
ssh -F local_resources/data/ssh/config ceph1
openssl rand -base64 24 | sudo cephadm shell -- ceph dashboard ac-user-create <name> -i - read-only --force-password
```

## Get in without single sign-on

If Keycloak is down, every service keeps its own account. Their passwords are in the **Rescue accounts** of [the vault](../workflow.md#passwords-and-keys).

| Page | How |
|---|---|
| Grafana | Its login form, user `opc` |
| Kubernetes | Its administrator's file, `kubeconfig`: see [Kubernetes](kubernetes.md#the-administrator-without-single-sign-on) |
| OpenStack | **Keystone Credentials**, user `admin` |
| Ceph | Its form is off with single sign-on. Turn it back, then use `opc`: `ssh -F local_resources/data/ssh/config ceph1 sudo ceph dashboard sso disable`. The next `./deploy` turns single sign-on on again. |
| Proxmox VE | Realm **Linux PAM**, user `opc` |

## How it works

Keycloak gives its metrics, and counts the logins and their failures, on port 9000 of its virtual machine, which only the monitoring can read.

Keycloak and its database, PostgreSQL, run in containers in the `identity` virtual machine.

1. Ansible installs them.
2. It creates the realm `lab`, its two groups, `labadmin`, and one client per service: what allows the service to ask Keycloak who someone is.
3. It tells Proxmox VE to use Keycloak, and gives its groups their roles. The other services are set up when they are installed.

A service sends your browser to Keycloak, which checks your password, and sends you back with your name and your groups. The service never sees your password. Ceph speaks SAML; the others, OpenID Connect.

Two sets of addresses:

| Who | Where it reaches Keycloak |
|---|---|
| Your browser | The lab host's address, port 7143 |
| The lab's servers (Grafana, Keystone, Kubernetes) | Keycloak's own address inside the lab: nothing leaves the lab |

Keycloak gives each its own endpoints (`hostname-backchannel-dynamic`). Ceph needs no direct call: its sign-in goes through your browser only. Proxmox VE, which runs on the lab host, is the exception: it accepts one address only, so the lab host passes its own address on to Keycloak.

The password of `labadmin` is set once: change it in Keycloak if you wish, then change it in the vault too.

Keycloak is reached at the lab host's address. If you change it with `--ip`, run `./deploy`: certificates are made again, and the services follow.

---

Next: [Install Ceph](ceph.md)
