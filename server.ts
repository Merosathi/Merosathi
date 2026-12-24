import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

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

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  const server = http.createServer(app);

  // Real-time Gemini Live Voice WebSocket Bridge
  const wss = new WebSocketServer({ server, path: '/api/live-tutor' });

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
