# CDN Origin Server - отдаёт статический контент
FROM node:18-alpine

WORKDIR /app

# Устанавливаем wget для healthcheck
RUN apk add --no-cache wget

# Копируем файлы приложения
COPY package*.json ./
COPY server.js ./
COPY public/ ./public/

# Устанавливаем зависимости
RUN npm install

# Открываем порт
EXPOSE 3001

# Healthcheck
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://localhost:3001/health || exit 1

# Запуск приложения
CMD ["node", "server.js"]