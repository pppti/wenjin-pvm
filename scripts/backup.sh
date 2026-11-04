#!/usr/bin/env sh
# 备份数据库与上传文件到 backup/ 目录（带时间戳）。
# 用法：./scripts/backup.sh [备份根目录，默认 ./backup]
set -e

ROOT="${1:-./backup}"
STAMP=$(date +%Y%m%d-%H%M%S)
DEST="${ROOT}/${STAMP}"
mkdir -p "${DEST}"

# 数据库（sql.js 单文件；如后续切 MySQL/Postgres 请改为对应 dump 命令）
if [ -f backend/wenjin.sqlite ]; then
  cp backend/wenjin.sqlite "${DEST}/wenjin.sqlite"
  echo "已备份数据库 -> ${DEST}/wenjin.sqlite"
else
  echo "未找到 backend/wenjin.sqlite，跳过数据库备份"
fi

# 用户上传文件
if [ -d backend/uploads ]; then
  cp -r backend/uploads "${DEST}/uploads"
  echo "已备份上传文件 -> ${DEST}/uploads"
fi

echo "备份完成：${DEST}"
