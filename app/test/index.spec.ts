import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

describe("YTStudio Worker", () => {
	it("health endpoint returns healthy status (unit style)", async () => {
		const request = new IncomingRequest("http://localhost/");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.status).toBe("healthy");
		expect(body.worker).toBe("ytstudio");
		expect(Array.isArray(body.endpoints)).toBe(true);
	});

	it("health endpoint responds via SELF (integration style)", async () => {
		const response = await SELF.fetch("http://localhost/health");
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.status).toBe("healthy");
	});

	it("OPTIONS returns 204 with CORS headers", async () => {
		const request = new IncomingRequest("http://localhost/api/videos", { method: "OPTIONS" });
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(204);
		expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
	});

	it("/api/videos returns demo videos when no API key is set", async () => {
		const request = new IncomingRequest("http://localhost/api/videos");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, { ...env, YOUTUBE_API_KEY: undefined }, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.videos)).toBe(true);
		expect(body.videos.length).toBeGreaterThan(0);
	});

	it("/api/channel returns demo fallback when no API key is set", async () => {
		const request = new IncomingRequest("http://localhost/api/channel");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, { ...env, YOUTUBE_API_KEY: undefined }, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.isDemo).toBe(true);
		expect(body.channel).toBeDefined();
	});

	it("/api/search returns 400 when query param is missing", async () => {
		const request = new IncomingRequest("http://localhost/api/search");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, { ...env, YOUTUBE_API_KEY: undefined }, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
		const body = await response.json() as any;
		expect(body.error).toBeDefined();
	});

	it("unknown route returns 404", async () => {
		const request = new IncomingRequest("http://localhost/does-not-exist");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(404);
	});
});
