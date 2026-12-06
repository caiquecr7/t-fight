# syntax=docker/dockerfile:1

# ---------- Etapa 1: build (jogo em dist/ + servidor em dist-server/) ----------
FROM node:24-slim AS build
WORKDIR /app

# Só os manifestos primeiro: o `npm ci` fica em cache enquanto as dependências não mudam.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# `build` confere os tipos e gera o jogo (Vite); `build:server` empacota o servidor Node num arquivo só.
RUN npm run build && npm run build:server

# ---------- Etapa 2: imagem final (só Node + arquivos prontos, sem node_modules) ----------
FROM node:24-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data \
    STATIC_DIR=/app/dist
WORKDIR /app

COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server

# As salas em andamento ficam em /data (JSON): monte um volume aqui (no Coolify: Persistent Storage)
# para sobreviver a reinícios e redeploys. Sem VOLUME de propósito: o volume é definido por quem hospeda.
RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist-server/server.cjs"]
