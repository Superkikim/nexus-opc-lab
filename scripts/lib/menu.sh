# The menu: see scripts/menu.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Whether the menu can be shown.
can_ask() {
    [ -t 0 ] && [ -t 1 ] && [ "${TERM:-dumb}" != dumb ]
}

# Ask what deploy does, unless an option says it: then nol starts again with the
# answer. Arguments: those of nol.
choose_what() {
    local file command_chosen option title
    [ -z "$rerun$same_seed$new_seed" ] || return 0
    # The first time, there is nothing to choose.
    if [ ! -f "$address_file" ] && ! has_usb_key; then
        new_seed=1
        return 0
    fi
    can_ask || die "without a terminal, say what to do: --rerun, --same-seed or --new-seed."
    make_work_dir
    trap 'rm -rf "$work_dir"' EXIT
    file="$work_dir/choice"
    scripts/menu "$file" deploy || exit $?
    [ -s "$file" ] || exit 0
    { read -r command_chosen && read -r option; } <"$file"
    title="$(cat "$file.title")"
    rm -rf "$work_dir"
    LAB_TYPED="$typed" LAB_MENU_CHOICE="$title" exec ./nol "$@" "$option"
}

# Open the menu, and do what is chosen. What only shows something comes back to it.
open_menu() {
    local file argument chosen title
    make_work_dir
    trap 'rm -rf "$work_dir"' EXIT
    file="$work_dir/choice"
    while true; do
        scripts/menu "$file" || exit $?
        chosen=()
        while read -r argument; do
            chosen+=("$argument")
        done <"$file"
        case "${chosen[0]:-quit}" in
            quit) return 0 ;;
            status | report) ./nol "${chosen[@]}" || true ;;
            *) break ;;
        esac
    done
    title="$(cat "$file.title")"
    rm -rf "$work_dir"
    LAB_TYPED="$typed" LAB_MENU_CHOICE="$title" exec ./nol "${chosen[@]}"
}
