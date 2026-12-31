# Tests

Checks of the repository that need no lab. Run them before each commit:

```sh
tests/run              # everything, about a minute
tests/run links steps  # only these
tests/simulate -v Ceph # the scenarios whose name has "Ceph", with what nol says
```

They use the tools `./nol deploy` installs in `deploy_data/tools` (Ansible and
OpenTofu). Without them, or to use another copy, set `LAB_TOOLS` to that folder.
The `opentofu` check downloads the providers, so it needs the Internet.

## What each check proves

| Check | Proves |
|---|---|
| `syntax` | Every Bash and Python script, JSON and YAML file can be read. |
| `ansible` | Every playbook passes `--syntax-check` (Ansible reads it without running it), every include is there, every play loads the variables it uses, no variable has a name whose value Ansible replaces with its own, no task gives a secret through `environment`, which `sudo` logs, and the page can show the name of each task as what goes on. |
| `templates` | Every template (a file Ansible fills with variables) renders with made-up values, with no undefined variable and with only the files and passwords that exist at its step, into valid YAML, JSON or Bash. |
| `alerts` | Each alert says what it means, where to look and what to do. |
| `opentofu` | Each OpenTofu folder is formatted and passes `tofu validate`. |
| `links` | Every relative link of the documentation leads to a page and a heading that exist, and [`README.md`](../README.md) leads to every page. |
| `steps` | Each folder of `steps/` has its files and a well-formed `step.yml`, and its code needs no later step, nor its passwords. |
| `privacy` | No private key, token, e-mail address, home path, or address of a real network. |
| `outages` | When a service of the Internet does not answer, what the tool says is enough to name it, and nothing else is blamed on the Internet. The messages are in [`outages.json`](outages.json). |
| `disks` | The lab host report and the monitoring's collector judge the health of a disk as they should, a disk that sleeps or does not answer keeps what it said last, and one that hangs does not hold the collector. What the disks say, and what is expected, are in [`disk-health.json`](disk-health.json). |
| `updates` | The list of the updates that wait for a server says which ones, whether they are for security, and since when. What `apt` says, and what is expected, are in [`updates.json`](updates.json). |
| `nol` | The commands of `./nol` are the same everywhere: the texts, the messages and the documentation only name commands and options that exist, and [Workflow](../docs/workflow.md#the-commands) describes each one with the words of [`commands.json`](../scripts/commands.json), which the menu and the help read. What `status` reads in the steps is right, the menu and `status` show the alerts in the color of the worst one, and the lab has enough time to stop and to start. |
| `simulate` | The real `./nol` goes from start to end. **To install:** success, failure then continue, a service of the Internet that does not answer, Ctrl-C, reinstallation, a USB key lost at the restart, disks without data, no terminal, a version that an installed lab must keep. **Around it:** the menu, a lab turned off and on, a lab that `deploy` turns on, a second command refused while one works, a command without a lab. It runs the playbooks in order, gives each step the secrets of the steps so far and no other, fills the vault step by step, keeps what its owner adds during a run, asks for its password if it changed, keeps the logs, the report and the list of the installed steps, records each question with its answer, and leaves no process, temporary folder, lock or password behind. The page that follows the run opens once, and only when no question waits in the terminal. It shows the run while it goes on and how it ended, even killed; a page that cannot be made does not stop `./nol`. It does not run the page's JavaScript. |

In [`simulate`](simulate), Ansible, OpenTofu, `ssh`, nexus-seed, the browser and the network are stubs:
stand-ins that answer as a lab would. The scenarios, the order of the playbooks
and what each step brings to the vault are data, in
[`scenarios.json`](scenarios.json): add a scenario there. In a run:

| Key | What |
|---|---|
| `command` | What follows `./nol`: `deploy` if it is not given, and an empty list for the menu |
| `answers` | The questions, in order: their prompts and what is typed are in `answers`, above the scenarios. Those of the menu start with `menu:`. `menu: quit` waits for a menu that opens: it hides the cursor |
| `done` | The last step that is installed after the run: all of them if it is not given |
| `shown` | The last step that the page shows as installed, if it differs |
| `result` | How the run ends. `null`: it stopped before step 1, and `live` says how the page shows its end |
| `says` | What `./nol` must say: a text, or a list of them, in order |
| `files` | Files put in the folder of `./nol` before the run |
| `vm_down` | A virtual machine that does not start |
| `extra_ssd` | The lab host has an additional SSD |
| `interrupt` | The playbook during which Ctrl-C is pressed, or `ping`: while the lab host is waited for |
| `status` | The exit status. Below 0: the signal that ended it, -2 for Ctrl-C |
| `refused` | An installation refused before it starts |
| `opens` | False when the run stops before its page opens in the browser |
| `new_lab` | The passwords must be new, or not. By default, only after a reinstallation |
| `owner` | What you do in the vault while a playbook runs |
| `meanwhile` | A command tried in another terminal while a playbook runs, and why it is refused |
| `power` | What the lab host is asked: to turn off |
| `alerts`, `warnings` | The alerts of the monitoring: what is broken, and what is only a warning |
| `key_lost` | The lab host loses its USB key at the first restart on it. `stages` is what the page then says, in order |
| `empty_disks` | The disks hold no data |
| `version` | Other versions in the code, for this run |

The made-up values of the templates are in [`fixtures.yml`](fixtures.yml): a new variable that nol
gives, or that a playbook registers for a template, goes there.

## What nothing here proves

Only a real lab host shows that the lab works: that packages and images
download, that the services start and answer, that the waits see their stages,
that the SSH and OpenTofu calls are right, that the USB key boots, and that the
magic packet turns the lab host on.
