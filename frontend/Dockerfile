# 前端镜像（两阶段）：node 构建产物 → nginx 托管
#
# 与后端 Dockerfile 完全独立：两边互不 COPY 对方的东西，
# 前后端各自构建、各自发版，改前端不用重打后端镜像。
#
# 构建上下文是 frontend/ 目录，所以 compose 里要写：
#   build: { context: ./frontend, dockerfile: Dockerfile }

# ---------------------------------------------------------------------
# 阶段 1：构建前端产物
# ---------------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /fe

# pnpm 版本显式锁：与 CI 的 pnpm/action-setup 一致（12.18.0）。
# 不写 packageManager 字段——pnpm 12 会把自身写进 lockfile，把 lockfile 撑成双 YAML 文档。
RUN npm install -g pnpm@12.18.0

# 先只拷清单，让依赖层可缓存
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
# build 脚本内含 vue-tsc --noEmit，类型错误会直接让这一步失败
RUN pnpm build

# ---------------------------------------------------------------------
# 阶段 2：nginx 托管 dist + 反代后端
# ---------------------------------------------------------------------
FROM nginx:alpine AS runtime

# 产物是 hash 文件名，nginx 默认不开缓存，交给浏览器协商
COPY --from=build /fe/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
