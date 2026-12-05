import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'class-allocator-state.json');

interface PersistedPayload {
  students: unknown[];
  constraints: unknown[];
  settings: Record<string, unknown>;
  traitDefs: unknown[];
  updatedAt: string;
}

async function readSavedState(): Promise<PersistedPayload | null> {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as PersistedPayload;
    if (parsed && Array.isArray(parsed.students)) {
      return parsed;
    }
    return null;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    console.error('Failed to read saved state:', err);
    return null;
  }
}

async function writeSavedState(payload: PersistedPayload): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${STATE_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(payload), 'utf-8');
  await fs.rename(tmpFile, STATE_FILE);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/state', async (_req, res) => {
    const saved = await readSavedState();
    if (!saved) {
      res.json({ exists: false });
      return;
    }
    res.json({ exists: true, data: saved });
  });

  app.put('/api/state', async (req, res) => {
    const body = req.body as Partial<PersistedPayload> | null;
    if (
      !body ||
      !Array.isArray(body.students) ||
      !Array.isArray(body.constraints) ||
      !body.settings ||
      typeof body.settings !== 'object' ||
      !Array.isArray(body.traitDefs)
    ) {
      res.status(400).json({ error: 'Invalid state payload' });
      return;
    }

    const payload: PersistedPayload = {
      students: body.students,
      constraints: body.constraints,
      settings: body.settings,
      traitDefs: body.traitDefs,
      updatedAt: new Date().toISOString(),
    };

    try {
      await writeSavedState(payload);
      res.json({ ok: true, updatedAt: payload.updatedAt });
    } catch (err) {
      console.error('Failed to persist state:', err);
      res.status(500).json({ error: 'Failed to save state' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
