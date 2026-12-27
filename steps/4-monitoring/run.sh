# Install the monitoring, and what it watches on each server.
#
# shellcheck shell=bash disable=SC2034,SC2154 # variables shared with scripts/lib and the other steps

playbook monitoring.yml "$MONITORING_VM,$vms,$address"
