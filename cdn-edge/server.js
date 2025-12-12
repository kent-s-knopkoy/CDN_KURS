/**
 * CDN Edge Server
 * Edge-узел CDN с логикой кеширования:
 * 1. Проверяет кеш
 * 2. Если cache hit - возвращает из кеша
 * 3. Если cache miss - запрашивает у origin, сохраняет в кеш, возвращает клиенту
 */

const express = require('express');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;
const CACHE_HOST = process.env.CACHE_HOST || 'cdn-cache';
const CACHE_PORT = process.env.CACHE_PORT || 3002;
const ORIGIN_HOST = process.env.ORIGIN_HOST || 'cdn-origin';
const ORIGIN_PORT = process.env.ORIGIN_PORT || 3001;

const CACHE_URL = `http://${CACHE_HOST}:${CACHE_PORT}`;
const ORIGIN_URL = `http://${ORIGIN_HOST}:${ORIGIN_PORT}`;

// Middleware для логирования
app.use((req, res, next) => {
  console.log(`[EDGE] ${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Функция для получения из кеша
async function getFromCache(key) {
  try {
    const response = await axios.get(`${CACHE_URL}/cache/${encodeURIComponent(key)}`, {
      timeout: 2000,
      responseType: 'arraybuffer', // Используем arraybuffer для поддержки бинарных данных
      validateStatus: (status) => status === 200
    });
    
    // Преобразуем Buffer в строку или оставляем как Buffer в зависимости от Content-Type
    const contentType = response.headers['content-type'] || 'text/html';
    let data = response.data;
    
    // Если это текст, преобразуем в строку
    if (contentType.startsWith('text/') || contentType.includes('application/json') || contentType.includes('application/javascript')) {
      data = Buffer.from(data).toString('utf8');
    }
    
    return {
      hit: true,
      data: data,
      contentType: contentType
    };
  } catch (error) {
    if (error.response && error.response.status === 404) {
      return { hit: false };
    }
    console.error(`[EDGE] Cache error for ${key}:`, error.message);
    return { hit: false, error: error.message };
  }
}

// Функция для сохранения в кеш
async function saveToCache(key, data, contentType) {
  try {
    // Преобразуем данные в Buffer если это строка
    const dataToSend = typeof data === 'string' ? data : data;
    
    await axios.put(
      `${CACHE_URL}/cache/${encodeURIComponent(key)}`,
      dataToSend,
      {
        headers: { 
          'Content-Type': contentType || 'text/html',
          'Content-Length': typeof data === 'string' ? Buffer.byteLength(data, 'utf8') : data.length
        },
        timeout: 2000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      }
    );
    console.log(`[EDGE] Cached: ${key} (${contentType || 'text/html'})`);
  } catch (error) {
    console.error(`[EDGE] Failed to cache ${key}:`, error.message);
    if (error.response) {
      console.error(`[EDGE] Cache response status: ${error.response.status}`, error.response.data);
    }
  }
}

// Функция для получения из origin
async function getFromOrigin(path) {
  try {
    // Определяем тип ответа на основе расширения файла
    const isBinary = /\.(png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$/i.test(path);
    const responseType = isBinary ? 'arraybuffer' : 'text';
    
    const response = await axios.get(`${ORIGIN_URL}${path}`, {
      timeout: 5000,
      responseType: responseType,
      validateStatus: (status) => status === 200
    });
    
    const contentType = response.headers['content-type'] || 'text/html';
    let data = response.data;
    
    // Если это arraybuffer и текстовый контент, преобразуем в строку
    if (Buffer.isBuffer(data) && !isBinary) {
      data = data.toString('utf8');
    }
    
    return {
      success: true,
      data: data,
      contentType: contentType
    };
  } catch (error) {
    console.error(`[EDGE] Origin error for ${path}:`, error.message);
    return {
      success: false,
      error: error.message,
      status: error.response?.status || 500
    };
  }
}

// Healthcheck endpoint (должен быть перед общим маршрутом *)
app.get('/health', async (req, res) => {
  // Проверяем доступность кеша и origin
  let cacheHealthy = false;
  let originHealthy = false;
  
  try {
    const cacheResponse = await axios.get(`${CACHE_URL}/health`, { timeout: 2000 });
    cacheHealthy = cacheResponse.status === 200;
  } catch (e) {
    console.error('[EDGE] Cache health check failed:', e.message);
  }
  
  try {
    const originResponse = await axios.get(`${ORIGIN_URL}/health`, { timeout: 2000 });
    originHealthy = originResponse.status === 200;
  } catch (e) {
    console.error('[EDGE] Origin health check failed:', e.message);
  }
  
  const healthy = cacheHealthy && originHealthy;
  
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    service: 'cdn-edge',
    cache: cacheHealthy ? 'ok' : 'unavailable',
    origin: originHealthy ? 'ok' : 'unavailable',
    timestamp: new Date().toISOString()
  });
});

// Статистика (должен быть перед общим маршрутом *)
app.get('/stats', async (req, res) => {
  try {
    const cacheStats = await axios.get(`${CACHE_URL}/cache/stats`, { timeout: 2000 });
    res.json({
      edge: {
        port: PORT,
        cacheUrl: CACHE_URL,
        originUrl: ORIGIN_URL
      },
      cache: cacheStats.data
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get stats', details: error.message });
  }
});

// Основной обработчик запросов (должен быть после health и stats)
app.get('*', async (req, res) => {
  const path = req.path === '/' ? '/index.html' : req.path;
  const cacheKey = path;
  
  // Логируем запрос
  console.log(`[EDGE] Request: ${path}`);
  
  try {
    // 1. Проверяем кеш
    const cacheResult = await getFromCache(cacheKey);
    
    if (cacheResult.hit) {
      // Cache HIT - возвращаем из кеша
      console.log(`[EDGE] Cache HIT: ${cacheKey}`);
      res.setHeader('X-Cache-Status', 'HIT');
      res.setHeader('X-Cache-Server', 'cdn-edge');
      if (cacheResult.contentType) {
        res.setHeader('Content-Type', cacheResult.contentType);
      }
      return res.status(200).send(cacheResult.data);
    }
    
    // Cache MISS - запрашиваем у origin
    console.log(`[EDGE] Cache MISS: ${cacheKey}`);
    const originResult = await getFromOrigin(path);
    
    if (!originResult.success) {
      console.error(`[EDGE] Origin request failed for ${path}:`, originResult.error);
      return res.status(originResult.status || 500).json({
        error: 'Failed to fetch from origin',
        path: path,
        details: originResult.error
      });
    }
    
    // Сохраняем в кеш асинхронно (не блокируем ответ)
    saveToCache(cacheKey, originResult.data, originResult.contentType).catch(err => {
      console.error(`[EDGE] Async cache save failed for ${cacheKey}:`, err.message);
    });
    
    // Возвращаем клиенту
    res.setHeader('X-Cache-Status', 'MISS');
    res.setHeader('X-Cache-Server', 'cdn-edge');
    res.setHeader('Content-Type', originResult.contentType);
    res.status(200).send(originResult.data);
  } catch (error) {
    console.error(`[EDGE] Unexpected error processing ${path}:`, error);
    res.status(500).json({
      error: 'Internal server error',
      path: path,
      message: error.message
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[EDGE] Server started on port ${PORT}`);
  console.log(`[EDGE] Cache URL: ${CACHE_URL}`);
  console.log(`[EDGE] Origin URL: ${ORIGIN_URL}`);
});

