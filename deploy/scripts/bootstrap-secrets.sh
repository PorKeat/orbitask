#!/usr/bin/env bash
set -euo pipefail

# Create the orbitask-secrets Kubernetes Secret from Vault KV.
#
# Usage:
#   NAMESPACE=orbitask VAULT_PATH=secret/orbitask/prod deploy/scripts/bootstrap-secrets.sh
#
# The Vault path must contain the application secrets. If DATABASE_URL is not
# stored there, it is built from postgres-user/postgres-password/
# postgres-database and POSTGRES_HOST (default: orbitask-postgres).

NAMESPACE="${NAMESPACE:-orbitask}"
VAULT_PATH="${VAULT_PATH:-secret/orbitask/prod}"
POSTGRES_HOST="${POSTGRES_HOST:-orbitask-postgres}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
SECRET_NAME="${SECRET_NAME:-orbitask-secrets}"

for command in vault kubectl python3; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing required command: $command" >&2
    exit 1
  fi
done

json="$(vault kv get -format=json "$VAULT_PATH")"
tmp="$(mktemp)"
chmod 600 "$tmp"
trap 'rm -f "$tmp"' EXIT

printf '%s' "$json" | python3 - "$tmp" "$POSTGRES_HOST" "$POSTGRES_PORT" <<'PY'
import json
import sys
import urllib.parse

out_path, host, port = sys.argv[1], sys.argv[2], sys.argv[3]
document = json.load(sys.stdin)
data = document.get("data", document)
if isinstance(data.get("data"), dict):
    data = data["data"]

required = [
    "AUTH_SECRET",
    "AUTH_KEYCLOAK_ID",
    "AUTH_KEYCLOAK_SECRET",
    "KEYCLOAK_ADMIN_USERNAME",
    "KEYCLOAK_ADMIN_PASSWORD",
    "REALTIME_TICKET_SECRET",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
    "postgres-user",
    "postgres-password",
    "postgres-database",
]

missing = [key for key in required if not str(data.get(key, "")).strip()]
if missing:
    raise SystemExit(f"Vault path is missing required keys: {', '.join(missing)}")

values = {key: str(data[key]) for key in required}
# Optional: staging may use EMAIL_DRIVER=log. Production with Resend must set it.
values["RESEND_API_KEY"] = str(data.get("RESEND_API_KEY", ""))
database_url = str(data.get("DATABASE_URL", "")).strip()
if not database_url:
    user = urllib.parse.quote(values["postgres-user"], safe="")
    password = urllib.parse.quote(values["postgres-password"], safe="")
    database = urllib.parse.quote(values["postgres-database"], safe="")
    database_url = (
        f"postgresql://{user}:{password}@{host}:{port}/{database}?schema=public"
    )

values["DATABASE_URL"] = database_url
for key, value in values.items():
    if "\n" in value or "\r" in value:
        raise SystemExit(f"{key} must be a single-line value")
    with open(out_path, "a", encoding="utf-8") as handle:
        handle.write(f"{key}={value}\n")
PY

if ! kubectl get namespace "$NAMESPACE" >/dev/null 2>&1; then
  kubectl create namespace "$NAMESPACE"
fi

kubectl -n "$NAMESPACE" create secret generic "$SECRET_NAME" \
  --from-env-file="$tmp" \
  --dry-run=client \
  -o yaml | kubectl apply -f -

echo "Applied $SECRET_NAME in namespace $NAMESPACE from $VAULT_PATH."
