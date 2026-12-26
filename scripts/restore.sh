#!/bin/bash
# Восстановление loaddevice из резервной копии, созданной scripts/backup.sh.
#
# ВНИМАНИЕ: операция ДЕСТРУКТИВНАЯ — перезаписывает текущую базу данных.
# Скрипт требует явного подтверждения словом RESTORE.
#
# Использование:
#   # посмотреть доступные копии
#   bash scripts/restore.sh --list
#
#   # восстановить БД из конкретного дампа
#   bash scripts/restore.sh --db /var/backups/loaddevice/loaddevice-db-20260807-033000.dump
#
#   # восстановить файлы (uploads, конфигурация сервиса, без .env)
#   bash scripts/restore.sh --files /var/backups/loaddevice/loaddevice-files-20260807-033000.tar.gz
#
#   # восстановить самые свежие копии обоих типов
#   bash scripts/restore.sh --latest

set -euo pipefail
umask 077

if [ -r /etc/loaddevice-backup.env ]; then
    # shellcheck disable=SC1091
    . /etc/loaddevice-backup.env
fi

PROJECT_DIR="${PROJECT_DIR:-/var/www/loaddevice}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/loaddevice}"

if [ ! -f "$PROJECT_DIR/package.json" ] && [ -f "$PROJECT_DIR/HelloWhoAreYou-1/package.json" ]; then
    PROJECT_DIR="$PROJECT_DIR/HelloWhoAreYou-1"
fi

usage() {
    sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
}

list_backups() {
    echo "Доступные копии в $BACKUP_DIR:"
    echo ""
    echo "--- Дампы базы данных ---"
    ls -1sh "$BACKUP_DIR"/loaddevice-db-*.dump 2>/dev/null || echo "  (нет)"
    echo ""
    echo "--- Архивы файлов ---"
    ls -1sh "$BACKUP_DIR"/loaddevice-files-*.tar.gz 2>/dev/null || echo "  (нет)"
}

confirm() {
    echo ""
    echo "⚠️  $1"
    echo -n "Введите RESTORE для подтверждения: "
    read -r answer
    if [ "$answer" != "RESTORE" ]; then
        echo "Отменено."
        exit 1
    fi
}

get_database_url() {
    local env_file="$PROJECT_DIR/.env"
    if [ ! -f "$env_file" ]; then
        echo "[restore] ERROR: $env_file не найден. Предоставьте настройки из отдельного хранилища." >&2
        exit 1
    fi
    grep -E '^DATABASE_URL=' "$env_file" | head -n1 | cut -d'=' -f2- | sed -e 's/^"//' -e 's/"$//'
}

restore_db() {
    local dump="$1" archive="${2:-}"
    [ -f "$dump" ] || { echo "[restore] ERROR: $dump не найден" >&2; exit 1; }

    local db_url
    db_url="$(get_database_url)"
    [ -n "$db_url" ] || { echo "[restore] ERROR: DATABASE_URL пуст" >&2; exit 1; }

    pg_restore --list "$dump" >/dev/null
    mkdir -p "$BACKUP_DIR"
    local port
    port="$(grep -E '^PORT=' "$PROJECT_DIR/.env" | head -n1 | cut -d'=' -f2- | tr -dc '0-9' || true)"
    if [ -n "$archive" ]; then
        tar -tzf "$archive" >/dev/null
        confirm "Заменить БД из $(basename "$dump") и файлы из $(basename "$archive")? .env сохранится."
    else
        confirm "Текущая база будет ПОЛНОСТЬЮ ЗАМЕНЕНА данными из $(basename "$dump")."
    fi

    pm2 stop loaddevice
    trap 'echo "[restore] Восстановление прервано. Проверьте БД, файлы и состояние PM2." >&2' ERR

    # Страховочный дамп текущего состояния — на случай, если восстанавливаем
    # не ту копию. Без него ошибка оператора необратима.
    local safety="$BACKUP_DIR/pre-restore-$(date +%Y%m%d-%H%M%S).dump"
    echo "[restore] Страховочный дамп текущей БД -> $safety"
    pg_dump "$db_url" --no-owner --no-privileges --format=custom --file="$safety"
    pg_restore --list "$safety" >/dev/null


    echo "[restore] Восстановление из $dump ..."
    # --clean --if-exists удаляет существующие объекты перед созданием;
    # без него восстановление падает на конфликтах имён.
    pg_restore \
        --single-transaction --exit-on-error --clean --if-exists \
        --no-owner --no-privileges \
        --dbname="$db_url" \
        "$dump"

    echo "[restore] Приводим схему к текущему коду (миграции)..."
    (cd "$PROJECT_DIR" && npm run db:migrate)

    if [ -n "$archive" ]; then
        tar --exclude='.env' -xzf "$archive" -C /
    fi
    echo "[restore] Запускаем приложение..."
    (cd "$PROJECT_DIR" && pm2 restart loaddevice --update-env)
    curl -fsS --retry 8 --retry-connrefused --retry-delay 2 --max-time 5 "http://127.0.0.1:${APP_PORT:-${port:-5000}}/api/health" >/dev/null

    trap - ERR
    echo "[restore] ✅ База восстановлена. Страховочная копия: $safety"
}

restore_files() {
    local archive="$1"
    [ -f "$archive" ] || { echo "[restore] ERROR: $archive не найден" >&2; exit 1; }

    tar -tzf "$archive" >/dev/null
    confirm "Восстановить файлы проекта из $(basename "$archive")? Настройки .env не изменятся."
    tar --exclude='.env' -xzf "$archive" -C /

    echo "[restore] ✅ Файлы восстановлены."
    echo "[restore] Если менялся nginx-конфиг: sudo nginx -t && sudo systemctl reload nginx"
}

restore_latest() {
    local dump files stamp
    dump="$(ls -1t "$BACKUP_DIR"/loaddevice-db-*.dump 2>/dev/null | head -n1 || true)"
    [ -n "$dump" ] || { echo "[restore] Нет дампа"; exit 1; }
    stamp="${dump##*/loaddevice-db-}"
    files="$BACKUP_DIR/loaddevice-files-${stamp%.dump}.tar.gz"
    [ -f "$files" ] || { echo "[restore] Нет парного архива"; exit 1; }
    restore_db "$dump" "$files"
}

case "${1:-}" in
    --list)   list_backups ;;
    --db)     restore_db "${2:?укажите путь к .dump}" ;;
    --files)  restore_files "${2:?укажите путь к .tar.gz}" ;;
    --latest) restore_latest ;;
    *)        usage ;;
esac
