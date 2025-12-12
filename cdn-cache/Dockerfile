# CDN Cache Server - key-value store для кеширования контента
FROM node:18-alpine

WORKDIR /app

# Устанавливаем wget для healthcheck
RUN apk add --no-cache wget

# Копируем файлы приложения
COPY package*.json ./
COPY app.js ./

# Устанавливаем зависимости
RUN npm install

# Открываем порт
EXPOSE 3002

# Healthcheck
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://localhost:3002/health || exit 1

# Запускаем сервер
CMD ["node", "app.js"]