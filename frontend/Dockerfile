# syntax=docker/dockerfile:1
# Build từ gốc repo (cần cả infra/nginx): docker build -f frontend/Dockerfile .
# Bản build tĩnh của giao diện nằm ngay trong image nginx (D47): không có container Node lúc chạy.
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig.json frontend/tsconfig.app.json frontend/tsconfig.node.json ./
COPY frontend/public public
COPY frontend/src src
# Có giá trị thì mọi trang hiện dải băng "Bản thử nghiệm" (máy demo).
ARG VITE_DEMO_NOTICE=""
ENV VITE_DEMO_NOTICE=$VITE_DEMO_NOTICE
# Có giá trị thì báo AI đang chạy gói miễn phí (đi cùng ALLOW_GEMINI_API_KEY của backend).
ARG VITE_FREE_AI_NOTICE=""
ENV VITE_FREE_AI_NOTICE=$VITE_FREE_AI_NOTICE
# Có giá trị thì hiện lại chat với trợ lý AI (đang tạm ẩn, D52).
ARG VITE_AI_CHAT=""
ENV VITE_AI_CHAT=$VITE_AI_CHAT
RUN npm run build

FROM nginx:stable-alpine@sha256:f0727776f9401cbf050049551a438f4a5343b007220b14c9432af54a0bb9a849
RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/*
COPY --from=build /web/dist /usr/share/nginx/html
# Lúc khởi động, image nginx thay ${...} trong template bằng biến môi trường rồi ghi ra
# /etc/nginx/nginx.conf. Mặc định chạy sau Docker Compose; Render đổi ba biến này.
COPY infra/nginx/nginx.conf.template /etc/nginx/templates/nginx.conf.template
COPY infra/nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY infra/nginx/proxy /etc/nginx/proxy
# Render: đổi tên nội bộ ngắn của API thành tên đầy đủ trước khi dựng cấu hình.
COPY --chmod=755 infra/nginx/entrypoint/16-api-upstream.envsh /docker-entrypoint.d/
ENV NGINX_ENVSUBST_OUTPUT_DIR=/etc/nginx \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    API_HOSTPORT=api:8000 \
    NGINX_PROXY_MODE=direct
