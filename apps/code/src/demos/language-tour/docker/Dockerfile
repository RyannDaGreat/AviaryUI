# Penguin colony census: a tiny service that serves the colony list and totals.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

FROM node:22-slim
LABEL org.opencontainers.image.title="colony-census" \
      org.opencontainers.image.description="Counts penguins: total, largest colony, status per colony"

ENV NODE_ENV=production \
    PORT=8080 \
    THRIVING_MIN=1000 \
    STABLE_MIN=200

WORKDIR /app
COPY --from=build /app /app
RUN useradd --system --no-create-home census
USER census

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s \
  CMD node -e "fetch('http://localhost:8080/health').then(r => process.exit(r.ok ? 0 : 1))"

ENTRYPOINT ["node"]
CMD ["server.js"]
