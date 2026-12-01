import { REMINDERS_30, REMINDERS_7, USAGE_30, USAGE_7 } from '#lib/admin/fixtures/usage.js';
import type { ReminderRow, Usage } from '#lib/admin/usage.js';
import { invalidate } from '$app/navigation';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Page from './+page.svelte';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('#lib/supabase.js', () => ({ supabase: { rpc } }));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	snapshot: vi.fn(),
	invalidate: vi.fn()
}));

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;
const setItem = vi.fn();

const text = (e: Element | null | undefined) => e?.textContent?.replace(/\s+/g, ' ').trim();

const render = (
	days: 7 | 30 = 7,
	usage: Usage = USAGE_7,
	reminders: ReminderRow[] = REMINDERS_7
) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, {
		target,
		props: {
			data: {
				session: null,
				shell: { template: 'pushed', section: 'me' },
				days,
				usage,
				reminders
			}
		} as never
	}) as Record<string, unknown>;
	flushSync();
	const t = target;
	const part = (p: string) => t.querySelector(`[data-part=${p}]`);
	return {
		root: t,
		part,
		range: () =>
			[...t.querySelectorAll('[data-part=usage-range] button')].map((b) => [
				text(b),
				b.getAttribute('aria-pressed')
			]),
		tap: (label: string) => {
			const b = [...t.querySelectorAll<HTMLButtonElement>('[data-part=usage-range] button')].find(
				(x) => text(x) === label
			);
			b?.click();
			flushSync();
		},
		subs: () =>
			['usage-gates', 'usage-dropoff', 'usage-reminders'].map((p) =>
				text(part(p)?.querySelector('p'))
			),
		rows: (p: string) =>
			[...(part(p)?.querySelectorAll('tbody tr') ?? [])].map((r) =>
				[...r.querySelectorAll('td')].map((c) => text(c))
			),
		head: (p: string) => [...(part(p)?.querySelectorAll('th') ?? [])].map((c) => text(c)),
		bars: (root: Element | null | undefined) =>
			[...(root?.querySelectorAll('li') ?? [])].map((li) => [
				text(li.querySelector('span')),
				text(li.querySelector('b')),
				(li.querySelector('[data-part=bar] i') as HTMLElement | null)?.style.width
			])
	};
};

beforeEach(() => {
	setItem.mockReset();
	vi.mocked(invalidate).mockReset();
	vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem, removeItem: vi.fn() });
});

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	app = undefined;
	target = undefined;
	vi.unstubAllGlobals();
});

describe('admin usage page', () => {
	it('Given_Days7_Then_TitleBadgeH1Note', () => {
		const v = render();
		expect(text(v.part('top-bar')?.querySelector('span'))).toBe('Số liệu sử dụng');
		expect(text(v.part('admin-badge'))).toBe('Quản trị');
		expect(text(v.root.querySelector('h1'))).toBe('Số liệu sử dụng');
		expect(text(v.part('usage-note'))).toBe('Ít người dùng: số thô, chưa đủ để kết luận.');
	});

	it('Given_Days7_Then_SevenPressedAndSubs7NgayQua', () => {
		const v = render();
		expect(v.range()).toEqual([
			['7 ngày', 'true'],
			['30 ngày', 'false']
		]);
		expect(v.subs().every((s) => s?.includes('7 ngày qua'))).toBe(true);
	});

	it('Given_Active_Then_HomNay6_7Ngay14_30Ngay23', () => {
		const v = render();
		expect(v.head('usage-active')).toEqual(['Khoảng', 'Người học']);
		expect(v.rows('usage-active')).toEqual([
			['Hôm nay', '6'],
			['7 ngày', '14'],
			['30 ngày', '23']
		]);
	});

	it('Given_Gates7_Then_HeaderAndBai1_9_4_4over9', () => {
		const v = render();
		expect(v.head('usage-gates')).toEqual(['Bài', 'Lượt thi', 'Trượt', 'Trượt/thi']);
		expect(v.rows('usage-gates')).toEqual([
			['Bài 0', '11', '2', '2/11'],
			['Bài 1', '9', '4', '4/9']
		]);
	});

	it('Given_Dropoff7_Then_H3AndSevenBarsCountsWidths', () => {
		const v = render();
		const drop = v.part('usage-dropoff');
		expect([...(drop?.querySelectorAll('h3') ?? [])].map((h) => text(h))).toEqual([
			'Bài 1: người còn học tới từng phần',
			'Bài 2: người còn học tới từng phần'
		]);
		expect(v.bars(drop?.querySelector('[data-part=bars]'))).toEqual([
			['Khởi động', '14', '100%'],
			['Từ mới', '14', '100%'],
			['Ngữ pháp', '13', '93%'],
			['Hội thoại', '12', '86%'],
			['Nghe', '12', '86%'],
			['Luyện viết', '11', '79%'],
			['Kiểm tra', '11', '79%']
		]);
	});

	it('Given_Reminders7_Then_ThreeChannelsInOrderAndPushWidths', () => {
		const v = render();
		const chans = [...v.root.querySelectorAll('[data-part=channel]')];
		expect(chans.map((c) => text(c.querySelector('b')))).toEqual([
			'Email',
			'Telegram',
			'Thông báo đẩy'
		]);
		expect(chans.map((c) => c.querySelector('use')?.getAttribute('href'))).toEqual([
			'#i-fill-letter',
			'#i-fill-plain',
			'#i-fill-bell'
		]);
		expect(v.bars(chans[2].querySelector('[data-part=bars][data-kind=rem]'))).toEqual([
			['Đã gửi', '7', '100%'],
			['Đã mở', '3', '43%'],
			['Đã học', '1', '14%']
		]);
	});

	it('Given_Page_Then_CaveatLine', () => {
		const v = render();
		const caveat = v.part('usage-reminders')?.querySelector('[data-part=usage-caveat]');
		expect(text(caveat)).toBe(
			'“Đã mở” chỉ đếm khi người học mở link lúc đã đăng nhập trên trình duyệt đó. Một lần học được tính cho mọi kênh đã nhắc.'
		);
	});

	it('Given_Tap30_Then_KeyStoredAndInvalidateAppAdminUsage', () => {
		const v = render();
		v.tap('30 ngày');
		expect(setItem).toHaveBeenCalledWith('chaiyo:usage-days', '30');
		expect(invalidate).toHaveBeenCalledWith('app:admin-usage');
		expect(v.range()[1]).toEqual(['30 ngày', 'true']);
	});

	it('Given_TapPressed_Then_NoSaveNoInvalidate', () => {
		const v = render();
		v.tap('7 ngày');
		expect(setItem).not.toHaveBeenCalled();
		expect(invalidate).not.toHaveBeenCalled();
	});

	it('Given_Tap30ThenTap7InFlight_Then_Stored7', () => {
		const v = render();
		v.tap('30 ngày');
		v.tap('7 ngày');
		expect(setItem.mock.calls.at(-1)).toEqual(['chaiyo:usage-days', '7']);
		expect(invalidate).toHaveBeenCalledTimes(2);
		expect(v.range()).toEqual([
			['7 ngày', 'true'],
			['30 ngày', 'false']
		]);
	});

	it('Given_Days30_Then_ThirtyPressed30NgayQuaAndFigures', () => {
		const v = render(30, USAGE_30, REMINDERS_30);
		expect(v.range()).toEqual([
			['7 ngày', 'false'],
			['30 ngày', 'true']
		]);
		expect(v.subs().every((s) => s?.includes('30 ngày qua'))).toBe(true);
		expect(v.rows('usage-gates')[0]).toEqual(['Bài 0', '21', '5', '5/21']);
		expect(v.rows('usage-gates')[1]).toEqual(['Bài 1', '16', '7', '7/16']);
		expect(
			v.bars(v.part('usage-dropoff')?.querySelector('[data-part=bars]')).map((b) => b[1])
		).toEqual(['23', '22', '21', '20', '19', '18', '17']);
		const email = v.root.querySelector('[data-part=channel] [data-part=bars]');
		expect(v.bars(email).map((b) => b[1])).toEqual(['48', '27', '17']);
		expect(v.rows('usage-active').map((r) => r[1])).toEqual(['6', '14', '23']);
	});

	it('Given_Page_Then_NoPercentNoCanvasOnlyIconSvgs', () => {
		const v = render();
		expect(v.root.textContent).not.toContain('%');
		expect(v.root.querySelector('canvas')).toBeNull();
		const svgs = [...v.root.querySelectorAll('svg')];
		expect(svgs.length).toBeGreaterThan(0);
		expect(
			svgs.every(
				(s) =>
					s.children.length === 1 &&
					s.firstElementChild?.tagName.toLowerCase() === 'use' &&
					s.firstElementChild.getAttribute('href')?.startsWith('#i-')
			)
		).toBe(true);
	});

	it('Given_EmptyWindow_Then_NoneCopyAndThreeZeroChannels', () => {
		const v = render(7, { active: { today: 0, d7: 0, d30: 0 }, gates: [], dropoff: [] }, []);
		expect(v.rows('usage-gates')).toEqual([['Chưa có lượt thi nào.']]);
		expect(text(v.part('usage-dropoff'))).toContain('Chưa có ai học bài nào.');
		expect(v.part('usage-dropoff')?.querySelector('[data-part=bars]')).toBeNull();
		const chans = [...v.root.querySelectorAll('[data-part=channel]')];
		expect(chans).toHaveLength(3);
		expect(chans.flatMap((c) => v.bars(c).map((b) => [b[1], b[2]]))).toEqual(
			Array(9).fill(['0', '0%'])
		);
	});
});
