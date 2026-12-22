# Instructions for AI assistants

nexus-opc-lab deploys a private cloud on one lab host. Start with [docs/workflow.md](docs/workflow.md).

## Every service uses single sign-on

A service added to `./deploy` (Kubernetes, GitLab, a database console...) is not finished until it uses single sign-on:

- it has its own client in Keycloak, in [`ansible/templates/identity/setup.sh`](ansible/templates/identity/setup.sh), with its secret in the vault
- the groups `lab-admins` and `lab-viewers` give its rights
- it keeps a local administrator, for the day Keycloak is down
- if it has a web page, it is in `web_pages`, in [`ansible/vars.yml`](ansible/vars.yml)
- its step comes after single sign-on in `deploy`
- [docs/steps/identity.md](docs/steps/identity.md) says how to sign in to it

## Every secret goes into the vault

A new password or secret is one more line of `PASSWORDS` in [`scripts/vault`](scripts/vault); a new key or access file, one of `KEPT_FILES`. Nothing else keeps a password in the data directory. The vault does not depend on single sign-on: it serves when Keycloak is down.

## Every wait can be followed

A wait lists the stages of what it waits for, each with its proof and its diagnosis: see "Making it easy to follow" in [docs/decisions.md](docs/decisions.md). Not a bare time limit.

## Rules of the repository

- Public: English, and nothing specific to one lab (addresses, names, secrets). Those stay in the data directory.
- Each value is defined once, mostly in `ansible/vars.yml`. Versions are pinned.
- A change of the code updates the documentation with it.
