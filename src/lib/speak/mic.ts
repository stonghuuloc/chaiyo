import { level } from './hold';

export class MicBlocked extends Error {}

export type Mic = {
	level: () => number;
	stop: () => Promise<Blob | null>;
	close: () => void;
};

export async function openMic({ record = false } = {}): Promise<Mic> {
	const media = navigator.mediaDevices;
	if (!media?.getUserMedia) throw new MicBlocked('no mediaDevices');

	let stream: MediaStream;
	try {
		stream = await media.getUserMedia({ audio: true });
	} catch {
		throw new MicBlocked('microphone denied');
	}

	if (record && typeof MediaRecorder !== 'function') {
		for (const track of stream.getTracks()) track.stop();
		throw new MicBlocked('no recorder');
	}

	let ctx: AudioContext | undefined;
	try {
		ctx = new AudioContext();
		const analyser = ctx.createAnalyser();
		analyser.fftSize = 1024;
		ctx.createMediaStreamSource(stream).connect(analyser);
		const buf = new Uint8Array(analyser.fftSize);
		const audio = ctx;
		const recorder = record ? new MediaRecorder(stream) : null;
		const chunks: Blob[] = [];
		if (recorder) {
			recorder.ondataavailable = (e) => chunks.push(e.data);
			recorder.start();
		}
		let closed = false;
		let stopped = false;
		return {
			level: () => {
				if (closed) return 0;
				analyser.getByteTimeDomainData(buf);
				return level(buf);
			},
			stop: () => {
				if (!recorder || stopped || recorder.state === 'inactive') {
					stopped = true;
					chunks.length = 0;
					return Promise.resolve(null);
				}
				stopped = true;
				return new Promise((resolve) => {
					recorder.onstop = () => {
						const blob = new Blob(chunks, { type: recorder.mimeType });
						chunks.length = 0;
						resolve(blob);
					};
					recorder.stop();
				});
			},
			close: () => {
				if (closed) return;
				closed = true;
				for (const track of stream.getTracks()) track.stop();
				void audio.close().catch(() => {});
			}
		};
	} catch {
		for (const track of stream.getTracks()) track.stop();
		void ctx?.close().catch(() => {});
		throw new MicBlocked('audio context');
	}
}
