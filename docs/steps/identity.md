# Step 5: Install single sign-on

**Result:** one account, `labadmin`, administers Grafana and Proxmox VE, and you can add others.

> **Status:** being tested. OpenStack and Ceph do not use it yet: they keep their own accounts.

## Before you start

- [ ] [Step 4](openstack.md) is done

## Run

Nothing to run: `./deploy` continues from step 4.

If it stops, run it again: it continues where it stopped.

On a lab installed before this step existed, `./deploy` creates the `identity` virtual machine, and takes its memory from `compute`. `compute` gives it back at its next [power off](../power.md).

## Check

The password of `labadmin` is `sso_password` in `secrets.json`, in the [data directory](../workflow.md#where-your-data-goes).

| Page | How to sign in |
|---|---|
| Proxmox VE, `https://<machine address>:8006` | Choose the realm **sso**, then log in |
| Grafana, `https://<machine address>:7140` | **Sign in with single sign-on**, once [step 6](monitoring.md) is done |
| Keycloak, `https://<machine address>:7143/admin/lab/console/` | To manage the accounts |

The browser warns about each certificate: accept it.

## Add a person

In Keycloak's console:

1. *Users > Add user*: fill in the name and the email, then give a password in *Credentials*.
2. *Groups > Join group*: choose one.

| Group | Grafana | Proxmox VE | Keycloak |
|---|---|---|---|
| `lab-admins` | Administrator | Administrator | Manages the accounts |
| `lab-viewers` | Viewer | Auditor: sees, changes nothing | Nothing |
| None | No access | Can log in, sees nothing | Nothing |

## How it works

Keycloak and its database, PostgreSQL, run in containers in the `identity` virtual machine.

1. Ansible installs them.
2. It creates the realm `lab`, its two groups, `labadmin`, and one client per service: what allows the service to ask Keycloak who someone is.
3. It tells Proxmox VE to use Keycloak, and gives its groups their roles. Grafana is set up with [step 6](monitoring.md).

A service sends your browser to Keycloak, which checks your password, and sends you back with your name and your groups. This is OpenID Connect. The service never sees your password.

The password of `labadmin` is set once: change it in Keycloak if you wish, `secrets.json` then keeps the old one.

Keycloak is reached at the machine's address. If you change it with `--ip`, run `./deploy`: it gets a new certificate, and the services follow.

---

Next: [Install monitoring](monitoring.md)
