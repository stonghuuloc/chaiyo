import { describe, expect, it, vi } from 'vitest';
import { handleSpeech } from './handler';
import meiguanxi from './fixtures/azure-meiguanxi.json';
import { concatAt, flat, glide, RATE, tone, wavBytes } from './fixtures/synth';

const KEY = 'secret-azure-key-123';
const cors = (r: Response) => r.headers.get('access-control-allow-origin');

const deps = (o: { fetch?: typeof fetch; uid?: string | null; key?: string } = {}) => ({
	uid: async () => (o.uid === undefined ? 'learner-1' : o.uid),
	key: 'key' in o ? o.key : KEY,
	region: 'southeastasia',
	fetch: o.fetch ?? vi.fn<typeof fetch>()
});

const AUDIO_MARK = 'RIFF-AUDIO-MARKER';
const form = (fields: { audio?: File; hanzi?: string; pinyin?: string }) => {
	const fd = new FormData();
	if (fields.audio) fd.set('audio', fields.audio);
	if (fields.hanzi !== undefined) fd.set('hanzi', fields.hanzi);
	if (fields.pinyin !== undefined) fd.set('pinyin', fields.pinyin);
	return fd;
};
const wav = (bytes: BlobPart = AUDIO_MARK, type = 'audio/wav') =>
	new File([bytes], 'a.wav', { type });
const scoreReq = async (fd: FormData, length?: string) => {
	const encoded = new Response(fd);
	const body = new Uint8Array(await encoded.arrayBuffer());
	return new Request('http://x/functions/v1/speech', {
		method: 'POST',
		body,
		headers: {
			authorization: 'Bearer jwt',
			'content-type': encoded.headers.get('content-type')!,
			...(length === 'none' ? {} : { 'content-length': length ?? String(body.length) })
		}
	});
};
const valid = () => form({ audio: wav(), hanzi: '没关系。', pinyin: 'méi guānxi' });
const azureOk = (body: unknown) => vi.fn<typeof globalThis.fetch>(async () => Response.json(body));

describe('handleSpeech routing', () => {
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

	it('Given_NoKey_When_Score_Then_503NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const res = await handleSpeech(await scoreReq(valid()), deps({ key: undefined, fetch }));
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ error: 'speech not configured' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_TokenPath_When_Post_Then_404NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('tok'));
		const res = await handleSpeech(
			new Request('http://x/functions/v1/speech/token', {
				method: 'POST',
				headers: { authorization: 'Bearer jwt' }
			}),
			deps({ fetch })
		);
		expect(res.status).toBe(404);
		expect(cors(res)).toBe('*');
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe('handleSpeech score guard', () => {
	it('Given_ContentLengthOverCap_When_Score_Then_413FormDataNeverCalled', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const req = await scoreReq(valid(), '1114113');
		const formData = vi.spyOn(req, 'formData');
		const res = await handleSpeech(req, deps({ fetch }));
		expect(res.status).toBe(413);
		expect(formData).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_NoContentLength_When_Score_Then_411FormDataNeverCalled', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const req = await scoreReq(valid(), 'none');
		const formData = vi.spyOn(req, 'formData');
		const res = await handleSpeech(req, deps({ fetch }));
		expect(res.status).toBe(411);
		expect(formData).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_NonNumericContentLength_When_Score_Then_411FormDataNeverCalled', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const req = await scoreReq(valid(), 'abc');
		const formData = vi.spyOn(req, 'formData');
		const res = await handleSpeech(req, deps({ fetch }));
		expect(res.status).toBe(411);
		expect(formData).not.toHaveBeenCalled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_Webm_When_Score_Then_415NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({
			audio: wav(AUDIO_MARK, 'audio/webm'),
			hanzi: '没关系',
			pinyin: 'méi guānxi'
		});
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(415);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_1048577Bytes_When_Score_Then_413NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({
			audio: wav(new Uint8Array(1_048_577)),
			hanzi: '没关系',
			pinyin: 'méi guānxi'
		});
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(413);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_NoHanzi_When_Score_Then_400NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({ audio: wav(), pinyin: 'méi guānxi' });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'bad request' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_Hanzi201Chars_When_Score_Then_400NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({ audio: wav(), hanzi: '没'.repeat(201), pinyin: 'méi guānxi' });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'bad request' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_Pinyin201Chars_When_Score_Then_400NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({ audio: wav(), hanzi: '没关系', pinyin: 'a'.repeat(201) });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'bad request' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_Hanzi200Chars_When_Score_Then_PassesLengthGuard', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({ audio: wav(), hanzi: '没'.repeat(200), pinyin: 'méi guānxi' });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(await res.json()).toEqual({ error: 'unaligned' });
	});

	it('Given_NoAudio_When_Score_Then_400NoFetch', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const fd = form({ hanzi: '没关系', pinyin: 'méi guānxi' });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(400);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_NotForm_When_Score_Then_400', async () => {
		const res = await handleSpeech(
			new Request('http://x/functions/v1/speech', {
				method: 'POST',
				body: '{}',
				headers: { 'content-type': 'application/json', 'content-length': '2' }
			}),
			deps()
		);
		expect(res.status).toBe(400);
	});

	it('Given_Get_When_Handle_Then_405', async () => {
		const res = await handleSpeech(new Request('http://x/functions/v1/speech'), deps());
		expect(res.status).toBe(405);
	});

	it('Given_NoUser_When_Score_Then_401', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>();
		const res = await handleSpeech(await scoreReq(valid()), deps({ uid: null, fetch }));
		expect(res.status).toBe(401);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_ValidWav_When_Score_Then_OneFetchAndNoAudioInBody', async () => {
		const fetch = azureOk(meiguanxi);
		const d = deps({ fetch });
		const res = await handleSpeech(await scoreReq(valid()), d);
		const text = await res.text();
		expect(Object.keys(d)).toEqual(['uid', 'key', 'region', 'fetch']);
		expect(res.status).toBe(200);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(new TextDecoder().decode(fetch.mock.calls[0][1]?.body as ArrayBuffer)).toBe(AUDIO_MARK);
		expect(text).not.toContain(AUDIO_MARK);
		expect(text).not.toContain(KEY);
	});
});

const decodeAssessment = (h: string) =>
	JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(h), (c) => c.charCodeAt(0))));
const sentHeaders = (fetch: ReturnType<typeof azureOk>) =>
	new Headers(fetch.mock.calls[0][1]?.headers);

describe('handleSpeech score azure', () => {
	it('Given_MeiGuanxi_When_Score_Then_200SyllablesScore100', async () => {
		const fetch = azureOk(meiguanxi);
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true, tone: { expected: 2, heard: null, match: null } },
				{ hanzi: '关', syl: 'guān', ok: true, tone: { expected: 1, heard: null, match: null } },
				{ hanzi: '系', syl: 'xi', ok: true, tone: { expected: 5, heard: null, match: null } }
			],
			score: 100
		});
		expect(fetch.mock.calls[0][0]).toBe(
			'https://southeastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed'
		);
	});

	it('Given_MeiGuanxi_When_Score_Then_HeaderDecodesToSpecJson', async () => {
		const fetch = azureOk(meiguanxi);
		await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		const h = sentHeaders(fetch);
		expect(decodeAssessment(h.get('Pronunciation-Assessment')!)).toEqual({
			ReferenceText: '没关系',
			GradingSystem: 'HundredMark',
			Granularity: 'Phoneme',
			Dimension: 'Comprehensive',
			EnableMiscue: true
		});
		expect(h.get('Content-Type')).toBe('audio/wav; codecs=audio/pcm; samplerate=16000');
		expect(h.get('Ocp-Apim-Subscription-Key')).toBe(KEY);
	});

	it('Given_Ogg_When_Score_Then_OpusContentType', async () => {
		const fetch = azureOk(meiguanxi);
		const fd = form({
			audio: wav(AUDIO_MARK, 'audio/ogg'),
			hanzi: '没关系',
			pinyin: 'méi guānxi'
		});
		await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(sentHeaders(fetch).get('Content-Type')).toBe('audio/ogg; codecs=opus');
	});

	it('Given_Unaligned_When_Score_Then_400NoFetch', async () => {
		const fetch = azureOk(meiguanxi);
		const fd = form({ audio: wav(), hanzi: '没关系', pinyin: 'méi guān' });
		const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: 'unaligned' });
		expect(fetch).not.toHaveBeenCalled();
	});

	it('Given_Azure500_When_Score_Then_502', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('', { status: 500 }));
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: 'azure 500' });
	});

	it('Given_AzureNeverAnswers_When_Score_Then_502AfterTimeout', async () => {
		const timer = new AbortController();
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timer.signal);
		const fetch = vi.fn<typeof globalThis.fetch>(
			(_url, init) =>
				new Promise((_resolve, reject) =>
					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				)
		);
		const pending = handleSpeech(await scoreReq(valid()), deps({ fetch }));
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		timer.abort(new DOMException('timed out', 'TimeoutError'));
		const res = await pending;
		expect(timeout).toHaveBeenCalledWith(10_000);
		timeout.mockRestore();
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({ error: 'azure timeout' });
	});

	it('Given_Azure200Html_When_Score_Then_502BadBodyNotEchoed', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(
			async () => new Response(`<html>${KEY}</html>`, { status: 200 })
		);
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		const text = await res.text();
		expect(res.status).toBe(502);
		expect(JSON.parse(text)).toEqual({ error: 'azure bad body' });
		expect(text).not.toContain('html');
	});

	it('Given_Azure401WithBody_When_Score_Then_502NoBodyEchoed', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(
			async () => new Response(`bad ${KEY}`, { status: 401 })
		);
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		const text = await res.text();
		expect(res.status).toBe(502);
		expect(JSON.parse(text)).toEqual({ error: 'azure 401' });
		expect(text).not.toContain(KEY);
	});

	it('Given_FetchThrows_When_Score_Then_502Network', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => {
			throw new TypeError(`connect failed ${KEY}`);
		});
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		const text = await res.text();
		expect(res.status).toBe(502);
		expect(JSON.parse(text)).toEqual({ error: 'azure network' });
		expect(text).not.toContain(KEY);
	});

	it('Given_InitialSilence_When_Score_Then_422', async () => {
		const fetch = azureOk({ RecognitionStatus: 'InitialSilenceTimeout' });
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		expect(res.status).toBe(422);
		expect(await res.json()).toEqual({ error: 'no speech' });
	});

	it('Given_SuccessWithoutNBest_When_Score_Then_422', async () => {
		const fetch = azureOk({ RecognitionStatus: 'Success' });
		const res = await handleSpeech(await scoreReq(valid()), deps({ fetch }));
		expect(res.status).toBe(422);
	});
});

const synthMeiGuanxi = () => {
	const at = (t: number) => Math.round(t * RATE);
	return wavBytes(
		concatAt(
			[
				{ at: at(0.05), samples: tone(glide(180, 260), 0.31) },
				{ at: at(0.37), samples: tone(flat(220), 0.27) },
				{ at: at(0.65), samples: tone(glide(260, 160), 0.4) }
			],
			at(1.2)
		)
	);
};
const scoreTones = async (type: string) => {
	const fetch = azureOk(meiguanxi);
	const fd = form({ audio: wav(synthMeiGuanxi(), type), hanzi: '没关系。', pinyin: 'méi guānxi' });
	const res = await handleSpeech(await scoreReq(fd), deps({ fetch }));
	return {
		fetch,
		status: res.status,
		body: (await res.json()) as { syllables: { tone: unknown }[] }
	};
};

describe('handleSpeech score tone', () => {
	it('Given_SynthWav_When_Score_Then_SyllablesCarryToneOneFetch', async () => {
		const r = await scoreTones('audio/wav');
		expect(r.status).toBe(200);
		expect(r.fetch).toHaveBeenCalledTimes(1);
		expect(r.body.syllables.map((s) => s.tone)).toEqual([
			{ expected: 2, heard: 2, match: true },
			{ expected: 1, heard: 1, match: true },
			{ expected: 5, heard: 4, match: false }
		]);
	});

	it('Given_Ogg_When_Score_Then_200ToneHeardNull', async () => {
		const r = await scoreTones('audio/ogg');
		expect(r.status).toBe(200);
		expect(r.body.syllables.map((s) => s.tone)).toEqual([
			{ expected: 2, heard: null, match: null },
			{ expected: 1, heard: null, match: null },
			{ expected: 5, heard: null, match: null }
		]);
	});
});
