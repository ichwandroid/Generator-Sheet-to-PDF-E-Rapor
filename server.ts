import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

function extractSpreadsheetInfo(inputUrl: string): { spreadsheetId: string; gid?: string } | null {
  try {
    const parsed = new URL(inputUrl.trim());
    if (parsed.hostname !== 'docs.google.com') {
      return null;
    }
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!match || !match[1]) {
      return null;
    }
    const spreadsheetId = match[1];
    let gid = parsed.searchParams.get('gid') || undefined;
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=(\d+)/);
      if (hashMatch && hashMatch[1]) {
        gid = hashMatch[1];
      }
    }
    return { spreadsheetId, gid };
  } catch {
    return null;
  }
}

app.post('/api/public-sheet', async (req, res) => {
  const { url, gid: overrideGid } = req.body as { url?: string; gid?: string };
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Link Google Sheet tidak valid.' });
  }

  const info = extractSpreadsheetInfo(url);
  if (!info) {
    return res.status(400).json({
      error: 'Format link tidak dikenali. Pastikan link berasal dari docs.google.com/spreadsheets/d/...',
    });
  }

  const targetGid = overrideGid && /^\d+$/.test(overrideGid) ? overrideGid : info.gid;
  const exportUrl = `https://docs.google.com/spreadsheets/d/${info.spreadsheetId}/export?format=csv${
    targetGid ? `&gid=${targetGid}` : ''
  }`;

  try {
    const response = await fetch(exportUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RaporKita/1.0)',
        Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
      },
    });

    const finalUrl = response.url || '';
    const contentType = response.headers.get('content-type') || '';

    if (
      response.status === 401 ||
      response.status === 403 ||
      finalUrl.includes('accounts.google.com') ||
      contentType.includes('text/html')
    ) {
      return res.status(403).json({
        requiresAuth: true,
        error: 'Google Sheet ini bersifat privat. Silakan masuk dengan akun Google Anda untuk membacanya.',
      });
    }

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Gagal mengambil data spreadsheet (kode ${response.status}). Pastikan link sudah benar.`,
      });
    }

    const csvText = await response.text();
    if (!csvText.trim() || csvText.trim().startsWith('<!DOCTYPE html') || csvText.trim().startsWith('<html')) {
      return res.status(403).json({
        requiresAuth: true,
        error: 'Spreadsheet memerlukan akses akun Google. Silakan tekan tombol Masuk dengan Google.',
      });
    }

    return res.json({
      spreadsheetId: info.spreadsheetId,
      gid: targetGid || '0',
      csv: csvText,
    });
  } catch (err) {
    console.error('Error fetching public sheet:', err);
    return res.status(500).json({
      error: 'Terjadi gangguan jaringan saat menghubungi Google Sheets. Coba lagi beberapa saat.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RaporKita server running on http://localhost:${PORT}`);
  });
}

startServer();
