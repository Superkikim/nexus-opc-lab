# The page that follows the run while it goes on: live.html, in the logs. See
# scripts/page. It is a comfort: deploy goes on without it.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

live_page=""     # the program that keeps the page up to date
live_made=""     # set once the page is there
live_open=""     # set if it is to open in the browser: someone is at the terminal

# Called once the run has its folder, before the first question. $LAB_EVENTS is
# the file of its events.
start_live_page() {
    "$venv/bin/python" scripts/page "$logs_dir" --start "$run_dir" "$vault_file" "$vault_store" \
        "$services_file" "$steps_file" "$SSO_USER" "${step_folders[@]}" </dev/null || return 0
    live_made=1
    if [ -n "$interactive" ] && [ -t 0 ]; then
        live_open=--open
    fi
    # It never writes to the terminal.
    "$venv/bin/python" scripts/page "$logs_dir" --live "$run_dir" $$ </dev/null >/dev/null 2>&1 &
    live_page=$!
}

# Say where it is, and open it in the browser. The browser then comes in front of the
# terminal: called when deploy has nothing to ask there for a while. Only the first
# call counts. A file remembers it: a program in the background may call this too.
show_live_page() {
    if [ -n "$live_made" ] && [ ! -e "$work_dir/live-shown" ]; then
        : >"$work_dir/live-shown"
        # shellcheck disable=SC2086 # no argument if it is empty
        "$venv/bin/python" scripts/page "$logs_dir" --show $live_open </dev/null || true
    fi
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
