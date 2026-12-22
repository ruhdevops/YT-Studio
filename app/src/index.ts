/**
 * YouTube API V3 Worker - Cloudflare Worker
 * Fetches data from YouTube Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Provides video listing, channel stats, and search via API endpoints
 */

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
	category?: string;
}

const DEMO_VIDEOS: Video[] = [
	{
		id: 'Zzcdtm7Il9U',
		videoId: 'Zzcdtm7Il9U',
		title: 'The hidden wall of Dhul-Qarnayn explained',
		description: 'Deep dive into the archeological and scriptural evidence of the wall.',
		thumbnail: 'https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg',
		publishedAt: '2024-01-15T10:00:00Z',
		category: 'history'
	},
	{
		id: 'dQw4w9WgXcQ',
		videoId: 'dQw4w9WgXcQ',
		title: 'Islamic History: The Umayyad Dynasty',
		description: 'Tracing the rise and fall of the first major Islamic caliphate.',
		thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
		publishedAt: '2024-01-10T00:00:00Z',
		category: 'history'
	},
	{
		id: 'jNQXAC9IVRw',
		videoId: 'jNQXAC9IVRw',
		title: 'Prophecy and End Times in Islamic Tradition',
		description: 'Examine the prophetic narratives of the Quran and their interpretations.',
		thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
		publishedAt: '2024-01-08T00:00:00Z',
		category: 'prophecy'
	}
];

const DEFAULT_CHANNEL_ID = 'UCrjJP_SHUeCmqpTSHJCXkdA';

function minVal(a: number, b: number): number {
	return a < b ? a : b;
}

function detectCategory(title: string): string {
	const titleLower = title.toLowerCase();
	const categories: Record<string, string[]> = {
		quran: ['quran', 'surah', 'ayah', 'tafsir', 'quranic'],
		prophecy: ['prophecy', 'dajjal', 'gog', 'magog', 'end times'],
		discussion: ['discussion', 'podcast', 'debate', 'interview'],
		educational: ['guide', 'explained', 'documentary', 'lesson', 'education'],
		history: ['history', 'empire', 'caliph', 'war', 'civilization', 'ottoman', 'crusade', 'silk road']
	};
	for (const [category, terms] of Object.entries(categories)) {
		if (terms.some(term => titleLower.includes(term))) return category;
	}
	return 'history';
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID || DEFAULT_CHANNEL_ID;
		const path = url.pathname;

		const corsHeaders = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET, OPTIONS, POST',
			'Access-Control-Allow-Headers': 'Content-Type, Authorization',
		};

		if (request.method === 'OPTIONS') {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const respondJSON = (data: unknown, status = 200) => {
			return new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, 'Content-Type': 'application/json' }
			});
		};

		try {
			const apiKey = env.YOUTUBE_API_KEY || '';
			const hasSecretBinding = !!env.YOUTUBE_API_KEY;

			if (path === '/' || path === '/health') {
				return respondJSON({
					status: 'healthy',
					worker: 'ytstudio',
					timestamp: new Date().toISOString(),
					channel: channelId,
					hasSecretBinding,
					environment: env.ENVIRONMENT || 'production',
					endpoints: {
						health: '/',
						channel: '/api/channel',
						videos: '/api/videos',
						search: '/api/search'
					}
				});
			}

			if (!apiKey && path.startsWith('/api/')) {
				// Return demo data when no API key is configured
				if (path === '/api/channel') {
					return respondJSON({
						isDemo: true,
						status: 'fallback_to_demo',
						error: 'YOUTUBE_API_KEY not configured',
						channel: {
							id: channelId,
							title: 'Ruh Al Tarikh - Cinematic Islamic Archive',
							url: 'https://www.youtube.com/channel/' + channelId
						}
					});
				}
				if (path === '/api/videos') {
					const maxResults = parseInt(url.searchParams.get('maxResults') || '12', 10);
					return respondJSON({
						isDemo: true,
						videos: DEMO_VIDEOS.slice(0, isNaN(maxResults) ? 12 : minVal(maxResults, DEMO_VIDEOS.length)),
						count: DEMO_VIDEOS.length,
						error: 'YOUTUBE_API_KEY not configured',
						hasSecretBinding
					});
				}
				if (path === '/api/search') {
					return respondJSON({ isDemo: true, results: [], error: 'YOUTUBE_API_KEY not configured' });
				}
			}

			if (path === '/api/channel') {
				try {
					const channelUrl = 'https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=' + channelId + '&key=' + apiKey;
					const response = await fetch(channelUrl);
					const data = await response.json() as Record<string, unknown>;
					const dataObj = data as { error?: { message?: string }; items?: Array<Record<string, unknown>> };

					if (dataObj.error) throw new Error((dataObj.error as { message?: string }).message || 'YouTube API error');
					if (!dataObj.items || (dataObj.items as unknown[]).length === 0) throw new Error('Channel not found');

					const channel = (dataObj.items as Array<Record<string, unknown>>)[0];
					const snippet = channel.snippet as Record<string, unknown>;
					const statistics = channel.statistics as Record<string, unknown>;
					const thumbnails = snippet.thumbnails as Record<string, { url?: string }>;
					return respondJSON({
						status: 'success',
						isDemo: false,
						hasSecretBinding,
						channel: {
							id: channel.id || channelId,
							title: snippet?.title || 'Archive',
							description: snippet?.description || '',
							thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || '',
							subscribers: statistics?.subscriberCount || 'Hidden',
							views: statistics?.viewCount || '0',
							videos: parseInt(String(statistics?.videoCount || '0'), 10),
							url: 'https://www.youtube.com/channel/' + (channel.id || channelId)
						}
					});
				} catch (error) {
					return respondJSON({
						isDemo: true,
						status: 'fallback_to_demo',
						error: String(error),
						channel: {
							id: channelId,
							title: 'Ruh Al Tarikh - Cinematic Islamic Archive',
							url: 'https://www.youtube.com/channel/' + channelId
						}
					});
				}
			}

			if (path === '/api/videos') {
				const maxResults = url.searchParams.get('maxResults') || '12';
				const pageToken = url.searchParams.get('pageToken') || '';

				try {
					const channelResp = await fetch(
						'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=' + channelId + '&key=' + apiKey
					);
					const channelData = await channelResp.json() as Record<string, unknown>;
					const channelDataObj = channelData as { error?: { message?: string }; items?: Array<Record<string, unknown>> };

					if (channelDataObj.error) throw new Error((channelDataObj.error as { message?: string }).message || 'YouTube API error');
					if (!channelDataObj.items || !(channelDataObj.items as unknown[])[0]) throw new Error('Channel not found');

					const contentDetails = ((channelDataObj.items as Array<Record<string, unknown>>)[0].contentDetails as Record<string, unknown>);
					const relatedPlaylists = contentDetails?.relatedPlaylists as Record<string, string>;
					const uploadsPlaylistId = relatedPlaylists?.uploads;
					if (!uploadsPlaylistId) throw new Error('Uploads playlist not found');

					const videosResp = await fetch(
						'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=' + uploadsPlaylistId + '&maxResults=' + maxResults + '&pageToken=' + pageToken + '&key=' + apiKey
					);
					const videosData = await videosResp.json() as Record<string, unknown>;
					const videosDataObj = videosData as { error?: { message?: string }; items?: Array<Record<string, unknown>>; nextPageToken?: string; pageInfo?: { totalResults?: number } };

					if (videosDataObj.error) throw new Error((videosDataObj.error as { message?: string }).message || 'YouTube API error');
					if (!videosDataObj.items) throw new Error('No videos found');

					const videos: Video[] = (videosDataObj.items || []).map((item: Record<string, unknown>) => {
						const snippet = item.snippet as Record<string, unknown>;
						const contentDetails = item.contentDetails as Record<string, string>;
						const thumbnails = snippet?.thumbnails as Record<string, { url?: string }>;
						return {
							id: contentDetails?.videoId || '',
							videoId: contentDetails?.videoId || '',
							title: String(snippet?.title || 'Untitled'),
							description: String(snippet?.description || ''),
							thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || '',
							publishedAt: String(snippet?.publishedAt || new Date().toISOString()),
							category: detectCategory(String(snippet?.title || ''))
						};
					});

					return respondJSON({
						isDemo: false,
						videos,
						count: videos.length,
						nextPageToken: videosDataObj.nextPageToken || null,
						totalResults: videosDataObj.pageInfo?.totalResults || videos.length,
						hasSecretBinding
					});
				} catch (error) {
					const limit = parseInt(maxResults, 10);
					return respondJSON({
						isDemo: true,
						videos: DEMO_VIDEOS.slice(0, isNaN(limit) ? 12 : minVal(limit, DEMO_VIDEOS.length)),
						count: DEMO_VIDEOS.length,
						error: String(error),
						hasSecretBinding
					});
				}
			}

			if (path === '/api/search') {
				const query = url.searchParams.get('q');
				if (!query) return respondJSON({ error: 'Query parameter required', results: [] }, 400);

				try {
					const searchUrl = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=' + channelId + '&q=' + encodeURIComponent(query) + '&maxResults=10&key=' + apiKey;
					const searchResp = await fetch(searchUrl);
					const searchData = await searchResp.json() as Record<string, unknown>;
					const searchDataObj = searchData as { error?: { message?: string }; items?: Array<Record<string, unknown>> };

					if (searchDataObj.error) throw new Error((searchDataObj.error as { message?: string }).message || 'YouTube API error');

					const results = (searchDataObj.items || []).map((item: Record<string, unknown>) => {
						const id = item.id as Record<string, string>;
						const snippet = item.snippet as Record<string, unknown>;
						const thumbnails = snippet?.thumbnails as Record<string, { url?: string }>;
						return {
							id: id?.videoId || '',
							title: String(snippet?.title || 'Untitled'),
							description: String(snippet?.description || ''),
							thumbnail: thumbnails?.high?.url || thumbnails?.default?.url || '',
							publishedAt: String(snippet?.publishedAt || new Date().toISOString())
						};
					});

					return respondJSON({ isDemo: false, results, hasSecretBinding });
				} catch (error) {
					return respondJSON({ error: String(error), isDemo: true, results: [] }, 500);
				}
			}

			return respondJSON({
				error: 'Not found',
				endpoints: ['/', '/api/channel', '/api/videos', '/api/search']
			}, 404);
		} catch (error) {
			return respondJSON({
				error: 'Internal server error',
				message: String(error),
				isDemo: true,
				videos: DEMO_VIDEOS
			}, 500);
		}
	}
} satisfies ExportedHandler<Env>;
