# The tools nol needs. They are in the project: nothing is installed on the
# computer itself.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

install_tools() {
    # nexus-seed is a Git submodule: a clone does not always include it.
    if [ ! -x nexus-seed/nexus-seed ]; then
        printf 'Downloading nexus-seed...\n'
        retry git submodule update --init nexus-seed || die "cannot download nexus-seed."
    fi
    if ! cmp -s common/requirements.txt "$venv/requirements.txt"; then
        printf 'Installing Ansible...\n'
        { python3 -m venv "$venv" && retry "$venv/bin/pip" install -q --disable-pip-version-check -r common/requirements.txt; } ||
            die "cannot install Ansible."
        cp common/requirements.txt "$venv/requirements.txt"
    fi
    retry scripts/get-opentofu "$tofu_home" || die "cannot install OpenTofu."
}
