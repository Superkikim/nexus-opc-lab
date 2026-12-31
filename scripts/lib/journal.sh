# The journal of a run: its folder in the logs, its events, the log of what nol
# shows, the final report and the page of the run.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

run_dir=""        # the folder of this run, before its result is known
interactive=""    # set if nol shows its output on a terminal
recording=""      # set once what nol shows is also kept in a log
recorder=""       # the program that keeps it
succeeded=""      # set once everything is installed

# Start the run: from here on, however nol ends, "finish" closes it.
start_run() {
    make_work_dir
    if [ -t 1 ]; then
        interactive=1
    fi
    run_dir="$logs_dir/$(date +%Y-%m-%d_%H-%M-%S)"
    export LAB_EVENTS="$run_dir/events.jsonl" LAB_VERBOSE="$verbose"
    trap 'finish $?' EXIT
    # Ctrl-C: end with the status that tells it, 130.
    trap 'exit 130' INT
    mkdir -p "$run_dir"
    : >"$LAB_EVENTS"
    event choice message "$typed"
    [ -z "$menu_choice" ] || event choice message "$menu_choice"
    say_how_to_go_on
}

# Keep in the events the command that goes on with this run if it stops: the report and
# the page give it. As long as the lab to reinstall is not erased, --rerun would only
# apply changes to it. A new USB key is not made twice.
say_how_to_go_on() {
    local again="--rerun"
    if [ -n "$same_seed$new_seed" ] && [ -f "$address_file" ]; then
        again="--same-seed"
    fi
    event again command "./nol deploy $again"
}

# From now on, keep in a log what nol shows. Not before: the USB key shows
# a QR code, which must not be kept. A named pipe, so that nol can wait for
# the end of the log. It starts with what you answered before.
start_recording() {
    local commit
    mkfifo "$work_dir/output"
    scripts/record "$run_dir/console.log" <"$work_dir/output" &
    recorder=$!
    # Ansible shows colors only on a terminal.
    if [ -n "$interactive" ]; then
        export ANSIBLE_FORCE_COLOR=1
    fi
    exec >"$work_dir/output" 2>&1
    recording=1
    commit="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
    if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
        commit="$commit, with changes not committed"
    fi
    printf 'Log of %s, commit %s. The USB key is not in it.\n' "$this_command" "$commit"
    scripts/report --answers "$LAB_EVENTS"
}

# Show the final report. Argument: SUCCESS, FAILED or INTERRUPTED.
# Details to add are read from the input.
report() {
    local folder=""
    if [ -n "$recording" ]; then
        folder="${run_dir}_$1"
    fi
    scripts/report "$LAB_EVENTS" "$1" "$folder"
}

# When nol ends, however it ends. Argument: its exit status.
finish() {
    local result=SUCCESS
    stop_boot_follower
    stop_progress
    if [ -z "$succeeded" ]; then
        # 130: stopped with Ctrl-C.
        if [ "$1" = 130 ]; then
            result=INTERRUPTED
        else
            result=FAILED
        fi
        report "$result" </dev/null || true
    fi
    close_tunnel
    end_run "$result" || true
    rm -rf "$work_dir"
    release_lock
}

# Give the folder of the run its final name, which tells how it ended. A run that
# stops before the recording installed nothing: its folder is not kept.
# Argument: the result.
end_run() {
    local waited=0 open="" folder="${run_dir}_$1"
    if [ -z "$recording" ]; then
        stop_live_page "$1" "$run_dir"
        rm -rf "$run_dir"
        return 0
    fi
    # The web pages are those of this run.
    if [ -f "$services_file" ]; then
        cp "$services_file" "$run_dir/services.json"
    fi
    exec >&- 2>&-
    # Wait for the end of the log, but not for ever.
    while kill -0 "$recorder" 2>/dev/null && [ "$waited" -lt 50 ]; do
        sleep 0.1
        waited=$((waited + 1))
    done
    mv "$run_dir" "$folder"
    ln -sfn "$(basename "$folder")" "$logs_dir/latest"
    # Without the live page, the page of the run opens in the browser, unless it
    # was stopped.
    if [ -z "$live_made" ] && [ -n "$interactive" ] && [ "$1" != INTERRUPTED ]; then
        open=--open
    fi
    # shellcheck disable=SC2086 # no argument if it is empty
    scripts/page "$logs_dir" --run "$(basename "$folder")" $open >/dev/null 2>&1 || true
    stop_live_page "$1" "$folder"
}
