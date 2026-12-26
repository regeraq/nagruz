#!/bin/bash
# Exercise restore control flow without a database, service or file extraction.
set -euo pipefail
PROJECT_DIR="$(mktemp -d)"
export PROJECT_DIR
export BACKUP_DIR="$PROJECT_DIR"
printf 'DATABASE_URL=mock\n' > "$PROJECT_DIR/.env"
touch "$PROJECT_DIR/package.json" "$BACKUP_DIR/loaddevice-db-1.dump" "$BACKUP_DIR/loaddevice-files-1.tar.gz"
# Never load host configuration during tests.
sed 's|/etc/loaddevice-backup.env|/dev/null/mock-config|g;s/\r$//' scripts/restore.sh > "$PROJECT_DIR/restore.sh"

pm2() { echo "pm2 $1"; }
pg_dump() { echo dump; }
pg_restore() {
    if [[ "$1" == --list ]]; then return 0; fi
    echo restore
    [[ "$case_name" != failure ]] || return 23
}
tar() { echo "tar $1"; }
npm() { echo migrate; }
curl() { echo health >&2; }

for case_name in cancel failure success; do
    answer=RESTORE
    if [[ "$case_name" == cancel ]]; then answer=NO; fi
    log="$PROJECT_DIR/$case_name.log"
    set +e
    ( source "$PROJECT_DIR/restore.sh" --latest ) <<< "$answer" > "$log" 2>&1
    status=$?
    set -e
    case "$case_name" in
        cancel)
            [[ "$status" == 1 ]]
            if grep -Eq 'pm2 stop|tar --exclude|^restore$' "$log"; then exit 1; fi ;;
        failure)
            [[ "$status" == 23 ]]
            grep -q 'pm2 stop' "$log"
            if grep -Eq 'migrate|tar --exclude|pm2 restart|health' "$log"; then exit 1; fi ;;
        success)
            [[ "$status" == 0 ]]
            grep -q 'tar --exclude' "$log"
            grep -q 'pm2 restart' "$log"
            grep -q 'health' "$log" ;;
    esac
    echo "restore $case_name OK"
done
