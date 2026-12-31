# OpenTofu, which creates servers: the virtual machines, and the instances of
# Kubernetes. Each step that uses it has its configuration in opentofu/.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

tofu() {
    "$tofu_home/tofu" -chdir="$step_folder/opentofu" "$@"
}

# Prepare the configuration of the running step.
# Argument: the folder where OpenTofu remembers what it created.
prepare_tofu() {
    export TF_DATA_DIR="$PWD/$tofu_home/data-${step_folder##*/}"
    export TF_IN_AUTOMATION=1
    printf 'Preparing OpenTofu: the first time, it downloads what it needs...\n'
    retry tofu init -input=false -reconfigure -backend-config="path=$1/terraform.tfstate" >/dev/null ||
        die "cannot prepare OpenTofu."
}

# Create what the configuration describes. To be run by "create", which tries again.
# Arguments: a title for what it shows, then OpenTofu's options.
tofu_apply() {
    local title="$1"
    shift
    event task name "Create with OpenTofu: $title"
    tofu apply -input=false -auto-approve -no-color "$@" |
        tee -a "$applied" |
        scripts/tofu-output "$title"
}

# Create servers. Arguments: what they are, for the error, then the command.
create() {
    local servers="$1"
    shift
    : >"$applied"
    retry --tries "$APPLY_TRIES" "$@" || die "cannot create $servers."
}
