# syntax=docker/dockerfile:1
# Bản build tĩnh của giao diện nằm ngay trong image nginx (D47): không có container Node lúc chạy.
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public public
COPY src src
RUN npm run build

# Cùng image Nginx mà infra/docker-compose.yml dùng trước đây; nginx.conf mount từ infra/nginx.
FROM nginx:stable-alpine@sha256:f0727776f9401cbf050049551a438f4a5343b007220b14c9432af54a0bb9a849
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /web/dist /usr/share/nginx/html
