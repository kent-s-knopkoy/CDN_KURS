/**
 * CDN Origin Server
 * Отдаёт статические файлы (HTML, CSS, JS, изображения)
 */

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3001;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Создаём директорию public если её нет
if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  
  // Создаём примеры файлов для демонстрации
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'index.html'),
    `<!DOCTYPE html>
<html>
<head>
    <title>CDN Origin - Главная</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <h1>CDN Origin Server</h1>
    <p>Это статический контент, отдаваемый origin-сервером</p>
    <img src="/logo.png" alt="Logo" style="max-width: 200px;">
    <script src="/script.js"></script>
</body>
</html>`
  );
  
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'style.css'),
    `body {
    font-family: Arial, sans-serif;
    max-width: 800px;
    margin: 50px auto;
    padding: 20px;
    background: #f5f5f5;
}
h1 {
    color: #333;
}`
  );
  
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'script.js'),
    `console.log('CDN Origin Server - Script loaded');
document.addEventListener('DOMContentLoaded', () => {
    console.log('Page loaded from Origin');
});`
  );
  
  // Создаём простой SVG логотип
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'logo.png'),
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  );
}

// Middleware для логирования
app.use((req, res, next) => {
  console.log(`[ORIGIN] ${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Отдаём статические файлы
app.use(express.static(PUBLIC_DIR));

// Healthcheck endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'healthy', 
    service: 'cdn-origin',
    timestamp: new Date().toISOString()
  });
});

// Обработка всех остальных запросов
app.get('*', (req, res) => {
  const filePath = path.join(PUBLIC_DIR, req.path);
  
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ 
      error: 'File not found',
      path: req.path 
    });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[ORIGIN] Server started on port ${PORT}`);
  console.log(`[ORIGIN] Serving static files from ${PUBLIC_DIR}`);
});

