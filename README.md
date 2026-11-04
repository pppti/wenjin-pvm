# 问金pvm — 多电商平台综合销售汇总系统

面向多电商平台经营者的**销售汇总与利润分析系统**，支持拼多多、天猫、抖音、小红书四平台账单上传、自动汇总、毛利/净利计算、毛利率/净利率自定义警戒线、营销工资分摊、总看板与报表导出。老板可随时随地通过浏览器查看销售与盈亏情况。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端（PC 管理后台 + 管理层只读看板） | React 18 + TypeScript + Ant Design 5 + ECharts 5 + Vite |
| 后端 | NestJS 10 + TypeORM + MySQL 8 |
| 缓存 / 队列 | Redis（缓存 + BullMQ 定时任务） |
| 文件存储 | 阿里云 OSS（可降级为本地磁盘存储） |
| 鉴权 | JWT + RBAC（用户→角色→权限，含按平台数据权限） |
| 部署 | Docker + Nginx |

## 目录结构

```
wenjin-pvm/
├── docs/                      # 设计文档
│   ├── 01-数据库设计.md
│   ├── 02-项目结构.md
│   ├── 03-接口文档.md
│   └── schema.sql             # 数据库初始化脚本（含种子数据）
├── backend/                   # NestJS 后端
├── frontend/                  # React 前端（管理后台 + 只读看板）
├── docker/                    # Docker 构建与 Nginx 配置
├── docker-compose.yml         # 一键部署（MySQL + Redis + 后端 + 前端）
└── .env.example               # 环境变量模板
```

## 快速开始（本地开发）

### 1. 数据库

安装 MySQL 8 后执行：

```bash
mysql -u root -p < docs/schema.sql
```

### 2. 后端

```bash
cd backend
cp .env.example .env        # 修改数据库连接等信息
npm install
npm run start:dev           # http://localhost:3000
```

后端启动时会自动创建初始超级管理员（账号密码来自 `.env` 的 `ADMIN_USERNAME` / `ADMIN_PASSWORD`，默认 `admin` / `admin123`）。

### 3. 前端

```bash
cd frontend
npm install
npm run dev                 # http://localhost:3001
```

前端开发服务器（3001）会代理 `/api` 到后端 `http://localhost:3000`。

## Docker 一键部署（服务器）

```bash
# 在服务器上，先安装 Docker 与 Docker Compose
cp .env.example .env        # 修改 DB_PASSWORD / JWT_SECRET / ADMIN_PASSWORD 等
docker compose up -d --build
```

- 前端（Nginx）：`http://服务器IP`（80 端口）
- 后端 API：`http://服务器IP:3000`

生产环境建议在前端 Nginx 之上再套一层 HTTPS（证书 + 反向代理），并将 MySQL/Redis 换成云 RDS / 云 Redis，文件存储切换为 OSS（见 `.env` 的 `STORAGE_DRIVER=oss`）。

> **完整云端部署 + 多人访问指南见 [docs/04-云端部署.md](docs/04-云端部署.md)**：含域名/HTTPS、数据备份、文件上云（OSS）、扩容、并发说明。

## 功能路线图

- [x] 数据库设计 / 项目结构 / 接口文档
- [ ] 后端：鉴权（注册/登录/JWT）+ RBAC 权限
- [ ] 后端：用户 / 角色 / 平台管理
- [ ] 后端：账单上传 + Excel/CSV 解析 + 汇总计算
- [ ] 后端：利润计算 + 警戒线 + 预警
- [ ] 后端：工资管理 + 平台分摊
- [ ] 后端：报表导出
- [ ] 前端：登录/注册、总看板、平台详情、上传、汇总、工资、警戒线、报表、用户/角色/日志/设置
- [ ] 前端：管理层只读大屏看板 + 移动端 H5 适配
- [ ] 部署：Docker Compose / 云服务器 + HTTPS

## 角色与权限（内置）

| 角色 | code | 说明 |
|---|---|---|
| 超级管理员 | super_admin | 全部权限，管理用户/角色/平台/警戒线 |
| 管理员 | admin | 上传、看全部平台、改部分配置，不能管理超管 |
| 财务 | finance | 上传账单、看利润/工资/汇总，不管用户 |
| 运营 | operation | 只看并上传被授权的平台，看不到工资 |
| 普通查看 | viewer | 只看总看板与被授权平台 |

> 权限模型为「用户 → 角色 → 权限」，并叠加「按平台授权」的数据权限（`user_platforms`），以及「按模块授权」的菜单/接口权限。
