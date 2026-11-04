#!/usr/bin/env sh
# 后端健康检查：调用鉴权接口，401（未带 token 但服务可达）视为健康。
# 用法：curl -fsS http://localhost:3000/api/auth/me 应返回 401；否则退出非 0。
set -e

BASE="${HEALTHCHECK_URL:-http://localhost:3000/api}"
code=$(curl -s -o /dev/null -w '%{http_code}' "${BASE}/auth/me" || echo 000)

if [ "$code" = "401" ] || [ "$code" = "200" ]; then
  exit 0
else
  echo "healthcheck failed: GET ${BASE}/auth/me -> ${code}" >&2
  exit 1
fi
