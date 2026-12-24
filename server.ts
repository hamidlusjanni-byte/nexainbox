import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { z } from 'zod';
import { extractOrderLocally } from './src/lib/orderExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OLLAMA_DEFAULT_MODEL = sanitizeModelName(process.env.OLLAMA_DEFAULT_MODEL || 'qwen3:8b');

function resolveOllamaBaseUrl(): { baseUrl: string; hostLabel: string } {
  const raw = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { baseUrl: 'http://127.0.0.1:11434', hostLabel: '127.0.0.1:11434' };
    }
    return { baseUrl: `${parsed.protocol}//${parsed.host}`, hostLabel: parsed.host };
  } catch {
    return { baseUrl: 'http://127.0.0.1:11434', hostLabel: '127.0.0.1:11434' };
  }
}

function sanitizeModelName(input: string): string {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9._:/-]{1,80}$/.test(trimmed)) return trimmed;
  return 'qwen3:8b';
}

const OLLAMA_CONFIG = resolveOllamaBaseUrl();

const detectOrderSchema = z.object({
  text: z.string().min(1).max(2000),
  channel: z.enum(['facebook', 'instagram', 'whatsapp']),
  customerName: z.string().max(120).optional(),
  conversationHistory: z
    .array(
      z.object({
        direction: z.enum(['inbound', 'outbound']),
        text: z.string().max(1000),
      }),
    )
    .max(12)
    .optional(),
  model: z.string().regex(/^[a-zA-Z0-9._:/-]{1,80}$/).optional(),
});

const ollamaOutputSchema = z.object({
  isOrder: z.boolean().default(false),
  confidence: z.number().min(0).max(100).default(50),
  customerName: z.string().max(120).default(''),
  customerPhone: z.string().max(40).default(''),
  city: z.string().max(80).default(''),
  address: z.string().max(240).default(''),
  items: z
    .array(
      z.object({
        product: z.string().min(1).max(120),
        quantity: z.number().min(1).max(500).default(1),
        unitPrice: z.number().min(0).max(100000).default(0),
        variant: z.string().max(80).optional(),
      }),
    )
    .max(20)
    .default([]),
  totalAmount: z.number().min(0).max(1000000).default(0),
  currency: z.enum(['EUR', 'ALL', 'MKD', 'USD']).default('EUR'),
  suggestedReply: z.string().max(600).default(''),
  notes: z.string().max(500).default(''),
});

interface WebhookEventRecord {
  id: string;
  channel: 'facebook' | 'instagram' | 'whatsapp';
  sender: string;
  text: string;
  receivedAt: string;
}

const recentWebhookEvents: WebhookEventRecord[] = [];

const app = express();
app.set('trust proxy', 1);
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'kuvend' });
});

app.get('/api/ollama/health', async (_req, res) => {
  try {
    const response = await fetch(`${OLLAMA_CONFIG.baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      res.json({
        connected: false,
        hostLabel: OLLAMA_CONFIG.hostLabel,
        defaultModel: OLLAMA_DEFAULT_MODEL,
        models: [OLLAMA_DEFAULT_MODEL],
        fallbackAvailable: true,
        message: 'Serveri Ollama u përgjigj me gabim. Po përdoret ekstraktuesi lokal rezervë.',
      });
      return;
    }
    const data = (await response.json()) as { models?: Array<{ name?: string }> };
    const installed = Array.isArray(data.models)
      ? data.models
          .map((m) => (typeof m.name === 'string' ? m.name : ''))
          .filter((name) => /^[a-zA-Z0-9._:/-]{1,80}$/.test(name))
      : [];
    const hasQwen = installed.some((name) => name === OLLAMA_DEFAULT_MODEL || name.startsWith('qwen3:8b'));

    res.json({
      connected: true,
      hostLabel: OLLAMA_CONFIG.hostLabel,
      defaultModel: OLLAMA_DEFAULT_MODEL,
      models: [OLLAMA_DEFAULT_MODEL],
      fallbackAvailable: true,
      message: hasQwen
        ? `Ollama lokal aktiv (${OLLAMA_DEFAULT_MODEL} gati).`
        : `Ollama lokal aktiv. Ekzekutoni "ollama pull ${OLLAMA_DEFAULT_MODEL}" nëse nuk është shkarkuar ende.`,
    });
  } catch {
    res.json({
      connected: false,
      hostLabel: OLLAMA_CONFIG.hostLabel,
      defaultModel: OLLAMA_DEFAULT_MODEL,
      models: [OLLAMA_DEFAULT_MODEL],
      fallbackAvailable: true,
      message: `Ollama lokal (${OLLAMA_DEFAULT_MODEL}) nuk është i arritshëm nga ky mjedis cloud. Ekstraktuesi lokal rezervë është gati për testim.`,
    });
  }
});

app.post('/api/ollama/detect-order', async (req, res) => {
  const parsed = detectOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Të dhënat e mesazhit nuk janë të vlefshme.' });
    return;
  }

  const { text, channel, customerName, conversationHistory } = parsed.data;
  const activeModel = OLLAMA_DEFAULT_MODEL;
  const startedAt = Date.now();

  const historyLines = (conversationHistory || [])
    .map((m) => `${m.direction === 'inbound' ? 'Klient' : 'Biznes'}: ${m.text}`)
    .join('\n');

  const fullContext = historyLines ? `${historyLines}\nKlient: ${text}` : `Klient: ${text}`;

  const systemPrompt = [
    'Je një asistent i automatizimit të shitjeve për biznese shqiptare në Facebook, Instagram dhe WhatsApp.',
    'Analizo bisedën dhe kthe VETËM JSON të vlefshëm me fushat:',
    '{"isOrder": boolean, "confidence": 0-100, "customerName": string, "customerPhone": string, "city": string, "address": string, "items": [{"product": string, "quantity": number, "unitPrice": number, "variant": string}], "totalAmount": number, "currency": "EUR"|"ALL"|"USD", "suggestedReply": string, "notes": string}.',
    'Shkruaj suggestedReply dhe notes në gjuhën shqipe të pastër dhe profesionale.',
    'Nëse mesazhi është vetëm pyetje pa synim të qartë porosie, vendos isOrder: false.',
  ].join('\n');

  try {
    const response = await fetch(`${OLLAMA_CONFIG.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model: activeModel,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Kanali: ${channel}\nEmri i klientit: ${customerName || 'I panjohur'}\nBiseda:\n${fullContext}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama status ${response.status}`);
    }

    const payload = (await response.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
      model?: string;
    };

    const rawContent = payload.message?.content || '';
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Përgjigje e pavlefshme nga Ollama');
    }

    const validated = ollamaOutputSchema.safeParse(JSON.parse(jsonMatch[0]));
    if (!validated.success) {
      throw new Error('Struktura JSON e Ollama nuk përputhet');
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const tokensUsed =
      (typeof payload.prompt_eval_count === 'number' ? payload.prompt_eval_count : 0) +
      (typeof payload.eval_count === 'number' ? payload.eval_count : 0) ||
      Math.max(120, Math.round(fullContext.length * 1.5));

    const resultData = validated.data;
    res.json({
      ...resultData,
      customerName: resultData.customerName || customerName || 'Klient i ri',
      model: payload.model || activeModel,
      source: 'ollama',
      tokensUsed,
      latencyMs,
    });
  } catch {
    const latencyMs = Math.max(12, Date.now() - startedAt);
    const fallback = extractOrderLocally({
      text: fullContext,
      customerName,
      modelName: activeModel,
      latencyMs,
      ollamaNotice: `Ollama lokal (${OLLAMA_CONFIG.hostLabel}) nuk ishte i arritshëm. U përdor ekstraktuesi lokal rezervë.`,
    });
    res.json(fallback);
  }
});

// Meta Webhook Verification (Facebook / Instagram / WhatsApp)
app.get('/api/webhooks/meta', (req, res) => {
  const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
  const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
  const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN || '';

  if (mode === 'subscribe' && expected.length > 0 && token.length === expected.length) {
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (crypto.timingSafeEqual(a, b)) {
      res.status(200).send(challenge);
      return;
    }
  }
  res.sendStatus(403);
});

app.post('/api/webhooks/meta', (req, res) => {
  const appSecret = process.env.META_APP_SECRET || '';
  if (appSecret.length > 0) {
    const signature = typeof req.headers['x-hub-signature-256'] === 'string' ? req.headers['x-hub-signature-256'] : '';
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!signature.startsWith('sha256=') || !rawBody) {
      res.sendStatus(401);
      return;
    }
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.sendStatus(401);
      return;
    }
  }

  const body = req.body as Record<string, unknown> | undefined;
  const objType = typeof body?.object === 'string' ? body.object : '';
  const channel: 'facebook' | 'instagram' | 'whatsapp' =
    objType === 'whatsapp_business_account'
      ? 'whatsapp'
      : objType === 'instagram'
        ? 'instagram'
        : 'facebook';

  const entries = Array.isArray(body?.entry) ? body.entry : [];
  for (const rawEntry of entries.slice(0, 5)) {
    const entry = rawEntry as Record<string, unknown>;
    let text = '';
    let sender = 'Klient Meta';

    if (Array.isArray(entry.messaging) && entry.messaging[0]) {
      const msg = entry.messaging[0] as { sender?: { id?: string }; message?: { text?: string } };
      sender = msg.sender?.id ? String(msg.sender.id).slice(0, 40) : sender;
      text = msg.message?.text ? String(msg.message.text).slice(0, 240) : '';
    } else if (Array.isArray(entry.changes) && entry.changes[0]) {
      const ch = entry.changes[0] as {
        value?: { messages?: Array<{ from?: string; text?: { body?: string } }> };
      };
      const firstMsg = ch.value?.messages?.[0];
      if (firstMsg) {
        sender = firstMsg.from ? String(firstMsg.from).slice(0, 40) : sender;
        text = firstMsg.text?.body ? String(firstMsg.text.body).slice(0, 240) : '';
      }
    }

    if (text) {
      recentWebhookEvents.unshift({
        id: crypto.randomUUID().slice(0, 12),
        channel,
        sender,
        text,
        receivedAt: new Date().toISOString(),
      });
      if (recentWebhookEvents.length > 30) {
        recentWebhookEvents.length = 30;
      }
    }
  }

  res.status(200).send('EVENT_RECEIVED');
});

app.get('/api/webhooks/meta/info', (_req, res) => {
  res.json({
    webhookPath: '/api/webhooks/meta',
    appIdConfigured: Boolean(process.env.META_APP_ID),
    appSecretConfigured: Boolean(process.env.META_APP_SECRET),
    systemUserTokenConfigured: Boolean(process.env.META_SYSTEM_USER_TOKEN),
    verifyTokenConfigured: Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN),
    ollamaHostLabel: OLLAMA_CONFIG.hostLabel,
    recentEvents: recentWebhookEvents.slice(0, 10),
  });
});

interface PublicFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
}

function loadPublicFirebaseConfig(): PublicFirebaseConfig | null {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<PublicFirebaseConfig>;
    if (!parsed.projectId || !parsed.apiKey || !parsed.appId || !parsed.messagingSenderId) {
      return null;
    }
    return {
      projectId: String(parsed.projectId),
      appId: String(parsed.appId),
      apiKey: String(parsed.apiKey),
      authDomain: String(parsed.authDomain || `${parsed.projectId}.firebaseapp.com`),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)'),
      storageBucket: String(parsed.storageBucket || ''),
      messagingSenderId: String(parsed.messagingSenderId),
    };
  } catch {
    return null;
  }
}

app.get('/firebase-messaging-sw.js', (_req, res) => {
  const cfg = loadPublicFirebaseConfig();
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Service-Worker-Allowed', '/');

  if (!cfg) {
    res.send(`
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
`);
    return;
  }

  const serializedConfig = JSON.stringify({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });

  res.send(`/* Kuvend Firebase Cloud Messaging Service Worker */
importScripts('https://www.gstatic.com/firebasejs/11.1.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.1.0/firebase-messaging-compat.js');

firebase.initializeApp(${serializedConfig});
const messaging = firebase.messaging();

messaging.onBackgroundMessage(function(payload) {
  const title = (payload.notification && payload.notification.title) || (payload.data && payload.data.title) || 'Kuvend';
  const body = (payload.notification && payload.notification.body) || (payload.data && payload.data.body) || 'Keni një njoftim të ri.';
  const url = (payload.data && payload.data.url) || '/';
  self.registration.showNotification(title, {
    body: body,
    tag: (payload.data && payload.data.tag) || 'kuvend-alert',
    data: { url: url },
  });
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windowClients) {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
`);
});

app.get('/api/notifications/status', (_req, res) => {
  const cfg = loadPublicFirebaseConfig();
  res.json({
    webFcmReady: Boolean(cfg),
    vapidKeyConfigured: Boolean(process.env.VITE_FIREBASE_VAPID_KEY),
    projectId: cfg?.projectId || '',
    databaseId: cfg?.firestoreDatabaseId || '',
    messagingSenderId: cfg?.messagingSenderId || '',
    expoPushAvailable: true,
    fcmServerDispatchConfigured: Boolean(process.env.FCM_SERVER_KEY),
  });
});

const sendTestPushSchema = z.object({
  provider: z.enum(['expo', 'fcm']),
  token: z.string().min(10).max(512),
  title: z.string().min(1).max(100),
  body: z.string().min(1).max(240),
  conversationId: z.string().max(128).optional(),
});

app.post('/api/notifications/send-test', async (req, res) => {
  const parsed = sendTestPushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Të dhënat e njoftimit nuk janë të vlefshme.' });
    return;
  }

  const { provider, token, title, body, conversationId } = parsed.data;

  if (provider === 'expo') {
    if (!/^ExponentPushToken\[[A-Za-z0-9_-]+\]$/.test(token)) {
      res.status(400).json({ error: 'Token-i Expo Push nuk ka format të vlefshëm.' });
      return;
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.EXPO_ACCESS_TOKEN) {
        headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      }
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          to: token,
          sound: 'default',
          title,
          body,
          data: conversationId ? { conversationId } : {},
          channelId: 'kuvend-orders',
        }),
      });
      if (!response.ok) {
        res.status(502).json({ error: 'Expo Push API nuk pranoi kërkesën.' });
        return;
      }
      res.json({ sent: true, provider: 'expo' });
    } catch {
      res.status(502).json({ error: 'Dërgimi te Expo Push dështoi.' });
    }
    return;
  }

  const serverKey = process.env.FCM_SERVER_KEY || '';
  if (!serverKey) {
    res.status(200).json({
      sent: false,
      provider: 'fcm',
      message: 'Për dërgim direkt FCM nga serveri, shtoni FCM_SERVER_KEY në .env ose dërgoni test nga Firebase Console → Cloud Messaging.',
    });
    return;
  }

  try {
    const response = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `key=${serverKey}`,
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        to: token,
        notification: { title, body },
        data: conversationId ? { conversationId } : {},
      }),
    });
    if (!response.ok) {
      res.status(502).json({ error: 'FCM API ktheu gabim gjatë dërgimit.' });
      return;
    }
    res.json({ sent: true, provider: 'fcm' });
  } catch {
    res.status(502).json({ error: 'Dërgimi te FCM dështoi.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kuvend server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
