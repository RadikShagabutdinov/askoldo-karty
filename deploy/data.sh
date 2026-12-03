#!/bin/sh
set -eu
umask 077

if [ "$#" -ne 4 ]; then
  echo 'Использование: sh deploy/data.sh backup|restore ПРОЕКТ ENV КАТАЛОГ_КОПИИ' >&2
  exit 2
fi
action=$1
project=$2
env_file=$3
bundle=$4

compose() {
  docker compose -f deploy/compose.yml --env-file "$env_file" -p "$project" "$@"
}

checksums() (
  cd "$bundle"
  openssl dgst -sha256 -r postgres.dump media.tar
)

case "$action" in
  backup)
    if [ -z "$(compose ps --status running -q app)" ]; then
      echo 'Запустите приложение исходного стенда перед копированием.' >&2
      exit 1
    fi
    mkdir "$bundle"
    # Resume the source even if either part of the backup fails.
    trap 'compose start app' EXIT
    trap 'exit 1' HUP INT TERM
    compose stop app
    compose exec -T postgres pg_dump -U askoldo -d askoldo -Fc > "$bundle/postgres.dump"
    compose run --rm --no-deps -T --entrypoint tar app -C /app/media -cf - . > "$bundle/media.tar"
    checksums > "$bundle/SHA256SUMS"
    ;;
  restore)
    if [ "$(checksums)" != "$(cat "$bundle/SHA256SUMS")" ]; then
      echo 'Контрольные суммы копии не совпадают.' >&2
      exit 1
    fi
    if [ -n "$(compose ps --status running -q app)" ]; then
      echo 'Для восстановления нужен новый проект с пустыми томами.' >&2
      exit 1
    fi
    compose build app
    compose up -d --wait postgres
    empty_db=$(compose exec -T postgres psql -XAt -v ON_ERROR_STOP=1 -U askoldo -d askoldo -c "
      SELECT NOT EXISTS (
        SELECT FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema') AND nspname NOT LIKE 'pg_%'
        UNION ALL
        SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace
      );
    ")
    if [ "$empty_db" != t ]; then
      echo 'Для восстановления нужна пустая база.' >&2
      exit 1
    fi
    compose run --rm --no-deps -T --entrypoint sh app -eu -c '
      if [ -n "$(ls -A /app/media)" ]; then
        echo "Для восстановления нужен пустой каталог медиа." >&2
        exit 1
      fi
      tar -C /app/media -xf -
    ' < "$bundle/media.tar"
    compose exec -T postgres pg_restore -U askoldo -d askoldo --single-transaction --exit-on-error --no-owner --no-acl < "$bundle/postgres.dump"
    ;;
  *)
    echo 'Выберите backup или restore.' >&2
    exit 2
    ;;
esac
