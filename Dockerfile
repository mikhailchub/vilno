# One image, one stage, full node_modules — on purpose. The migrate service runs tsx and
# the drizzle migrator inside this same image, and `output: 'standalone'` would strip
# exactly those (devDependency pruning, no drizzle/ or scripts/ in the trace). The price
# is a bigger image; the known-limitations section of the README owns that trade.
FROM node:22-alpine

WORKDIR /app

# Dependencies first, so source edits reuse this layer.
COPY package.json package-lock.json ./
RUN npm ci

COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY src ./src
COPY drizzle ./drizzle
COPY scripts ./scripts

RUN npm run build

EXPOSE 3000

# The web service uses this default; the migrate service overrides it with `npm run db:setup`.
CMD ["npm", "start"]
