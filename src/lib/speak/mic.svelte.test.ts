import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { MicBlocked, openMic } from './mic';

class FakeContext {
	close = vi.fn(async () => {});
	createAnalyser() {
		return { fftSize: 1024, getByteTimeDomainData: () => {} };
	}
	createMediaStreamSource() {
		return { connect: () => {} };
	}
}

class FakeRecorder {
	static made: FakeRecorder[] = [];
	state: 'inactive' | 'recording' = 'inactive';
	mimeType = 'audio/webm';
	ondataavailable: ((e: { data: Blob }) => void) | null = null;
	onstop: (() => void) | null = null;
	constructor(readonly stream: unknown) {
		FakeRecorder.made.push(this);
	}
	start() {
		this.state = 'recording';
	}
	stop() {
		this.state = 'inactive';
		this.ondataavailable?.({ data: new Blob(['b']) });
		this.onstop?.();
	}
}

let track: { stop: Mock };

beforeEach(() => {
	FakeRecorder.made = [];
	track = { stop: vi.fn() };
	vi.stubGlobal('AudioContext', FakeContext);
	vi.stubGlobal('MediaRecorder', FakeRecorder);
	Object.defineProperty(navigator, 'mediaDevices', {
		configurable: true,
		value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) }
	});
});

afterEach(() => vi.unstubAllGlobals());

describe('openMic', () => {
	it('Given_Record_When_Stop_Then_OneBlobFromChunks', async () => {
		// Arrange
		const mic = await openMic({ record: true });
		const rec = FakeRecorder.made[0];
		rec.ondataavailable!({ data: new Blob(['a']) });

		// Act
		const blob = await mic.stop();

		// Assert
		expect(rec.state).toBe('inactive');
		expect(blob!.type).toBe('audio/webm');
		expect(await blob!.text()).toBe('ab');
	});

	it('Given_Stopped_When_StopAgain_Then_Null', async () => {
		// Arrange
		const mic = await openMic({ record: true });
		await mic.stop();

		// Act / Assert
		expect(await mic.stop()).toBeNull();
	});

	it('Given_RecorderInactive_When_Stop_Then_NullWithoutOnstop', async () => {
		// Arrange
		const mic = await openMic({ record: true });
		const rec = FakeRecorder.made[0];
		rec.state = 'inactive';
		const stop = vi.spyOn(rec, 'stop');

		// Act / Assert
		expect(await mic.stop()).toBeNull();
		expect(stop).not.toHaveBeenCalled();
	});

	it('Given_NoMediaRecorder_When_OpenRecord_Then_MicBlockedAndTracksStopped', async () => {
		// Arrange
		vi.stubGlobal('MediaRecorder', undefined);

		// Act / Assert
		await expect(openMic({ record: true })).rejects.toBeInstanceOf(MicBlocked);
		expect(track.stop).toHaveBeenCalledTimes(1);
	});

	it('Given_NoRecord_When_Open_Then_NoRecorderCreated', async () => {
		// Act
		const mic = await openMic();

		// Assert
		expect(FakeRecorder.made).toHaveLength(0);
		expect(await mic.stop()).toBeNull();
	});
});
