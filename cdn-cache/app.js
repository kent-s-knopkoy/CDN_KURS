/**
 * CDN Cache Server
 * Простой key-value store для кеширования контента
 * Ключ = путь к файлу, Значение = контент файла
 */

const express = require('express');
const app = express();

const PORT = process.env.PORT || 3002;
const MAX_CACHE_SIZE = parseInt(process.env.MAX_CACHE_SIZE) || 1000; // Максимум записей в кеше
const TTL = parseInt(process.env.TTL) || 3600000; // TTL в миллисекундах (по умолчанию 1 час)

// In-memory кеш: { key: { value, timestamp, contentType } }
const cache = new Map();

// Middleware для парсинга различных типов данных
// Используем raw body для поддержки бинарных данных
app.use(express.raw({ type: '*/*', limit: '50mb' }));
app.use(express.text({ type: 'text/*', limit: '50mb' }));
app.use(express.json({ type: 'application/json', limit: '50mb' }));

// Middleware для логирования
app.use((req, res, next) => {
  console.log(`[CACHE] ${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Очистка устаревших записей
function cleanupExpired() {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now - entry.timestamp > TTL) {
      cache.delete(key);
      console.log(`[CACHE] Expired entry removed: ${key}`);
    }
  }
}

// Запускаем периодическую очистку каждые 5 минут
setInterval(cleanupExpired, 5 * 60 * 1000);

// GET /cache/stats - статистика кеша (должен быть ПЕРЕД /cache/:key)
app.get('/cache/stats', (req, res) => {
  res.status(200).json({
    size: cache.size,
    maxSize: MAX_CACHE_SIZE,
    ttl: TTL,
    keys: Array.from(cache.keys())
  });
});

// DELETE /cache - очистить весь кеш (должен быть ПЕРЕД /cache/:key)
app.delete('/cache', (req, res) => {
  const size = cache.size;
  cache.clear();
  console.log(`[CACHE] Cache cleared (${size} entries)`);
  res.status(200).json({ 
    success: true,
    cleared: size 
  });
});

// GET /cache/:key - получить значение из кеша
app.get('/cache/:key(*)', (req, res) => {
  const key = decodeURIComponent(req.params.key);
  const entry = cache.get(key);
  
  if (!entry) {
    return res.status(404).json({ 
      error: 'Cache miss',
      key: key 
    });
  }
  
  // Проверяем TTL
  const now = Date.now();
  if (now - entry.timestamp > TTL) {
    cache.delete(key);
    return res.status(404).json({ 
      error: 'Cache expired',
      key: key 
    });
  }
  
  // Устанавливаем Content-Type если есть
  if (entry.contentType) {
    res.setHeader('Content-Type', entry.contentType);
  }
  
  // Отправляем данные (могут быть строкой или Buffer)
  res.status(200).send(entry.value);
});

// PUT /cache/:key - сохранить значение в кеш
app.put('/cache/:key(*)', (req, res) => {
  const key = decodeURIComponent(req.params.key);
  const contentType = req.get('Content-Type') || 'application/octet-stream';
  
  // Обрабатываем body в зависимости от типа
  let value = req.body;
  
  // Если это Buffer (raw), оставляем как есть
  // Если это строка (text/*), преобразуем в строку
  if (Buffer.isBuffer(value)) {
    // Если это текстовый контент, преобразуем в строку для экономии памяти
    if (contentType.startsWith('text/') || 
        contentType.includes('application/json') || 
        contentType.includes('application/javascript') ||
        contentType.includes('application/xml')) {
      try {
        value = value.toString('utf8');
      } catch (e) {
        // Оставляем как Buffer если не удалось преобразовать
        console.log(`[CACHE] Keeping as Buffer for ${key}`);
      }
    }
    // Для бинарных данных (изображения и т.д.) оставляем как Buffer
  }
  
  // Проверяем размер кеша
  if (cache.size >= MAX_CACHE_SIZE && !cache.has(key)) {
    // Удаляем самую старую запись (FIFO)
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
    console.log(`[CACHE] Cache full, removed oldest entry: ${firstKey}`);
  }
  
  cache.set(key, {
    value: value,
    timestamp: Date.now(),
    contentType: contentType
  });
  
  const valueSize = Buffer.isBuffer(value) ? value.length : Buffer.byteLength(String(value), 'utf8');
  console.log(`[CACHE] Stored: ${key} (${valueSize} bytes, ${contentType}, size: ${cache.size}/${MAX_CACHE_SIZE})`);
  
  res.status(200).json({ 
    success: true,
    key: key,
    cacheSize: cache.size,
    contentType: contentType
  });
});

// DELETE /cache/:key - удалить из кеша
app.delete('/cache/:key(*)', (req, res) => {
  const key = decodeURIComponent(req.params.key);
  const deleted = cache.delete(key);
  
  if (deleted) {
    console.log(`[CACHE] Deleted: ${key}`);
    res.status(200).json({ 
      success: true,
      key: key 
    });
  } else {
    res.status(404).json({ 
      error: 'Key not found',
      key: key 
    });
  }
});

// Healthcheck endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'healthy',
    service: 'cdn-cache',
    cacheSize: cache.size,
    maxSize: MAX_CACHE_SIZE,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, '0.0.0.0', () => {
  // Очищаем кеш при старте для предсказуемости тестирования
  cache.clear();
  console.log(`[CACHE] Server started on port ${PORT}`);
  console.log(`[CACHE] Max cache size: ${MAX_CACHE_SIZE}`);
  console.log(`[CACHE] TTL: ${TTL}ms (${TTL / 1000}s)`);
  console.log(`[CACHE] Cache cleared on startup`);
});

