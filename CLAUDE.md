# Instructions for AI assistants

nexus-opc-lab deploys a private cloud on one lab host. Start with [docs/workflow.md](docs/workflow.md).

## One folder is one step

`steps/<number>-<subject>/` holds all that belongs to a step: its page (`README.md`), what it declares (`step.yml`), its variables, playbooks, templates and files. What several steps use is in `common/`.

A step uses only `common/` and the steps with a lower number: their files, variables, secrets and services. What two steps use, and the first does not own, goes to `common/`.

A playbook lists in `vars_files` the `vars.yml` files it reads, and no other.

## Every service uses single sign-on

A service added to the lab (Kubernetes, GitLab, a database console...) is not finished until it uses single sign-on:

- its step creates its own client in Keycloak, before the service needs it, with the shared tasks [`common/tasks/sso-client.yml`](common/tasks/sso-client.yml); the client's secret is one of the `passwords` of the step
- the groups `lab-admins` and `lab-viewers` give its rights
- it keeps a local administrator, for the day Keycloak is down
- if it has a web page, it is in `web_pages`, in [`common/vars.yml`](common/vars.yml), and in the `pages` of its step
- its step comes after single sign-on in the order of the steps
- [steps/3-single-sign-on/README.md](steps/3-single-sign-on/README.md) says how to sign in to it

## Every step brings its monitoring

What a step installs is watched before the step ends: its metrics, its pages and its problems are in its `monitoring` folder, which [`common/tasks/monitor.yml`](common/tasks/monitor.yml) gives to the monitoring.

## Every secret goes into the vault

A new password or secret is one more line of `passwords` in the `step.yml` of the step that brings it; a new key or access file, one of `files`. [`scripts/vault`](scripts/vault) reads them:

- when a step starts, its passwords are made and written in the vault, then given to Ansible, with those of the steps before
- when it ends, its files and the addresses of its pages are added

So a step only has the secrets of the steps up to its own. Nothing else keeps a password in the data directory. The vault does not depend on single sign-on: it serves when Keycloak is down.

A secret is not an argument of a command, where the list of processes shows it: it goes through the standard input, or the environment that a script sets for its own commands. Not through `environment` of Ansible: `sudo` writes it in the logs, `no_log` or not. An exception is explained by a comment there. A task that handles one has `no_log`, and a task after it says why it failed, without the secret.

## Every wait can be followed

A wait lists the stages of what it waits for, each with its proof and its diagnosis: see "Making it easy to follow" in [docs/decisions.md](docs/decisions.md). Not a bare time limit.

## Rules of the repository

- Run `tests/run` before each commit: see [tests/README.md](tests/README.md).
- Public: English, and nothing specific to one lab (addresses, names, secrets). Those stay in the data directory.
- Each value is defined once: in the `vars.yml` of the step that brings it, or in `common/vars.yml` when a step before it reads it too, or no step in particular brings it. Versions are pinned. A version that cannot be installed over another one is in `versions`, in the `step.yml` of its step: `./nol` then refuses to change it on an installed lab.
- A change of the code updates the documentation with it.
- The texts of the commands of `./nol` are in [`scripts/commands.json`](scripts/commands.json), which the menu and the help read. [docs/workflow.md](docs/workflow.md) repeats them: `tests/run` checks it.
- Every new question to the user is a real choice, or protects from a loss that cannot be undone. An option of the command answers it too, and then it is not asked.
