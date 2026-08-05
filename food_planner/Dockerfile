# Das Frontend wird gebaut und dann verworfen — nur das Ergebnis zieht um.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY web ./web
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# Kein npm install: der Server benutzt ausschließlich Node-Builtins
# (node:http, node:sqlite), React und Vite braucht nur der Build oben.
COPY server ./server
COPY --from=build /app/web/dist ./web/dist

# Node 24 führt TypeScript direkt aus, deshalb kein Übersetzungsschritt.
CMD ["node", "server/index.ts"]
