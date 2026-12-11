import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTtsGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const aiClient = getGeminiClient();
const ttsClient = getTtsGeminiClient();

// Simple in-memory per-IP rate limiter for AI endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, maxPerMin = 30): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count += 1;
  return true;
}

function formatGeminiError(err: unknown): { status: number; message: string; paidTierRequired?: boolean } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit or free-tier quota exceeded. Check Settings > Secrets for a billing-enabled key.',
      paidTierRequired: true,
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key missing or invalid. Configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return { status: 500, message: msg || 'AI service request failed.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(aiClient),
      models: {
        assistant: 'gemini-4-hydrogen',
        transcribe: 'gemini-3.5-transcribe',
        tts: 'gemini-3.8-flash-lite-tts',
        paidImage: 'gemini-3.1-flash-lite-image',
        paidVideo: 'gemini-omni-1.2-flash',
      },
    });
  });

  app.post('/api/ai/edit-plan', async (req, res) => {
    if (!checkRateLimit(req.ip || 'unknown')) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute.' });
    }
    if (!aiClient) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      });
    }
    const { command, projectSummary } = req.body as {
      command?: string;
      projectSummary?: Record<string, unknown>;
    };
    if (!command || typeof command !== 'string' || command.trim().length < 2) {
      return res.status(400).json({ error: 'Please provide an editing command.' });
    }

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `User command: "${command.trim()}"\nCurrent project summary: ${JSON.stringify(projectSummary || {})}\n\nGenerate a structured, actionable editing plan for CapCutPlus.`,
        config: {
          systemInstruction:
            'You are a senior video editor inside CapCutPlus. Convert the user command into a concrete editing plan using valid aspectRatios ("16:9", "9:16", "1:1", "4:5"), effect ids like "cin_teal_orange", "cin_anamorphic_film", "neo_cyberpunk", "vin_retro_70s", "soc_travel_reel", transition ids like "tr_cross_dissolve", "tr_wipe_right", "tr_zoom_in", "tr_flash_white", and short title/caption suggestions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              recommendedAspectRatio: { type: Type.STRING },
              recommendedEffectId: { type: Type.STRING },
              recommendedTransitionId: { type: Type.STRING },
              suggestedTitle: { type: Type.STRING },
              exportPreset: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      const raw = (response.text || '{}').trim();
      res.json({ plan: JSON.parse(raw), model: 'gemini-4-hydrogen' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, paidTierRequired: formatted.paidTierRequired });
    }
  });

  app.post('/api/ai/script-storyboard', async (req, res) => {
    if (!checkRateLimit(req.ip || 'unknown')) {
      return res.status(429).json({ error: 'Rate limit exceeded.' });
    }
    if (!aiClient) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured in server secrets.' });
    }
    const { topic, style, durationSec } = req.body as {
      topic?: string;
      style?: string;
      durationSec?: number;
    };
    if (!topic || typeof topic !== 'string' || topic.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a video topic or prompt.' });
    }

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a ${durationSec || 20}-second ${style || 'Cinematic'} video script and scene-by-scene storyboard for: ${topic.trim()}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              videoTitle: { type: Type.STRING },
              socialDescription: { type: Type.STRING },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
              narrationScript: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sceneNumber: { type: Type.INTEGER },
                    durationSec: { type: Type.NUMBER },
                    visualPrompt: { type: Type.STRING },
                    shotType: { type: Type.STRING },
                    onScreenText: { type: Type.STRING },
                    voiceoverLine: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });
      res.json({ storyboard: JSON.parse((response.text || '{}').trim()), model: 'gemini-4-hydrogen' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/translate-subtitles', async (req, res) => {
    if (!aiClient) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }
    const { lines, targetLanguage } = req.body as { lines?: string[]; targetLanguage?: string };
    if (!Array.isArray(lines) || lines.length === 0 || !targetLanguage) {
      return res.status(400).json({ error: 'lines and targetLanguage are required.' });
    }
    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Translate these subtitle lines to ${targetLanguage}, preserving count and order exactly:\n${JSON.stringify(lines)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translated: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });
      res.json(JSON.parse((response.text || '{"translated":[]}').trim()));
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    if (!aiClient) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }
    const { base64Audio, mimeType, languageHint } = req.body as {
      base64Audio?: string;
      mimeType?: string;
      languageHint?: string;
    };
    if (!base64Audio || !mimeType) {
      return res.status(400).json({ error: 'base64Audio and mimeType are required.' });
    }
    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Audio } },
            {
              text: `Transcribe this audio accurately${languageHint ? ` (language hint: ${languageHint})` : ''}. Return clean SRT-formatted cues with timestamps if multiple phrases exist, otherwise plain transcript text.`,
            },
          ],
        },
      });
      res.json({ transcript: response.text || '', model: 'gemini-3.5-transcribe' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    if (!ttsClient) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }
    const { text, voiceName, style } = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
    };
    if (!text || text.trim().length < 2) {
      return res.status(400).json({ error: 'Please provide narration text for speech synthesis.' });
    }
    try {
      const response = await ttsClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim(),
                speechMetadata: {
                  style: style || 'Clear, engaging video narrator',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voiceName || 'Kore',
              },
            },
          },
        },
      });
      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'TTS model returned no audio payload.' });
      }
      res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CapCutPlus server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CapCutPlus server:', err);
  process.exit(1);
});
