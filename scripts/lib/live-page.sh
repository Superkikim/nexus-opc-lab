# The page that follows the run while it goes on: live.html, in the logs. See
# scripts/page. It is a comfort: deploy goes on without it.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

live_page=""     # the program that keeps the page up to date
live_made=""     # set once the page is there

# Called once the run has its folder, before the first question. $LAB_EVENTS is
# the file of its events, and $interactive is set on a terminal.
start_live_page() {
    local open=""
    # It opens in the browser only if someone is at the terminal.
    if [ -n "$interactive" ] && [ -t 0 ]; then
        open=--open
    fi
    # shellcheck disable=SC2086 # no argument if it is empty
    "$venv/bin/python" scripts/page "$logs_dir" --start "$run_dir" "$vault_file" "$vault_store" \
        "$services_file" "$steps_file" "$SSO_USER" $open "${step_folders[@]}" </dev/null || return 0
    live_made=1
    # It never writes to the terminal.
    "$venv/bin/python" scripts/page "$logs_dir" --live "$run_dir" $$ </dev/null >/dev/null 2>&1 &
    live_page=$!
}

# Called when the run ends, however it ends: the page then says how.
# Arguments: SUCCESS, FAILED or INTERRUPTED, then the folder of the run.
stop_live_page() {
    stop_background "$live_page"
    live_page=""
    if [ -n "$live_made" ]; then
        "$venv/bin/python" scripts/page "$logs_dir" --end "$2" "$1" </dev/null >/dev/null 2>&1 || true
    fi
}
