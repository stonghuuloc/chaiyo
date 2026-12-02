import type { Azure } from './align';

export type AzureConfig = { key: string; region: string; fetch: typeof fetch };
export type AudioType = 'audio/wav' | 'audio/ogg';
export type Az = Azure & {
	DisplayText?: string;
	NBest?: (NonNullable<Azure['NBest']>[number] & { FluencyScore?: number })[];
};

const base64Json = (value: unknown) =>
	btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))));

const contentType = (type: AudioType) =>
	type === 'audio/ogg' ? 'audio/ogg; codecs=opus' : 'audio/wav; codecs=audio/pcm; samplerate=16000';

const failure = (e: unknown) =>
	new Error(
		e instanceof DOMException && e.name === 'TimeoutError' ? 'azure timeout' : 'azure network'
	);

export async function assess(
	cfg: AzureConfig,
	audio: ArrayBuffer,
	type: AudioType,
	reference: string,
	signal?: AbortSignal
): Promise<Az> {
	let res: Response;
	try {
		res = await cfg.fetch(
			`https://${cfg.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed`,
			{
				method: 'POST',
				headers: {
					'Ocp-Apim-Subscription-Key': cfg.key,
					'Content-Type': contentType(type),
					'Pronunciation-Assessment': base64Json({
						ReferenceText: reference,
						GradingSystem: 'HundredMark',
						Granularity: reference ? 'Phoneme' : 'Word',
						Dimension: 'Comprehensive',
						EnableMiscue: reference !== ''
					})
				},
				body: audio,
				signal
			}
		);
	} catch (e) {
		throw failure(e);
	}
	if (!res.ok) throw new Error(`azure ${res.status}`);
	try {
		return (await res.json()) as Az;
	} catch (e) {
		throw e instanceof SyntaxError ? new Error('azure bad body') : failure(e);
	}
}
