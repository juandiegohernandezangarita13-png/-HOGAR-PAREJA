import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3001;
const isProd = process.env.NODE_ENV === 'production';

// Confiar en proxy inverso (Render / Cloudflare) para IP real y x-forwarded-proto
app.set('trust proxy', 1);
app.disable('x-powered-by');

// ==========================================
// 1. HTTPS Y CABECERAS DE SEGURIDAD (OWASP)
// ==========================================
app.use((req, res, next) => {
  if (isProd && req.headers['x-forwarded-proto'] === 'http') {
    const host = req.headers.host;
    if (host) {
      return res.redirect(301, `https://${host}${req.originalUrl}`);
    }
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');

  if (isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // CSP compatible con Vite SPA, Tesseract.js Web Worker/WASM (cdn.jsdelivr + blob:) y Google AdSense
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com https://*.adtrafficquality.google",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "worker-src 'self' blob: https://cdn.jsdelivr.net",
      "connect-src 'self' https://cdn.jsdelivr.net https://tessdata.projectnaptha.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.adtrafficquality.google",
      "frame-src https://*.doubleclick.net https://*.googlesyndication.com https://*.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );

  next();
});

// ==========================================
// 2. CORS RESTRINGIDO (Web, Render y Capacitor)
// ==========================================
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (process.env.RENDER_EXTERNAL_URL) {
  configuredOrigins.push(process.env.RENDER_EXTERNAL_URL.trim());
}

const isAllowedOrigin = (origin?: string): boolean => {
  if (!origin) return true; // Mismo origen, curl o apps nativas sin Origin
  if (configuredOrigins.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^capacitor:\/\/localhost$/i.test(origin)) return true;
  return false;
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Origen no permitido por CORS'));
    },
    methods: ['GET', 'PUT', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-tunnel-key'],
    maxAge: 600,
  })
);

app.use(express.json({ limit: '2mb' }));

// ==========================================
// 3. RATE LIMITING Y ANTI-BRUTE-FORCE EN MEMORIA
// ==========================================
interface RateBucket {
  count: number;
  resetAt: number;
}

const apiBuckets = new Map<string, RateBucket>();
const authFailBuckets = new Map<string, RateBucket>();

const getClientIp = (req: express.Request): string =>
  (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);

const checkRateLimit = (
  map: Map<string, RateBucket>,
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } => {
  const now = Date.now();
  const existing = map.get(key);
  if (!existing || now > existing.resetAt) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
};

const apiRateLimiter: express.RequestHandler = (req, res, next) => {
  const ip = getClientIp(req);
  const { allowed, retryAfterSec } = checkRateLimit(apiBuckets, ip, 120, 60_000);
  if (!allowed) {
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: 'Demasiadas peticiones. Intenta de nuevo en unos segundos.',
    });
  }
  next();
};

const authLockoutCheck: express.RequestHandler = (req, res, next) => {
  const ip = getClientIp(req);
  const existing = authFailBuckets.get(ip);
  if (existing && Date.now() <= existing.resetAt && existing.count >= 15) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: 'Demasiados intentos de acceso inválidos. Espera unos minutos.',
    });
  }
  next();
};

const recordAuthFailure = (req: express.Request) => {
  checkRateLimit(authFailBuckets, getClientIp(req), 15, 5 * 60_000);
};

// Limpieza periódica de buckets expirados
setInterval(() => {
  const now = Date.now();
  apiBuckets.forEach((v, k) => {
    if (now > v.resetAt) apiBuckets.delete(k);
  });
  authFailBuckets.forEach((v, k) => {
    if (now > v.resetAt) authFailBuckets.delete(k);
  });
}, 5 * 60_000).unref();

app.use('/api', apiRateLimiter);

// ==========================================
// 4. VALIDACIÓN ESTRICTA DE PAYLOADS (ANTI-MASS-ASSIGNMENT & XSS)
// ==========================================
const VALID_LOCATIONS = new Set(['fridge', 'freezer', 'pantry']);
const VALID_LANGS = ['es', 'en', 'pl'] as const;

const sanitizeText = (val: unknown, maxLen: number): string => {
  if (typeof val !== 'string') return '';
  // Eliminar caracteres de control invisibles (preservando espacios normales)
  return val
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
};

const sanitizeTranslations = (
  raw: unknown
): Partial<Record<'es' | 'en' | 'pl', string>> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Partial<Record<'es' | 'en' | 'pl', string>> = {};
  let hasAny = false;
  for (const lang of VALID_LANGS) {
    const val = (raw as Record<string, unknown>)[lang];
    if (typeof val === 'string' && val.trim()) {
      out[lang] = sanitizeText(val, 120);
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
};

const validateShoppingItems = (raw: unknown): any[] | null => {
  if (!Array.isArray(raw) || raw.length > 500) return null;
  const clean: any[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const id = sanitizeText((item as any).id, 64);
    const name = sanitizeText((item as any).name, 120);
    const categoryId = sanitizeText((item as any).categoryId, 40) || 'otros';
    const quantity = Number((item as any).quantity);
    const unit = sanitizeText((item as any).unit, 16) || 'ud';

    if (!id || !name || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
      return null;
    }

    const sanitized: Record<string, unknown> = {
      id,
      name,
      categoryId,
      quantity: Math.round(quantity * 100) / 100,
      unit,
      isCompleted: Boolean((item as any).isCompleted),
      addedAt: sanitizeText((item as any).addedAt, 40) || new Date().toISOString(),
    };

    const rawName = sanitizeText((item as any).rawName, 160);
    if (rawName) sanitized.rawName = rawName;
    const translations = sanitizeTranslations((item as any).translations);
    if (translations) sanitized.translations = translations;
    const notes = sanitizeText((item as any).notes, 300);
    if (notes) sanitized.notes = notes;
    const addedBy = sanitizeText((item as any).addedBy, 40);
    if (addedBy) sanitized.addedBy = addedBy;

    clean.push(sanitized);
  }
  return clean;
};

const validatePantryItems = (raw: unknown): any[] | null => {
  if (!Array.isArray(raw) || raw.length > 1000) return null;
  const clean: any[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const id = sanitizeText((item as any).id, 64);
    const name = sanitizeText((item as any).name, 120);
    const categoryId = sanitizeText((item as any).categoryId, 40) || 'otros';
    const location = sanitizeText((item as any).location, 16);
    const quantity = Number((item as any).quantity);
    const unit = sanitizeText((item as any).unit, 16) || 'szt';
    const purchaseDate = sanitizeText((item as any).purchaseDate, 20);
    const expirationDate = sanitizeText((item as any).expirationDate, 20);

    if (
      !id ||
      !name ||
      !VALID_LOCATIONS.has(location) ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 10000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)
    ) {
      return null;
    }

    const sanitized: Record<string, unknown> = {
      id,
      name,
      categoryId,
      location,
      quantity: Math.round(quantity * 100) / 100,
      unit,
      purchaseDate,
      expirationDate,
      consumed: Boolean((item as any).consumed),
    };

    if ((item as any).price !== undefined && (item as any).price !== null) {
      const price = Number((item as any).price);
      if (!Number.isFinite(price) || price < 0 || price > 1_000_000) {
        return null;
      }
      sanitized.price = Math.round(price * 100) / 100;
    }

    const rawName = sanitizeText((item as any).rawName, 160);
    if (rawName) sanitized.rawName = rawName;
    const translations = sanitizeTranslations((item as any).translations);
    if (translations) sanitized.translations = translations;
    const notes = sanitizeText((item as any).notes, 300);
    if (notes) sanitized.notes = notes;
    const sourceReceiptStore = sanitizeText((item as any).sourceReceiptStore, 60);
    if (sourceReceiptStore) sanitized.sourceReceiptStore = sourceReceiptStore;
    const addedBy = sanitizeText((item as any).addedBy, 40);
    if (addedBy) sanitized.addedBy = addedBy;

    clean.push(sanitized);
  }
  return clean;
};

const validateReceiptHashes = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const valid: string[] = [];
  for (const h of raw.slice(0, 1000)) {
    if (typeof h === 'string') {
      const normalized = h.trim().toLowerCase();
      if (/^[a-f0-9]{16,64}$/.test(normalized)) {
        valid.push(normalized);
      }
    }
  }
  return Array.from(new Set(valid));
};

// ==========================================
// 5. PERSISTENCIA Y SINCRONIZACIÓN DE HOGARES (PAREJA) + DEDUPLICACIÓN DE TICKETS
// ==========================================
interface HouseholdData {
  code: string;
  tunnelKeyHash?: string;
  shoppingItems: any[];
  pantryItems: any[];
  registeredReceiptHashes: string[];
  updatedAt: number;
  lastUpdatedBy?: string;
}

const BLOCKED_LEGACY_CODES = new Set(['HOGAR-PAREJA', 'DEFAULT', 'TEST', 'DEMO', 'PUBLIC']);

const hashTunnelKey = (key: string): string =>
  crypto.createHash('sha256').update(String(key || '').trim()).digest('hex');

const extractTunnelKey = (req: express.Request): string => {
  const headerKey = req.headers['x-tunnel-key'];
  const queryKey = req.query.key;
  if (typeof headerKey === 'string' && headerKey.trim()) return headerKey.trim().slice(0, 128);
  if (typeof queryKey === 'string' && queryKey.trim()) return queryKey.trim().slice(0, 128);
  return '';
};

const verifyTunnelKey = (incomingKey: string, storedHash?: string): boolean => {
  if (!storedHash) return false;
  if (!incomingKey || incomingKey.length < 12) return false;
  const incomingHash = hashTunnelKey(incomingKey);
  const a = Buffer.from(incomingHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const sanitizeHouseholdForClient = (data: HouseholdData) => {
  const { tunnelKeyHash: _omit, ...rest } = data;
  return rest;
};

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'households.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const households = new Map<string, HouseholdData>();

try {
  if (fs.existsSync(DATA_FILE)) {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, HouseholdData>;
    Object.entries(parsed).forEach(([k, v]) => {
      households.set(k, {
        ...v,
        registeredReceiptHashes: Array.isArray(v.registeredReceiptHashes)
          ? v.registeredReceiptHashes
          : [],
      });
    });
    console.log(`🏠 ${households.size} hogar(es) compartido(s) cargados de disco.`);
  }
} catch (err) {
  console.error('Error cargando households.json:', err);
}

const saveHouseholdsToDisk = () => {
  try {
    const obj: Record<string, HouseholdData> = {};
    households.forEach((v, k) => {
      obj[k] = v;
    });
    fs.writeFileSync(DATA_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error guardando households.json:', err);
  }
};

interface SSEClient {
  id: string;
  ip: string;
  res: express.Response;
  userName?: string;
}
const sseClients = new Map<string, Set<SSEClient>>();

const normalizeCode = (raw: unknown) =>
  typeof raw === 'string'
    ? raw.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 24)
    : '';

const broadcastToHousehold = (code: string, payload: any, excludeClientId?: string) => {
  const clients = sseClients.get(code);
  if (!clients) return;
  const message = `data: ${JSON.stringify({
    ...payload,
    connectedDevices: clients.size,
  })}\n\n`;

  clients.forEach((client) => {
    if (excludeClientId && client.id === excludeClientId) return;
    try {
      client.res.write(message);
    } catch {
      clients.delete(client);
    }
  });
};

const broadcastPresence = (code: string) => {
  const clients = sseClients.get(code);
  const count = clients ? clients.size : 0;
  const members = clients
    ? Array.from(clients)
        .map((c) => c.userName)
        .filter(Boolean)
    : [];

  if (!clients) return;
  const message = `data: ${JSON.stringify({
    type: 'presence',
    connectedDevices: count,
    members,
  })}\n\n`;

  clients.forEach((client) => {
    try {
      client.res.write(message);
    } catch {
      clients.delete(client);
    }
  });
};

// Obtener estado actual de un hogar compartido (requiere clave de túnel privada)
app.get('/api/household/:code', authLockoutCheck, (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code || code.length < 6 || BLOCKED_LEGACY_CODES.has(code)) {
    return res.status(403).json({
      error: 'Código de hogar no permitido o deshabilitado por seguridad. Genera un túnel privado.',
    });
  }

  const incomingKey = extractTunnelKey(req);
  if (!incomingKey || incomingKey.length < 12) {
    recordAuthFailure(req);
    return res.status(401).json({ error: 'Se requiere clave de túnel privada (tunnelKey).' });
  }

  const existing = households.get(code);
  const clients = sseClients.get(code);

  if (!existing) {
    return res.json({
      exists: false,
      code,
      registeredReceiptHashes: [],
      connectedDevices: clients ? clients.size : 0,
    });
  }

  if (!verifyTunnelKey(incomingKey, existing.tunnelKeyHash)) {
    recordAuthFailure(req);
    return res.status(403).json({
      error: 'Clave de túnel privada inválida. Acceso denegado.',
    });
  }

  return res.json({
    exists: true,
    ...sanitizeHouseholdForClient(existing),
    registeredReceiptHashes: existing.registeredReceiptHashes || [],
    connectedDevices: clients ? clients.size : 0,
  });
});

// Verificar si un hash SHA-256 de ticket ya fue registrado en el hogar compartido
app.get('/api/household/:code/receipt-hash/:hash', authLockoutCheck, (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code || code.length < 6 || BLOCKED_LEGACY_CODES.has(code)) {
    return res.status(403).json({ error: 'Código de hogar no permitido.' });
  }

  const incomingKey = extractTunnelKey(req);
  if (!incomingKey || incomingKey.length < 12) {
    recordAuthFailure(req);
    return res.status(401).json({ error: 'Se requiere clave de túnel privada.' });
  }

  const existing = households.get(code);
  if (existing && !verifyTunnelKey(incomingKey, existing.tunnelKeyHash)) {
    recordAuthFailure(req);
    return res.status(403).json({ error: 'Acceso denegado al túnel privado.' });
  }

  const hash = String(req.params.hash || '').trim().toLowerCase();
  if (!/^[a-f0-9]{16,64}$/.test(hash)) {
    return res.status(400).json({ error: 'Formato de hash inválido.' });
  }

  const isDuplicate = Boolean(
    existing &&
      Array.isArray(existing.registeredReceiptHashes) &&
      existing.registeredReceiptHashes.includes(hash)
  );
  return res.json({
    code,
    hash,
    isDuplicate,
  });
});

// Actualizar estado de un hogar compartido (protegido por clave de túnel y validación estricta)
app.put('/api/household/:code', authLockoutCheck, (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code || code.length < 6 || BLOCKED_LEGACY_CODES.has(code)) {
    return res.status(403).json({
      error: 'Código de hogar público deshabilitado. Usa un túnel privado.',
    });
  }

  const incomingKey = extractTunnelKey(req);
  if (!incomingKey || incomingKey.length < 12) {
    recordAuthFailure(req);
    return res.status(401).json({
      error: 'Falta la clave de túnel privada.',
    });
  }

  const prev = households.get(code);
  if (prev && !verifyTunnelKey(incomingKey, prev.tunnelKeyHash)) {
    recordAuthFailure(req);
    return res.status(403).json({
      error: 'Clave de túnel privada inválida. No tienes permiso para modificar este hogar.',
    });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Payload JSON inválido.' });
  }

  const validShopping = validateShoppingItems(req.body.shoppingItems);
  const validPantry = validatePantryItems(req.body.pantryItems);

  if (!validShopping || !validPantry) {
    return res.status(400).json({
      error: 'Datos de lista o despensa inválidos o fuera de rango.',
    });
  }

  const validHashes = validateReceiptHashes(req.body.registeredReceiptHashes);
  const mergedHashes = Array.from(
    new Set([...(prev?.registeredReceiptHashes || []), ...validHashes])
  ).slice(-1000);

  const safeUpdatedBy = sanitizeText(req.body.lastUpdatedBy, 40) || 'Alguien';
  const safeClientId = sanitizeText(req.body.clientId, 64);

  const updatedData: HouseholdData = {
    code,
    tunnelKeyHash: prev?.tunnelKeyHash || hashTunnelKey(incomingKey),
    shoppingItems: validShopping,
    pantryItems: validPantry,
    registeredReceiptHashes: mergedHashes,
    updatedAt: Date.now(),
    lastUpdatedBy: safeUpdatedBy,
  };

  households.set(code, updatedData);
  saveHouseholdsToDisk();

  const safeData = sanitizeHouseholdForClient(updatedData);

  broadcastToHousehold(
    code,
    {
      type: 'sync',
      ...safeData,
    },
    safeClientId || undefined
  );

  const clients = sseClients.get(code);
  return res.json({
    ok: true,
    updatedAt: updatedData.updatedAt,
    registeredReceiptHashes: mergedHashes,
    connectedDevices: clients ? clients.size : 0,
  });
});

// Stream en tiempo real (Server-Sent Events) para sincronización instantánea entre móviles
app.get('/api/household/:code/stream', authLockoutCheck, (req, res) => {
  const code = normalizeCode(req.params.code);
  if (!code || code.length < 6 || BLOCKED_LEGACY_CODES.has(code)) {
    return res.status(403).json({ error: 'Código público deshabilitado.' });
  }

  const incomingKey = extractTunnelKey(req);
  if (!incomingKey || incomingKey.length < 12) {
    recordAuthFailure(req);
    return res.status(401).json({ error: 'Falta clave de túnel.' });
  }

  const currentData = households.get(code);
  if (currentData && !verifyTunnelKey(incomingKey, currentData.tunnelKeyHash)) {
    recordAuthFailure(req);
    return res.status(403).json({ error: 'Clave de túnel inválida.' });
  }

  const ip = getClientIp(req);
  const existingClients = sseClients.get(code);
  if (existingClients && existingClients.size >= 10) {
    return res.status(429).json({ error: 'Límite de dispositivos conectados al túnel alcanzado.' });
  }

  let ipConnections = 0;
  sseClients.forEach((set) => {
    set.forEach((c) => {
      if (c.ip === ip) ipConnections++;
    });
  });
  if (ipConnections >= 10) {
    return res.status(429).json({ error: 'Demasiadas conexiones en tiempo real desde esta IP.' });
  }

  const clientId =
    sanitizeText(req.query.clientId, 64) || Math.random().toString(36).substring(2);
  const userName = sanitizeText(req.query.userName, 40);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  if (!sseClients.has(code)) {
    sseClients.set(code, new Set());
  }
  const clients = sseClients.get(code)!;
  const clientObj: SSEClient = { id: clientId, ip, res, userName };
  clients.add(clientObj);

  res.write(
    `data: ${JSON.stringify({
      type: 'init',
      exists: !!currentData,
      ...(currentData ? sanitizeHouseholdForClient(currentData) : {}),
      connectedDevices: clients.size,
    })}\n\n`
  );

  broadcastPresence(code);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(clientObj);
    broadcastPresence(code);
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// SERVIR FRONTEND COMPILADO EN PRODUCCIÓN / NUBE
// ==========================================
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Servidor ComprAI (Zero-Cost On-Device OCR + Sync) activo en http://0.0.0.0:${port}`);
});
