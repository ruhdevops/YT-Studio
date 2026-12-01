import { env, createExecutionContext, waitOnExecutionContext, SELF } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import worker from '../src/index';

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

describe('YT-Studio YouTube Worker', () => {
	it('health endpoint returns healthy status (unit style)', async () => {
		const request = new IncomingRequest('http://example.com/');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as { status: string; worker: string };
		expect(body.status).toBe('healthy');
		expect(body.worker).toBe('ytstudio');
	});

	it('health endpoint returns healthy status (integration style)', async () => {
		const response = await SELF.fetch('https://example.com/');
		expect(response.status).toBe(200);
		const body = await response.json() as { status: string };
		expect(body.status).toBe('healthy');
	});

	it('/api/videos returns demo videos when no API key is set', async () => {
		const request = new IncomingRequest('http://example.com/api/videos');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as { isDemo: boolean; videos: unknown[] };
		expect(body.isDemo).toBe(true);
		expect(Array.isArray(body.videos)).toBe(true);
		expect(body.videos.length).toBeGreaterThan(0);
	});

	it('/api/channel returns demo channel when no API key is set', async () => {
		const request = new IncomingRequest('http://example.com/api/channel');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(200);
		const body = await response.json() as { isDemo: boolean; channel: { id: string } };
		expect(body.isDemo).toBe(true);
		expect(body.channel.id).toBe('UCrjJP_SHUeCmqpTSHJCXkdA');
	});

	it('/api/search returns 400 when no query param', async () => {
		const request = new IncomingRequest('http://example.com/api/search');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(400);
	});

	it('unknown path returns 404', async () => {
		const request = new IncomingRequest('http://example.com/unknown');
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		await waitOnExecutionContext(ctx);
		expect(response.status).toBe(404);
	});
});
