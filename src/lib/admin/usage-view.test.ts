import { REMINDERS_7, USAGE_7 } from '#lib/admin/fixtures/usage.js';
import { describe, expect, it, vi } from 'vitest';
import { DAYS_KEY, gateRows, readDays, reminderBlocks, saveDays, sectionBars } from './usage-view';

const store = (v: string | null) => ({
	getItem: vi.fn(() => v),
	setItem: vi.fn()
});

const broken = () => ({
	getItem: vi.fn(() => {
		throw new Error('denied');
	}),
	setItem: vi.fn(() => {
		throw new Error('denied');
	})
});

describe('usage range storage', () => {
	it('Given_Stored30_Then_30', () => {
		const s = store('30');
		expect(readDays(s)).toBe(30);
		expect(s.getItem).toHaveBeenCalledWith('chaiyo:usage-days');
	});

	it('Given_Stored7_Then_7', () => expect(readDays(store('7'))).toBe(7));

	it('Given_Missing_Then_7', () => expect(readDays(store(null))).toBe(7));

	it('Given_Junk_Then_7', () => expect(readDays(store('x'))).toBe(7));

	it('Given_GetItemThrows_Then_7', () => expect(readDays(broken())).toBe(7));

	it('Given_Save30_Then_KeyIs30', () => {
		const s = store(null);
		saveDays(s, 30);
		expect(DAYS_KEY).toBe('chaiyo:usage-days');
		expect(s.setItem).toHaveBeenCalledWith('chaiyo:usage-days', '30');
	});

	it('Given_SetItemThrows_When_Save30_Then_ReadIs30', async () => {
		vi.resetModules();
		const fresh = await import('./usage-view');
		fresh.saveDays(broken(), 30);
		expect(fresh.readDays(store('7'))).toBe(30);
	});

	it('Given_SavedOk_When_StoreChangesElsewhere_Then_ReadsStore', async () => {
		vi.resetModules();
		const fresh = await import('./usage-view');
		fresh.saveDays(store(null), 7);
		expect(fresh.readDays(store('30'))).toBe(30);
	});

	it('Given_FailedThenOkSave_Then_ReadsStore', async () => {
		vi.resetModules();
		const fresh = await import('./usage-view');
		fresh.saveDays(broken(), 30);
		fresh.saveDays(store(null), 7);
		expect(fresh.readDays(store('7'))).toBe(7);
	});

	it('Given_SetItemThrows_Then_NoThrow', async () => {
		vi.resetModules();
		const { saveDays } = await import('./usage-view');
		const s = broken();
		expect(() => saveDays(s, 7)).not.toThrow();
		expect(s.setItem).toHaveBeenCalledWith('chaiyo:usage-days', '7');
	});
});

const bars = (lesson: string, started: number, sections: Record<string, number>) =>
	sectionBars({ lesson, started, sections }).map((b) => [b.label, b.n, b.width]);

describe('usage view model', () => {
	it('Given_Gates7_Then_Bai0_11_2_2over11_AndBai1_9_4_4over9', () => {
		expect(gateRows(USAGE_7.gates)).toEqual([
			{ label: 'Bài 0', runs: 11, fails: 2, ratio: '2/11' },
			{ label: 'Bài 1', runs: 9, fails: 4, ratio: '4/9' }
		]);
	});

	it('Given_H101At7_Then_SevenBarsInOrderWithCountsAndWidths', () => {
		expect(sectionBars(USAGE_7.dropoff[0]).map((b) => [b.id, b.label, b.n, b.width])).toEqual([
			['warmup', 'Khởi động', 14, 100],
			['words', 'Từ mới', 14, 100],
			['grammar', 'Ngữ pháp', 13, 93],
			['dialogue', 'Hội thoại', 12, 86],
			['listenSpeak', 'Nghe', 12, 86],
			['writing', 'Luyện viết', 11, 79],
			['gate', 'Kiểm tra', 11, 79]
		]);
	});

	it('Given_MissingWriting_Then_ZeroBarZeroWidth', () => {
		const out = bars('h1-01', 4, { warmup: 4, words: 3, grammar: 2, dialogue: 1, listenSpeak: 1 });
		expect(out.slice(-2)).toEqual([
			['Luyện viết', 0, 0],
			['Kiểm tra', 0, 0]
		]);
		expect(out).toHaveLength(7);
	});

	it('Given_H301_Then_DocBetweenHoiThoaiAndNghe', () => {
		expect(bars('h3-01', 2, { warmup: 2 }).map((b) => b[0])).toEqual([
			'Khởi động',
			'Từ mới',
			'Ngữ pháp',
			'Hội thoại',
			'Đọc',
			'Nghe',
			'Luyện viết',
			'Kiểm tra'
		]);
	});

	it('Given_H000_Then_WarmupPrimerFiveGate', () => {
		expect(bars('h0-00', 5, { tones: 5, sandhi: 2 })).toEqual([
			['Khởi động', 0, 0],
			['Thanh điệu', 5, 100],
			['Vận mẫu', 0, 0],
			['Thanh mẫu', 0, 0],
			['Quy tắc viết', 0, 0],
			['Biến điệu', 2, 40],
			['Kiểm tra', 0, 0]
		]);
	});

	it('Given_UnknownKey_Then_LastWithRawId', () => {
		const out = bars('h1-01', 2, { zeta: 1, alpha: 2, gate: 1 });
		expect(out.slice(-3)).toEqual([
			['Kiểm tra', 1, 50],
			['alpha', 2, 100],
			['zeta', 1, 50]
		]);
	});

	it('Given_UnknownLesson_Then_RawIdLabel', () => {
		expect(gateRows([{ lesson: 'x9-99', runs: 1, fails: 0 }])[0].label).toBe('x9-99');
		expect(bars('x9-99', 3, { words: 2, warmup: 3 })).toEqual([
			['Khởi động', 3, 100],
			['Từ mới', 2, 67]
		]);
	});

	it('Given_StartedZero_Then_WidthZero', () => {
		expect(bars('h1-01', 0, { warmup: 0 }).every((b) => b[2] === 0)).toBe(true);
	});

	it('Given_Reminders7_Then_EmailTelegramPush_PushWidths100_43_14', () => {
		const out = reminderBlocks(REMINDERS_7);
		expect(out.map((b) => [b.channel, b.name, b.icon])).toEqual([
			['email', 'Email', 'fill-letter'],
			['telegram', 'Telegram', 'fill-plain'],
			['push', 'Thông báo đẩy', 'fill-bell']
		]);
		expect(out[2].bars).toEqual([
			{ label: 'Đã gửi', n: 7, width: 100 },
			{ label: 'Đã mở', n: 3, width: 43 },
			{ label: 'Đã học', n: 1, width: 14 }
		]);
	});

	it('Given_ShuffledChannels_Then_FixedOrder', () => {
		const shuffled = [REMINDERS_7[2], REMINDERS_7[0], REMINDERS_7[1]];
		expect(reminderBlocks(shuffled).map((b) => b.channel)).toEqual(['email', 'telegram', 'push']);
	});

	it('Given_SentZero_Then_AllWidthsZero', () => {
		const out = reminderBlocks([{ channel: 'email', sent: 0, opened: 0, studied: 0 }]);
		expect(out.map((b) => b.channel)).toEqual(['email', 'telegram', 'push']);
		expect(out.flatMap((b) => b.bars.map((x) => [x.n, x.width]))).toEqual(Array(9).fill([0, 0]));
	});
});
