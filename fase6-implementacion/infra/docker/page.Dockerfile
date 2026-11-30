ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY api/gateway/package.json api/gateway/package.json
COPY app/identity-service/package.json app/identity-service/package.json
COPY app/people-service/package.json app/people-service/package.json
COPY app/academic-service/package.json app/academic-service/package.json
COPY page/package.json page/package.json
RUN npm ci

COPY . .
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build --workspace=@sga/page

FROM nginx:stable-alpine AS runtime
COPY infra/nginx/page.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/page/dist /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
