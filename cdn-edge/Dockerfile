# CDN Edge Server - edge-узел с логикой кеширования
FROM node:18-alpine

WORKDIR /app

# Устанавливаем curl (для диагностики healthcheck)
RUN apk add --no-cache curl

# Копируем файлы приложения
COPY package*.json ./
COPY server.js ./

# Устанавливаем зависимости
RUN npm install

# Открываем порт
EXPOSE 3000

# Healthcheck — проверяем /health
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD curl -f http://localhost:3000/health || exit 1

# Запускаем сервер
CMD ["node", "server.js"]