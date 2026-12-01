import { describe, expect, it, vi } from 'vitest';
import { handleSpeech } from './handler';

const NOW = new Date('2026-12-01T10:00:00Z');
const KEY = 'secret-azure-key-123';
const cors = (r: Response) => r.headers.get('access-control-allow-origin');

const deps = (o: { fetch?: typeof fetch; uid?: string | null; key?: string } = {}) => ({
	uid: async () => (o.uid === undefined ? 'learner-1' : o.uid),
	key: 'key' in o ? o.key : KEY,
	region: 'southeastasia',
	fetch: o.fetch ?? vi.fn<typeof fetch>(),
	now: () => NOW
});

const tokenReq = () =>
	new Request('http://x/functions/v1/speech/token', {
		method: 'POST',
		headers: { authorization: 'Bearer jwt' }
	});

describe('handleSpeech token', () => {
	it('Given_Options_When_Handle_Then_204Cors', async () => {
		const res = await handleSpeech(
			new Request('http://x/functions/v1/speech', { method: 'OPTIONS' }),
			deps({ uid: null })
		);
		expect(res.status).toBe(204);
		expect(cors(res)).toBe('*');
		expect(res.headers.get('access-control-allow-headers')).toBe(
			'authorization, x-client-info, apikey, content-type'
		);
	});

	it('Given_NoUser_When_Token_Then_401', async () => {
		const res = await handleSpeech(tokenReq(), deps({ uid: null }));
		expect(res.status).toBe(401);
		expect(cors(res)).toBe('*');
	});

	it('Given_NoKey_When_Token_Then_503NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const res = await handleSpeech(tokenReq(), deps({ key: undefined, fetch }));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: 'speech not configured' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_AzureOk_When_Token_Then_TokenRegionExpiry', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('tok'));
		const res = await handleSpeech(tokenReq(), deps({ fetch }));
		const body = await res.json();
		expect(res.status).toBe(200);
		expect(body).toEqual({
			token: 'tok',
			region: 'southeastasia',
			expiresAt: '2026-12-01T10:09:00.000Z'
		});
		expect(JSON.stringify(body)).not.toContain(KEY);
		expect(fetch).toHaveBeenCalledTimes(1);
		const [url, init] = fetch.mock.calls[0];
		expect(url).toBe('https://southeastasia.api.cognitive.microsoft.com/sts/v1.0/issueToken');
		expect(init?.method).toBe('POST');
		expect(new Headers(init?.headers).get('Ocp-Apim-Subscription-Key')).toBe(KEY);
	});

	it('Given_Azure401_When_Token_Then_502', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(
			async () => new Response(`bad ${KEY}`, { status: 401 })
		);
		const res = await handleSpeech(tokenReq(), deps({ fetch }));
		const text = await res.text();
		expect(res.status).toBe(502);
		expect(JSON.parse(text)).toEqual({ error: 'azure 401' });
		expect(text).not.toContain(KEY);
	});

	it('Given_FetchThrows_When_Token_Then_502', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => {
			throw new TypeError(`connect failed ${KEY}`);
		});
		const res = await handleSpeech(tokenReq(), deps({ fetch }));
		const text = await res.text();
		expect(res.status).toBe(502);
		expect(JSON.parse(text)).toEqual({ error: 'azure network' });
		expect(text).not.toContain(KEY);
	});
});
