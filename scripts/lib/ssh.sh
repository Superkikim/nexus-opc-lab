# SSH: to the lab host, and through it to the servers inside the lab.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# The lab host's host key is recorded under one name, as its address can change.
host_key_alias=lab

# The lab's own SSH key: the one of nexus-seed only serves to install.
prepare_ssh() {
    mkdir -p "$ssh_dir" "$tofu_dir"
    if [ ! -f "$ssh_key" ]; then
        ssh-keygen -q -t ed25519 -N '' -C nexus-opc-lab -f "$ssh_key"
    fi
    cat >"$lab_ssh" <<EOF
# The virtual machines, and Kubernetes' nodes, once created.
Include "$vms_ssh"
Include "$kubernetes_ssh"

Host *
    User $ADMIN_USER
    IdentityFile "$ssh_key"
    IdentitiesOnly yes
    HostKeyAlias $host_key_alias
    UserKnownHostsFile "$known_hosts"
    StrictHostKeyChecking yes
EOF
}

# Run a command on the lab host. Arguments: SSH configuration, user, command.
on_lab_host() {
    local config="$1" user="$2"
    shift 2
    ssh -n -F "$config" -l "$user" -o BatchMode=yes -o ConnectTimeout=5 "$address" "$@"
}

# Say what is looked for, before a check that takes seconds if the lab host is off.
say_looking() {
    printf '\nLooking for the lab host at %s...\n' "$address"
}

# What tells one start of the installed lab host from another: nothing if it does
# not answer.
boot_id() {
    on_lab_host "$lab_ssh" "$ADMIN_USER" cat /proc/sys/kernel/random/boot_id 2>/dev/null || true
}

# Where the start of the lab host stands: the first of these stages that is not
# passed, then why, one per line. Ctrl-C stops its Python programs without a word.
# Arguments: SSH configuration, user, command.
lab_host_stage() {
    local config="$1" user="$2" error
    shift 2
    if ! error="$(python3 -c 'import signal, socket, sys
signal.signal(signal.SIGINT, signal.SIG_DFL)
try:
    socket.create_connection((sys.argv[1], 22), 3).close()
except OSError as problem:
    sys.exit(str(problem))' "$address" 2>&1)"; then
        # It may answer to ping before its SSH server listens.
        if python3 -c 'import signal, subprocess, sys
signal.signal(signal.SIGINT, signal.SIG_DFL)
try:
    sys.exit(subprocess.call(["ping", "-c", "1", sys.argv[1]], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3))
except subprocess.TimeoutExpired:
    sys.exit(1)' "$address"; then
            printf '2\non the network, no SSH server yet: %s\n' "$error"
        else
            printf '1\nnot seen on the network: %s\n' "$error"
        fi
    elif ! error="$(on_lab_host "$config" "$user" true 2>&1)"; then
        printf '3\nSSH server there, login refused: %s\n' "${error##*$'\n'}"
    elif ! error="$(on_lab_host "$config" "$user" "$@" 2>&1)"; then
        error="${error##*$'\n'}"
        printf '4\nlogged in, not ready: %s\n' "${error:-the command does not succeed yet}"
    else
        printf '5\nready\n'
    fi
}

# Wait until a command succeeds on the lab host, following its start: its network,
# its SSH server, the login, then the command.
# Arguments: SSH configuration, user, timeout in seconds, command.
wait_for_lab_host() {
    local config="$1" user="$2" timeout="$3" started=$SECONDS now stage previous="" shown=0
    shift 3
    printf 'Waiting for the lab host at %s, %s min at most: its network, its SSH server, the\nlogin, then the end of its start.\n' \
        "$address" "$((timeout / 60))"
    event task name "Wait for the lab host to answer"
    while true; do
        now="$(lab_host_stage "$config" "$user" "$@")"
        stage="${now%%$'\n'*}"
        if [ "$now" != "$previous" ] || [ $((SECONDS - shown)) -ge 60 ]; then
            printf '    %s s, stage %s/4: %s\n' $((SECONDS - started)) "$((stage < 4 ? stage : 4))" "${now#*$'\n'}"
            previous="$now"
            shown=$SECONDS
        fi
        if [ "$stage" = 5 ]; then
            return 0
        fi
        # Again and again: the card does not listen while the lab host still turns off.
        if [ "$stage" = 1 ] && [ -n "$waking" ]; then
            scripts/magic-packet "$waking" "$address" || waking=""
        fi
        if [ $((SECONDS - started)) -ge "$timeout" ]; then
            case $stage in
                1) die "$address is not on the network after $timeout seconds. Look at the screen of the lab host: is it on, and did it start? Is its network cable plugged in?" ;;
                2) die "$address answers, but its SSH server does not after $timeout seconds. Look at the screen of the lab host: did it finish to start?" ;;
                3) die "$address refuses the SSH login after $timeout seconds: ${now#*$'\n'}" ;;
                *) die "$address is not ready after $timeout seconds: ${now#*$'\n'}" ;;
            esac
        fi
        sleep 2
    done
}

# A port of this computer that is free, for a tunnel.
free_port() {
    python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'
}

# Open a tunnel through the lab host: SSH carries connections from a port of this
# computer. Arguments: what it leads to, for the error, then ssh's options for it.
open_tunnel() {
    local target="$1"
    shift
    printf '\nConnecting to %s, through the lab host...\n' "$target"
    ssh -f -N -M -S "$tunnel" -F "$lab_ssh" -o BatchMode=yes -o ExitOnForwardFailure=yes \
        "$@" "$address" || die "cannot reach $target through SSH."
}

close_tunnel() {
    if [ -S "$tunnel" ]; then
        ssh -S "$tunnel" -O exit "$address" 2>/dev/null || true
    fi
}

# Reach new servers by name, through the lab host.
# Arguments: their resource in OpenTofu, the file it wrote about them, the file of
# their host keys, and the SSH configuration to write.
reach_servers() {
    local resource="$1" file="$2" host_keys="$3" config="$4" server
    # A new server has a new SSH key, even if its name is not new.
    if [ -f "$host_keys" ]; then
        sed -n "s/.*$resource"'\["\(.*\)"\]: Creation complete.*/\1/p' "$applied" | while read -r server; do
            ssh-keygen -q -R "$server" -f "$host_keys" >/dev/null 2>&1 || true
        done
    fi
    python3 - "$file" "$host_keys" "$address" >"$config" <<'EOF'
import json, sys

path, known_hosts, lab_host = sys.argv[1:]
servers = json.load(open(path))
# The file of the cluster has more than its nodes.
for name, server in servers.get("nodes", servers).items():
    print(f"""Host {name}
    HostName {server["address"]}
    HostKeyAlias {name}
    ProxyJump {lab_host}
    UserKnownHostsFile "{known_hosts}"
    StrictHostKeyChecking accept-new
""")
EOF
}
