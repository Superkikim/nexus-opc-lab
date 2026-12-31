"""The stubs of tests/simulate: one program, which acts as the name it is called
by. It keeps the state of the made-up lab in $SIM, and records what nol asked.
"""

import json
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

import testvault

SIM = Path(os.environ["SIM"])
ADDRESS = "192.0.2.10"          # an address for documentation: nothing answers there
DISKS = [("nvme0n1", 500, False), ("nvme1n1", 500, False), ("sda", 2000, True), ("sdb", 2000, True), ("sdc", 2000, True)]
VMS = {"controller": None, "compute": None, "monitoring": None, "identity": None,
       "ceph1": "disk-a", "ceph2": "disk-b", "ceph3": "disk-c"}
NODES = {"k8s-control": "control", "k8s-worker1": "worker", "k8s-worker2": "worker", "k8s-worker3": "worker"}

# The web pages of the lab: their port, and the name of their password.
PAGES = {"grafana": (7140, "grafana_password"), "kubernetes": (7145, "sso_password"), "openstack": (7141, "openstack_password"),
         "ceph": (8443, "ceph_password"), "proxmox": (8006, "proxmox_password"), "keycloak": (7143, "sso_password")}


def state():
    path = SIM / "state.json"
    return json.loads(path.read_text()) if path.exists() else {}


def set_state(**values):
    (SIM / "state.json").write_text(json.dumps(dict(state(), **values)))


def plan():
    """The run, as scenarios.json describes it."""
    return json.loads((SIM / "plan.json").read_text())


def record(kind, **fields):
    with open(SIM / "record.jsonl", "a") as file:
        file.write(json.dumps(dict(fields, kind=kind)) + "\n")


def write(path, content):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content if isinstance(content, str) else json.dumps(content))


def vms():
    return {name: {"id": 100 + i, "address": "10.77.0.%d" % (11 + i), "hdd": hdd, "disks": {}}
            for i, (name, hdd) in enumerate(VMS.items())}


# --- The playbooks ------------------------------------------------------------
# What each one writes on this computer, from the variables nol gives.

def confirm(given):
    disks = DISKS + [("nvme2n1", 1000, False)] * bool(plan().get("extra_ssd"))
    write(given["survey_file"], {"required": [name for name, _, _ in DISKS], "offered": [name for name, _, _ in disks[len(DISKS):]],
                                 "disks": [{"name": name, "size": size * 10 ** 9, "model": "Disk", "serial": "S-" + name,
                                            "data": not plan().get("empty_disks")}
                                           for name, size, _ in disks]})


def debian(given):
    write(given["address_file"], ADDRESS + "\n")
    write(given["known_hosts_file"], "lab ssh-ed25519 AAAAsimulated\n")
    set_state(installed=given["lab_host_name"], booted=False, admin=False, away=False)


def admin(given):
    set_state(admin=True)


def proxmox(given):
    write(given["services_file"], {"lab_host": ADDRESS, "vault": given["vault_file"], "sso_user": given["sso_user"],
                                   "pages": [{"id": name, "title": name, "lan_port": port, "user": "user", "password": password}
                                             for name, (port, password) in PAGES.items()]})


def vms_prepare(given):
    write(given["token_file"], "simulated@pam!lab=%f\n" % time.time())
    write(given["description_file"], {"node": "lab", "dns_servers": ["192.0.2.1"], "dns_domain": "lan"})


def openstack(given):
    write(Path(given["openstack_dir"]) / "ca.pem", "simulated\n")
    write(Path(given["openstack_dir"]) / "clouds.yaml", "clouds: {}\n")


def kubernetes_project(given):
    folder = Path(given["kubernetes_dir"])
    write(folder / "openstack.json", {"auth_url": "https://10.77.0.10:5000", "id": "simulated", "secret": "simulated", "ca": "simulated"})
    write(folder / "cluster.tfvars.json", {})


def kubernetes(given):
    write(Path(given["kubernetes_dir"]) / "kubeconfig", "simulated\n")
    write(given["kubernetes_gateway_file"], "10.77.0.150")


EFFECTS = {"confirm.yml": confirm, "debian.yml": debian, "admin.yml": admin, "proxmox.yml": proxmox,
           "vms-prepare.yml": vms_prepare, "openstack.yml": openstack, "kubernetes-project.yml": kubernetes_project,
           "kubernetes.yml": kubernetes}


def interrupt(name):
    """Wait for the Ctrl-C of this run, if it comes while this program works."""
    if plan().get("interrupt") == name:
        (SIM / "interrupt-now").write_text("")
        time.sleep(60)
        sys.exit("ERROR: the interruption did not come")


def ansible_playbook(arguments):
    given, secrets, playbook, hosts, user = {}, {}, "", [], ""
    rest = iter(arguments)
    for argument in rest:
        if argument == "-i":
            hosts = [host for host in next(rest).split(",") if host]
        elif argument == "-u":
            user = next(rest)
        elif argument == "-e":
            value = next(rest)
            if value.startswith("@"):
                secrets.update(json.loads(Path(value[1:]).read_text()))
            elif value.startswith("{"):
                given.update(json.loads(value))
        elif argument.endswith((".yml", ".yaml")):
            playbook = argument
    name = os.path.basename(playbook)
    if not Path(playbook).is_file():
        sys.exit("ERROR: no playbook %s" % playbook)
    # The names of the secrets only, never their values.
    lab, step = Path(given["vault_file"]).parent, int(Path(playbook).resolve().parent.name.split("-")[0])
    kept = testvault.entries(testvault.open_vault(lab, SIM)[0]) if step else {}
    services = json.loads((lab / "services.json").read_text()) if (lab / "services.json").exists() else {"pages": []}
    record("playbook", name=name, step=step, hosts=hosts, user=user, secrets=sorted(secrets), vault=sorted(kept),
           others=sorted(key for key, value in secrets.items() if key not in kept or kept[key].password != value),
           pages=sorted(page["id"] for page in services["pages"] if "entry" in page))
    plan = json.loads((SIM / "plan.json").read_text())
    if plan.get("owner", {}).get("during") == name:
        testvault.use(lab, SIM, plan["owner"]["does"])

    def event(kind, **fields):
        if os.environ.get("LAB_EVENTS"):
            with open(os.environ["LAB_EVENTS"], "a") as file:
                file.write(json.dumps(dict(fields, time=time.time(), kind=kind)) + "\n")

    print("\nANSIBLE PLAY [%s]" % name, flush=True)
    event("play", name=name)
    event("task", name="Simulate " + name)
    # What the live page holds while this playbook runs.
    if plan.get("peek") == name:
        time.sleep(2.5)
        shutil.copy(Path(os.environ["LAB_EVENTS"]).parent.parent / "live.js", SIM / "peek.js")
    if plan.get("kill") == name:
        time.sleep(2.5)
        (SIM / "kill-now").write_text("")
        time.sleep(10)
    if plan.get("meanwhile", {}).get("during") == name:
        # In another terminal: it knows nothing of this run.
        environment = {key: value for key, value in os.environ.items() if key != "LAB_EVENTS"}
        done = subprocess.run(["/bin/bash", "./nol", *plan["meanwhile"]["command"]], env=environment, stdin=subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        record("meanwhile", status=done.returncode, said=" ".join(done.stdout.split()))
    interrupt(name)
    if plan.get("fail") == name:
        event("result", status="failed", host=hosts[0], task="Simulate " + name, message="simulated failure")
        print("fatal: [%s]: FAILED! => simulated failure" % hosts[0])
        sys.exit(2)
    if name in EFFECTS:
        EFFECTS[name](given)
    event("result", status="changed", host=hosts[0], task="Simulate " + name, message="")


def tofu(arguments):
    words = [argument for argument in arguments if not argument.startswith("-chdir=")]
    record("tofu", command=words[0])
    if words[0] == "init" and "outage" in plan():
        sys.exit("could not connect to %s: dial tcp 192.0.2.1:443: i/o timeout" % plan()["outage"])
    if words[0] == "apply":
        if "openstack" in os.environ.get("OS_AUTH_TYPE", ""):
            for node in NODES:
                print('openstack_compute_instance_v2.node["%s"]: Creation complete after 1s [id=1]' % node)
        else:
            for name in VMS:
                print('proxmox_virtual_environment_vm.vm["%s"]: Creation complete after 1s [id=1]' % name)
        print("Apply complete!")
    elif words[0] == "output" and words[-1] == "vms":
        print(json.dumps(vms()))
    elif words[0] == "output" and words[-1] == "cluster":
        nodes = {name: {"role": role, "address": "10.77.0.%d" % (150 + i), "internal": "10.78.0.%d" % (11 + i)}
                 for i, (name, role) in enumerate(NODES.items())}
        print(json.dumps({"subnet_id": "simulated", "nodes": nodes}))


# --- The lab host, as ssh sees it ---------------------------------------------

def ssh(arguments):
    config, user, rest = "", "", list(arguments)
    while rest and rest[0].startswith("-"):
        option = rest.pop(0)
        if option in ("-f", "-O"):
            return
        if option in ("-F", "-l", "-o", "-S", "-L", "-D"):
            value = rest.pop(0)
            config, user = (value if option == "-F" else config), (value if option == "-l" else user)
    command = " ".join(rest[1:])
    now = state()
    if now.get("off"):
        sys.exit(255)
    live = "controller" in config     # nexus-seed's configuration, for its live system
    up = now.get("booted") if live else now.get("installed") and not now.get("away")
    if not up:
        sys.exit(255)
    if "tail -n" in command:
        time.sleep(600)
    elif command == "hostname":
        print(now["installed"])
    elif command.endswith("/boot_id"):
        print("boot-%d-%d" % (now.get("boots", 1), now.get("starts", 1)))
    elif command.endswith("/proc/uptime"):
        # Long ago, unless it was turned on again.
        print(60 if now.get("starts", 1) > 1 else 90000)
    elif "/sys/class/net/" in command:
        print("02:00:00:00:00:01")
    elif command == "sudo -n qm list":
        print("VMID NAME STATUS MEM(MB) BOOTDISK(GB) PID")
        for number, name in enumerate(VMS, 100):
            print("%d %s %s 4096 16.00 1" % (number, name, "stopped" if name == plan().get("vm_down") else "running"))
    elif command.startswith("sudo -n systemctl "):
        record("power", action=rest[-2])
        set_state(off=True)
    elif command.endswith("/api/v1/alerts"):
        labels = [{"alertname": name} for name in plan().get("alerts", [])]
        labels += [{"alertname": name, "severity": "warning"} for name in plan().get("warnings", [])]
        print(json.dumps({"data": {"alerts": [{"state": "firing", "labels": {**label, "where": "ceph1"},
                                                "annotations": {"summary": "What it means.", "check": "Where to look.", "action": "What to do."}} for label in labels]}}))
    elif command.startswith("lsblk "):
        if now.get("key", plan().get("key_lost")):
            print('NAME="sdz" TRAN="usb" SIZE="8G" LABEL="NEXUS_SIMKEY"')
    elif command.startswith("sudo -n sh -s -- "):
        # The first restart loses the key and starts the installed system, the
        # second one leaves that system.
        lost = "boots" not in now
        set_state(boots=2, key=not lost, away=not lost)
    elif command == "sudo -n true" and not live and user != "root" and not now.get("admin"):
        sys.exit(1)
    elif command.startswith("sh -s --"):
        sys.stdin.read()
        print("firmware\tUEFI\nvirtualization\tyes\nx86-64-v3\tyes\ninternet\tyes")
        for name, _, rotates in DISKS:
            print("rotational %s\t%d" % (name, rotates))
            print('smart %s\t{"smart_status": {"passed": true}}' % name)


def ssh_keygen(arguments):
    if "-R" not in arguments:
        path = arguments[arguments.index("-f") + 1]
        write(path, "simulated key\n")
        write(path + ".pub", "ssh-ed25519 AAAAsimulated\n")


def said():
    """The events of the run so far."""
    return Path(os.environ["LAB_EVENTS"]).read_text()


def until(true):
    """Wait for something to be true. LIMIT, in tests/simulate, ends a run that never sees it."""
    while not true():
        time.sleep(0.2)


def nexus_seed(arguments):
    data = Path(arguments[arguments.index("--data-dir") + 1])
    record("nexus-seed", command=arguments[0])
    booted = data / "receiver" / "booted.json"
    if arguments[0] == "create":
        # The key is made: nol sees its checksum, and nothing more is asked.
        write(data / "checksums" / "SIMKEY", "simulated\n")
        until(lambda: "Waiting for the lab host to start" in said())
    if plan().get("key_lost"):
        # You plug the key in again once nol says that it is lost.
        until(lambda: "It does not see the key" in said())
        set_state(key=True)
        until(lambda: state().get("away"))
        write(booted, {"seed_id": "SIMKEY", "address": ADDRESS})
        until(lambda: "type your code" in said())
        booted.unlink()
    disks = [{"name": name, "size_bytes": size * 10 ** 9, "usb": False, "model": "Disk", "serial": "S-" + name}
             for name, size, _ in DISKS]
    write(data / "receiver" / "approved.json",
          {"seed_id": "SIMKEY", "address": ADDRESS, "machine": {"cpu": {"cores": 16}, "memory_bytes": 128 * 1024 ** 3, "disks": disks}})
    write(data / "receiver" / "keys" / "SIMKEY.json", {"name": "SIMKEY"})
    write(data / "controller" / "ssh_config", "# simulated\n")
    for name in ("controller/id_ed25519", "controller/id_ed25519.pub", "receiver/cert.pem", "receiver/key.pem"):
        write(data / name, "simulated\n")
    set_state(booted=True, installed=False, admin=False)


def mktemp(arguments):
    made = subprocess.run(["/usr/bin/mktemp"] + arguments, capture_output=True, text=True, check=True).stdout
    record("mktemp", path=made.strip())
    print(made, end="")


def main():
    # Ctrl-C ends a stub by its signal, as it ends the programs it stands for.
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    name, arguments = sys.argv[1], sys.argv[2:]
    stubs = {"ansible-playbook": ansible_playbook, "tofu": tofu, "ssh": ssh, "ssh-keygen": ssh_keygen,
             "nexus-seed": nexus_seed, "mktemp": mktemp}
    if name in stubs:
        stubs[name](arguments)
    elif name in ("open", "xdg-open", "osascript", "browser"):
        record("browser", arguments=arguments)
    elif name == "ping":
        interrupt(name)
        sys.exit(1 if state().get("off") else 0)
    else:
        record("unexpected", name=name)
        sys.exit("simulate: %s must not run" % name)


if __name__ == "__main__":
    main()
