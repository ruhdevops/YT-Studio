/**
 * yt-proxy: Cloudflare Worker that proxies YouTube Data API v3 requests.
 * Shields the API key from client-side exposure and adds CORS + caching headers.
 *
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 *
 * Endpoints:
 *   GET /api/videos?maxResults=12&pageToken=<token>
 *   GET /api/channel
 *   GET /api/search?q=<query>&maxResults=10
 *   GET /health
 */

export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

interface VideoItem {
	id: string;
	title: string;
	thumbnail: string;
	publishedAt: string;
	channel: string;
	description: string;
}

const FALLBACK_VIDEOS: VideoItem[] = [
	{
		id: 'Zzcdtm7Il9U',
		title: 'The hidden wall of Dhul-Qarnayn explained',
		thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
		publishedAt: '2024-01-15T10:00:00Z',
		channel: 'Ruh Al Tarikh',
		description: 'Deep dive into the archeological and scriptural evidence of the wall.',
	},
	{
		id: 'dQw4w9WgXcQ',
		title: 'Islamic History: The Umayyad Dynasty',
		thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
		publishedAt: '2024-01-10T14:30:00Z',
		channel: 'Ruh Al Tarikh',
		description: 'Tracing the rise and fall of the first major Islamic caliphate.',
	},
	{
		id: 'jNQXAC9IVRw',
		title: 'Prophecy and End Times in Islamic Tradition',
		thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
		publishedAt: '2024-01-08T09:15:00Z',
		channel: 'Ruh Al Tarikh',
		description: 'Examine the prophetic narratives of the Quran and their interpretations.',
	},
];

const DEFAULT_CHANNEL = 'UCrjJP_SHUeCmqpTSHJCXkdA';
const YT_BASE = 'https://www.googleapis.com/youtube/v3';
const CACHE_SECONDS = 600;

export default {
	async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL;
		const apiKey = env.YOUTUBE_API_KEY || '';

		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
			'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
		};

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const respond = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, 'Content-Type': 'application/json' },
			});

		const { pathname } = url;

		// Health check
		if (pathname === '/' || pathname === '/health') {
			return respond({
				status: 'ok',
				worker: 'yt-proxy',
				environment: env.ENVIRONMENT || 'development',
				channel: channelId,
				hasApiKey: !!apiKey,
				timestamp: new Date().toISOString(),
			});
		}

		// Videos list
		if (pathname === '/api/videos') {
			const maxResults = url.searchParams.get('maxResults') || '12';
			const pageToken = url.searchParams.get('pageToken') || '';

			if (!apiKey) {
				return respond({ isDemo: true, videos: FALLBACK_VIDEOS, count: FALLBACK_VIDEOS.length });
			}

			try {
				// Fetch the channel's uploads playlist ID
				const chRes = await fetch(`${YT_BASE}/channels?part=contentDetails&id=${channelId}&key=${apiKey}`);
				const chData = (await chRes.json()) as {
					items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>;
					error?: { message: string };
				};
				if (chData.error) throw new Error(chData.error.message);
				if (!chData.items?.[0]) throw new Error('Channel not found');

				const uploadsId = chData.items[0].contentDetails.relatedPlaylists.uploads;
				const ptParam = pageToken ? `&pageToken=${pageToken}` : '';

				const plRes = await fetch(
					`${YT_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const plData = (await plRes.json()) as {
					items?: Array<{
						snippet: {
							title: string;
							publishedAt: string;
							channelTitle: string;
							description: string;
							thumbnails: { high?: { url: string }; default?: { url: string } };
						};
						contentDetails: { videoId: string };
					}>;
					nextPageToken?: string;
					pageInfo?: { totalResults: number };
					error?: { message: string };
				};
				if (plData.error) throw new Error(plData.error.message);

				const videos: VideoItem[] = (plData.items || []).map((item) => ({
					id: item.contentDetails.videoId,
					title: item.snippet.title,
					thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url || '',
					publishedAt: item.snippet.publishedAt,
					channel: item.snippet.channelTitle,
					description: item.snippet.description,
				}));

				return respond({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: plData.nextPageToken || null,
					totalResults: plData.pageInfo?.totalResults || videos.length,
				});
			} catch (err) {
				return respond({ isDemo: true, videos: FALLBACK_VIDEOS, count: FALLBACK_VIDEOS.length, error: String(err) });
			}
		}

		// Channel info
		if (pathname === '/api/channel') {
			if (!apiKey) {
				return respond({ isDemo: true, channel: { id: channelId, title: 'Ruh Al Tarikh', url: `https://www.youtube.com/channel/${channelId}` } });
			}

			try {
				const res = await fetch(`${YT_BASE}/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`);
				const data = (await res.json()) as {
					items?: Array<{
						id: string;
						snippet: { title: string; description: string; thumbnails: { high?: { url: string }; default?: { url: string } } };
						statistics: { subscriberCount: string; viewCount: string; videoCount: string };
					}>;
					error?: { message: string };
				};
				if (data.error) throw new Error(data.error.message);
				if (!data.items?.[0]) throw new Error('Channel not found');

				const ch = data.items[0];
				return respond({
					isDemo: false,
					channel: {
						id: ch.id,
						title: ch.snippet.title,
						description: ch.snippet.description,
						thumbnail: ch.snippet.thumbnails.high?.url || ch.snippet.thumbnails.default?.url || '',
						subscribers: ch.statistics.subscriberCount,
						views: ch.statistics.viewCount,
						videos: parseInt(ch.statistics.videoCount, 10),
						url: `https://www.youtube.com/channel/${ch.id}`,
					},
				});
			} catch (err) {
				return respond({ isDemo: true, channel: { id: channelId, title: 'Ruh Al Tarikh', url: `https://www.youtube.com/channel/${channelId}` }, error: String(err) });
			}
		}

		// Search
		if (pathname === '/api/search') {
			const q = url.searchParams.get('q');
			if (!q) return respond({ error: 'Missing required query parameter: q' }, 400);
			if (!apiKey) return respond({ isDemo: true, results: [] });

			try {
				const maxResults = url.searchParams.get('maxResults') || '10';
				const res = await fetch(
					`${YT_BASE}/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(q)}&maxResults=${maxResults}&key=${apiKey}`
				);
				const data = (await res.json()) as {
					items?: Array<{
						id: { videoId: string };
						snippet: { title: string; description: string; publishedAt: string; thumbnails: { high?: { url: string }; default?: { url: string } } };
					}>;
					error?: { message: string };
				};
				if (data.error) throw new Error(data.error.message);

				const results = (data.items || []).map((item) => ({
					id: item.id.videoId,
					title: item.snippet.title,
					description: item.snippet.description,
					thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url || '',
					publishedAt: item.snippet.publishedAt,
				}));

				return respond({ isDemo: false, results, count: results.length });
			} catch (err) {
				return respond({ isDemo: true, results: [], error: String(err) }, 500);
			}
		}

		return respond({ error: 'Not found', endpoints: ['/health', '/api/videos', '/api/channel', '/api/search'] }, 404);
	},
} satisfies ExportedHandler<Env>;
