import { describe, expect, it, vi } from 'vitest';
import { anthropicFromEnv, anthropicModel } from './anthropic';

const KEY = 'sk-ant-test-123';
const BODY = { model: 'claude-haiku-5-5', max_tokens: 4000 };

const answer = (status: number, json: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(json), { status }));

const ok = (stop_reason = 'end_turn') =>
	answer(200, {
		stop_reason,
		content: [
			{ type: 'thinking', thinking: '...' },
			{ type: 'text', text: '{"score":72}' }
		]
	});

const failure = async (fetch: typeof globalThis.fetch) => {
	const err = await anthropicModel({ apiKey: KEY, fetch })(BODY).catch((e: Error) => e);
	expect(err).toBeInstanceOf(Error);
	expect(String((err as Error).message)).not.toContain('sk-ant-test');
	return (err as Error).message;
};

describe('anthropicModel', () => {
	it('Given_200EndTurn_When_Call_Then_PostsAndReturnsText', async () => {
		const fetch = ok();
		expect(await anthropicModel({ apiKey: KEY, fetch })(BODY)).toBe('{"score":72}');
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://api.anthropic.com/v1/messages');
		expect(init.method).toBe('POST');
		expect(init.headers).toEqual({
			'x-api-key': KEY,
			'anthropic-version': '2023-06-01',
			'content-type': 'application/json'
		});
		expect(JSON.parse(init.body as string)).toEqual(BODY);
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	it('Given_500_Then_ThrowsStatus', async () => {
		expect(await failure(answer(500, { error: { message: KEY } }))).toBe('anthropic: 500');
	});

	it('Given_Refusal_Then_Throws', async () => {
		expect(await failure(ok('refusal'))).toBe('anthropic: refusal');
	});

	it('Given_MaxTokens_Then_Throws', async () => {
		expect(await failure(ok('max_tokens'))).toBe('anthropic: max_tokens');
	});

	it('Given_NoTextBlock_Then_Throws', async () => {
		expect(await failure(answer(200, { stop_reason: 'end_turn', content: [] }))).toBe(
			'anthropic: no text'
		);
	});

	it('Given_FetchThrowsWithKeyInMessage_Then_NetworkWithoutKey', async () => {
		const fetch = vi.fn(async () => {
			throw new Error(`boom ${KEY}`);
		});
		expect(await failure(fetch)).toBe('anthropic: network');
	});

	it('Given_BodyNotJson_Then_ThrowsWithoutKey', async () => {
		const fetch = vi.fn(async () => new Response('<html>', { status: 200 }));
		expect(await failure(fetch)).toBe('anthropic: network');
	});
});

describe('anthropicFromEnv', () => {
	it('Given_KeySet_Then_Model', () => {
		expect(anthropicFromEnv((k) => (k === 'ANTHROPIC_API_KEY' ? KEY : undefined))).toBeTypeOf(
			'function'
		);
	});

	it('Given_KeyEmpty_Then_Null', () => {
		expect(anthropicFromEnv(() => '')).toBeNull();
	});

	it('Given_KeyUnset_Then_Null', () => {
		expect(anthropicFromEnv(() => undefined)).toBeNull();
	});
});
