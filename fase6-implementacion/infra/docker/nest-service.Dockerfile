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
ARG WORKSPACE
ARG APP_PATH
RUN npm run build --workspace="${WORKSPACE}"
RUN npm prune --omit=dev

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
ARG APP_PATH
COPY --from=build --chown=node:node /workspace/node_modules ./node_modules
COPY --from=build --chown=node:node /workspace/${APP_PATH}/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
