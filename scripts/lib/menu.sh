# The menu: see scripts/menu.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with the other files

# Open the menu, and do what is chosen. What only shows something comes back to it.
open_menu() {
    local file argument chosen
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
            help | status | report) ./nol "${chosen[@]}" || true ;;
            *) break ;;
        esac
    done
    rm -rf "$work_dir"
    exec ./nol "${chosen[@]}"
}
