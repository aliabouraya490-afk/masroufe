import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPENSE_CATEGORIES = [
  'السكن والفواتير',
  'الطعام والمقاضي',
  'المواصلات والوقود',
  'الصحة والتأمين',
  'التعليم والتطوير',
  'المطاعم والترفيه',
  'التسوق والاشتراكات',
  'الادخار والاستثمار',
  'سداد التزامات',
  'أخرى',
] as const;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/aac',
]);

const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB decoded media limit

function readFirebaseApiKey(): string | null {
  const candidates = [
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (!fs.existsSync(cfgPath)) continue;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.length > 0) {
        return parsed.apiKey;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: unknown;
    steps?: Array<{ content?: Array<{ type?: string; text?: string }> | string; output?: unknown }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim().length > 0) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.steps)) {
    const parts: string[] = [];
    for (const step of obj.steps) {
      if (typeof step.content === 'string' && step.content.trim()) {
        parts.push(step.content.trim());
      } else if (Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item && typeof item.text === 'string' && item.text.trim()) {
            parts.push(item.text.trim());
          }
        }
      }
    }
    if (parts.length > 0) return parts.join('\n').trim();
  }
  return '';
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

async function verifyFirebaseBearerToken(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  const apiKey = readFirebaseApiKey();
  if (!apiKey) {
    console.error('verifyFirebaseBearerToken: firebase-applet-config.json apiKey missing');
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      console.error('verifyFirebaseBearerToken: lookup failed with status', resp.status);
      return null;
    }
    const data = (await resp.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    return typeof uid === 'string' && uid.length > 0 ? uid : null;
  } catch (err) {
    console.error('verifyFirebaseBearerToken error:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeCategory(raw: unknown): string {
  if (typeof raw !== 'string') return 'أخرى';
  const trimmed = raw.trim();
  return (EXPENSE_CATEGORIES as readonly string[]).includes(trimmed) ? trimmed : 'أخرى';
}

function inferBucket(category: string): 'needs' | 'wants' | 'savings' {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/scan-receipt', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_KEY_MISSING' });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      lang?: unknown;
    };

    if (typeof body.imageBase64 !== 'string' || body.imageBase64.length < 20) {
      res.status(400).json({ error: 'INVALID_IMAGE' });
      return;
    }
    if (body.imageBase64.length > MAX_BASE64_LENGTH) {
      res.status(413).json({ error: 'IMAGE_TOO_LARGE' });
      return;
    }

    const rawMime = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase().trim() : 'image/jpeg';
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'UNSUPPORTED_MIME' });
      return;
    }

    const cleanedBase64 = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const lang = body.lang === 'en' || body.lang === 'fr' ? body.lang : 'ar';
    const today = new Date().toISOString().slice(0, 10);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an accurate receipt and invoice OCR parser specializing in West African CFA franc (XOF / FCFA) and international receipts in French, Arabic, and English. Extract the final total paid amount as a plain positive number (no spaces, commas, or currency symbols), the merchant/store or concise expense title, the date in YYYY-MM-DD format (if missing use the fallback date provided), choose the single best matching category from the exact Arabic list provided, and add short notes if helpful (e.g. main items). Never invent data when no amount is readable; set amount to 0 if unreadable.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: `Extract expense details from this receipt. Preferred language for title/notes: ${lang}. Fallback date if unreadable: ${today}. Allowed category values (must match one exactly): ${EXPENSE_CATEGORIES.join(' | ')}.`,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'Merchant name or short expense description (max 80 chars).',
              },
              amount: {
                type: 'number',
                description: 'Final total amount paid as a plain positive number (0 if unreadable).',
              },
              date: {
                type: 'string',
                description: 'Receipt date in YYYY-MM-DD format.',
              },
              category: {
                type: 'string',
                description: 'Exact matching category from the provided Arabic list.',
              },
              notes: {
                type: 'string',
                description: 'Brief summary of purchased items or payment method (max 160 chars).',
              },
            },
            required: ['title', 'amount', 'date', 'category', 'notes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'EMPTY_MODEL_RESPONSE' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        title?: unknown;
        amount?: unknown;
        date?: unknown;
        category?: unknown;
        notes?: unknown;
      };

      const category = normalizeCategory(parsed.category);
      const numAmount = Number(parsed.amount);
      const amount = Number.isFinite(numAmount) && numAmount > 0 ? Math.round(numAmount * 100) / 100 : 0;
      const dateStr =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : today;
      const title =
        typeof parsed.title === 'string' && parsed.title.trim().length > 0
          ? parsed.title.trim().slice(0, 120)
          : '';
      const notes =
        typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 300) : '';

      res.json({
        title,
        amount,
        date: dateStr,
        category,
        bucket: inferBucket(category),
        notes,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SCAN_FAILED';
      console.error('Receipt scan error:', message);
      res.status(502).json({ error: 'SCAN_FAILED' });
    }
  });

  app.post('/api/parse-voice-expense', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const ai = getGeminiClient();
    const audioAi = getAudioGeminiClient();
    if (!ai || !audioAi) {
      res.status(503).json({ error: 'GEMINI_KEY_MISSING' });
      return;
    }

    const body = req.body as {
      audioBase64?: unknown;
      audioMimeType?: unknown;
      transcript?: unknown;
      walletNames?: unknown;
      lang?: unknown;
    };

    const lang = body.lang === 'en' || body.lang === 'fr' ? body.lang : 'ar';
    const walletList = Array.isArray(body.walletNames)
      ? body.walletNames.filter((w): w is string => typeof w === 'string' && w.trim().length > 0).slice(0, 20)
      : [];
    const today = new Date().toISOString().slice(0, 10);

    let resolvedTranscript =
      typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 1000) : '';

    if (!resolvedTranscript && typeof body.audioBase64 === 'string' && body.audioBase64.length >= 20) {
      if (body.audioBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({ error: 'AUDIO_TOO_LARGE' });
        return;
      }
      const rawAudioMime =
        typeof body.audioMimeType === 'string'
          ? body.audioMimeType.toLowerCase().split(';')[0].trim()
          : 'audio/webm';
      const normalizedMime = rawAudioMime === 'audio/mp3' ? 'audio/mpeg' : rawAudioMime;
      if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime) && !ALLOWED_AUDIO_MIME_TYPES.has(rawAudioMime)) {
        res.status(400).json({ error: 'UNSUPPORTED_AUDIO_MIME' });
        return;
      }
      const cleanAudioBase64 = body.audioBase64.replace(/^data:audio\/[a-zA-Z0-9+.;=\- ]+;base64,/, '');

      try {
        const transcription = await audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              mime_type: normalizedMime,
              data: cleanAudioBase64,
            },
            {
              type: 'text',
              text: 'Transcribe this short spoken expense note accurately in its spoken language (Arabic, French, or English). Preserve exact numbers and wallet names like Wave, Orange Money, MTN MoMo, Cash.',
            },
          ],
          store: false,
        });
        resolvedTranscript = (transcription.output_text || '').trim().slice(0, 1000);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'TRANSCRIBE_FAILED';
        console.error('Voice transcription error:', message);
        res.status(502).json({ error: 'TRANSCRIBE_FAILED' });
        return;
      }
    }

    if (!resolvedTranscript) {
      res.status(400).json({ error: 'EMPTY_TRANSCRIPT' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an accurate personal finance voice/text parser for West African CFA franc (XOF / FCFA) users speaking Arabic, French, or English. Extract the structured transaction fields. Keep amount as a plain positive number. Identify originalCurrency (XOF, EUR, USD, SAR, AED, EGP, MAD, GBP, CAD) defaulting to XOF if unspecified or if user says franc/CFA/فرنك/فرا. Choose the single best matching Arabic category from the exact list provided. Detect type ("expense" or "income"). Match walletNameHint to one of the user wallet names when mentioned (otherwise empty string). Infer space ("personal", "family", or "work") if mentioned (default "personal").',
        input: `Parse this spoken/typed expense note: "${resolvedTranscript}". Preferred UI language for title/notes: ${lang}. Fallback date: ${today}. Allowed categories (exact match): ${EXPENSE_CATEGORIES.join(' | ')} | راتب شهري | عمل حر ومشاريع | عوائد استثمارية | مكافأة أو عمولة | دخل إضافي. User wallets: ${walletList.length > 0 ? walletList.join(' | ') : 'none'}.`,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', description: 'Either "expense" or "income".' },
              title: { type: 'string', description: 'Short descriptive title (max 80 chars).' },
              amount: { type: 'number', description: 'Plain positive numeric amount (0 if missing).' },
              originalCurrency: { type: 'string', description: 'Currency code like XOF, EUR, USD, SAR, AED, EGP, MAD, GBP, CAD.' },
              category: { type: 'string', description: 'Exact category from the provided Arabic list.' },
              date: { type: 'string', description: 'YYYY-MM-DD date string.' },
              walletNameHint: { type: 'string', description: 'Matched user wallet name or empty string.' },
              space: { type: 'string', description: 'One of "personal", "family", or "work".' },
              notes: { type: 'string', description: 'Optional concise note (max 140 chars).' },
            },
            required: ['type', 'title', 'amount', 'originalCurrency', 'category', 'date', 'walletNameHint', 'space', 'notes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'EMPTY_MODEL_RESPONSE' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const txType = parsed.type === 'income' ? 'income' : 'expense';
      const INCOME_CATS = ['راتب شهري', 'عمل حر ومشاريع', 'عوائد استثمارية', 'مكافأة أو عمولة', 'دخل إضافي'];
      const rawCat = typeof parsed.category === 'string' ? parsed.category.trim() : '';
      const category =
        txType === 'income'
          ? INCOME_CATS.includes(rawCat)
            ? rawCat
            : 'دخل إضافي'
          : normalizeCategory(rawCat);
      const numAmt = Number(parsed.amount);
      const amount = Number.isFinite(numAmt) && numAmt > 0 ? Math.round(numAmt * 100) / 100 : 0;
      const dateStr =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : today;
      const spaceVal =
        parsed.space === 'family' || parsed.space === 'work' ? parsed.space : 'personal';
      const allowedCurr = new Set(['XOF', 'EUR', 'USD', 'SAR', 'AED', 'EGP', 'MAD', 'GBP', 'CAD']);
      const rawCurr = typeof parsed.originalCurrency === 'string' ? parsed.originalCurrency.toUpperCase().trim() : 'XOF';
      const originalCurrency = allowedCurr.has(rawCurr) ? rawCurr : 'XOF';

      res.json({
        transcript: resolvedTranscript,
        type: txType,
        title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 120) : '',
        amount,
        originalCurrency,
        category,
        bucket: txType === 'income' ? 'income' : inferBucket(category),
        date: dateStr,
        walletNameHint: typeof parsed.walletNameHint === 'string' ? parsed.walletNameHint.trim().slice(0, 60) : '',
        space: spaceVal,
        notes: typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 200) : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'VOICE_PARSE_FAILED';
      console.error('Voice parse error:', message);
      res.status(502).json({ error: 'VOICE_PARSE_FAILED' });
    }
  });

  app.post('/api/smart-advisor', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_KEY_MISSING' });
      return;
    }

    const body = req.body as {
      summary?: Record<string, unknown>;
      lang?: unknown;
    };

    if (!body.summary || typeof body.summary !== 'object') {
      res.status(400).json({ error: 'INVALID_SUMMARY' });
      return;
    }

    const lang = body.lang === 'en' || body.lang === 'fr' ? body.lang : 'ar';
    const langLabel = lang === 'en' ? 'English' : lang === 'fr' ? 'French' : 'Arabic';
    const safeSummary = JSON.stringify(body.summary).slice(0, 6000);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are an executive personal finance advisor for West Africa / Ivory Coast (XOF / FCFA currency). Analyze the aggregated spending summary honestly and practically. Identify real spending leaks, recurring subscription risks, bloated categories, and give concrete numbered saving actions with realistic numeric monthly savings estimates in the user's currency. Write ALL text fields strictly in ${langLabel}. Keep advice concise, direct, and grounded strictly in the provided numbers.`,
        input: `Analyze this monthly financial snapshot and return a structured audit and savings plan: ${safeSummary}`,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              healthScore: { type: 'integer', description: 'Financial health score from 0 to 100.' },
              headline: { type: 'string', description: 'One crisp summary sentence (max 140 chars).' },
              monthlyLeakTotal: { type: 'number', description: 'Estimated recoverable monthly savings amount.' },
              leaks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    monthlyCost: { type: 'number' },
                    reason: { type: 'string' },
                  },
                  required: ['title', 'category', 'monthlyCost', 'reason'],
                },
              },
              actionPlan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    step: { type: 'string' },
                    estimatedSaving: { type: 'number' },
                    impact: { type: 'string', description: 'One of "high", "medium", "low".' },
                  },
                  required: ['step', 'estimatedSaving', 'impact'],
                },
              },
              subscriptionAudit: { type: 'string', description: 'Brief practical note on recurring charges.' },
            },
            required: ['healthScore', 'headline', 'monthlyLeakTotal', 'leaks', 'actionPlan', 'subscriptionAudit'],
          },
        },
      });

      const rawText = extractInteractionText(interaction);
      if (!rawText) {
        res.status(502).json({ error: 'EMPTY_MODEL_RESPONSE' });
        return;
      }

      const parsed = JSON.parse(stripJsonFences(rawText)) as {
        healthScore?: unknown;
        headline?: unknown;
        monthlyLeakTotal?: unknown;
        leaks?: unknown;
        actionPlan?: unknown;
        subscriptionAudit?: unknown;
      };

      const scoreRaw = Number(parsed.healthScore);
      const healthScore = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 50;
      const leakRaw = Number(parsed.monthlyLeakTotal);
      const monthlyLeakTotal = Number.isFinite(leakRaw) && leakRaw >= 0 ? Math.round(leakRaw) : 0;

      res.json({
        healthScore,
        headline: typeof parsed.headline === 'string' ? parsed.headline.trim().slice(0, 220) : '',
        monthlyLeakTotal,
        leaks: Array.isArray(parsed.leaks) ? parsed.leaks.slice(0, 6) : [],
        actionPlan: Array.isArray(parsed.actionPlan) ? parsed.actionPlan.slice(0, 6) : [],
        subscriptionAudit:
          typeof parsed.subscriptionAudit === 'string' ? parsed.subscriptionAudit.trim().slice(0, 400) : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ADVISOR_FAILED';
      console.error('Smart advisor error:', message);
      res.status(502).json({ error: 'ADVISOR_FAILED' });
    }
  });

  app.post('/api/parse-sms', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_KEY_MISSING' });
      return;
    }

    const body = req.body as {
      text?: unknown;
      walletNames?: unknown;
      lang?: unknown;
    };

    const rawTextInput = typeof body.text === 'string' ? body.text.trim() : '';
    if (rawTextInput.length < 5) {
      res.status(400).json({ error: 'INVALID_SMS' });
      return;
    }
    if (rawTextInput.length > 2000) {
      res.status(413).json({ error: 'SMS_TOO_LARGE' });
      return;
    }

    const lang = body.lang === 'en' || body.lang === 'fr' ? body.lang : 'ar';
    const walletList = Array.isArray(body.walletNames)
      ? body.walletNames.filter((w): w is string => typeof w === 'string' && w.trim().length > 0).slice(0, 20)
      : [];
    const today = new Date().toISOString().slice(0, 10);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You parse mobile money and bank SMS notifications from Côte d’Ivoire and West Africa (Wave, Orange Money, MTN MoMo, Moov Money, NSIA, Ecobank, SGBCI, SGCI, etc.) in French, Arabic, or English. Carefully distinguish transaction principal amount vs transfer/withdrawal fees (frais / fee). Extract income if money was received (reçu / credited / dépôt / received / استلمت / إيداع), otherwise expense (envoyé / payé / retrait / débit / sent / paid / سحب / دفع / تحويل). Strip spaces/dots inside XOF/FCFA amounts (e.g. "25 000 F" -> 25000, "15.000 FCFA" -> 15000). Never invent values; set amount or fee to 0 if absent.',
        input: [
          {
            type: 'text',
            text: `Parse this payment SMS into structured JSON.\nPreferred language for title/notes: ${lang}.\nFallback date if missing: ${today}.\nUser wallet names to hint match if mentioned: ${walletList.join(' | ') || 'Wave | Orange Money | MTN MoMo | Moov Money | Cash | Bank'}.\nAllowed category values (must match one exactly): ${EXPENSE_CATEGORIES.join(' | ')}.\nAllowed space values: personal | family | work.\nSMS message:\n"""${rawTextInput}"""`,
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', description: 'Either "expense" or "income".' },
              title: { type: 'string', description: 'Concise description including recipient/merchant (max 80 chars).' },
              merchant: { type: 'string', description: 'Recipient or merchant name if found, else empty.' },
              amount: { type: 'number', description: 'Principal transaction amount as plain positive number.' },
              fee: { type: 'number', description: 'Transaction fee/frais as plain non-negative number (0 if none).' },
              category: { type: 'string', description: 'Exact matching category from the provided Arabic list.' },
              date: { type: 'string', description: 'YYYY-MM-DD format.' },
              walletNameHint: { type: 'string', description: 'Detected wallet/bank name e.g. Wave, Orange Money, MTN MoMo.' },
              space: { type: 'string', description: 'One of personal, family, work.' },
              notes: { type: 'string', description: 'Short reference ID or balance note if present (max 160 chars).' },
            },
            required: ['type', 'title', 'merchant', 'amount', 'fee', 'category', 'date', 'walletNameHint', 'space', 'notes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'EMPTY_MODEL_RESPONSE' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        type?: unknown;
        title?: unknown;
        merchant?: unknown;
        amount?: unknown;
        fee?: unknown;
        category?: unknown;
        date?: unknown;
        walletNameHint?: unknown;
        space?: unknown;
        notes?: unknown;
      };

      const txType = parsed.type === 'income' ? 'income' : 'expense';
      const category = txType === 'income' ? 'دخل إضافي' : normalizeCategory(parsed.category);
      const amountNum = Number(parsed.amount);
      const feeNum = Number(parsed.fee);
      const amount = Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum * 100) / 100 : 0;
      const fee = Number.isFinite(feeNum) && feeNum > 0 ? Math.round(feeNum * 100) / 100 : 0;
      const dateStr =
        typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
          ? parsed.date
          : today;
      const space =
        parsed.space === 'family' || parsed.space === 'work' ? parsed.space : 'personal';

      res.json({
        type: txType,
        title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 120) : '',
        merchant: typeof parsed.merchant === 'string' ? parsed.merchant.trim().slice(0, 80) : '',
        amount,
        fee,
        category,
        bucket: txType === 'income' ? 'income' : inferBucket(category),
        date: dateStr,
        walletNameHint:
          typeof parsed.walletNameHint === 'string' ? parsed.walletNameHint.trim().slice(0, 60) : '',
        space,
        notes: typeof parsed.notes === 'string' ? parsed.notes.trim().slice(0, 260) : '',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SMS_PARSE_FAILED';
      console.error('SMS parse error:', message);
      res.status(502).json({ error: 'SMS_PARSE_FAILED' });
    }
  });

  app.post('/api/advisor-chat', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_KEY_MISSING' });
      return;
    }

    const body = req.body as {
      question?: unknown;
      history?: unknown;
      snapshot?: unknown;
      lang?: unknown;
    };

    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1200) : '';
    if (!question) {
      res.status(400).json({ error: 'EMPTY_QUESTION' });
      return;
    }

    const lang = body.lang === 'en' || body.lang === 'fr' ? body.lang : 'ar';
    const langLabel = lang === 'en' ? 'English' : lang === 'fr' ? 'French' : 'Arabic';

    const safeSnapshot =
      body.snapshot && typeof body.snapshot === 'object'
        ? JSON.stringify(body.snapshot).slice(0, 8000)
        : '{}';

    const safeHistory = Array.isArray(body.history)
      ? body.history
          .filter(
            (m): m is { role: string; text: string } =>
              Boolean(m) &&
              typeof m === 'object' &&
              (m as { role?: unknown }).role !== undefined &&
              typeof (m as { text?: unknown }).text === 'string'
          )
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'User' : 'Advisor'}: ${m.text.slice(0, 500)}`)
          .join('\n')
      : '';

    try {
      const promptInput = `Financial snapshot:\n${safeSnapshot}\n\n${safeHistory ? `Recent conversation:\n${safeHistory}\n\n` : ''}User question:\n${question}`;
      const sysPrompt = `You are Mizan's senior personal finance advisor. Answer the user's question strictly using the provided real financial snapshot (currency, monthly income, expenses, remaining cash, safe daily limit, wallets, debts, goals, assets, top categories, upcoming bills, health score). Be direct, honest, practical, and concise (3-6 short sentences or crisp bullets). Quote exact figures from the snapshot when helpful. Never invent numbers that are not in the snapshot. Always reply strictly in ${langLabel}.`;

      let interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: sysPrompt,
        input: promptInput,
        generation_config: {
          thinking_level: 'low',
        },
      });

      let reply = extractInteractionText(interaction);
      if (!reply) {
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          store: false,
          system_instruction: sysPrompt,
          input: [{ type: 'text', text: promptInput }],
        });
        reply = extractInteractionText(interaction);
      }

      if (!reply) {
        res.status(502).json({ error: 'EMPTY_MODEL_RESPONSE' });
        return;
      }

      res.json({ reply: reply.slice(0, 3000) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ADVISOR_CHAT_FAILED';
      console.error('Advisor chat error:', message);
      res.status(502).json({ error: 'ADVISOR_CHAT_FAILED', detail: message.slice(0, 180) });
    }
  });

  app.get('/api/whatsapp-status', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }
    const hasMeta = Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
    const hasCallMeBot = Boolean(process.env.CALLMEBOT_API_KEY);
    if (hasMeta) {
      res.json({ configured: true, provider: 'meta' });
    } else if (hasCallMeBot) {
      res.json({ configured: true, provider: 'callmebot' });
    } else {
      res.json({ configured: false, provider: 'none' });
    }
  });

  app.post('/api/whatsapp-notify', async (req: Request, res: Response) => {
    const uid = await verifyFirebaseBearerToken(req);
    if (!uid) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }

    const body = req.body as { phone?: unknown; message?: unknown };
    const phone = typeof body.phone === 'string' ? body.phone.replace(/\D+/g, '') : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2500) : '';

    if (!/^\d{8,15}$/.test(phone) || message.length === 0) {
      res.status(400).json({ sent: false, reason: 'INVALID_INPUT' });
      return;
    }

    const metaToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const callMeBotKey = process.env.CALLMEBOT_API_KEY;

    try {
      if (metaToken && metaPhoneId) {
        const resp = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(metaPhoneId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${metaToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: phone,
              type: 'text',
              text: { body: message },
            }),
          }
        );
        if (!resp.ok) {
          res.json({ sent: false, reason: 'META_API_ERROR' });
          return;
        }
        res.json({ sent: true, provider: 'meta' });
        return;
      }

      if (callMeBotKey) {
        const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
          `+${phone}`
        )}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(callMeBotKey)}`;
        const resp = await fetch(url);
        if (!resp.ok) {
          res.json({ sent: false, reason: 'CALLMEBOT_ERROR' });
          return;
        }
        res.json({ sent: true, provider: 'callmebot' });
        return;
      }

      res.json({ sent: false, reason: 'NOT_CONFIGURED' });
    } catch {
      res.json({ sent: false, reason: 'NETWORK_ERROR' });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) {
          next();
          return;
        }
        const patched = transformed.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in preview */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return; /* HMR send disabled in preview */'
          );
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'manifest.webmanifest'));
    });
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'sw.js'));
    });
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'NOT_FOUND' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Mizan server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
