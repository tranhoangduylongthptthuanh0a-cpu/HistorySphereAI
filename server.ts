import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type LanguageCode = 'vi' | 'en' | 'fr' | 'de' | 'es' | 'zh' | 'ja';

const LANGUAGE_INFO: Record<LanguageCode, { name: string; wiki: string; defaultSourceTitle: string; defaultSourceDesc: string }> = {
  vi: {
    name: 'Tiếng Việt',
    wiki: 'vi.wikipedia.org',
    defaultSourceTitle: 'Nguồn tham khảo',
    defaultSourceDesc: 'Thông tin chi tiết từ nguồn lưu trữ web.',
  },
  en: {
    name: 'English',
    wiki: 'en.wikipedia.org',
    defaultSourceTitle: 'Reference Source',
    defaultSourceDesc: 'Detailed information from web archives.',
  },
  fr: {
    name: 'Français',
    wiki: 'fr.wikipedia.org',
    defaultSourceTitle: 'Source de référence',
    defaultSourceDesc: 'Informations détaillées provenant des archives web.',
  },
  de: {
    name: 'Deutsch',
    wiki: 'de.wikipedia.org',
    defaultSourceTitle: 'Referenzquelle',
    defaultSourceDesc: 'Detaillierte Informationen aus Webarchiven.',
  },
  es: {
    name: 'Español',
    wiki: 'es.wikipedia.org',
    defaultSourceTitle: 'Fuente de referencia',
    defaultSourceDesc: 'Información detallada de archivos web.',
  },
  zh: {
    name: 'Chinese (Simplified)',
    wiki: 'zh.wikipedia.org',
    defaultSourceTitle: '参考资料',
    defaultSourceDesc: '来自网络档案的详细信息。',
  },
  ja: {
    name: 'Japanese',
    wiki: 'ja.wikipedia.org',
    defaultSourceTitle: '参考資料',
    defaultSourceDesc: 'ウェブアーカイブの詳細情報。',
  },
};

function normalizeLang(value: unknown): LanguageCode {
  if (typeof value === 'string' && value in LANGUAGE_INFO) {
    return value as LanguageCode;
  }
  return 'vi';
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function sanitizeHttpUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/history', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const country = cleanText(req.body?.country, 120);
  const yearNum = Number(req.body?.year);
  const lang = normalizeLang(req.body?.lang);
  const eventTitle = cleanText(req.body?.eventTitle, 200);

  if (!country || !Number.isFinite(yearNum) || yearNum < -10000 || yearNum > 2100) {
    res.status(400).json({ error: 'Invalid country or year.' });
    return;
  }

  const year = Math.trunc(yearNum);
  const langInfo = LANGUAGE_INFO[lang];
  const context = eventTitle
    ? `about the specific event "${eventTitle}" occurring in or related to "${country}" around the year ${year}`
    : `about the situation of "${country}" in the year ${year}`;

  const prompt = `You are a world history expert. Use Google Search to find accurate information, PRIORITIZING ${langInfo.wiki} and other reputable ${langInfo.name} historical sources ${context}.

IMPORTANT: You MUST provide the entire response in ${langInfo.name}.

Return the result in JSON format with the following structure:
{
  "title": "Main event title or context in ${langInfo.name}",
  "summary": "Brief summary (approx 100 words) in ${langInfo.name}",
  "analysis": "In-depth analysis of causes and developments in ${langInfo.name} (use Markdown)",
  "consequences": "Long-term consequences for the country and the world in ${langInfo.name}",
  "relatedEvents": [
    { "title": "Related event name 1 in ${langInfo.name}", "year": 1945 },
    { "title": "Related event name 2 in ${langInfo.name}", "year": 1946 }
  ],
  "visualPrompt": "Detailed description in English to generate a realistic historical reconstruction image",
  "simulationPrompt": "Detailed description in English to find a 3D simulation or documentary video",
  "markers": [
    {
      "title": "Name of figure/architecture/object in ${langInfo.name}",
      "description": "Brief description in ${langInfo.name}",
      "lat": 12.34,
      "lng": 56.78,
      "type": "figure"
    }
  ],
  "sources": [
    {
      "uri": "https://...",
      "title": "Website title in ${langInfo.name}",
      "description": "Brief description of the content in ${langInfo.name}"
    }
  ]
}

Note: Include 2-5 accurate historical markers with valid types ("figure", "architecture", or "object") and realistic lat/lng coordinates inside or near the region. Return ONLY valid JSON.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseMimeType: 'application/json',
        tools: [{ googleSearch: {} }],
      },
    });

    const rawText = response.text || '{}';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : '{}');

    const relatedEvents = Array.isArray(parsed.relatedEvents)
      ? parsed.relatedEvents
          .filter((item: any) => item && typeof item.title === 'string' && Number.isFinite(Number(item.year)))
          .map((item: any) => ({
            title: cleanText(item.title, 200),
            year: Math.trunc(Number(item.year)),
          }))
      : [];

    const validTypes = new Set(['figure', 'architecture', 'object']);
    const markers = Array.isArray(parsed.markers)
      ? parsed.markers
          .filter((m: any) => {
            const lat = Number(m?.lat);
            const lng = Number(m?.lng);
            return m && typeof m.title === 'string' && Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
          })
          .map((m: any) => ({
            title: cleanText(m.title, 160),
            description: cleanText(m.description, 400),
            lat: Number(m.lat),
            lng: Number(m.lng),
            type: validTypes.has(m.type) ? m.type : 'object',
          }))
      : [];

    let sources = Array.isArray(parsed.sources)
      ? parsed.sources
          .map((s: any) => {
            const safeUri = sanitizeHttpUrl(s?.uri);
            if (!safeUri) return null;
            return {
              uri: safeUri,
              title: cleanText(s?.title, 200) || langInfo.defaultSourceTitle,
              description: cleanText(s?.description, 300) || langInfo.defaultSourceDesc,
            };
          })
          .filter(Boolean)
      : [];

    if (sources.length === 0) {
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        sources = chunks
          .map((chunk: any) => {
            const safeUri = sanitizeHttpUrl(chunk?.web?.uri);
            if (!safeUri) return null;
            return {
              uri: safeUri,
              title: cleanText(chunk?.web?.title, 200) || langInfo.defaultSourceTitle,
              description: langInfo.defaultSourceDesc,
            };
          })
          .filter(Boolean);
      }
    }

    res.json({
      title: cleanText(parsed.title, 240),
      summary: cleanText(parsed.summary, 2000),
      analysis: cleanText(parsed.analysis, 10000),
      consequences: cleanText(parsed.consequences, 3000),
      relatedEvents,
      visualPrompt: cleanText(parsed.visualPrompt, 1000),
      simulationPrompt: cleanText(parsed.simulationPrompt, 1000),
      markers,
      sources,
    });
  } catch (error) {
    console.error('History API error:', error);
    res.status(502).json({ error: 'Failed to fetch historical data.' });
  }
});

app.post('/api/resolve-location', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const query = cleanText(req.body?.query, 200);
  if (!query) {
    res.status(400).json({ error: 'Invalid location query.' });
    return;
  }

  const prompt = `Identify the country and geographic coordinates (latitude, longitude) for the following location: "${query}".
Use Google Maps for accurate information.
Return the result in JSON format: { "country": "Standard English Country Name", "lat": 12.34, "lng": 56.78 }.
Note: Always return the "country" field as the standard English name (e.g., "United States", "France", "Japan").`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        tools: [{ googleMaps: {} }],
      },
    });

    const text = response.text || '{}';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.json(null);
      return;
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const country = cleanText(parsed.country, 120);
    const lat = Number(parsed.lat);
    const lng = Number(parsed.lng);

    if (!country || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.json(null);
      return;
    }

    res.json({ country, lat, lng });
  } catch (error) {
    console.error('Resolve location API error:', error);
    res.status(502).json({ error: 'Failed to resolve location.' });
  }
});

app.post('/api/generate-image', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const prompt = cleanText(req.body?.prompt, 1000);
  if (!prompt) {
    res.status(400).json({ error: 'Invalid prompt.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: `A highly realistic, cinematically lit historical reconstruction of: ${prompt}. Authentic details, high resolution, 16:9 aspect ratio.` }],
      },
      config: {
        imageConfig: {
          aspectRatio: '16:9',
        },
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) {
        const mimeType = part.inlineData.mimeType || 'image/png';
        res.json({ imageUrl: `data:${mimeType};base64,${part.inlineData.data}` });
        return;
      }
    }

    res.json({ imageUrl: null });
  } catch (error) {
    console.error('Generate image API error:', error);
    res.status(502).json({ imageUrl: null });
  }
});

app.post('/api/simulation', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const prompt = cleanText(req.body?.prompt, 1000);
  if (!prompt) {
    res.status(400).json({ error: 'Invalid prompt.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{ parts: [{ text: `Find a high-quality educational YouTube video or documentary clip about: ${prompt}. Return only the YouTube URL if found, otherwise return "NOT_FOUND".` }] }],
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';
    const youtubeMatch = text.match(/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (youtubeMatch?.[1]) {
      res.json({ videoUrl: `https://www.youtube.com/embed/${youtubeMatch[1]}?autoplay=1&mute=1` });
      return;
    }

    res.json({ videoUrl: null });
  } catch (error) {
    console.error('Simulation API error:', error);
    res.status(502).json({ videoUrl: null });
  }
});

app.post('/api/chat', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  const message = cleanText(req.body?.message, 2000);
  const country = cleanText(req.body?.country, 120) || 'Global';
  const yearNum = Number(req.body?.year);
  const year = Number.isFinite(yearNum) ? Math.trunc(yearNum) : 2025;
  const lang = normalizeLang(req.body?.lang);
  const langInfo = LANGUAGE_INFO[lang];

  if (!message) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }

  try {
    const chat = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: `You are a wise AI assistant specialized in world history.
The user is viewing a 3D interactive map.
Current Context: Country: ${country}, Year: ${year}.

IMPORTANT: You MUST answer the user's questions in ${langInfo.name}.

Keep your answers concise, accurate, and engaging. Use Markdown for formatting.`,
      },
    });

    const response = await chat.sendMessage({ message });
    res.json({ reply: response.text || '' });
  } catch (error) {
    console.error('Chat API error:', error);
    res.status(502).json({ error: 'Failed to generate reply.' });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`HistorySphere AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
