export interface Env {
  YOUTUBE_API_KEY?: string;
  ENVIRONMENT?: string;
  CHANNEL_ID?: string;
}

interface Video {
  id: string;
  videoId: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  channel?: string;
  category?: string;
}

const DEFAULT_CHANNEL_ID = 'UCrjJP_SHUeCmqpTSHJCXkdA';

const DEMO_VIDEOS: Video[] = [
  {
    id: 'Zzcdtm7Il9U',
    videoId: 'Zzcdtm7Il9U',
    title: 'The hidden wall of Dhul-Qarnayn explained',
    description: 'Deep dive into the archeological and scriptural evidence of the wall.',
    thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
    publishedAt: '2024-01-15T10:00:00Z',
    channel: 'Ruh Al Tarikh',
    category: 'history',
  },
  {
    id: 'dQw4w9WgXcQ',
    videoId: 'dQw4w9WgXcQ',
    title: 'Islamic History: The Umayyad Dynasty',
    description: 'Tracing the rise and fall of the first major Islamic caliphate.',
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    publishedAt: '2024-01-10T00:00:00Z',
    channel: 'Ruh Al Tarikh',
    category: 'history',
  },
  {
    id: 'jNQXAC9IVRw',
    videoId: 'jNQXAC9IVRw',
    title: 'Prophecy and End Times in Islamic Tradition',
    description: 'Examine the prophetic narratives of the Quran and their interpretations.',
    thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
    publishedAt: '2024-01-08T00:00:00Z',
    channel: 'Ruh Al Tarikh',
    category: 'prophecy',
  },
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function detectCategory(title: string): string {
  const lower = title.toLowerCase();
  if (['quran', 'surah', 'ayah', 'tafsir'].some((t) => lower.includes(t))) return 'quran';
  if (['prophecy', 'dajjal', 'gog', 'magog', 'end times'].some((t) => lower.includes(t))) return 'prophecy';
  if (['discussion', 'podcast', 'debate', 'interview'].some((t) => lower.includes(t))) return 'discussion';
  if (['guide', 'explained', 'documentary', 'lesson'].some((t) => lower.includes(t))) return 'educational';
  return 'history';
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const json = (data: unknown, status = 200): Response =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });

    const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
    const apiKey = env.YOUTUBE_API_KEY || '';
    const hasKey = !!apiKey;

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({
        status: 'healthy',
        worker: 'yt-studio-worker',
        channel: channelId,
        environment: env.ENVIRONMENT || 'development',
        hasSecretBinding: hasKey,
        endpoints: { health: '/', channel: '/api/channel', videos: '/api/videos', search: '/api/search' },
        timestamp: new Date().toISOString(),
      });
    }

    if (url.pathname === '/api/channel') {
      if (!hasKey) {
        return json({ isDemo: true, status: 'no_api_key', channel: { id: channelId, title: 'Ruh Al Tarikh' } });
      }
      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${channelId}&key=${apiKey}`
        );
        const data = await res.json() as { error?: { message: string }; items?: unknown[] };
        if (data.error) throw new Error(data.error.message);
        if (!data.items || data.items.length === 0) throw new Error('Channel not found');
        const ch = (data.items[0] as { id: string; snippet: { title: string; description: string; thumbnails: { high?: { url: string }; default?: { url: string } } }; statistics: { subscriberCount: string; viewCount: string; videoCount: string } });
        return json({
          isDemo: false,
          status: 'success',
          hasSecretBinding: hasKey,
          channel: {
            id: ch.id || channelId,
            title: ch.snippet?.title || 'Archive',
            description: ch.snippet?.description || '',
            thumbnail: ch.snippet?.thumbnails?.high?.url || ch.snippet?.thumbnails?.default?.url || '',
            subscribers: ch.statistics?.subscriberCount || 'Hidden',
            views: ch.statistics?.viewCount || '0',
            videos: parseInt(ch.statistics?.videoCount || '0', 10),
            url: `https://www.youtube.com/channel/${ch.id || channelId}`,
          },
        });
      } catch (err) {
        return json({ isDemo: true, status: 'fallback', error: String(err) });
      }
    }

    if (url.pathname === '/api/videos') {
      const maxResults = url.searchParams.get('maxResults') || '12';
      const pageToken = url.searchParams.get('pageToken') || '';

      if (!hasKey) {
        return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, hasSecretBinding: false });
      }
      try {
        const chRes = await fetch(
          `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
        );
        const chData = await chRes.json() as { error?: { message: string }; items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] };
        if (chData.error) throw new Error(chData.error.message);
        if (!chData.items?.[0]) throw new Error('Channel not found');
        const uploadsId = chData.items[0].contentDetails?.relatedPlaylists?.uploads;
        if (!uploadsId) throw new Error('Uploads playlist not found');

        const ptParam = pageToken ? `&pageToken=${pageToken}` : '';
        const plRes = await fetch(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
        );
        const plData = await plRes.json() as { error?: { message: string }; items?: unknown[]; nextPageToken?: string; pageInfo?: { totalResults?: number } };
        if (plData.error) throw new Error(plData.error.message);

        const videos: Video[] = (plData.items || []).map((item) => {
          const i = item as { contentDetails?: { videoId?: string }; snippet?: { title?: string; description?: string; publishedAt?: string; channelTitle?: string; thumbnails?: { high?: { url: string }; default?: { url: string } } } };
          return {
            id: i.contentDetails?.videoId || '',
            videoId: i.contentDetails?.videoId || '',
            title: i.snippet?.title || 'Untitled',
            description: i.snippet?.description || '',
            thumbnail: i.snippet?.thumbnails?.high?.url || i.snippet?.thumbnails?.default?.url || '',
            publishedAt: i.snippet?.publishedAt || new Date().toISOString(),
            channel: i.snippet?.channelTitle || 'Ruh Al Tarikh',
            category: detectCategory(i.snippet?.title || ''),
          };
        });

        return json({
          isDemo: false,
          videos,
          count: videos.length,
          nextPageToken: plData.nextPageToken || null,
          totalResults: plData.pageInfo?.totalResults || videos.length,
          hasSecretBinding: hasKey,
        });
      } catch (err) {
        const limit = parseInt(maxResults, 10);
        const cap = isNaN(limit) ? 12 : Math.min(limit, DEMO_VIDEOS.length);
        return json({ isDemo: true, videos: DEMO_VIDEOS.slice(0, cap), count: DEMO_VIDEOS.length, error: String(err), hasSecretBinding: hasKey });
      }
    }

    if (url.pathname === '/api/search') {
      const query = url.searchParams.get('q');
      if (!query) return json({ error: 'Query parameter q is required', results: [] }, 400);
      if (!hasKey) return json({ isDemo: true, results: [], error: 'No API key configured' });

      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`
        );
        const data = await res.json() as { error?: { message: string }; items?: unknown[] };
        if (data.error) throw new Error(data.error.message);
        const results = (data.items || []).map((item) => {
          const i = item as { id?: { videoId?: string }; snippet?: { title?: string; description?: string; publishedAt?: string; thumbnails?: { high?: { url: string }; default?: { url: string } } } };
          return {
            id: i.id?.videoId || '',
            title: i.snippet?.title || 'Untitled',
            description: i.snippet?.description || '',
            thumbnail: i.snippet?.thumbnails?.high?.url || i.snippet?.thumbnails?.default?.url || '',
            publishedAt: i.snippet?.publishedAt || new Date().toISOString(),
          };
        });
        return json({ isDemo: false, results, hasSecretBinding: hasKey });
      } catch (err) {
        return json({ error: String(err), isDemo: true, results: [] }, 500);
      }
    }

    return json({ error: 'Not found', endpoints: ['/', '/api/channel', '/api/videos', '/api/search'] }, 404);
  },
} satisfies ExportedHandler<Env>;
