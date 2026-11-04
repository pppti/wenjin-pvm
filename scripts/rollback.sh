#!/usr/bin/env sh
# 回滚到某次备份：恢复数据库与上传文件。
# 用法：./scripts/rollback.sh backup/20261004-120000
set -e

SRC="$1"
if [ -z "$SRC" ] || [ ! -d "$SRC" ]; then
  echo "用法：./scripts/rollback.sh <备份目录>（由 backup.sh 生成）" >&2
  exit 1
fi

if [ -f "${SRC}/wenjin.sqlite" ]; then
  cp "${SRC}/wenjin.sqlite" backend/wenjin.sqlite
  echo "已回滚数据库 <- ${SRC}/wenjin.sqlite"
fi

if [ -d "${SRC}/uploads" ]; then
  rm -rf backend/uploads
  cp -r "${SRC}/uploads" backend/uploads
  echo "已回滚上传文件 <- ${SRC}/uploads"
fi

echo "回滚完成：${SRC}（重启后端后生效）"
