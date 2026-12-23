import { LanguageCode, UI_TRANSLATIONS } from "../utils/countryNames";

export interface RelatedEvent {
  title: string;
  year: number;
}

export interface HistoricalMarker {
  title: string;
  description: string;
  lat: number;
  lng: number;
  type: 'figure' | 'architecture' | 'object';
}

export interface HistoricalEvent {
  title: string;
  summary: string;
  analysis: string;
  consequences: string;
  relatedEvents: RelatedEvent[];
  sources?: { uri: string; title: string; description: string }[];
  visualPrompt?: string;
  simulationPrompt?: string;
  imageUrl?: string;
  videoUrl?: string;
  markers?: HistoricalMarker[];
}

export interface LocationInfo {
  country: string;
  lat: number;
  lng: number;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function generateHistoricalImage(prompt: string): Promise<string | null> {
  try {
    const data = await postJson<{ imageUrl: string | null }>('/api/generate-image', { prompt });
    return data.imageUrl || null;
  } catch (error) {
    console.error("Error generating image:", error);
    return null;
  }
}

export async function generateHistoricalSimulation(prompt: string): Promise<string | null> {
  try {
    const data = await postJson<{ videoUrl: string | null }>('/api/simulation', { prompt });
    return data.videoUrl || null;
  } catch (error) {
    console.error("Error finding simulation video:", error);
    return null;
  }
}

export async function resolveLocation(query: string, lang: LanguageCode = 'vi'): Promise<LocationInfo | null> {
  try {
    const data = await postJson<LocationInfo | null>('/api/resolve-location', { query, lang });
    return data || null;
  } catch (error) {
    console.error("Error resolving location:", error);
    return null;
  }
}

export async function getHistoricalData(
  country: string,
  year: number,
  lang: LanguageCode = 'vi',
  eventTitle?: string
): Promise<HistoricalEvent> {
  try {
    const data = await postJson<HistoricalEvent>('/api/history', {
      country,
      year,
      lang,
      eventTitle,
    });

    if (!data.relatedEvents) data.relatedEvents = [];
    if (!data.sources) data.sources = [];
    if (!data.markers) data.markers = [];

    return data;
  } catch (error) {
    console.error("Error fetching historical data:", error);
    const t = UI_TRANSLATIONS[lang];
    return {
      title: t.errorTitle,
      summary: t.errorSummary,
      analysis: "",
      consequences: "",
      relatedEvents: [],
      markers: [],
    };
  }
}
