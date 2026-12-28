# =============================================================================
# recruitment-api
# -----------------------------------------------------------------------------
# Multi-stage build.
#   development  hot reload for docker compose
#   build        compiles TypeScript and generates the Prisma client
#   production   distroless-style runtime: non-root, no toolchain, no sources
#
# The build context is the api package; the shared workspace is copied in by the
# compose file / CI so the image stays small.
# =============================================================================

# -----------------------------------------------------------------------------
FROM node:20-alpine3.20 AS base
ARG CORPORATE_CA_PEM
RUN if [ -n "$CORPORATE_CA_PEM" ]; then printf '%s' "$CORPORATE_CA_PEM" > /etc/ssl/cert.pem; fi \
 && apk add --no-cache openssl dumb-init ca-certificates
WORKDIR /app
ENV NODE_ENV=development

# -----------------------------------------------------------------------------
FROM base AS deps
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund

# -----------------------------------------------------------------------------
FROM deps AS development
COPY . .
RUN npx prisma generate
EXPOSE 3000 9229
CMD ["dumb-init", "npm", "run", "start:dev"]

# -----------------------------------------------------------------------------
FROM deps AS build
COPY . .
RUN npx prisma generate \
 && npm run build \
 && npm prune --omit=dev

# -----------------------------------------------------------------------------
FROM node:20-alpine3.20 AS production
ARG CORPORATE_CA_PEM
RUN if [ -n "$CORPORATE_CA_PEM" ]; then printf '%s' "$CORPORATE_CA_PEM" > /etc/ssl/cert.pem; fi \
 && apk add --no-cache openssl dumb-init ca-certificates \
 && addgroup -g 1001 -S nodejs \
 && adduser -S -u 1001 -G nodejs nodeapp
WORKDIR /app

ENV NODE_ENV=production \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NODE_OPTIONS="--max-old-space-size=512"

COPY --from=build --chown=nodeapp:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nodeapp:nodejs /app/dist ./dist
COPY --from=build --chown=nodeapp:nodejs /app/prisma ./prisma
COPY --from=build --chown=nodeapp:nodejs /app/package.json ./package.json

USER nodeapp
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/api/v1/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main.js"]
