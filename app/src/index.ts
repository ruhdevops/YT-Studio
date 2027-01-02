/**
 * YouTube API v3 Cloudflare Worker
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: /health, /api/channel, /api/videos, /api/search
 */

export interface Env {
	YOUTUBE_API_KEY?: string;
	CHANNEL_ID?: string;
	ENVIRONMENT?: string;
}

interface Video {
	id: string;
	title: string;
	description: string;
	thumbnail: string;
	publishedAt: string;
	category: string;
}

const DEFAULT_CHANNEL_ID = 'UCrjJP_SHUeCmqpTSHJCXkdA';

const DEMO_VIDEOS: Video[] = [
	{
		id: 'Zzcdtm7Il9U',
		title: 'The hidden wall of Dhul-Qarnayn explained',
		description: 'Deep dive into the archeological and scriptural evidence.',
		thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
		publishedAt: '2024-01-15T10:00:00Z',
		category: 'history',
	},
	{
		id: 'dQw4w9WgXcQ',
		title: 'Islamic History: The Umayyad Dynasty',
		description: 'Tracing the rise and fall of the first major Islamic caliphate.',
		thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
		publishedAt: '2024-01-10T00:00:00Z',
		category: 'history',
	},
	{
		id: 'jNQXAC9IVRw',
		title: 'Prophecy and End Times in Islamic Tradition',
		description: 'Examine the prophetic narratives of the Quran.',
		thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
		publishedAt: '2024-01-08T00:00:00Z',
		category: 'prophecy',
	},
];

function detectCategory(title: string): string {
	const t = title.toLowerCase();
	if (['quran', 'surah', 'tafsir'].some(k => t.includes(k))) return 'quran';
	if (['prophecy', 'dajjal', 'end times'].some(k => t.includes(k))) return 'prophecy';
	if (['history', 'empire', 'caliph', 'ottoman'].some(k => t.includes(k))) return 'history';
	return 'history';
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY || '';
		const path = url.pathname;

		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
		};

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const json = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, 'Content-Type': 'application/json' },
			});

		if (path === '/' || path === '/health') {
			return json({
				status: 'healthy',
				worker: 'ytstudio',
				timestamp: new Date().toISOString(),
				channel: channelId,
				environment: env.ENVIRONMENT || 'development',
				hasApiKey: !!apiKey,
				endpoints: ['/health', '/api/channel', '/api/videos', '/api/search'],
			});
		}

		if (path === '/api/channel') {
			if (!apiKey) {
				return json({ isDemo: true, error: 'YOUTUBE_API_KEY not configured' }, 503);
			}
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
				);
				const data = await res.json() as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				if (!data.items?.length) throw new Error('Channel not found');
				const ch = (data.items[0] as Record<string, unknown>);
				const snippet = ch.snippet as Record<string, unknown>;
				const stats = ch.statistics as Record<string, unknown>;
				const thumbs = (snippet.thumbnails as Record<string, { url: string }>);
				return json({
					isDemo: false,
					channel: {
						id: channelId,
						title: snippet.title,
						description: snippet.description,
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || '',
						subscribers: stats?.subscriberCount || 'Hidden',
						views: stats?.viewCount || '0',
						videos: parseInt(String(stats?.videoCount || '0'), 10),
						url: `https://www.youtube.com/channel/${channelId}`,
					},
				});
			} catch (err) {
				return json({ isDemo: true, error: String(err) }, 502);
			}
		}

		if (path === '/api/videos') {
			const maxResults = url.searchParams.get('maxResults') || '12';
			const pageToken = url.searchParams.get('pageToken') || '';
			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = await chRes.json() as { error?: { message: string }; items?: unknown[] };
				if (chData.error) throw new Error(chData.error.message);
				if (!chData.items?.length) throw new Error('Channel not found');
				const uploads = (
					(chData.items[0] as Record<string, unknown>).contentDetails as Record<string, unknown>
				)?.relatedPlaylists as Record<string, string>;
				const playlistId = uploads?.uploads;
				if (!playlistId) throw new Error('Uploads playlist not found');

				const ptParam = pageToken ? `&pageToken=${pageToken}` : '';
				const plRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${playlistId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const plData = await plRes.json() as {
					error?: { message: string };
					items?: unknown[];
					nextPageToken?: string;
					pageInfo?: { totalResults: number };
				};
				if (plData.error) throw new Error(plData.error.message);

				const videos: Video[] = (plData.items || []).map((item: unknown) => {
					const i = item as Record<string, unknown>;
					const snippet = i.snippet as Record<string, unknown>;
					const cd = i.contentDetails as Record<string, unknown>;
					const thumbs = snippet?.thumbnails as Record<string, { url: string }>;
					return {
						id: String(cd?.videoId || ''),
						title: String(snippet?.title || 'Untitled'),
						description: String(snippet?.description || ''),
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || '',
						publishedAt: String(snippet?.publishedAt || new Date().toISOString()),
						category: detectCategory(String(snippet?.title || '')),
					};
				});

				return json({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: plData.nextPageToken || null,
					totalResults: plData.pageInfo?.totalResults || videos.length,
				});
			} catch (err) {
				const limit = Math.min(parseInt(maxResults, 10) || 12, DEMO_VIDEOS.length);
				return json({ isDemo: true, videos: DEMO_VIDEOS.slice(0, limit), count: DEMO_VIDEOS.length, error: String(err) });
			}
		}

		if (path === '/api/search') {
			const q = url.searchParams.get('q');
			if (!q) return json({ error: 'Missing q parameter', results: [] }, 400);
			if (!apiKey) return json({ isDemo: true, results: [], error: 'YOUTUBE_API_KEY not configured' }, 503);
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(q)}&maxResults=10&key=${apiKey}`
				);
				const data = await res.json() as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				const results = (data.items || []).map((item: unknown) => {
					const i = item as Record<string, unknown>;
					const snippet = i.snippet as Record<string, unknown>;
					const id = i.id as Record<string, unknown>;
					const thumbs = snippet?.thumbnails as Record<string, { url: string }>;
					return {
						id: String(id?.videoId || ''),
						title: String(snippet?.title || 'Untitled'),
						description: String(snippet?.description || ''),
						thumbnail: thumbs?.high?.url || thumbs?.default?.url || '',
						publishedAt: String(snippet?.publishedAt || new Date().toISOString()),
					};
				});
				return json({ isDemo: false, results });
			} catch (err) {
				return json({ isDemo: true, results: [], error: String(err) }, 502);
			}
		}

		return json({ error: 'Not found', endpoints: ['/health', '/api/channel', '/api/videos', '/api/search'] }, 404);
	},
} satisfies ExportedHandler<Env>;
