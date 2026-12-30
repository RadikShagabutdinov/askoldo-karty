ARG NODE_IMAGE=node:22-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY client ./client
COPY server ./server
RUN npm run build && npm prune --omit=dev

FROM ${NODE_IMAGE}
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache ffmpeg && ffprobe -version && ffmpeg -hide_banner -encoders | grep -w libx264
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json tsconfig.json ./
COPY --chown=node:node server ./server
COPY --chown=node:node drizzle ./drizzle
RUN mkdir /app/media && chown node:node /app/media && chmod 700 /app/media
USER node
RUN test -r package.json && test -r server/index.ts && test -r drizzle/meta/_journal.json && test -r dist/index.html
CMD ["npm", "start"]
