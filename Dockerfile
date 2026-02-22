FROM oven/bun:1
WORKDIR /app

COPY . .
RUN bun install --frozen-lockfile && chmod +x docker-entrypoint.sh

ENV PORT=3000 NODE_ENV=production
EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["bun", "run", "apps/web/src/server.ts"]
