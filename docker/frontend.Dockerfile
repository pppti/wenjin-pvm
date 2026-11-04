# ---- 构建阶段 ----
FROM node:20-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 运行阶段（Nginx 托管静态资源 + 反向代理）----
FROM nginx:1.25-alpine
# 构建参数：HTTP 用 docker/nginx.conf，HTTPS 用 docker/nginx.https.conf
ARG NGINX_CONF=docker/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY ${NGINX_CONF} /etc/nginx/conf.d/default.conf
EXPOSE 80 443
