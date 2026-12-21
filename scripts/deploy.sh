#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ref=main
push=true
backup=false
logs=false

while [ "$#" -gt 0 ]; do
  case "$1" in
    --ref) ref="${2:?--ref требует ветку, тег или коммит}"; shift 2 ;;
    --no-push) push=false; shift ;;
    --backup) backup=true; shift ;;
    --logs) logs=true; shift ;;
    -h|--help)
      cat <<'HELP'
Использование: ./scripts/deploy.sh [параметры]
  без параметров  — отправить коммиты main в origin и обновить приложение на VPS
  --ref REF       — развернуть ветку, тег или коммит из origin (без push для других версий)
  --no-push       — развернуть уже опубликованную версию
  --backup        — сохранить PostgreSQL и медиа перед миграциями
  --logs          — после деплоя открыть логи приложения и базы
HELP
      exit 0 ;;
    *) echo "Неизвестный параметр: $1" >&2; exit 2 ;;
  esac
done

if [[ "$ref" == -* ]] || ! git check-ref-format --allow-onelevel "$ref"; then
  echo "Некорректная ветка, тег или коммит: $ref" >&2
  exit 2
fi

if [ -f "$root/.env.prod.local" ]; then
  # shellcheck disable=SC1091
  source "$root/.env.prod.local"
fi
prod_ssh="${PROD_SSH:?Укажите PROD_SSH в .env.prod.local}"
deploy_path="${PROD_DEPLOY_PATH:?Укажите PROD_DEPLOY_PATH в .env.prod.local}"
health_url="${PROD_HEALTH_URL:?Укажите PROD_HEALTH_URL в .env.prod.local}"
node_image="${PROD_NODE_IMAGE:-public.ecr.aws/docker/library/node:22-alpine}"

if [ "$push" = true ] && [ "$ref" = main ]; then
  if [ "$(git -C "$root" branch --show-current)" != main ] ||
    [ -n "$(git -C "$root" status --porcelain)" ]; then
    echo 'Для деплоя с push перейдите на main и закоммитьте изменения. Для опубликованной версии используйте --no-push.' >&2
    exit 1
  fi
  echo '==> push main -> origin'
  git -C "$root" push origin main
fi

echo "==> Деплой $ref на VPS"
ssh -o BatchMode=yes -o ServerAliveInterval=30 -- "$prod_ssh" \
  "bash -s -- $(printf '%q ' "$deploy_path" "$ref" "$backup" "$health_url" "$node_image")" <<'REMOTE'
set -euo pipefail
umask 022
export GIT_TERMINAL_PROMPT=0

cd "$1"
ref=$2
backup=$3
health_url=$4
node_image=$5

exec 9>"$(git rev-parse --git-path askoldo-deploy.lock)"
if ! flock -n 9; then
  echo 'На VPS уже выполняется деплой.' >&2
  exit 1
fi

for file in .env.prod deploy/compose.vps.yml; do
  if [ ! -f "$file" ]; then
    echo "На VPS отсутствует $file. Проверьте настройки production-стека." >&2
    exit 1
  fi
done

dc() {
  # Compose run can otherwise consume the remaining script from SSH stdin.
  docker compose --env-file .env.prod -f deploy/compose.yml -f deploy/compose.vps.yml -p askoldo-prod "$@" </dev/null
}

if [ -n "$(git status --porcelain)" ]; then
  echo 'Рабочая копия на VPS содержит изменения. Проверьте git status.' >&2
  exit 1
fi

echo "==> Получение версии $ref"
git fetch --tags --prune origin
if ! commit=$(git rev-parse --verify --quiet "refs/remotes/origin/$ref^{commit}"); then
  commit=$(git rev-parse --verify --end-of-options "$ref^{commit}")
fi
git checkout --detach --no-overwrite-ignore "$commit"
git --no-pager log -1 --oneline

echo '==> Сборка образа'
dc config --quiet
dc build --build-arg "NODE_IMAGE=$node_image" app
dc up -d --wait postgres

echo '==> Остановка приложения'
dc stop app

if [ "$backup" = true ]; then
  # При ошибке создания копии вернём существующий контейнер в работу.
  trap 'dc start app' EXIT
  trap 'exit 1' HUP INT TERM
  umask 077
  mkdir -p rehearsal-backups
  bundle=$(mktemp -d "rehearsal-backups/prod-$(date +%Y-%m-%d-%H%M%S)-XXXXXX")
  echo "==> Резервная копия: $bundle"
  dc exec -T postgres pg_dump -U askoldo -d askoldo -Fc > "$bundle/postgres.dump"
  dc run --rm --no-deps -T --entrypoint tar app -C /app/media -cf - . > "$bundle/media.tar"
  (cd "$bundle" && openssl dgst -sha256 -r postgres.dump media.tar > SHA256SUMS)
  umask 022
  trap - EXIT HUP INT TERM
fi

echo '==> Миграции PostgreSQL'
if ! dc run --rm --no-deps -T app npm run db:migrate; then
  echo 'Миграции завершились ошибкой. Приложение остановлено, проверьте вывод миграций.' >&2
  exit 1
fi

echo '==> Запуск приложения'
dc up -d --wait --no-deps app

echo '==> Проверка HTTPS'
for ((attempt=1; attempt<=30; attempt++)); do
  if status=$(curl -fsS --max-time 5 -o /dev/null -w '%{http_code}' "$health_url") && [ "$status" = 200 ]; then
    dc ps
    exit 0
  fi
  sleep 2
done

echo 'Проверка HTTPS не прошла. Последние логи приложения:' >&2
dc logs --tail 50 app >&2
exit 1
REMOTE

echo '==> Деплой завершён'

if [ "$logs" = true ]; then
  ssh -t -o ServerAliveInterval=30 -- "$prod_ssh" \
    "cd $(printf '%q' "$deploy_path") && docker compose --env-file .env.prod -f deploy/compose.yml -f deploy/compose.vps.yml -p askoldo-prod logs -f --tail 100 app postgres"
fi
