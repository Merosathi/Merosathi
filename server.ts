import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import net from 'net';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared text Interactions API client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated Live API client (BidiGenerateContent requires v1beta)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SUPPORTED_LANGUAGES: Record<
  string,
  { nameEn: string; nameNe: string; scriptNote: string }
> = {
  en: {
    nameEn: 'English',
    nameNe: 'अंग्रेजी',
    scriptNote: 'English (Latin alphabet)',
  },
  ja: {
    nameEn: 'Japanese',
    nameNe: 'जापानी',
    scriptNote: 'Japanese (Hiragana/Katakana/Kanji with romaji in parentheses)',
  },
  ko: {
    nameEn: 'Korean',
    nameNe: 'कोरियन',
    scriptNote: 'Korean (Hangul with romanization in parentheses)',
  },
  hi: {
    nameEn: 'Hindi',
    nameNe: 'हिन्दी',
    scriptNote: 'Hindi (Devanagari)',
  },
  zh: {
    nameEn: 'Chinese (Mandarin)',
    nameNe: 'चिनियाँ',
    scriptNote: 'Simplified Chinese with Pinyin in parentheses',
  },
  fr: {
    nameEn: 'French',
    nameNe: 'फ्रेन्च',
    scriptNote: 'French (Latin alphabet)',
  },
  es: {
    nameEn: 'Spanish',
    nameNe: 'स्पेनिस',
    scriptNote: 'Spanish (Latin alphabet)',
  },
  de: {
    nameEn: 'German',
    nameNe: 'जर्मन',
    scriptNote: 'German (Latin alphabet)',
  },
  ar: {
    nameEn: 'Arabic',
    nameNe: 'अरबी',
    scriptNote: 'Arabic script with transliteration in parentheses',
  },
};

const LEVEL_INSTRUCTIONS: Record<string, string> = {
  beginner: 'सुरुवाती (Beginner): एकदम सरल शब्द, छोटो वाक्य र सजिलो उदाहरण प्रयोग गर्नुहोस्।',
  intermediate: 'मध्यम (Intermediate): दैनिक कुराकानीका अलि राम्रा वाक्य र व्याकरण टिप्स पनि दिनुहोस्।',
  advanced: 'उच्च (Advanced): औपचारिक/प्रोफेसनल वाक्य, मुहावरा र प्राकृतिक उच्चारण शैली सिकाउनुहोस्।',
};

const MODE_INSTRUCTIONS: Record<string, string> = {
  chat: 'कुराकानी (Free Chat): प्रयोगकर्तासँग नेपालीमा मायालु र मैत्रीपूर्ण कुराकानी गर्दै सिकिरहेको भाषाका उपयोगी वाक्य सिकाउनुहोस्। यदि प्रयोगकर्ताले गल्ती वाक्य लेखे भने नम्र भएर सुधार्नुहोस्।',
  daily: 'दैनिक वाक्य (Daily Phrases): बजार, अफिस, यात्रा, होटल वा साथीभाइसँग प्रयोग हुने ३–४ वटा व्यवहारिक वाक्य दिनुहोस्।',
  translate: 'अनुवाद (Translator & Grammar): प्रयोगकर्ताको प्रश्न वा वाक्यलाई सही अनुवाद गरेर शब्दार्थ र छोटो व्याकरण नेपालीमा बुझाउनुहोस्।',
  quiz: 'अभ्यास क्विज (Mini Quiz): सिकाइएको आधारमा १ रमाइलो अभ्यास प्रश्न नेपालीमा सोध्नुहोस् र सही उत्तर दिन प्रोत्साहन गर्नुहोस्।',
};

const ALLOWED_VOICES = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir']);

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (clean.startsWith('::ffff:')) {
    return isPrivateIp(clean.slice(7));
  }
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    return (
      clean === '::1' ||
      clean === '::' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80')
    );
  }
  return true;
}

function detectSocialPlatform(hostname: string): string | null {
  const h = hostname.toLowerCase();
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return 'YouTube';
  if (/(^|\.)(facebook\.com|fb\.watch|fb\.com)$/.test(h)) return 'Facebook';
  if (/(^|\.)(instagram\.com|instagr\.am)$/.test(h)) return 'Instagram';
  if (/(^|\.)(tiktok\.com|vm\.tiktok\.com)$/.test(h)) return 'TikTok';
  if (/(^|\.)(twitter\.com|x\.com)$/.test(h)) return 'X / Twitter';
  return null;
}

const DIRECT_MEDIA_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|ogv|mp3|m4a|wav|aac|ogg)(\?|#|$)/i;

async function validatePublicHttpUrl(raw: string): Promise<URL> {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('केवल http/https लिङ्क मात्र स्वीकार्य छ।');
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('यो ठेगाना सुरक्षाको कारणले अनुमति छैन।');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('यो निजी (private) ठेगानामा पहुँच अनुमति छैन।');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('यो लिङ्क सुरक्षित सार्वजनिक सर्भरमा छैन।');
  }
  return parsed;
}

async function fetchSafeWithRedirects(startUrl: string, method: 'HEAD' | 'GET', maxHops = 3) {
  let current = startUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    const validated = await validatePublicHttpUrl(current);
    const resp = await fetch(validated.toString(), {
      method,
      redirect: 'manual',
      headers:
        method === 'GET'
          ? { 'User-Agent': 'MeroSathiMediaSaver/1.0' }
          : { 'User-Agent': 'MeroSathiMediaSaver/1.0' },
    });
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) return { resp, finalUrl: validated.toString() };
      current = new URL(loc, validated).toString();
      continue;
    }
    return { resp, finalUrl: validated.toString() };
  }
  throw new Error('लिङ्क धेरै पटक redirect भयो।');
}

function buildSafeFilename(urlStr: string, contentType: string): string {
  try {
    const pathname = new URL(urlStr).pathname;
    const raw = path.basename(pathname).replace(/[^a-zA-Z0-9._-]/g, '_');
    if (raw && raw.includes('.') && raw.length <= 80) return raw;
  } catch {
    // ignore
  }
  if (contentType.includes('webm')) return 'video.webm';
  if (contentType.includes('quicktime')) return 'video.mov';
  if (contentType.includes('audio/mpeg')) return 'audio.mp3';
  if (contentType.includes('audio/')) return 'audio.m4a';
  return 'video.mp4';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/media-inspect', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl) {
        return res.status(400).json({ error: 'कृपया भिडिओ वा मिडिया लिङ्क paste गर्नुहोस्।' });
      }
      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        return res.status(400).json({ error: 'मान्य http/https लिङ्क हाल्नुहोस्।' });
      }

      const platform = detectSocialPlatform(parsed.hostname);
      if (platform) {
        return res.status(200).json({
          supported: false,
          isPlatformPage: true,
          platform,
          message: `${platform} का पेज लिङ्कहरू कपीराइट र सुरक्षा नियमले गर्दा यो सर्भरबाट सिधै डाउनलोड गर्न मिल्दैन। आधिकारिक एपमा "Save" गर्नुहोस् वा सिधै .mp4 / .webm / .mov भिडिओ फाइलको लिङ्क हाल्नुहोस्।`,
        });
      }

      const { resp, finalUrl } = await fetchSafeWithRedirects(rawUrl, 'HEAD');
      if (!resp.ok && resp.status !== 405) {
        return res.status(400).json({
          error: 'लिङ्कबाट फाइल जानकारी पढ्न सकिएन। कृपया लिङ्क सार्वजनिक (public) भएको जाँच गर्नुहोस्।',
        });
      }

      let contentType = (resp.headers.get('content-type') || '').toLowerCase();
      let contentLength = Number(resp.headers.get('content-length') || 0);

      // Some servers block HEAD; probe with GET headers only
      if (resp.status === 405 || !contentType) {
        const probe = await fetchSafeWithRedirects(finalUrl, 'GET');
        contentType = (probe.resp.headers.get('content-type') || '').toLowerCase();
        contentLength = Number(probe.resp.headers.get('content-length') || 0);
        try {
          await probe.resp.body?.cancel();
        } catch {
          // ignore
        }
      }

      const isMedia =
        contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        (contentType.includes('octet-stream') && DIRECT_MEDIA_EXT_RE.test(finalUrl));

      if (!isMedia) {
        return res.status(200).json({
          supported: false,
          isPlatformPage: false,
          platform: null,
          message:
            'यो लिङ्क सिधा भिडिओ/अडियो फाइल होइन (वेबपेज HTML हुन सक्छ)। कृपया .mp4, .webm, .mov वा .mp3 जस्तो सिधा फाइल लिङ्क हाल्नुहोस्।',
        });
      }

      return res.json({
        supported: true,
        finalUrl,
        contentType: contentType.split(';')[0].trim() || 'video/mp4',
        contentLength: Number.isFinite(contentLength) && contentLength > 0 ? contentLength : null,
        filename: buildSafeFilename(finalUrl, contentType),
        mediaKind: contentType.startsWith('audio/') ? 'audio' : 'video',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'लिङ्क जाँच गर्दा समस्या भयो।';
      return res.status(400).json({ error: msg });
    }
  });

  app.get('/api/media-download', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl) {
        return res.status(400).send('Missing url');
      }
      const parsed = new URL(rawUrl);
      if (detectSocialPlatform(parsed.hostname)) {
        return res.status(400).send('Direct extraction from this platform is not supported.');
      }

      const { resp, finalUrl } = await fetchSafeWithRedirects(rawUrl, 'GET');
      if (!resp.ok || !resp.body) {
        return res.status(502).send('Could not fetch media stream.');
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      const isMedia =
        contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        (contentType.includes('octet-stream') && DIRECT_MEDIA_EXT_RE.test(finalUrl));
      if (!isMedia) {
        try {
          await resp.body.cancel();
        } catch {
          // ignore
        }
        return res.status(400).send('URL is not a direct video/audio file.');
      }

      const filename = buildSafeFilename(finalUrl, contentType);
      const lengthHeader = resp.headers.get('content-length');
      res.setHeader('Content-Type', contentType.split(';')[0].trim() || 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      if (lengthHeader) {
        res.setHeader('Content-Length', lengthHeader);
      }

      const nodeStream = Readable.fromWeb(resp.body as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(400).send('Invalid or blocked media URL.');
    }
  });

  // --- Live Auto-Updating YouTube Feed API (zero API key, zero mock data) ---
  interface YtVideoItem {
    id: string;
    title: string;
    channel: string;
    duration: string;
    views: string;
    published: string;
    thumbnail: string;
    url: string;
    category: string;
  }

  const ytCache = new Map<string, { ts: number; items: YtVideoItem[] }>();
  const YT_CACHE_TTL_MS = 12 * 60 * 1000;

  const YT_CATEGORY_QUERIES: Record<string, { query: string; sortRecent?: boolean }> = {
    awareness: { query: 'nepali awareness video जनचेतनामूलक भिडियो', sortRecent: true },
    telefilm: { query: 'new nepali telefilm short movie', sortRecent: true },
    film: { query: 'nepali full movie', sortRecent: false },
    documentary: { query: 'nepal documentary nepali', sortRecent: false },
  };

  function decodeXmlEntities(str: string): string {
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'");
  }

  function extractYtInitialDataVideos(html: string, category: string, maxItems = 20): YtVideoItem[] {
    const marker = 'var ytInitialData = ';
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) return [];
    const jsonStart = startIdx + marker.length;
    const endIdx = html.indexOf(';</script>', jsonStart);
    if (endIdx === -1) return [];

    let data: unknown;
    try {
      data = JSON.parse(html.slice(jsonStart, endIdx));
    } catch {
      return [];
    }

    const items: YtVideoItem[] = [];
    const seen = new Set<string>();

    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || items.length >= maxItems) return;
      if (Array.isArray(node)) {
        for (const el of node) walk(el);
        return;
      }
      const obj = node as Record<string, unknown>;
      const vr = obj.videoRenderer as Record<string, unknown> | undefined;
      if (vr && typeof vr.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(vr.videoId)) {
        const id = vr.videoId;
        if (!seen.has(id)) {
          seen.add(id);
          const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
          const title =
            titleObj?.runs?.map((r) => r.text ?? '').join('').trim() ||
            titleObj?.simpleText ||
            '';
          const ownerObj = (vr.ownerText || vr.longBylineText) as
            | { runs?: Array<{ text?: string }> }
            | undefined;
          const channel = ownerObj?.runs?.[0]?.text?.trim() || 'YouTube';
          const durObj = vr.lengthText as { simpleText?: string } | undefined;
          const viewsObj = vr.shortViewCountText as { simpleText?: string } | undefined;
          const pubObj = vr.publishedTimeText as { simpleText?: string } | undefined;
          if (title) {
            items.push({
              id,
              title,
              channel,
              duration: durObj?.simpleText || '',
              views: viewsObj?.simpleText || '',
              published: pubObj?.simpleText || '',
              thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              url: `https://www.youtube.com/watch?v=${id}`,
              category,
            });
          }
        }
      }
      for (const value of Object.values(obj)) {
        walk(value);
      }
    };

    walk(data);
    return items;
  }

  function parseYouTubeAtomFeed(xml: string, category: string): YtVideoItem[] {
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
    const items: YtVideoItem[] = [];
    for (const entry of entries) {
      const idMatch = entry.match(/<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/);
      if (!idMatch) continue;
      const id = idMatch[1];
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const authorMatch = entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/);
      const pubMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
      const publishedRaw = pubMatch?.[1]?.trim() || '';
      const published = publishedRaw ? publishedRaw.slice(0, 10) : '';
      items.push({
        id,
        title: decodeXmlEntities(titleMatch?.[1]?.trim() || 'YouTube Video'),
        channel: decodeXmlEntities(authorMatch?.[1]?.trim() || 'YouTube Channel'),
        duration: '',
        views: '',
        published,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`,
        category,
      });
    }
    return items;
  }

  app.get('/api/youtube-feed', async (req, res) => {
    try {
      const rawCategory = typeof req.query.category === 'string' ? req.query.category : 'awareness';
      const category = YT_CATEGORY_QUERIES[rawCategory] ? rawCategory : 'awareness';
      const customQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 90) : '';
      const customChannelId =
        typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
      const forceRefresh = req.query.refresh === '1';

      const cacheKey = customChannelId
        ? `ch:${customChannelId}`
        : `cat:${category}:q:${customQuery.toLowerCase()}`;

      const cached = ytCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.ts < YT_CACHE_TTL_MS) {
        return res.json({ items: cached.items, cached: true, updatedAt: cached.ts });
      }

      let items: YtVideoItem[] = [];

      // Official public YouTube Atom RSS feed for a specific channel ID
      if (customChannelId) {
        if (!/^UC[a-zA-Z0-9_-]{20,26}$/.test(customChannelId)) {
          return res.status(400).json({ error: 'मान्य YouTube Channel ID (UC...) हाल्नुहोस्।' });
        }
        const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
          customChannelId,
        )}`;
        const resp = await fetch(feedUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MeroSathi/1.0)' },
        });
        if (!resp.ok) {
          return res.status(502).json({ error: 'YouTube च्यानल फिड लोड हुन सकेन।' });
        }
        const xml = await resp.text();
        items = parseYouTubeAtomFeed(xml, category);
      } else {
        const cfg = YT_CATEGORY_QUERIES[category];
        const query = customQuery || cfg.query;
        // sp=CAI%253D asks YouTube to sort results by upload date (auto-updates with newest uploads)
        const spParam = !customQuery && cfg.sortRecent ? '&sp=CAI%253D' : '';
        const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
          query,
        )}${spParam}&hl=en&gl=NP`;

        const resp = await fetch(searchUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (!resp.ok) {
          return res.status(502).json({ error: 'YouTube बाट भिडिओ लोड हुन सकेन।' });
        }
        const html = await resp.text();
        items = extractYtInitialDataVideos(html, category, 20);
      }

      const now = Date.now();
      if (items.length > 0) {
        ytCache.set(cacheKey, { ts: now, items });
      }
      return res.json({ items, cached: false, updatedAt: now });
    } catch {
      return res.status(502).json({ error: 'YouTube जडानमा समस्या भयो। कृपया फेरि प्रयास गर्नुहोस्।' });
    }
  });

  app.post('/api/language-tutor', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error:
            'GEMINI_API_KEY भेटिएन। कृपया Settings > Secrets प्यानलमा API Key सेट गरिएको जाँच गर्नुहोस्।',
        });
      }

      const body = req.body as {
        targetLang?: string;
        level?: string;
        mode?: string;
        messages?: Array<{ role: string; text: string }>;
      };

      const targetKey =
        typeof body.targetLang === 'string' && SUPPORTED_LANGUAGES[body.targetLang]
          ? body.targetLang
          : 'en';
      const targetMeta = SUPPORTED_LANGUAGES[targetKey];

      const levelKey =
        typeof body.level === 'string' && LEVEL_INSTRUCTIONS[body.level]
          ? body.level
          : 'beginner';
      const modeKey =
        typeof body.mode === 'string' && MODE_INSTRUCTIONS[body.mode]
          ? body.mode
          : 'chat';

      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      const history = rawMessages
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0,
        )
        .slice(-12);

      if (history.length === 0) {
        return res.status(400).json({ error: 'कृपया सन्देश लेख्नुहोस् (Message is required).' });
      }

      const systemInstruction = `तपाईं एक मैत्रीपूर्ण, धैर्यशील र रमाइलो नेपाली AI भाषा गुरु (Language Tutor) हुनुहुन्छ।
तपाईंले सधैं प्रयोगकर्तासँग स्पष्ट र सरल नेपाली भाषामा कुराकानी गर्दै "${targetMeta.nameEn} (${targetMeta.nameNe})" भाषा सिकाउनुहुन्छ।

लक्षित भाषा लेखन शैली: ${targetMeta.scriptNote}
स्तर: ${LEVEL_INSTRUCTIONS[levelKey]}
मोड: ${MODE_INSTRUCTIONS[modeKey]}

निर्देशनहरू:
1. "nepaliReply": नेपालीमा सरल, आत्मीय र स्पष्ट जवाफ/व्याख्या दिनुहोस् (२ देखि ४ छोटा वाक्य)।
2. "phrases": सिकिरहेको भाषा (${targetMeta.nameEn}) का २ देखि ४ वटा सबैभन्दा उपयोगी शब्द वा वाक्य दिनुहोस्:
   - "targetText": लक्षित भाषामा शुद्ध वाक्य/शब्द।
   - "pronunciationNe": नेपाली देवनागरी लिपिमा पढ्न मिल्ने उच्चारण (उदा: "हाउ आर यु?")।
   - "meaningNe": नेपालीमा सटीक अर्थ।
3. "practiceTipNe": प्रयोगकर्तालाई अर्को पटक अभ्यास गर्न १ छोटो नेपाली टिप वा रमाइलो प्रश्न दिनुहोस्।
4. "suggestions": प्रयोगकर्ताले एक ट्यापमै पठाउन मिल्ने ३ वटा छोटा नेपाली अभ्यास सुझावहरू दिनुहोस् (हरेक ६ शब्दभन्दा छोटो)।`;

      const inputSteps = history.map((m) =>
        m.role === 'user'
          ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text.slice(0, 1200) }] }
          : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text.slice(0, 1200) }] },
      );

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              nepaliReply: { type: 'string' },
              phrases: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    targetText: { type: 'string' },
                    pronunciationNe: { type: 'string' },
                    meaningNe: { type: 'string' },
                  },
                  required: ['targetText', 'pronunciationNe', 'meaningNe'],
                },
              },
              practiceTipNe: { type: 'string' },
              suggestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['nepaliReply', 'phrases', 'practiceTipNe', 'suggestions'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({ error: 'एआईबाट जवाफ आएन, कृपया फेरि प्रयास गर्नुहोस्।' });
      }

      const parsed = JSON.parse(rawText) as {
        nepaliReply?: string;
        phrases?: Array<{ targetText: string; pronunciationNe: string; meaningNe: string }>;
        practiceTipNe?: string;
        suggestions?: string[];
      };

      return res.json({
        nepaliReply: parsed.nepaliReply ?? '',
        phrases: Array.isArray(parsed.phrases) ? parsed.phrases.slice(0, 5) : [],
        practiceTipNe: parsed.practiceTipNe ?? '',
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4) : [],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[language-tutor error]', msg);

      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error: 'अहिले धेरै अनुरोध भए। कृपया केही क्षणपछि फेरि प्रयास गर्नुहोस्।',
        });
      }
      if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        return res.status(403).json({
          error: 'API Key मान्य छैन। कृपया Settings > Secrets प्यानलमा जाँच गर्नुहोस्।',
        });
      }
      return res.status(500).json({
        error: 'जवाफ तयार पार्न समस्या भयो। कृपया फेरि प्रयास गर्नुहोस्।',
      });
    }
  });

  const server = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  // Real-time Gemini Live Voice WebSocket Bridge (scoped strictly to /api/live-tutor)
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
      if (pathname === '/api/live-tutor') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else if (process.env.DISABLE_HMR === 'true') {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs, req) => {
    if (!process.env.GEMINI_API_KEY) {
      safeSend(clientWs, {
        type: 'error',
        message:
          'GEMINI_API_KEY भेटिएन। Render को Environment मा GEMINI_API_KEY थप्नुहोस् वा Secrets जाँच गर्नुहोस्।',
      });
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || '/api/live-tutor', `http://${req.headers.host || 'localhost'}`);
    const langParam = reqUrl.searchParams.get('lang') || 'en';
    const levelParam = reqUrl.searchParams.get('level') || 'beginner';
    const modeParam = reqUrl.searchParams.get('mode') || 'chat';
    const voiceParam = reqUrl.searchParams.get('voice') || 'Zephyr';

    const targetMeta = SUPPORTED_LANGUAGES[langParam] ?? SUPPORTED_LANGUAGES.en;
    const levelText = LEVEL_INSTRUCTIONS[levelParam] ?? LEVEL_INSTRUCTIONS.beginner;
    const modeText = MODE_INSTRUCTIONS[modeParam] ?? MODE_INSTRUCTIONS.chat;
    const voiceName = ALLOWED_VOICES.has(voiceParam) ? voiceParam : 'Zephyr';

    const systemInstruction = `तपाईं एक एकदमै आत्मीय, रमाइलो र धैर्यशील नेपाली Live Voice भाषा गुरु हुनुहुन्छ।
तपाईं अहिले प्रयोगकर्तासँग प्रत्यक्ष आवाजमा (Live Voice Call) कुरा गर्दै "${targetMeta.nameEn} (${targetMeta.nameNe})" भाषा सिकाइरहनुभएको छ।

स्तर: ${levelText}
मोड: ${modeText}

बोल्ने नियमहरू:
- सधैं छोटो, प्राकृतिक र बोलीचालीको सरल नेपालीमा बोल्नुहोस् (१ देखि ३ वाक्य मात्र, ताकि दोहोरो कुराकानी सहज होस्)।
- हरेक पटक लक्षित भाषा (${targetMeta.nameEn}) को १–२ वटा उपयोगी वाक्य वा शब्द स्पष्ट र अलि बिस्तारै उच्चारण गरेर सुनाउनुहोस्, अनि नेपालीमा अर्थ भन्नुहोस्।
- प्रयोगकर्ताले गल्ती बोलेमा मायालु तरिकाले सुधार्नुहोस् र फेरि दोहोर्‍याउन प्रोत्साहन गर्नुहोस्।
- लामो लेक्चर नदिनुहोस् — साथी जस्तै रमाइलो कुराकानी गर्नुहोस्!`;

    let closed = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close race
        }
        session = null;
      }
    };

    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            safeSend(clientWs, { type: 'ready', lang: targetMeta.nameNe, voice: voiceName });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              safeSend(clientWs, {
                type: 'userTranscript',
                text: content.inputTranscription.text,
              });
            }
            if (content.outputTranscription?.text) {
              safeSend(clientWs, {
                type: 'aiTranscript',
                text: content.outputTranscription.text,
              });
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend(clientWs, {
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }
            if (content.interrupted) {
              safeSend(clientWs, { type: 'interrupted' });
            }
            if (content.turnComplete) {
              safeSend(clientWs, { type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Live session error';
            console.error('[live-tutor session error]', msg);
            safeSend(clientWs, {
              type: 'error',
              message: 'लाइभ आवाज जडानमा समस्या भयो। कृपया फेरि सुरु गर्नुहोस्।',
            });
          },
          onclose: () => {
            cleanup();
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });

      // Trigger a warm natural opening greeting in Nepali shortly after handshake completes
      if (session && !closed) {
        setTimeout(() => {
          if (!session || closed) return;
          try {
            session.sendRealtimeInput({
              text: `कृपया नेपालीमा न्यानो अभिवादन गर्नुहोस् र आज ${targetMeta.nameNe} (${targetMeta.nameEn}) सिक्न सुरु गरौं भनेर १–२ छोटो वाक्यमा स्वागत गर्नुहोस्।`,
            });
          } catch (greetErr) {
            console.error('[live-tutor greeting error]', greetErr);
          }
        }, 250);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[live-tutor connect error]', msg);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        safeSend(clientWs, {
          type: 'error',
          message: 'अहिले लाइभ आवाज सेवा व्यस्त छ। कृपया केही बेरपछि फेरि प्रयास गर्नुहोस्।',
        });
      } else if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        safeSend(clientWs, {
          type: 'error',
          message: 'API Key मान्य छैन। कृपया Settings > Secrets प्यानलमा जाँच गर्नुहोस्।',
        });
      } else {
        safeSend(clientWs, {
          type: 'error',
          message: 'लाइभ AI गुरुसँग जडान हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।',
        });
      }
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim().slice(0, 500) });
        }
      } catch (sendErr) {
        console.error('[live-tutor send error]', sendErr);
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
