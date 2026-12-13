"""The plan of the lab: the first panel of the "Lab" dashboard, in Grafana.

It is a Canvas panel: boxes for the machine, its virtual machines and their
services. Each box takes the color of its state, and a click on it shows its
links: how to manage it, and what to see about it.

Every query answers 0 (fine), 1 (warning) or 2 (down), which the panel shows in
green, orange or red.
"""

import json
from urllib.parse import quote

PROMETHEUS = {"type": "prometheus", "uid": "prometheus"}

# Heights and places in the panel, in pixels. Widths are percentages of the
# panel, to follow the screen.
FRAME = (0, 285)  # top, height
SERVICES = (45, 55)
VMS = (110, 90)
MIRROR = (215, 50)
HINT = (295, 25)
MARGIN = 2.0  # of the frame, on each side
GAP = 0.5  # around each box

WHITE = "#ffffff"


def server_state(name):
    """Down if it sends no metrics, a warning if a problem is about it."""
    server = f'up{{job="server", instance="{name}"}}'
    alerts = f'ALERTS{{alertstate="firing", where=~"{name}(,.*)?"}}'
    return f"max(2 * absent({server}) or count({alerts}) > bool 0 or vector(0))"


CEPH_STATE = "max(ceph_health_status) or vector(2)"

OPENSTACK_STATE = (
    'count({__name__=~"openstack_(nova|neutron|cinder)_agent_state"} == 0'
    ' or {__name__=~"openstack_(nova|neutron|cinder|glance|identity|placement)_up"} == 0'
    ' or up{job="openstack"} == 0) > bool 0'
)
OPENSTACK_STATE = f"2 * ({OPENSTACK_STATE}) or vector(0)"

# Metrics that stopped arriving, from the sources Prometheus reads itself.
MONITORING_STATE = 'count(up{job!="server"} == 0) > bool 0 or vector(0)'

MIRROR_STATE = (
    'max(node_md_disks_required{role="machine"} - ignoring (state)'
    ' node_md_disks{role="machine", state="active"} > bool 0) or vector(2)'
)


def link(title, url):
    return {"title": title, "url": url, "targetBlank": True}


def logs(title, selector):
    """Grafana's Explore page, on these logs."""
    pane = {
        "datasource": "loki",
        "queries": [{"refId": "A", "datasource": {"type": "loki", "uid": "loki"}, "expr": selector}],
        "range": {"from": "now-1h", "to": "now"},
    }
    return link(title, "/explore?schemaVersion=1&panes=" + quote(json.dumps({"logs": pane}), safe=""))


def element(name, text, top_height, left, width, links=(), state=None, frame=False):
    """A box. With a state, its background takes its color, or its border if it
    is a frame around other boxes."""
    top, height = top_height
    color = {"field": state, "fixed": "text"} if state else {"fixed": "transparent"}
    box = {
        "name": name,
        "type": "rectangle",
        "constraint": {"horizontal": "scale", "vertical": "top"},
        "placement": {"left": round(left, 3), "right": round(100 - left - width, 3), "top": top, "height": height},
        "config": {
            "align": "center",
            "valign": "top" if frame else "middle",
            "color": {"fixed": "text" if frame or not state else WHITE},
            "size": 16 if state else 12,
            "text": {"mode": "fixed", "fixed": text},
        },
        "background": {"color": {"fixed": "transparent"} if frame else color},
        "border": {"color": color, "width": 2 if frame else 0, "radius": 4},
        "links": list(links),
    }
    return box


def lab_plan(vms, machine_name, machine_address, web_pages, ceph_vms, controller_vm, compute_vm,
             monitoring_vm, dashboards):
    """The panel, from the virtual machines as OpenTofu created them."""
    pages = {page["id"]: f"https://{machine_address}:{page['lan_port']}" for page in web_pages}

    def metrics(name):
        query = f"var-job=server&var-nodename={name}&var-node={name}"
        return link("Its metrics", f"/d/{dashboards['server']}?{query}")

    def server_links(name):
        return [metrics(name), logs("Its logs", f'{{host="{name}"}}')]

    queries = {}
    elements = []

    def add(name, text, place, left, width, query=None, links=(), frame=False):
        if query:
            queries[name] = query
        elements.append(element(name, text, place, left, width, links, name if query else None, frame))

    # The machine, around everything else: it comes first, to stay behind.
    add(machine_name, f"{machine_name}: the machine, with Proxmox VE", FRAME, 0, 100,
        server_state(machine_name), [link("Manage in Proxmox VE", pages["proxmox"])] + server_links(machine_name),
        frame=True)

    groups = [
        {
            "name": "Monitoring",
            "text": "Monitoring",
            "vms": [monitoring_vm],
            "state": MONITORING_STATE,
            "links": [logs("All the logs", '{host=~".+"}'),
                      link("All the servers", f"/d/{dashboards['server']}")],
        },
        {
            "name": "Ceph",
            "text": "Ceph: the storage",
            "vms": ceph_vms,
            "state": CEPH_STATE,
            "links": [link("Manage in Ceph", pages["ceph"]),
                      link("The cluster", f"/d/{dashboards['ceph_cluster']}"),
                      link("Its disks", f"/d/{dashboards['ceph_disks']}"),
                      link("Its pools", f"/d/{dashboards['ceph_pools']}")],
        },
        {
            "name": "OpenStack",
            "text": "OpenStack: the private cloud",
            "vms": [controller_vm, compute_vm],
            "state": OPENSTACK_STATE,
            "links": [link("Manage in OpenStack", pages["openstack"]),
                      logs("Its logs", '{source="openstack"}')],
        },
    ]

    slot = (100 - 2 * MARGIN) / sum(len(group["vms"]) for group in groups)
    left = MARGIN
    for group in groups:
        width = slot * len(group["vms"])
        add(group["name"], group["text"], SERVICES, left + GAP, width - 2 * GAP, group["state"], group["links"])
        for name in group["vms"]:
            links = [link("Manage in Proxmox VE", f"{pages['proxmox']}/#v1:0:=qemu%2F{vms[name]['id']}")]
            links += server_links(name)
            if name in ceph_vms:
                links.append(link("Seen by Ceph", f"/d/{dashboards['ceph_host']}?var-ceph_hosts={name}"))
            add(name, name, VMS, left + GAP, slot - 2 * GAP, server_state(name), links)
            left += slot

    add("SSD mirror", "SSD mirror: the system and the virtual disks", MIRROR, MARGIN + GAP,
        100 - 2 * (MARGIN + GAP), MIRROR_STATE, [metrics(machine_name)])
    add("Hint", "Click a box to manage it or to see more. Green: fine. Orange: a problem. Red: down.",
        HINT, 0, 100)

    return {
        "id": 100,
        "type": "canvas",
        "title": "The lab",
        "gridPos": {"x": 0, "y": 0, "w": 24, "h": 10},
        "datasource": PROMETHEUS,
        "targets": [
            {"refId": f"Q{number}", "datasource": PROMETHEUS, "expr": query, "legendFormat": name, "instant": True}
            for number, (name, query) in enumerate(queries.items())
        ],
        "fieldConfig": {
            "defaults": {
                "color": {"mode": "thresholds"},
                "thresholds": {
                    "mode": "absolute",
                    "steps": [
                        {"value": None, "color": "green"},
                        {"value": 1, "color": "orange"},
                        {"value": 2, "color": "red"},
                    ],
                },
            },
            "overrides": [],
        },
        "options": {
            "inlineEditing": False,
            "showAdvancedTypes": False,
            "panZoom": False,
            "tooltip": {"mode": "single", "disableForOneClick": False},
            "root": {"name": "root", "type": "frame", "elements": elements},
        },
    }


class FilterModule:
    def filters(self):
        return {"lab_plan": lab_plan}
