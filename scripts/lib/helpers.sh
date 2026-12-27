# What every part of deploy uses.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Stop deploy. Argument: why, also for the final report.
die() {
    printf 'deploy: error: %s\n' "$*" >&2
    event error message "$*"
    exit 1
}

# Ask a question, or stop deploy if it has no answer. Ctrl-C ends the question with
# the status 130, sometimes before bash sees it too: it is not a failure.
# Arguments: what to say without an answer, then those of scripts/ask.
ask() {
    local why="$1" status=0
    shift
    scripts/ask "$@" || status=$?
    case "$status" in
        0) ;;
        130) exit 130 ;;
        *) die "$why" ;;
    esac
}

# Add an event to the ones of the run, once it has a folder.
# Arguments: its kind, then the name and the value of each field: see lablog.py.
event() {
    if [ -n "${LAB_EVENTS:-}" ]; then
        python3 scripts/lablog.py "$@"
    fi
}

# Run a command, again if it fails: see DOWNLOAD_TRIES. A first argument
# "--tries N" gives another number. What the last try says tells which service of the
# Internet did not answer, if that is why: see scripts/outage.py.
retry() {
    local try=1 tries=$DOWNLOAD_TRIES said=""
    if [ "$1" = --tries ]; then
        tries=$2
        shift 2
    fi
    # Its errors are shown, and kept.
    until { said="$("$@" 2>&1 >&3 | tee /dev/stderr)"; } 3>&1; do
        if [ "$try" -ge "$tries" ]; then
            python3 scripts/outage.py <<<"$said" || true
            return 1
        fi
        try=$((try + 1))
        printf 'It failed: try %s of %s in %s seconds.\n' "$try" "$tries" "$DOWNLOAD_PAUSE"
        sleep "$DOWNLOAD_PAUSE"
    done
}

# The programs that run in the background, stopped when deploy ends.
progress=""       # scripts/progress, during a playbook
boot_follower=""  # what follows the start of the lab host, during the first step
stop_progress() {
    stop_background "$progress"
    progress=""
}
stop_boot_follower() {
    stop_background "$boot_follower"
    boot_follower=""
}

# Stop a program that runs in the background. Argument: its process, or nothing.
stop_background() {
    if [ -n "$1" ]; then
        kill "$1" 2>/dev/null || true
        wait "$1" 2>/dev/null || true
    fi
}
