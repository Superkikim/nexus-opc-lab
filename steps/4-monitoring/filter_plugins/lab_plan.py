"""The plan of the lab: the first panel of the "Lab" dashboard, in Grafana.

It is a Business Text panel: this filter gives it the queries it needs, and the
script that draws the plan from their results (files/lab-panel.js), with its
style (files/lab-panel.css). The script also reads what changes fast from Grafana
Live, by itself.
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
    "probes": "probe_success",
    "monitoring_state": 'count(up{job!="server"} == 0) > bool 0 or vector(0)',
}

LOG_QUERIES = {
    "log_hosts": 'count(count by (host) (count_over_time({host=~".+"}[1h])))',
    "log_errors": 'sum(count_over_time({host=~".+", source!="kubernetes"} | detected_level=~"error|critical|fatal" [ERRORS_WINDOW]))',
}


def target(name, expr, datasource):
    query = {"refId": name, "datasource": datasource, "expr": expr}
    if datasource == LOKI:
        query["queryType"] = "instant"
    else:
        query["instant"] = True
    return query


def lab_plan(vms, ceph_vms, controller_vm, compute_vm, monitoring_vm, web_pages, lab_host_address,
             dashboards, classes, vms_storage, lan_bridge, internal_bridge, internal_network,
             floating_ips, errors_window, errors_warning, kubernetes_nodes, server_silence, live_stream,
             live_seconds, full_window, full_recent, full_soon_hours):
    """The panel. vms are the virtual machines as OpenTofu created them."""
    first = [monitoring_vm, *ceph_vms, controller_vm, compute_vm]
    order = first + sorted(set(vms) - set(first))
    config = {
        "vms": {name: {"id": vms[name]["id"]} for name in order},
        "ceph_vms": ceph_vms,
        "pages": {page["id"]: f"https://{lab_host_address}:{page['lan_port']}{page.get('path', '')}" for page in web_pages},
        "dashboards": dashboards,
        "classes": classes,
        "vms_storage": vms_storage,
        "lan_bridge": lan_bridge,
        "internal_bridge": internal_bridge,
        "internal_network": internal_network,
        "floating_ips": floating_ips,
        "kubernetes_nodes": kubernetes_nodes,
        "errors": {"window": errors_window, "warning": errors_warning},
        "live": {"stream": live_stream, "seconds": live_seconds},
        "full_soon": full_soon_hours * 3600,
        "styles": (FILES / "lab-panel.css").read_text(),
    }
    script = f"const CONFIG = {json.dumps(config)};\n" + (FILES / "lab-panel.js").read_text()
    empty = '<div class="lab"></div>'
    windows = {"SILENCE": server_silence, "FULL_WINDOW": full_window, "FULL_RECENT": full_recent, "ERRORS_WINDOW": errors_window}

    def filled(expr):
        for name, value in windows.items():
            expr = expr.replace(f"[{name}]", f"[{value}]")
        return expr

    return {
        "id": 100,
        "type": "marcusolsson-dynamictext-panel",
        # No frame nor title around the plan. The script gives the panel its
        # height: h only serves until it has run.
        "title": "",
        "transparent": True,
        "gridPos": {"x": 0, "y": 0, "w": 24, "h": 30},
        "datasource": {"type": "datasource", "uid": "-- Mixed --"},
        "targets": [target(name, filled(expr), PROMETHEUS) for name, expr in QUERIES.items()]
        + [target(name, filled(expr), LOKI) for name, expr in LOG_QUERIES.items()],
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


class FilterModule:
    def filters(self):
        return {"lab_plan": lab_plan}
