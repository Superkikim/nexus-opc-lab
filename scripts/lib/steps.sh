# The steps: the folders steps/<number>-<subject>. Nothing else gives their number
# nor their title, which is in their step.yml.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

step_folders=()   # the folder of each step, by number
last_step=""
step_folder=""    # the folder of the running step

find_steps() {
    local folder number
    for folder in steps/[0-9]*-*; do
        number="${folder#steps/}"
        step_folders[${number%%-*}]="$folder"
    done
    for number in "${!step_folders[@]}"; do
        last_step="$number"
    done
}

# The folder of a step. Argument: its subject, the name of its folder without
# its number.
folder_of() {
    local folder
    for folder in "${step_folders[@]}"; do
        if [ "${folder#steps/*-}" = "$1" ]; then
            printf '%s\n' "$folder"
            return 0
        fi
    done
    die "no step has the subject $1."
}

# Run a step, from its title to its place in the state of the lab. Never call it in
# a condition, nor before || or &&: Bash would let its errors pass.
# Argument: the number of the step.
run_step() {
    begin_step "$1"
    # shellcheck disable=SC1090,SC1091 # each one is checked by itself
    . "$step_folder/run.sh"
    end_step "$1"
}

begin_step() {
    local title
    step_folder="${step_folders[$1]}"
    title="$("$venv/bin/python" -c 'import sys, yaml; print(yaml.safe_load(open(sys.argv[1]))["name"])' "$step_folder/step.yml")"
    if [ "$1" != "$BOOT_STEP" ] && [ -z "$recording" ]; then
        start_recording
    fi
    scripts/report --title "STEP $1/$last_step: $title"
    event step number "$1" name "$title"
    begin_step_secrets "$1"
    # Before the step installs anything: it may stop half-way.
    "$venv/bin/python" scripts/versions "$steps_file" keep "$step_folder"
}

end_step() {
    end_step_secrets "$1"
    keep_done "$1"
    event "done" number "$1"
}

# Remember that a step is installed in this lab. Argument: the number of the step.
keep_done() {
    python3 - "$steps_file" "$1" <<'EOF'
import json, os, sys

path, number = sys.argv[1], int(sys.argv[2])
state = json.load(open(path)) if os.path.exists(path) else {"done": []}
state["done"] = sorted({*state["done"], number})
with open(path + ".new", "w") as file:
    file.write(json.dumps(state) + "\n")
os.replace(path + ".new", path)
EOF
}
