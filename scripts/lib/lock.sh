# One command at a time changes the lab: see scripts/lock.py.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

locked=""    # set while this command holds the lock

# Hold the lock until nol ends, or stop if another command holds it.
take_lock() {
    local holder
    holder="$(python3 scripts/lock.py take "$lock_file" $$ "$command")" ||
        die "another command works on the lab: ${holder:-it cannot be read}. Wait for its end, or stop it with Ctrl-C in its terminal."
    locked=1
    trap release_lock EXIT
}

release_lock() {
    if [ -n "$locked" ]; then
        rm -f "$lock_file"
        locked=""
    fi
}
