FROM node:22-bookworm-slim

WORKDIR /app/worker

COPY infra/azure/snapshot-worker/package.json ./package.json
COPY infra/azure/snapshot-worker/package-lock.json ./package-lock.json
COPY packages/api-contract ./packages/api-contract
COPY packages/geo ./packages/geo

RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
  && npm cache clean --force

COPY src ./src

ENV NODE_ENV=production
ENV USGS_SCORING_WORK=scheduled
ARG SOURCE_REVISION=unknown
ENV SOURCE_REVISION=$SOURCE_REVISION

USER node

CMD ["node", "node_modules/tsx/dist/cli.mjs", "src/server/river-snapshot.ts"]
