#!/bin/bash
# Runs only inside the disposable PostgreSQL service after test:workflows.
set -euo pipefail
[[ -f /.dockerenv && "$POSTGRES_DB" == voltkeeper_test_ci && "$POSTGRES_USER" == vk ]]
export PGUSER=vk
PROJECT_DIR="$(mktemp -d)"
export PROJECT_DIR BACKUP_DIR="$PROJECT_DIR/backups"
mkdir "$PROJECT_DIR/uploads"
touch "$PROJECT_DIR/package.json"
printf 'sample bytes' > "$PROJECT_DIR/uploads/fixture.pdf"
printf 'DATABASE_URL=voltkeeper_test_ci\n' > "$PROJECT_DIR/.env"
bash /tmp/backup.sh
tar -tzf "$BACKUP_DIR"/loaddevice-files-*.tar.gz > "$PROJECT_DIR/entries"
if grep -Eq '(^|/)\.env$' "$PROJECT_DIR/entries"; then exit 1; fi

# Use real pg_dump, pg_restore and tar. The DB container has no application.
createdb voltkeeper_test_restored
printf 'DATABASE_URL=voltkeeper_test_restored\n' > "$PROJECT_DIR/.env"
printf 'changed' > "$PROJECT_DIR/uploads/fixture.pdf"
pm2() { :; }
npm() { :; }
curl() { :; }
( source /tmp/restore.sh --latest ) <<< RESTORE

[[ "$(cat "$PROJECT_DIR/uploads/fixture.pdf")" == 'sample bytes' ]]
[[ "$(cat "$PROJECT_DIR/.env")" == 'DATABASE_URL=voltkeeper_test_restored' ]]
counts="$(psql -XAt -v ON_ERROR_STOP=1 -d voltkeeper_test_restored -c '
  SELECT (SELECT count(*) FROM contact_submissions WHERE mail_status = $$accepted$$),
         (SELECT count(*) FROM orders),
         (SELECT count(*) FROM personal_data_consents),
         (SELECT count(*) FROM commercial_proposal_files),
         (SELECT count(*) FROM orders WHERE delivery_address = $$Тестовый адрес$$),
         (SELECT count(*) FROM orders WHERE delivery_address IS NULL AND user_id IS NULL AND customer_name = $$Удалённый пользователь$$)')"
[[ "$counts" == '1|2|2|1|1|1' ]]
echo "Restored database and uploads OK"
