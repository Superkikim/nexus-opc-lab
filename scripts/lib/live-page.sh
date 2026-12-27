# The page that shows the run while it goes on.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Called once the run has its folder, before the first question. $LAB_EVENTS is
# the file of its events, and $interactive is set on a terminal.
start_live_page() {
    :
}

# Called when the run ends, however it ends: the folder of the run still has its
# first name, and the terminal still shows what is written.
# Arguments: SUCCESS, FAILED or INTERRUPTED, then the final folder of the run, or
# nothing if it is not kept.
stop_live_page() {
    :
}
