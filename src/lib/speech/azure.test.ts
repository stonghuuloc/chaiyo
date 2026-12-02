import { describe, expect, it, vi } from 'vitest';
import { assess } from './azure';

const KEY = 'secret-azure-key-123';
const AUDIO = new TextEncoder().encode('RIFF-AUDIO').buffer;

const ok = () =>
	vi.fn<typeof globalThis.fetch>(async () => Response.json({ RecognitionStatus: 'Success' }));
const cfg = (fetch: typeof globalThis.fetch) => ({ key: KEY, region: 'southeastasia', fetch });
const sent = (fetch: ReturnType<typeof ok>) => {
	const [url, init] = fetch.mock.calls[0];
	return { url: String(url), init: init!, headers: init!.headers as Record<string, string> };
};
const header = (fetch: ReturnType<typeof ok>) =>
	JSON.parse(
		new TextDecoder().decode(
			Uint8Array.from(atob(sent(fetch).headers['Pronunciation-Assessment']), (c) => c.charCodeAt(0))
		)
	);

describe('assess', () => {
	it('Given_EmptyReference_When_Assess_Then_HeaderDecodesReferenceEmptyNoMiscue', async () => {
		const fetch = ok();
		await assess(cfg(fetch), AUDIO, 'audio/wav', '');
		expect(header(fetch)).toEqual({
			ReferenceText: '',
			GradingSystem: 'HundredMark',
			Granularity: 'Word',
			Dimension: 'Comprehensive',
			EnableMiscue: false
		});
	});

	it('Given_Hanzi_When_Assess_Then_SameHeaderAsChy57', async () => {
		const fetch = ok();
		await assess(cfg(fetch), AUDIO, 'audio/wav', '没关系');
		expect(header(fetch)).toEqual({
			ReferenceText: '没关系',
			GradingSystem: 'HundredMark',
			Granularity: 'Phoneme',
			Dimension: 'Comprehensive',
			EnableMiscue: true
		});
	});

	it('Given_Wav_Then_UrlRegionZhCnDetailedAndPcmContentType', async () => {
		const fetch = ok();
		await assess(cfg(fetch), AUDIO, 'audio/wav', '');
		const { url, init, headers } = sent(fetch);
		expect(url).toBe(
			'https://southeastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed'
		);
		expect(init.method).toBe('POST');
		expect(init.body).toBe(AUDIO);
		expect(headers['Ocp-Apim-Subscription-Key']).toBe(KEY);
		expect(headers['Content-Type']).toBe('audio/wav; codecs=audio/pcm; samplerate=16000');
	});

	it('Given_Ogg_Then_OpusContentType', async () => {
		const fetch = ok();
		await assess(cfg(fetch), AUDIO, 'audio/ogg', '');
		expect(sent(fetch).headers['Content-Type']).toBe('audio/ogg; codecs=opus');
	});

	it('Given_Signal_Then_PassedToFetch', async () => {
		const fetch = ok();
		const signal = new AbortController().signal;
		await assess(cfg(fetch), AUDIO, 'audio/wav', '', signal);
		expect(sent(fetch).init.signal).toBe(signal);
	});

	it('Given_Success_Then_ReturnsParsedJson', async () => {
		const fetch = ok();
		expect(await assess(cfg(fetch), AUDIO, 'audio/wav', '')).toEqual({
			RecognitionStatus: 'Success'
		});
	});

	it('Given_500_Then_ThrowsAzure500WithoutKey', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(KEY, { status: 500 }));
		const err = await assess(cfg(fetch), AUDIO, 'audio/wav', '').catch((e: Error) => e);
		expect((err as Error).message).toBe('azure 500');
		expect(String(err)).not.toContain(KEY);
	});

	it('Given_FetchThrows_Then_AzureNetwork', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => {
			throw new TypeError('offline');
		});
		await expect(assess(cfg(fetch), AUDIO, 'audio/wav', '')).rejects.toThrow('azure network');
	});

	it('Given_Timeout_Then_AzureTimeout', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => {
			throw new DOMException('t', 'TimeoutError');
		});
		await expect(assess(cfg(fetch), AUDIO, 'audio/wav', '')).rejects.toThrow('azure timeout');
	});

	it('Given_Html200_Then_AzureBadBody', async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('<html>'));
		await expect(assess(cfg(fetch), AUDIO, 'audio/wav', '')).rejects.toThrow('azure bad body');
	});
});
