# Set up Keycloak's realm: its groups, its clients and its administrator. Run in
# Keycloak's container, as often as needed. Written by nexus-opc-lab.
set -euo pipefail

realm=[[ sso_realm ]]

kc() {
    /opt/keycloak/bin/kcadm.sh "$@" --config /tmp/kcadm.config
}

# One value per line, without quotes. Arguments: what to get, its field.
values() {
    kc get "$@" --format csv --noquotes
}

trap 'rm -f /tmp/kcadm.config' EXIT
kc config credentials --server http://localhost:8080 --realm master \
    --user "$KC_BOOTSTRAP_ADMIN_USERNAME" --password "$KC_BOOTSTRAP_ADMIN_PASSWORD"

kc get "realms/$realm" >/dev/null 2>&1 || kc create realms -s realm="$realm" -s enabled=true
# It is reachable from the local network: slow down who guesses passwords, those
# of Keycloak's own administrator too.
kc update realms/master -s bruteForceProtected=true
kc update "realms/$realm" -s displayName=nexus-opc-lab -s bruteForceProtected=true

group_id() {
    values groups -r "$realm" -q search="$1" -q exact=true --fields id
}
for group in [[ sso_groups.admins ]] [[ sso_groups.viewers ]]; do
    [ -n "$(group_id "$group")" ] || kc create groups -r "$realm" -s name="$group"
done
# The administrators also manage the accounts, in this realm only.
kc add-roles -r "$realm" --gname [[ sso_groups.admins ]] --cclientid realm-management --rolename realm-admin

# A client is a service that asks Keycloak who someone is. It gets the groups of
# the person. Arguments: its name, its secret, where it sends browsers back.
client() {
    local id settings
    id="$(values clients -r "$realm" -q clientId="$1" --fields id)"
    settings="\"clientId\": \"$1\", \"secret\": \"$2\", \"redirectUris\": $3,
        \"enabled\": true, \"publicClient\": false, \"standardFlowEnabled\": true,
        \"directAccessGrantsEnabled\": false, \"attributes\": {\"post.logout.redirect.uris\": \"+\"}"
    if [ -n "$id" ]; then
        kc update "clients/$id" -r "$realm" -f - <<JSON
{$settings}
JSON
    else
        kc create clients -r "$realm" -f - <<JSON
{$settings, "protocolMappers": [{"name": "groups", "protocol": "openid-connect",
    "protocolMapper": "oidc-group-membership-mapper", "config": {"claim.name": "groups",
    "full.path": "false", "id.token.claim": "true", "access.token.claim": "true",
    "userinfo.token.claim": "true"}}]}
JSON
    fi
}
client grafana "$LAB_GRAFANA_SECRET" '["[[ grafana_url ]]/login/generic_oauth", "[[ grafana_url ]]/login"]'
client proxmox "$LAB_PROXMOX_SECRET" '["[[ proxmox_url ]]", "[[ proxmox_url ]]/*"]'
client keystone "$LAB_KEYSTONE_SECRET" '["[[ keystone_url ]]/redirect_uri"]'
client [[ kubernetes_client ]] "$LAB_KUBERNETES_SECRET" '["[[ kubernetes_callback_url ]]"]'

# OpenStack also gets the name of the person as "username". Between Apache and
# Keystone, a name with an underscore is lost, such as the usual
# "preferred_username".
id="$(values clients -r "$realm" -q clientId=keystone --fields id)"
mappers="$(values "clients/$id/protocol-mappers/models" -r "$realm" --fields name)"
case $'\n'"$mappers"$'\n' in
    *$'\n'username$'\n'*) ;;
    *)
        kc create "clients/$id/protocol-mappers/models" -r "$realm" -f - <<JSON
{"name": "username", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-attribute-mapper",
    "config": {"user.attribute": "username", "claim.name": "username", "jsonType.label": "String",
    "id.token.claim": "true", "access.token.claim": "true", "userinfo.token.claim": "true"}}
JSON
        ;;
esac

# Ceph speaks SAML: its client is named after its address. It only gets the name
# of the person: with the default scopes, Keycloak sends what Ceph refuses.
ceph="[[ ceph_url ]]/auth/saml2"
id="$(values clients -r "$realm" -q clientId="$ceph/metadata" --fields id)"
settings="\"clientId\": \"$ceph/metadata\", \"protocol\": \"saml\", \"enabled\": true,
    \"redirectUris\": [\"$ceph\"], \"frontchannelLogout\": true, \"fullScopeAllowed\": false,
    \"attributes\": {\"saml.authnstatement\": \"true\", \"saml.server.signature\": \"true\",
    \"saml.client.signature\": \"false\", \"saml.force.post.binding\": \"true\",
    \"saml_name_id_format\": \"username\", \"saml_assertion_consumer_url_post\": \"$ceph\",
    \"saml_single_logout_service_url_redirect\": \"$ceph/logout\"}"
if [ -n "$id" ]; then
    kc update "clients/$id" -r "$realm" -f - <<JSON
{$settings}
JSON
else
    kc create clients -r "$realm" -f - <<JSON
{$settings, "defaultClientScopes": [], "optionalClientScopes": [],
    "protocolMappers": [{"name": "username", "protocol": "saml",
    "protocolMapper": "saml-user-property-mapper", "config": {"user.attribute": "username",
    "attribute.name": "username", "attribute.nameformat": "Basic"}}]}
JSON
fi

# The administrator of the lab. Its password is only set once: you may change it.
user_id() {
    values users -r "$realm" -q username=[[ sso_user ]] -q exact=true --fields id
}
[ -n "$(user_id)" ] || kc create users -r "$realm" -s username=[[ sso_user ]] -s enabled=true \
    -s email=[[ sso_email ]] -s emailVerified=true -s firstName=Lab -s lastName=Administrator
user="$(user_id)"
if [ -z "$(values "users/$user/credentials" -r "$realm" --fields id)" ]; then
    kc set-password -r "$realm" --userid "$user" --new-password "$LAB_USER_PASSWORD"
fi
group="$(group_id [[ sso_groups.admins ]])"
kc update "users/$user/groups/$group" -r "$realm" -s realm="$realm" -s userId="$user" -s groupId="$group" -n
