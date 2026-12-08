# Step 5: Install the monitoring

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
| **Lab** | Problems, the machine, the virtual machines, the space left, the latest errors |
| **Node Exporter Full** | Everything about one server |
| **Ceph** (folder) | Ceph's own dashboards |
| *Drilldown > Logs* | The logs of all the servers, in one place |

Metrics are kept for 30 days, logs for two weeks.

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

Problems are shown, not sent: the lab has no mail server.

---

Back to the [workflow](../workflow.md)
