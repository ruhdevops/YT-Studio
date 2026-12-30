export interface Env {
	YOUTUBE_API_KEY?: string;
	ENVIRONMENT?: string;
	CHANNEL_ID?: string;
}

interface Video {
	id: string;
	title: string;
	thumbnail: string;
	publishedAt: string;
	channel: string;
	description?: string;
}

const DEMO_VIDEOS: Video[] = [
	{
		id: 'Zzcdtm7Il9U',
		title: 'The hidden wall of Dhul-Qarnayn explained',
		thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
		publishedAt: '2024-01-15T10:00:00Z',
		channel: 'Ruh Al Tarikh',
	},
	{
		id: 'dQw4w9WgXcQ',
		title: 'Islamic History: The Umayyad Dynasty',
		thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
		publishedAt: '2024-01-10T14:30:00Z',
		channel: 'Ruh Al Tarikh',
	},
	{
		id: 'jNQXAC9IVRw',
		title: 'Prophecy and End Times in Islamic Tradition',
		thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
		publishedAt: '2024-01-08T09:15:00Z',
		channel: 'Ruh Al Tarikh',
	},
];

const DEFAULT_CHANNEL_ID = 'UCrjJP_SHUeCmqpTSHJCXkdA';

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY || '';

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

		const { pathname } = url;

		if (pathname === '/' || pathname === '/health') {
			return json({
				status: 'healthy',
				worker: 'ytstudio-app',
				environment: env.ENVIRONMENT || 'development',
				channel: channelId,
				hasApiKey: !!apiKey,
				endpoints: ['/health', '/api/videos', '/api/channel', '/api/search'],
			});
		}

		if (pathname === '/api/videos') {
			const maxResults = url.searchParams.get('maxResults') || '12';
			const pageToken = url.searchParams.get('pageToken') || '';

			if (!apiKey) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}

			try {
				const channelRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const channelData = (await channelRes.json()) as { items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>; error?: { message: string } };
				if (channelData.error) throw new Error(channelData.error.message);
				if (!channelData.items?.[0]) throw new Error('Channel not found');

				const uploadsId = channelData.items[0].contentDetails.relatedPlaylists.uploads;
				const ptParam = pageToken ? `&pageToken=${pageToken}` : '';
				const videosRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const videosData = (await videosRes.json()) as {
					items?: Array<{ snippet: { title: string; publishedAt: string; channelTitle: string; description: string; thumbnails: { high?: { url: string }; default?: { url: string } }; resourceId: { videoId: string } }; contentDetails: { videoId: string } }>;
					nextPageToken?: string;
					pageInfo?: { totalResults: number };
					error?: { message: string };
				};
				if (videosData.error) throw new Error(videosData.error.message);

				const videos: Video[] = (videosData.items || []).map((item) => ({
					id: item.contentDetails?.videoId || item.snippet.resourceId?.videoId || '',
					title: item.snippet.title,
					thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url || '',
					publishedAt: item.snippet.publishedAt,
					channel: item.snippet.channelTitle,
					description: item.snippet.description,
				}));

				return json({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: videosData.nextPageToken || null,
					totalResults: videosData.pageInfo?.totalResults || videos.length,
				});
			} catch (err) {
				return json({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, error: String(err) });
			}
		}

		if (pathname === '/api/channel') {
			if (!apiKey) {
				return json({ isDemo: true, channel: { id: channelId, title: 'Ruh Al Tarikh', url: `https://www.youtube.com/channel/${channelId}` } });
			}

			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
				);
				const data = (await res.json()) as {
					items?: Array<{ id: string; snippet: { title: string; description: string; thumbnails: { high?: { url: string }; default?: { url: string } } }; statistics: { subscriberCount: string; viewCount: string; videoCount: string } }>;
					error?: { message: string };
				};
				if (data.error) throw new Error(data.error.message);
				if (!data.items?.[0]) throw new Error('Channel not found');

				const ch = data.items[0];
				return json({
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
				return json({ isDemo: true, channel: { id: channelId, title: 'Ruh Al Tarikh', url: `https://www.youtube.com/channel/${channelId}` }, error: String(err) });
			}
		}

		if (pathname === '/api/search') {
			const q = url.searchParams.get('q');
			if (!q) return json({ error: 'Missing query parameter q' }, 400);
			if (!apiKey) return json({ isDemo: true, results: [] });

			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(q)}&maxResults=10&key=${apiKey}`
				);
				const data = (await res.json()) as {
					items?: Array<{ id: { videoId: string }; snippet: { title: string; description: string; publishedAt: string; thumbnails: { high?: { url: string }; default?: { url: string } } } }>;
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

				return json({ isDemo: false, results });
			} catch (err) {
				return json({ isDemo: true, results: [], error: String(err) }, 500);
			}
		}

		return json({ error: 'Not found', endpoints: ['/health', '/api/videos', '/api/channel', '/api/search'] }, 404);
	},
} satisfies ExportedHandler<Env>;
