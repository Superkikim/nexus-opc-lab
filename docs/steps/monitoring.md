# Step 5: Install monitoring

**Result:** one page shows how the whole lab is doing.

## Before you start

- [ ] [Step 4](openstack.md) is done

## Run

Nothing to run: `./deploy` continues from step 4.

If it stops, run it again: it continues where it stopped.

## Check

`./deploy` shows Grafana's address when it ends. Open it in a browser, and accept its certificate: your computer must be [connected to the lab](../workflow.md#reach-the-lab).

The user is `opc`. Its password is `grafana_password` in `secrets.json`, in the [data directory](../workflow.md#where-your-data-goes).

The first page is the **Lab** dashboard. If **Problems** says *None*, everything is fine.

## What is created

| In Grafana | What it shows |
|---|---|
| **Lab** | How the whole lab is doing: see below |
| **Node Exporter Full** | Everything about one server: the community's [Node Exporter Full](https://grafana.com/grafana/dashboards/1860) dashboard |
| **Ceph** (folder) | Ceph's own dashboards, with [one of their bugs](https://bugzilla.redhat.com/show_bug.cgi?id=2380071) corrected |
| *Drilldown > Logs* | The logs of all the servers, in one place |

The **Lab** dashboard, from top to bottom:

| Panel | What it shows |
|---|---|
| Problems | How many problems there are: *None* if all is fine |
| Ceph | Ceph's health: *OK*, *Warning* or *Error* |
| OpenStack | How many of its services are down: *OK* if none |
| OpenStack instances | How many instances run |
| The machine: processor, memory, temperatures | Over time. Temperatures: the processor, and the hottest SSD |
| Virtual machines: processor, memory | Each virtual machine, at the latest measure |
| Space used | Each Ceph storage class, the storage of the virtual machines, and the machine's system |
| Problems (table) | Each problem, and where it is |
| Latest errors in the logs | The errors of all the servers |

Metrics are kept for 30 days, up to 10 GB. Logs are kept for two weeks.

## How it works

Everything runs in containers, in the `monitoring` virtual machine:

| Tool | Role |
|---|---|
| Prometheus | Stores the metrics, and looks for problems |
| Loki | Stores the logs |
| Grafana | Shows both |

1. Ansible installs them.
2. It installs an agent, Alloy, on every server. Alloy sends the server's metrics and logs.
3. Proxmox VE sends its own metrics. Prometheus collects those of Ceph and OpenStack.

Prometheus and Loki have no password: they accept data only from the machine and the virtual machines, not from OpenStack's instances.

Problems are shown, not sent: the lab sends no mail.

---

Back to the [workflow](../workflow.md)
