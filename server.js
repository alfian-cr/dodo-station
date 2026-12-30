import 'dotenv/config';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';

import { TikTokConnectorService } from './server/tiktokConnector.js';
import { AIService } from './server/aiService.js';
import { VoiceService } from './server/voiceService.js';
import { GameEventManager } from './server/gameEventManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Folder/file sensitif yang DILARANG diakses lewat HTTP
const BLOCKED_PREFIXES = ['/server', '/.env', '/node_modules', '/package.json', '/package-lock.json'];

function createHttpServer() {
  return http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, service: 'dodo-station-backend' }));
      return;
    }

    if (BLOCKED_PREFIXES.some((prefix) => urlPath.startsWith(prefix))) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const fullPath = path.resolve(__dirname, safeRel);

    // Pastikan tetap di dalam root proyek
    if (!fullPath.startsWith(__dirname + path.sep) && fullPath !== path.join(__dirname, 'index.html')) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    fs.readFile(fullPath, (err, content) => {
      if (err) {
        res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(err.code === 'ENOENT' ? 'Not Found' : 'Server Error');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
  });
}

export function startServer(port = PORT) {
  const httpServer = createHttpServer();
  const wss = new WebSocketServer({ server: httpServer });

  const tiktokConnector = new TikTokConnectorService();
  const aiService = new AIService();
  const voiceService = new VoiceService();
  const eventManager = new GameEventManager({ tiktokConnector, aiService, voiceService });

  wss.on('connection', (ws) => {
    eventManager.registerClient(ws);

    ws.on('message', (data) => {
      eventManager.handleClientMessage(ws, data);
    });

    ws.on('close', () => {
      eventManager.unregisterClient(ws);
    });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`DODO STATION server aktif di http://localhost:${port}`);
    console.log(`Gemini AI: ${aiService.hasApiKey() ? 'AKTIF' : 'Mode Fallback Lokal (.env kosong)'}`);
    console.log(`ElevenLabs Voice: ${voiceService.isConfigured() ? 'AKTIF' : 'Mode Audio Lokal (.env kosong)'}`);
  });

  return { httpServer, wss, tiktokConnector, aiService, voiceService, eventManager };
}

// Jalankan langsung bila file dieksekusi sebagai entry point
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer(PORT);
}
