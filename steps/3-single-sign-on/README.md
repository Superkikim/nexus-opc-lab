# Step 3: Install single sign-on

**Result:** one account, `labadmin`, administers every web interface, and you can add others.

## What it is

Proxmox VE, Ceph, OpenStack, Kubernetes and Grafana each have a web page, and each could have its own accounts and passwords. With *single sign-on*, one service holds the accounts of people, and the others ask it who you are. Here, this service is Keycloak.

It is installed before the monitoring, Ceph, OpenStack and Kubernetes: each one plugs itself into it when it is installed.

You can find why the lab uses Keycloak in the [“Single sign-on” section of Decisions](../../docs/decisions.md#single-sign-on).

## Before you start

- [ ] [Step 2](../2-virtual-machines/README.md) is done

## Run

This step runs automatically, after step 2 succeeds.

## Check

Open Keycloak's page. You can find its address in the [“Sign in” section of Getting started](../../docs/getting-started.md#5-sign-in). Sign in as `labadmin`, whose password is the entry **Single sign-on, for every web interface** of [the vault](../../docs/workflow.md#passwords-and-keys). You see the accounts and the groups of the lab.

The other pages accept this account too, once their step is done:

| Page | How to sign in |
|---|---|
| Grafana | **Sign in with single sign-on** |
| Headlamp (Kubernetes) | **Sign in** |
| OpenStack | Choose **Single sign-on** |
| Ceph | It sends you to Keycloak by itself |
| Proxmox VE | Choose the realm **sso**, then log in |

The browser warns about each certificate: accept it. OpenStack also sends you through port 7144, with a certificate to accept.

## Add a person

In Keycloak's console:

1. *Users > Add user*: fill in the name and the email, then give a password in *Credentials*.
2. *Groups > Join group*: choose one. The group gives the rights of the person, in every service:

| Group | Proxmox VE | OpenStack | Grafana | Kubernetes | Keycloak |
|---|---|---|---|---|---|
| `lab-admins` | Administrator | `admin` of the `admin` project | Administrator | `cluster-admin`: everything | Manages the accounts |
| `lab-viewers` | Auditor: sees, changes nothing | `reader` of the `admin` project | Viewer | `view`: reads the applications, not their secrets | Nothing |
| None | Can log in, sees nothing | No access | No access | Can log in, sees nothing | Nothing |

**Ceph does not read the groups.** Give the person an account in Ceph, with the same name and a role (`administrator` or `read-only`):

```sh
ssh -F deploy_data/lab/ssh/config ceph1
openssl rand -base64 24 | sudo cephadm shell -- ceph dashboard ac-user-create <name> -i - read-only --force-password
```

## Get in without single sign-on

If Keycloak is down, every service keeps its own account. Their passwords are in the **Rescue accounts** of [the vault](../../docs/workflow.md#passwords-and-keys).

| Page | How |
|---|---|
| Grafana | Its login form, user `opc` |
| Kubernetes | Its administrator's file, `kubeconfig`. You can find how to use it in the [“The administrator without single sign-on” section of Kubernetes](../7-kubernetes/README.md#the-administrator-without-single-sign-on) |
| OpenStack | **Keystone Credentials**, user `admin` |
| Ceph | Its form is off with single sign-on. Turn it back on, then use `opc`: `ssh -F deploy_data/lab/ssh/config ceph1 sudo ceph dashboard sso disable`. The next `./nol deploy` turns single sign-on on again. |
| Proxmox VE | Realm **Linux PAM**, user `opc` |

## How it works

When you open a page, the service sends your browser to Keycloak. Keycloak checks your password, and sends you back with your name and your groups. The service never sees your password.

For this, both sides must speak the same language, a standard way to ask who signs in. Ceph speaks SAML; the others, OpenID Connect, a more recent one.

Keycloak and its database, PostgreSQL, run in containers in the `identity` virtual machine.

1. Ansible installs them.
2. It creates in Keycloak:
   - the *realm* `lab`, a separate set of accounts
   - its two groups, and `labadmin`
   - the *client* of Proxmox VE: a client allows a service to ask Keycloak who someone is
3. It tells Proxmox VE to use Keycloak, and gives its groups their roles.

Each later step does the same for its own service: it creates its client, then tells the service to use Keycloak. All use the same tasks, [`common/tasks/sso-client.yml`](../../common/tasks/sso-client.yml), which run Keycloak's own command line in its container. In Keycloak's console, *Clients* shows them, one more after each step.

### Its addresses

| Who | Where it reaches Keycloak |
|---|---|
| Your browser | The lab host's address, port 7143 |
| The lab's servers (Grafana, Keystone, Kubernetes) | Keycloak's own address inside the lab: nothing leaves the lab |

Keycloak answers each with the addresses it can reach: this is its setting `hostname-backchannel-dynamic`. Two services differ:

- **Ceph** needs no direct call: its sign-in goes through your browser only.
- **Proxmox VE**, which runs on the lab host, accepts one address only, so the lab host passes its own address on to Keycloak.

To change the lab host's address, run `./nol deploy --ip <new address>`: certificates are made again, and the services follow.

### Good to know

- The password of `labadmin` is set once: once the lab is deployed, change it in Keycloak if you wish, then change it in the vault too.
- `./nol deploy` sets the clients again at each run, with their secrets, addresses and *mappers*, which choose what a service learns about a person. What you change in the client of a service of the lab is lost: use a client of your own.
- Keycloak gives its metrics, and counts the logins and their failures, on port 9000 of its virtual machine, which only the monitoring can read.

---

Next: [Install monitoring](../4-monitoring/README.md)
