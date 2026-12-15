export interface Env {
	YOUTUBE_API_KEY?: string;
	CHANNEL_ID?: string;
	ENVIRONMENT?: string;
}

const CHANNEL_ID_DEFAULT = "UCrjJP_SHUeCmqpTSHJCXkdA";

const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
	});
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		if (request.method === "OPTIONS") {
			return new Response(null, { status: 204, headers: CORS_HEADERS });
		}

		const apiKey = env.YOUTUBE_API_KEY ?? "";
		const channelId = env.CHANNEL_ID ?? CHANNEL_ID_DEFAULT;

		if (url.pathname === "/" || url.pathname === "/health") {
			return json({
				status: "healthy",
				worker: "yt-studio-proxy",
				channel: channelId,
				environment: env.ENVIRONMENT ?? "development",
				hasApiKey: !!apiKey,
				endpoints: ["/health", "/api/videos", "/api/channel"],
			});
		}

		if (url.pathname === "/api/videos") {
			if (!apiKey) {
				return json({ error: "YOUTUBE_API_KEY not configured" }, 503);
			}
			try {
				const channelResp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${apiKey}`
				);
				const channelData = (await channelResp.json()) as {
					items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[];
					error?: { message: string };
				};
				if (channelData.error) throw new Error(channelData.error.message);
				const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
				if (!uploadsId) throw new Error("Uploads playlist not found");

				const maxResults = url.searchParams.get("maxResults") ?? "12";
				const pageToken = url.searchParams.get("pageToken") ?? "";
				const ptParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "";

				const listResp = await fetch(
					`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsId}&maxResults=${maxResults}${ptParam}&key=${apiKey}`
				);
				const listData = (await listResp.json()) as {
					items?: {
						contentDetails?: { videoId?: string };
						snippet?: {
							title?: string;
							description?: string;
							publishedAt?: string;
							thumbnails?: { high?: { url: string }; default?: { url: string } };
						};
					}[];
					nextPageToken?: string;
					pageInfo?: { totalResults?: number };
					error?: { message: string };
				};
				if (listData.error) throw new Error(listData.error.message);

				const videos = (listData.items ?? []).map((item) => ({
					id: item.contentDetails?.videoId ?? "",
					title: item.snippet?.title ?? "Untitled",
					description: item.snippet?.description ?? "",
					thumbnail:
						item.snippet?.thumbnails?.high?.url ??
						item.snippet?.thumbnails?.default?.url ??
						"",
					publishedAt: item.snippet?.publishedAt ?? new Date().toISOString(),
				}));

				return json({
					videos,
					count: videos.length,
					nextPageToken: listData.nextPageToken ?? null,
					totalResults: listData.pageInfo?.totalResults ?? videos.length,
				});
			} catch (err) {
				return json({ error: String(err) }, 500);
			}
		}

		if (url.pathname === "/api/channel") {
			if (!apiKey) {
				return json({ error: "YOUTUBE_API_KEY not configured" }, 503);
			}
			try {
				const resp = await fetch(
					`https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${channelId}&key=${apiKey}`
				);
				const data = (await resp.json()) as {
					items?: {
						id?: string;
						snippet?: {
							title?: string;
							description?: string;
							thumbnails?: { high?: { url: string }; default?: { url: string } };
						};
						statistics?: {
							subscriberCount?: string;
							viewCount?: string;
							videoCount?: string;
						};
					}[];
					error?: { message: string };
				};
				if (data.error) throw new Error(data.error.message);
				const ch = data.items?.[0];
				if (!ch) throw new Error("Channel not found");
				return json({
					id: ch.id ?? channelId,
					title: ch.snippet?.title ?? "",
					description: ch.snippet?.description ?? "",
					thumbnail:
						ch.snippet?.thumbnails?.high?.url ??
						ch.snippet?.thumbnails?.default?.url ??
						"",
					subscribers: ch.statistics?.subscriberCount ?? "Hidden",
					views: ch.statistics?.viewCount ?? "0",
					videos: parseInt(ch.statistics?.videoCount ?? "0", 10),
				});
			} catch (err) {
				return json({ error: String(err) }, 500);
			}
		}

		return json({ error: "Not found" }, 404);
	},
} satisfies ExportedHandler<Env>;
