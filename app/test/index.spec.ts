import {
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

describe("yt-studio-worker", () => {
	it("root path returns API info (unit style)", async () => {
		const request = new IncomingRequest("http://example.com/");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as Record<string, unknown>;
		expect(body.status).toBe("ok");
		expect(body.worker).toBe("yt-studio-worker");
		expect(Array.isArray(body.endpoints)).toBe(true);
	});

	it("root path returns API info (integration style)", async () => {
		const response = await SELF.fetch("https://example.com/");
		expect(response.status).toBe(200);
		const body = await response.json() as Record<string, unknown>;
		expect(body.status).toBe("ok");
	});

	it("/channel returns error when YOUTUBE_API_KEY is not set", async () => {
		const request = new IncomingRequest("http://example.com/channel?id=test");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(500);
		const body = await response.json() as Record<string, unknown>;
		expect(body.error).toBe("YOUTUBE_API_KEY not configured");
	});

	it("/video returns 400 when no video id provided", async () => {
		const request = new IncomingRequest("http://example.com/video");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
		const body = await response.json() as Record<string, unknown>;
		expect(body.error).toBe("Missing required query param: id");
	});

	it("/search returns 400 when no query provided", async () => {
		const request = new IncomingRequest("http://example.com/search");
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, {}, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
		const body = await response.json() as Record<string, unknown>;
		expect(body.error).toBe("Missing required query param: q");
	});
});
