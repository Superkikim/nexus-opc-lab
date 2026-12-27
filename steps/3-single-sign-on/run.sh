# Install single sign-on, before the services that use it: each one plugs itself
# into it.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

playbook identity.yml "$IDENTITY_VM,$address"
