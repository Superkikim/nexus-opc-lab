"""The pages of the lab in Grafana: the plan of the "Lab" dashboard, the virtual
machines in detail, and the problems with what to do about them.

Each is a Business Text panel: these filters give it the queries it needs, and
the script that draws the page from their results (files/lab-panel.js,
files/vms-panel.js or files/problems-panel.js, after files/panel-common.js), with its
style. The plan also reads what changes fast from Grafana Live, by itself. The plan
and the problems read the texts of the alerts from Prometheus, through Grafana.
"""

import json
from pathlib import Path

PROMETHEUS = {"type": "prometheus", "uid": "prometheus"}
LOKI = {"type": "loki", "uid": "loki"}

FILES = Path(__file__).resolve().parent.parent / "files"


def growth(metric):
    """The slower of its paces over a long and a short time: what stopped growing
    does not count."""
    long, short = f"deriv({metric}[FULL_WINDOW])", f"deriv({metric}[FULL_RECENT])"
    return f"{long} < {short} or {short}"


def logins(error, window):
    """The logins of a period. increase() misses the value a counter is born with: one
    that did not exist at the start of the period adds its first."""
    counter = f'keycloak_user_events_total{{job="keycloak", realm="SSO_REALM", event="login", error{error}}}'
    return (f"(sum(increase({counter}[{window}])) or vector(0))"
            f" + (sum(min_over_time({counter}[{window}]) unless {counter} offset {window}) or vector(0))")


OPENSTACK_PROBLEMS = (
    'count({__name__=~"openstack_(nova|neutron|cinder)_agent_state"} == 0'
    ' or {__name__=~"openstack_(nova|neutron|cinder|glance|identity|placement)_up"} == 0'
    ' or up{job="openstack"} == 0) > bool 0'
)

# What the script reads, by name.
QUERIES = {
    # The layers whose step is done: see common's tasks/monitor.yml.
    "layers": "lab_layer_installed",
    # A server that sends nothing any more is down: Prometheus alone would give its
    # last value for 5 minutes.
    "up": 'last_over_time(up{job="server"}[SILENCE])',
    "alerts": 'ALERTS{alertstate="firing"}',
    # How many problems are looked for: all the rules but those of "layers", and
    # those that only prepare a value.
    "watched": 'sum(prometheus_rule_group_rules{rule_group!~".*;(installed|recorded)"})',
    # What lab-inventory finds on the lab host.
    "inventory": '{__name__=~"lab_.+"}',
    "cpu": '100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])))',
    # Each thread of the lab host's processor, until its live values arrive.
    "threads": '100 * (1 - irate(node_cpu_seconds_total{role="lab_host", mode="idle"}[1m]))',
    "cores": 'count(node_cpu_seconds_total{role="lab_host", mode="idle"})',
    "memory_total": "node_memory_MemTotal_bytes",
    "memory_free": "node_memory_MemAvailable_bytes",
    "temperature": (
        'max by (chip) (node_hwmon_temp_celsius{role="lab_host"} * on (instance, chip) group_left (chip_name)'
        ' node_hwmon_chip_names{chip_name=~"k10temp|zenpower|coretemp|nvme"})'
    ),
    "disk_rate": (
        'sum by (device) (rate(node_disk_read_bytes_total{role="lab_host"}[2m])'
        ' + rate(node_disk_written_bytes_total{role="lab_host"}[2m]))'
    ),
    "net_in": 'rate(node_network_receive_bytes_total{role="lab_host"}[2m])',
    "net_out": 'rate(node_network_transmit_bytes_total{role="lab_host"}[2m])',
    "mirror_missing": (
        'node_md_disks_required{role="lab_host"} - ignoring (state)'
        ' node_md_disks{role="lab_host", state="active"}'
    ),
    "ceph_health": "max(ceph_health_status)",
    "osd_meta": "ceph_osd_metadata",
    "osd_up": "ceph_osd_up",
    "osd_used": "ceph_osd_stat_bytes_used",
    "osd_total": "ceph_osd_stat_bytes",
    # A daemon's database, and the room it has on a slower disk besides it.
    "osd_db_used": "ceph_bluefs_db_used_bytes",
    "osd_db_slow": "ceph_bluefs_slow_total_bytes",
    # How fast what is on the disks grows, in bytes per second.
    "osd_growth": growth("ceph_osd_stat_bytes_used"),
    "volume_growth": growth("lab_volume_used_bytes"),
    "pool_stored": "ceph_pool_stored * on (pool_id) group_left (name) ceph_pool_metadata",
    "pool_free": "ceph_pool_max_avail * on (pool_id) group_left (name) ceph_pool_metadata",
    "pve_cpus": "proxmox_vm_cpus",
    "pve_memory": "proxmox_vm_maxmem",
    "storage_used": "proxmox_storage_used",
    "storage_total": "proxmox_storage_total",
    "openstack": (
        '{__name__=~"openstack_(nova_vcpus_used|nova_vcpus_available|nova_memory_used_bytes|'
        'nova_memory_available_bytes|nova_running_vms|cinder_volumes|neutron_floating_ips|glance_images)"}'
    ),
    "openstack_state": f"2 * ({OPENSTACK_PROBLEMS}) or vector(0)",
    # What Prometheus reads itself, up or not. A server that stops sending is not
    # there: the plan knows how many there are. Kubernetes has its own nodes.
    "sources_up": (
        'count(up{cluster!="kubernetes", job!="server"} == 1 or last_over_time(up{job="server"}[SILENCE]) == 1)'
    ),
    "sources_read": 'count(up{cluster!="kubernetes", job!="server"})',
    "kubernetes": 'last_over_time(up{job="kubernetes"}[SILENCE])',
    "keycloak": 'up{job="keycloak"}',
    # Who signed in to the lab's realm, and who failed to.
    "logins": logins('=""', "24h"),
    "login_failures": logins('!=""', "24h"),
    "login_failures_now": logins('!=""', "5m"),
    "probes": "probe_success",
    # The updates that wait: the packages, each counted once whatever the number of
    # servers; then the servers to restart, the time of the oldest wait, and the servers
    # that do not download their list any more.
    "updates": "count(count by (package) (updates_package)) or vector(0)",
    "updates_security": 'count(count by (package) (updates_package{security="yes"})) or vector(0)',
    "updates_restart": "count(updates_restart) or vector(0)",
    "updates_wait": "time() - min(updates_package or updates_restart)",
    "updates_blind": "count(time() - updates_looked > UPDATES_BLIND * 86400) or vector(0)",
    "updates_listed": "count(updates_looked)",
    "monitoring_state": 'count(up{job!="server"} == 0) > bool 0 or vector(0)',
}

LOG_QUERIES = {
    "log_hosts": 'count(count by (host) (count_over_time({host=~".+"}[1h])))',
    "log_errors": 'sum(count_over_time({host=~".+", source!="kubernetes"} | detected_level=~"error|critical|fatal" [ERRORS_WINDOW]))',
}


# What only the page of the virtual machines reads: what Proxmox VE sees of any of
# them, with or without an agent inside.
VMS_QUERIES = {
    "pve_cpu": "proxmox_vm_cpu",
    "pve_mem": "proxmox_vm_mem",
    "pve_uptime": "proxmox_vm_uptime",
}
VMS_PAGE = (
    "up", "alerts", "inventory", "cpu", "cores", "memory_total", "memory_free", "osd_meta", "osd_used",
    "osd_total", "osd_db_used", "osd_db_slow", "pve_cpus", "pve_memory", *VMS_QUERIES,
)
# What the page of the problems reads.
PROBLEMS_PAGE = ("alerts", "watched", "up")
# Read over the period of the dashboard, for their curves.
HISTORY = ("cpu", "memory_total", "memory_free", "pve_cpu", "pve_mem")


def target(name, expr, datasource, history=False):
    query = {"refId": name, "datasource": datasource, "expr": expr}
    if datasource == LOKI:
        query["queryType"] = "instant"
    elif history:
        query.update(instant=False, range=True, interval="15s")
    else:
        query["instant"] = True
    return query


def config(vms, settings, style):
    """What a script is given: CONFIG, above it and panel-common.js."""
    first = [settings["monitoring_vm"], *settings["ceph_vms"], settings["controller_vm"], settings["compute_vm"]]
    order = first + sorted(set(vms) - set(first))
    nodes = settings["kubernetes_nodes"]
    return {
        "vms": {name: {"id": vms[name]["id"]} for name in order},
        "ceph_vms": settings["ceph_vms"],
        # What each virtual machine that is not one of Ceph's is there for.
        "roles": {role: settings[f"{role}_vm"] for role in ("monitoring", "identity", "controller", "compute")},
        "pages": {page["id"]: f"https://{settings['lab_host_address']}:{page['lan_port']}{page.get('path', '')}"
                  for page in settings["web_pages"]},
        "dashboards": settings["dashboards"],
        "prometheus": PROMETHEUS["uid"],
        "classes": settings["classes"],
        "default_class": settings["default_class"],
        "vms_storage": settings["vms_storage"],
        "lan_bridge": settings["lan_bridge"],
        "internal_bridge": settings["internal_bridge"],
        "internal_network": settings["internal_network"],
        "floating_ips": int(settings["floating_ips"]),
        "kubernetes_nodes": list(nodes),
        "kubernetes_control": sum(node["role"] == "control" for node in nodes.values()),
        "errors": {"window": settings["errors_window"], "warning": int(settings["errors_warning"])},
        "failed_logins_warning": int(settings["failed_logins_warning"]),
        "live": {"stream": settings["live_stream"], "seconds": int(settings["live_seconds"])},
        "full_soon": int(settings["full_soon_hours"]) * 3600,
        "updates_late_days": int(settings["updates_late_days"]),
        "styles": (FILES / style).read_text(),
    }


def filled(expr, settings):
    values = {
        "SILENCE": settings["server_silence"], "FULL_WINDOW": settings["full_window"],
        "FULL_RECENT": settings["full_recent"], "ERRORS_WINDOW": settings["errors_window"],
    }
    for name, value in values.items():
        expr = expr.replace(f"[{name}]", f"[{value}]")
    return expr.replace("SSO_REALM", settings["sso_realm"]).replace("UPDATES_BLIND", str(settings["updates_blind_days"]))


def panel(vms, settings, page, style, element, targets):
    """A Business Text panel: its script, after CONFIG and what the pages share."""
    script = "\n".join([
        f"const CONFIG = {json.dumps(config(vms, settings, style))};",
        (FILES / "panel-common.js").read_text(),
        (FILES / page).read_text(),
    ])
    empty = f'<div class="{element}"></div>'
    return {
        "id": 100,
        "type": "marcusolsson-dynamictext-panel",
        # No frame nor title around the page. The script gives the panel its
        # height: h only serves until it has run.
        "title": "",
        "transparent": True,
        "gridPos": {"x": 0, "y": 0, "w": 24, "h": 30},
        "datasource": {"type": "datasource", "uid": "-- Mixed --"},
        "targets": targets,
        "fieldConfig": {"defaults": {}, "overrides": []},
        "options": {
            # All the data at once, to one script.
            "renderMode": "data",
            "content": empty,
            "defaultContent": empty,
            "afterRender": script,
            "helpers": "",
            "styles": "",
            "editors": ["afterRender"],
            "editor": {"format": "auto", "language": "javascript"},
            "externalStyles": [],
            "contentPartials": [],
            "status": "",
            "wrap": True,
        },
    }


def lab_plan(vms, settings):
    """The plan of the lab. vms are the virtual machines as OpenTofu created them."""
    targets = [target(name, filled(expr, settings), PROMETHEUS) for name, expr in QUERIES.items()]
    targets += [target(name, filled(expr, settings), LOKI) for name, expr in LOG_QUERIES.items()]
    return panel(vms, settings, "lab-panel.js", "lab-panel.css", "lab", targets)


def lab_vms(vms, settings):
    """The page of the virtual machines, each with its recent history."""
    targets = [target(name, filled(QUERIES.get(name) or VMS_QUERIES[name], settings), PROMETHEUS,
                      history=name in HISTORY) for name in VMS_PAGE]
    return panel(vms, settings, "vms-panel.js", "vms-panel.css", "vms", targets)


def lab_problems(vms, settings):
    """The page of the problems, each with what it means and what to do."""
    targets = [target(name, filled(QUERIES[name], settings), PROMETHEUS) for name in PROBLEMS_PAGE]
    return panel(vms, settings, "problems-panel.js", "problems-panel.css", "problems", targets)


class FilterModule:
    def filters(self):
        return {"lab_plan": lab_plan, "lab_vms": lab_vms, "lab_problems": lab_problems}
