FROM node:22-bookworm-slim
WORKDIR /app
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev
COPY server/api.mjs server/index.mjs server/revision.mjs ./server/
COPY src/gtd.ts ./src/
USER node
CMD ["node", "--experimental-strip-types", "server/index.mjs"]
