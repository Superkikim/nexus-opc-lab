# Tests

Checks of the repository that need no lab. Run them before each commit:

```sh
tests/run              # everything, about a minute
tests/run links steps  # only these
tests/simulate -v Ceph # the scenarios whose name has "Ceph", with what deploy says
```

They use the tools `./deploy` installs in `deploy_data/tools` (Ansible and
OpenTofu). Without them, or to use another copy, set `LAB_TOOLS` to that folder.
The `opentofu` check downloads the providers, so it needs the Internet.

## What each check proves

| Check | Proves |
|---|---|
| `syntax` | Every Bash and Python script, JSON and YAML file can be read. |
| `ansible` | Every playbook passes `--syntax-check` (Ansible reads it without running it), every include is there, every play loads the variables it uses, no variable has a name whose value Ansible replaces with its own, no task gives a secret through `environment`, which `sudo` logs, and the page can show the name of each task as what goes on. |
| `templates` | Every template (a file Ansible fills with variables) renders with made-up values, with no undefined variable and with only the files and passwords that exist at its step, into valid YAML, JSON or Bash. |
| `opentofu` | Each OpenTofu folder is formatted and passes `tofu validate`. |
| `links` | Every relative link of the documentation leads to a page and a heading that exist, and [`README.md`](../README.md) leads to every page. |
| `steps` | Each folder of `steps/` has its files and a well-formed `step.yml`, and its code needs no later step, nor its passwords. |
| `privacy` | No private key, token, e-mail address, home path, or address of a real network. |
| `outages` | When a service of the Internet does not answer, what the tool says is enough to name it, and nothing else is blamed on the Internet. The messages are in [`outages.json`](outages.json). |
| `disks` | The lab host report and the monitoring's collector judge the health of a disk as they should, a disk that sleeps or does not answer keeps what it said last, and one that hangs does not hold the collector. What the disks say, and what is expected, are in [`disk-health.json`](disk-health.json). |
| `updates` | The list of the updates that wait for a server says which ones, whether they are for security, and since when. What `apt` says, and what is expected, are in [`updates.json`](updates.json). |
| `simulate` | The real `./deploy` goes from start to end: success, failure then continue, a service of the Internet that does not answer, Ctrl-C, redeployment, a USB key lost at the restart, no terminal, a version that an installed lab must keep. It runs the playbooks in order, gives each step the secrets of the steps so far and no other, fills the vault step by step, keeps what its owner adds during a run, asks for its password if it changed, keeps the logs, the report and the list of the installed steps, records each question with its answer, and leaves no process, temporary folder or password behind. The page that follows the run opens once, and only when no question waits in the terminal. It shows the run while it goes on and how it ended, even killed; a page that cannot be made does not stop `./deploy`. It does not run the page's JavaScript. |

In [`simulate`](simulate), Ansible, OpenTofu, `ssh`, nexus-seed and the browser are stubs:
stand-ins that answer as a lab would. The scenarios, the order of the playbooks
and what each step brings to the vault are data, in
[`scenarios.json`](scenarios.json): add a scenario there. In a run, `done` is the
last step that is installed after it (all of them if it is not given), and a
`result` of `null` means that it stopped before step 1, and `live` then says how
the page shows its end. `owner` is what you do in the vault while a playbook
runs. `key_lost` makes the lab host lose its USB key at the first restart on it,
and `stages` is what the page then says, in order. `version` gives the code
other versions for that run, and `says` is what `./deploy` must then say. `opens` is false when the run stops
before its page opens in the browser. The made-up values of
the templates are in [`fixtures.yml`](fixtures.yml): a new variable that deploy
gives, or that a playbook registers for a template, goes there.

## What nothing here proves

Only a real lab host shows that the lab works: that packages and images
download, that the services start and answer, that the waits see their stages,
that the SSH and OpenTofu calls are right, and that the USB key boots.
