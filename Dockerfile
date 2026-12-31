FROM node:26-alpine AS build
# Runs the version `packageManager` in package.json pins.
RUN npm install --global pnpm
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Without scripts, as `prepare` installs git hooks and compiles the messages, which the build does too.
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm build && pnpm prune --prod --ignore-scripts

FROM node:26-alpine
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
# The saved Homes, in a volume, as they would otherwise go with the container.
RUN mkdir data && chown node data
VOLUME /app/data
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
# The start page lists the saved Homes or leads to the only one, so it answers 500 when the database cannot be read.
HEALTHCHECK --timeout=5s --start-period=30s --start-interval=1s CMD wget -q -O /dev/null http://127.0.0.1:3000/
CMD ["node_modules/.bin/srvx", "serve", "--prod", "--entry", "dist/server/server.js", "--static", "../client"]
