import { describe, expect, it, vi } from 'vitest';
import { opencodeFromEnv, opencodeModel, OPENCODE_MODEL } from './opencode';

const KEY = 'oc-test-123';
const SCHEMA = { type: 'object', additionalProperties: false, required: ['score'], properties: {} };
const BODY = {
	model: 'claude-haiku-5-5',
	max_tokens: 4000,
	system: 'Chấm bài.',
	output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
	messages: [{ role: 'user', content: 'Đề: 你好' }]
};

const answer = (status: number, json: unknown) =>
	vi.fn(async () => new Response(JSON.stringify(json), { status }));

const ok = (status = 'completed') =>
	answer(200, {
		status,
		output: [
			{ type: 'reasoning', summary: [] },
			{ type: 'message', content: [{ type: 'output_text', text: '{"score":72}' }] }
		]
	});

const failure = async (fetch: typeof globalThis.fetch) => {
	const err = await opencodeModel({ apiKey: KEY, fetch })(BODY).catch((e: Error) => e);
	expect(err).toBeInstanceOf(Error);
	expect(String((err as Error).message)).not.toContain(KEY);
	return (err as Error).message;
};

describe('opencodeModel', () => {
	it('Given_200Completed_When_Call_Then_MapsBodyAndReturnsText', async () => {
		const fetch = ok();
		expect(await opencodeModel({ apiKey: KEY, fetch })(BODY)).toBe('{"score":72}');
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://opencode.ai/inference/go/v1/responses');
		expect(init.method).toBe('POST');
		expect(init.headers).toMatchObject({
			Authorization: `Bearer ${KEY}`,
			'Content-Type': 'application/json'
		});
		expect(JSON.parse(init.body as string)).toEqual({
			model: OPENCODE_MODEL,
			instructions: 'Chấm bài.',
			input: BODY.messages,
			max_output_tokens: 4000,
			store: false,
			text: { format: { type: 'json_schema', name: 'grade', schema: SCHEMA, strict: true } }
		});
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	it('Given_500_Then_ThrowsStatus', async () => {
		expect(await failure(answer(500, { error: { message: KEY } }))).toBe('opencode: 500');
	});

	it('Given_Incomplete_Then_Throws', async () => {
		expect(await failure(ok('incomplete'))).toBe('opencode: incomplete');
	});

	it('Given_NoOutputText_Then_Throws', async () => {
		expect(await failure(answer(200, { status: 'completed', output: [] }))).toBe(
			'opencode: no text'
		);
	});

	it('Given_FetchThrowsWithKeyInMessage_Then_NetworkWithoutKey', async () => {
		const fetch = vi.fn(async () => {
			throw new Error(`boom ${KEY}`);
		});
		expect(await failure(fetch)).toBe('opencode: network');
	});

	it('Given_BodyNotJson_Then_ThrowsNetwork', async () => {
		const fetch = vi.fn(async () => new Response('<html>', { status: 200 }));
		expect(await failure(fetch)).toBe('opencode: network');
	});
});

describe('opencodeFromEnv', () => {
	it('Given_KeySet_Then_Model', () => {
		expect(opencodeFromEnv((k) => (k === 'OPENCODE_API_KEY' ? KEY : undefined))).toBeTypeOf(
			'function'
		);
	});

	it('Given_KeyEmpty_Then_Null', () => {
		expect(opencodeFromEnv(() => '')).toBeNull();
	});

	it('Given_KeyUnset_Then_Null', () => {
		expect(opencodeFromEnv(() => undefined)).toBeNull();
	});
});
