/**
 * YT Studio Cloudflare Worker — YouTube API v3 integration
 * Channel: UCrjJP_SHUeCmqpTSHJCXkdA (Ruh Al Tarikh)
 * Endpoints: GET /, /api/channel, /api/videos, /api/search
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
	category: string;
}

const DEMO_VIDEOS: Video[] = [
	{
		id: "Zzcdtm7Il9U",
		videoId: "Zzcdtm7Il9U",
		title: "The hidden wall of Dhul-Qarnayn explained",
		description: "Deep dive into the archeological and scriptural evidence of the wall.",
		thumbnail: "https://i.ytimg.com/vi/Zzcdtm7Il9U/hqdefault.jpg",
		publishedAt: "2024-01-15T10:00:00Z",
		category: "history",
	},
	{
		id: "dQw4w9WgXcQ",
		videoId: "dQw4w9WgXcQ",
		title: "Islamic History: The Umayyad Dynasty",
		description: "Tracing the rise and fall of the first major Islamic caliphate.",
		thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
		publishedAt: "2024-01-10T00:00:00Z",
		category: "history",
	},
	{
		id: "jNQXAC9IVRw",
		videoId: "jNQXAC9IVRw",
		title: "Prophecy and End Times in Islamic Tradition",
		description: "Examine the prophetic narratives of the Quran and their interpretations.",
		thumbnail: "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
		publishedAt: "2024-01-08T00:00:00Z",
		category: "prophecy",
	},
];

const DEFAULT_CHANNEL_ID = "UCrjJP_SHUeCmqpTSHJCXkdA";

function detectCategory(title: string): string {
	const t = title.toLowerCase();
	const map: Record<string, string[]> = {
		quran: ["quran", "surah", "ayah", "tafsir", "quranic"],
		prophecy: ["prophecy", "dajjal", "gog", "magog", "end times"],
		discussion: ["discussion", "podcast", "debate", "interview"],
		educational: ["guide", "explained", "documentary", "lesson", "education"],
		history: ["history", "empire", "caliph", "war", "civilization", "ottoman", "crusade"],
	};
	for (const [cat, terms] of Object.entries(map)) {
		if (terms.some((term) => t.includes(term))) return cat;
	}
	return "history";
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const channelId = env.CHANNEL_ID ?? DEFAULT_CHANNEL_ID;
		const apiKey = env.YOUTUBE_API_KEY ?? "";
		const hasApiKey = !!env.YOUTUBE_API_KEY;

		const corsHeaders = {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type",
		};

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: corsHeaders });
		}

		const respondJSON = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
			new Response(JSON.stringify(data), {
				status,
				headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
			});

		const path = url.pathname;

		if (path === "/" || path === "/health") {
			return respondJSON({
				status: "healthy",
				worker: "ytstudio-app",
				timestamp: new Date().toISOString(),
				channel: channelId,
				environment: env.ENVIRONMENT ?? "development",
				hasApiKey,
				endpoints: ["/", "/api/channel", "/api/videos", "/api/search"],
			});
		}

		if (path === "/api/channel") {
			if (!apiKey) {
				return respondJSON({
					isDemo: true,
					channel: { id: channelId, title: "Ruh Al Tarikh", url: `https://www.youtube.com/channel/${channelId}` },
				});
			}
			try {
				const res = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
				);
				const data = (await res.json()) as { error?: { message: string }; items?: unknown[] };
				if (data.error) throw new Error(data.error.message);
				const item = (data.items ?? [])[0] as {
					id: string;
					snippet: { title: string; description: string; thumbnails: { high?: { url: string }; default?: { url: string } } };
					statistics: { subscriberCount: string; viewCount: string; videoCount: string };
				};
				if (!item) throw new Error("Channel not found");
				return respondJSON({
					isDemo: false,
					channel: {
						id: item.id,
						title: item.snippet.title,
						description: item.snippet.description,
						thumbnail: item.snippet.thumbnails.high?.url ?? item.snippet.thumbnails.default?.url ?? "",
						subscribers: item.statistics.subscriberCount,
						views: item.statistics.viewCount,
						videos: parseInt(item.statistics.videoCount, 10),
						url: `https://www.youtube.com/channel/${item.id}`,
					},
				}, 200, { "Cache-Control": "public, max-age=600" });
			} catch (err) {
				return respondJSON({ isDemo: true, error: String(err), channel: { id: channelId } });
			}
		}

		if (path === "/api/videos") {
			const maxResults = url.searchParams.get("maxResults") ?? "12";
			const pageToken = url.searchParams.get("pageToken") ?? "";
			if (!apiKey) {
				return respondJSON({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length });
			}
			try {
				const chRes = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const chData = (await chRes.json()) as {
					error?: { message: string };
					items?: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }>;
				};
				if (chData.error) throw new Error(chData.error.message);
				const uploadsId = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const ptParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "";
				const plRes = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const plData = (await plRes.json()) as {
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
				if (plData.error) throw new Error(plData.error.message);

				const videos: Video[] = (plData.items ?? []).map((item) => ({
					id: item.contentDetails.videoId,
					videoId: item.contentDetails.videoId,
					title: item.snippet.title,
					description: item.snippet.description,
					thumbnail: item.snippet.thumbnails.high?.url ?? item.snippet.thumbnails.default?.url ?? "",
					publishedAt: item.snippet.publishedAt,
					category: detectCategory(item.snippet.title),
				}));

				return respondJSON({
					isDemo: false,
					videos,
					count: videos.length,
					nextPageToken: plData.nextPageToken ?? null,
					totalResults: plData.pageInfo?.totalResults ?? videos.length,
				}, 200, { "Cache-Control": "public, max-age=600" });
			} catch (err) {
				return respondJSON({ isDemo: true, videos: DEMO_VIDEOS, count: DEMO_VIDEOS.length, error: String(err) });
			}
		}

		if (path === "/api/search") {
			const query = url.searchParams.get("q");
			if (!query) return respondJSON({ error: "Missing query parameter ?q=", results: [] }, 400);
			if (!apiKey) return respondJSON({ isDemo: true, results: [] });
			try {
				const srRes = await fetch(
					`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&channelId=${channelId}&q=${encodeURIComponent(query)}&maxResults=10&key=${apiKey}`
				);
				const srData = (await srRes.json()) as {
					error?: { message: string };
					items?: Array<{
						id: { videoId: string };
						snippet: {
							title: string;
							description: string;
							publishedAt: string;
							thumbnails: { high?: { url: string }; default?: { url: string } };
						};
					}>;
				};
				if (srData.error) throw new Error(srData.error.message);
				const results = (srData.items ?? []).map((item) => ({
					id: item.id.videoId,
					title: item.snippet.title,
					description: item.snippet.description,
					thumbnail: item.snippet.thumbnails.high?.url ?? item.snippet.thumbnails.default?.url ?? "",
					publishedAt: item.snippet.publishedAt,
				}));
				return respondJSON({ isDemo: false, results }, 200, { "Cache-Control": "public, max-age=60" });
			} catch (err) {
				return respondJSON({ isDemo: true, error: String(err), results: [] }, 500);
			}
		}

		return respondJSON({ error: "Not found", endpoints: ["/", "/api/channel", "/api/videos", "/api/search"] }, 404);
	},
} satisfies ExportedHandler<Env>;
