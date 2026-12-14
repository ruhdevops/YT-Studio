export interface Env {
	YOUTUBE_API_KEY?: string;
	DEFAULT_CHANNEL_ID?: string;
}

const JSON_HEADERS = { "Content-Type": "application/json" };
const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function requireApiKey(env: Env): Response | null {
	if (!env.YOUTUBE_API_KEY) {
		return jsonResponse({ error: "YOUTUBE_API_KEY not configured" }, 500);
	}
	return null;
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const { pathname } = url;

		if (pathname === "/channel") {
			const keyError = requireApiKey(env);
			if (keyError) return keyError;

			const channelId =
				url.searchParams.get("id") ?? env.DEFAULT_CHANNEL_ID ?? "UCrjJP_SHUeCmqpTSHJCXkdA";
			const apiUrl = `${YT_API_BASE}/channels?part=snippet,statistics&id=${channelId}&key=${env.YOUTUBE_API_KEY}`;
			const res = await fetch(apiUrl);
			const data = await res.json();
			return jsonResponse(data);
		}

		if (pathname === "/video") {
			const videoId = url.searchParams.get("id");
			if (!videoId) {
				return jsonResponse({ error: "Missing required query param: id" }, 400);
			}
			const keyError = requireApiKey(env);
			if (keyError) return keyError;

			const apiUrl = `${YT_API_BASE}/videos?part=snippet,statistics&id=${videoId}&key=${env.YOUTUBE_API_KEY}`;
			const res = await fetch(apiUrl);
			const data = await res.json();
			return jsonResponse(data);
		}

		if (pathname === "/search") {
			const q = url.searchParams.get("q");
			if (!q) {
				return jsonResponse({ error: "Missing required query param: q" }, 400);
			}
			const keyError = requireApiKey(env);
			if (keyError) return keyError;

			const maxResults = url.searchParams.get("maxResults") ?? "10";
			const apiUrl = `${YT_API_BASE}/search?part=snippet&q=${encodeURIComponent(q)}&maxResults=${maxResults}&key=${env.YOUTUBE_API_KEY}`;
			const res = await fetch(apiUrl);
			const data = await res.json();
			return jsonResponse(data);
		}

		return jsonResponse({
			status: "ok",
			worker: "yt-studio-worker",
			endpoints: [
				"/channel?id=CHANNEL_ID — fetch channel snippet & statistics",
				"/video?id=VIDEO_ID — fetch video snippet & statistics",
				"/search?q=QUERY&maxResults=10 — search YouTube",
			],
		});
	},
} satisfies ExportedHandler<Env>;
