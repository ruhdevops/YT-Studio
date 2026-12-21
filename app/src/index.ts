/**
 * YouTube API v3 Cloudflare Worker
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: /, /health, /api/videos, /api/channel
 */

export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

interface VideoItem {
	id: string;
	title: string;
	description: string;
	thumbnail: string;
	publishedAt: string;
}

const DEFAULT_CHANNEL = 'UCrjJP_SHUeCmqpTSHJCXkdA';

const DEMO_VIDEOS: VideoItem[] = [
	{
		id: 'Zzcdtm7Il9U',
		title: 'The hidden wall of Dhul-Qarnayn explained',
		description: 'Deep dive into the archeological and scriptural evidence.',
		thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
		publishedAt: '2024-01-15T10:00:00Z',
	},
	{
		id: 'dQw4w9WgXcQ',
		title: 'Islamic History: The Umayyad Dynasty',
		description: 'Tracing the rise and fall of the first major Islamic caliphate.',
		thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
		publishedAt: '2024-01-10T00:00:00Z',
	},
	{
		id: 'jNQXAC9IVRw',
		title: 'Prophecy and End Times in Islamic Tradition',
		description: 'Examine the prophetic narratives of the Quran.',
		thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
		publishedAt: '2024-01-08T00:00:00Z',
	},
	{
		id: 'B-K08v-qCmo',
		title: 'The Rise of the Abbasid Caliphate',
		description: 'How the Abbasids overthrew the Umayyads and built Baghdad.',
		thumbnail: 'https://i.ytimg.com/vi/B-K08v-qCmo/hqdefault.jpg',
		publishedAt: '2024-01-05T12:00:00Z',
	},
	{
		id: 'qMTCWHz7e8Q',
		title: 'Signs of the Hour: A Detailed Study',
		description: 'An in-depth look at the minor and major signs of the Day of Judgment.',
		thumbnail: 'https://i.ytimg.com/vi/qMTCWHz7e8Q/hqdefault.jpg',
		publishedAt: '2023-12-28T16:45:00Z',
	},
];

export default {
	async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL;
		const apiKey = env.YOUTUBE_API_KEY ?? '';

		const cors = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type',
		};

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: cors });
		}

		const json = (data: unknown, status = 200) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...cors, 'Content-Type': 'application/json' },
			});

		if (url.pathname === '/' || url.pathname === '/health') {
			return json({
				status: 'healthy',
				worker: 'ytstudio',
				timestamp: new Date().toISOString(),
				channel: channelId,
				hasApiKey: !!apiKey,
				environment: env.ENVIRONMENT ?? 'development',
				endpoints: { health: '/', videos: '/api/videos', channel: '/api/channel' },
			});
		}

		if (url.pathname === '/api/videos') {
			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			try {
				const channelResp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const channelData = await channelResp.json() as {
					error?: { message: string };
					items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>;
				};
				if (channelData.error) throw new Error(channelData.error.message);
				const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error('Uploads playlist not found');

				const maxResults = url.searchParams.get('maxResults') ?? '12';
				const pageToken = url.searchParams.get('pageToken') ?? '';
				const videosResp = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}&pageToken=${pageToken}&key=${apiKey}`
				);
				const videosData = await videosResp.json() as {
					error?: { message: string };
					items?: Array<{
						contentDetails: { videoId: string };
						snippet: {
							title: string;
							description: string;
							publishedAt: string;
							thumbnails: { high?: { url: string }; default?: { url: string } };
						};
					}>;
					nextPageToken?: string;
					pageInfo?: { totalResults: number };
				};
				if (videosData.error) throw new Error(videosData.error.message);

				const videos: VideoItem[] = (videosData.items ?? []).map(item => ({
					id: item.contentDetails?.videoId ?? '',
					title: item.snippet?.title ?? 'Untitled',
					description: item.snippet?.description ?? '',
					thumbnail:
						item.snippet?.thumbnails?.high?.url ??
						item.snippet?.thumbnails?.default?.url ??
						'',
					publishedAt: item.snippet?.publishedAt ?? '',
				}));

				return json({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: videosData.nextPageToken ?? null,
					totalResults: videosData.pageInfo?.totalResults ?? videos.length,
				}, 200);
			} catch (err) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, error: String(err) });
			}
		}

		if (url.pathname === '/api/channel') {
			if (!apiKey) {
				return json({ isDemo: true, channel: { id: channelId, title: 'Ruh Al Tarikh' } });
			}
			try {
				const resp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
				);
				const data = await resp.json() as {
					error?: { message: string };
					items?: Array<{
						id: string;
						snippet: {
							title: string;
							description: string;
							thumbnails: { high?: { url: string }; default?: { url: string } };
							customUrl?: string;
						};
						statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string };
					}>;
				};
				if (data.error) throw new Error(data.error.message);
				const ch = data.items?.[0];
				if (!ch) throw new Error('Channel not found');
				return json({
					isDemo: false,
					channel: {
						id: ch.id,
						title: ch.snippet.title,
						description: ch.snippet.description,
						thumbnail: ch.snippet.thumbnails.high?.url ?? ch.snippet.thumbnails.default?.url ?? '',
						subscribers: ch.statistics.subscriberCount ?? 'Hidden',
						views: ch.statistics.viewCount ?? '0',
						videos: parseInt(ch.statistics.videoCount ?? '0', 10),
						url: `https://www.youtube.com/channel/${ch.id}`,
					},
				});
			} catch (err) {
				return json({ isDemo: true, channel: { id: channelId }, error: String(err) });
			}
		}

		return json(
			{ error: 'Not found', endpoints: ['/', '/health', '/api/videos', '/api/channel'] },
			404
		);
	},
} satisfies ExportedHandler<Env>;
