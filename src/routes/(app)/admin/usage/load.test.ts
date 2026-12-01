import { REMINDERS_7, USAGE_7 } from '#lib/admin/fixtures/usage.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('#lib/supabase.js', () => ({ supabase: { rpc } }));

const fail = { data: null, error: { message: 'boom' } };

const answer = (admin: unknown, broken?: string) =>
	rpc.mockImplementation(async (name: string) => {
		if (name === broken) return fail;
		if (name === 'is_admin') return { data: admin, error: null };
		return { data: name === 'admin_usage' ? USAGE_7 : REMINDERS_7, error: null };
	});

const depends = vi.fn();

const run = async () => {
	const { load } = await import('./+page');
	return load({ depends } as unknown as Parameters<typeof load>[0]);
};

const stored = (v: string | null) =>
	vi.stubGlobal('localStorage', {
		getItem: vi.fn(() => v),
		setItem: vi.fn()
	});

beforeEach(() => {
	vi.resetModules();
	rpc.mockReset();
	depends.mockReset();
	stored(null);
});

afterEach(() => vi.unstubAllGlobals());

describe('admin usage load', () => {
	it('Given_SaveFails_When_Picked30_Then_BothRpcsDays30', async () => {
		vi.stubGlobal('localStorage', {
			getItem: vi.fn(() => '7'),
			setItem: vi.fn(() => {
				throw new Error('quota');
			})
		});
		answer(true);
		const { saveDays } = await import('#lib/admin/usage-view.js');
		saveDays(localStorage, 30);
		const data = (await run()) as { days: number };
		expect(data.days).toBe(30);
		expect(rpc.mock.calls.slice(1)).toEqual([
			['admin_usage', { p_days: 30 }],
			['admin_reminders', { p_days: 30 }]
		]);
	});

	it('Given_Stored30_Then_BothRpcsDays30', async () => {
		stored('30');
		answer(true);
		const data = (await run()) as { days: number };
		expect(data.days).toBe(30);
		expect(rpc.mock.calls).toEqual([
			['is_admin'],
			['admin_usage', { p_days: 30 }],
			['admin_reminders', { p_days: 30 }]
		]);
	});

	it('Given_NothingStored_Then_Days7', async () => {
		answer(true);
		const data = (await run()) as { days: number; usage: unknown; reminders: unknown };
		expect(data.days).toBe(7);
		expect(data.usage).toEqual(USAGE_7);
		expect(data.reminders).toEqual(REMINDERS_7);
		expect(rpc.mock.calls.slice(1)).toEqual([
			['admin_usage', { p_days: 7 }],
			['admin_reminders', { p_days: 7 }]
		]);
	});

	it('Given_Load_Then_DependsAppAdminUsage', async () => {
		answer(true);
		await run();
		expect(depends).toHaveBeenCalledWith('app:admin-usage');
	});

	it('Given_NotAdmin_Then_403AndOnlyIsAdmin', async () => {
		answer(false);
		await expect(run()).rejects.toMatchObject({ status: 403 });
		expect(rpc.mock.calls.map((c) => c[0])).toEqual(['is_admin']);
	});

	it('Given_IsAdminFails_Then_ThrowsNot403', async () => {
		answer(true, 'is_admin');
		await expect(run()).rejects.toThrow('boom');
		await expect(run()).rejects.not.toMatchObject({ status: 403 });
	});

	it('Given_UsageFails_Then_Throws', async () => {
		answer(true, 'admin_usage');
		await expect(run()).rejects.toThrow('boom');
	});

	it('Given_RemindersFail_Then_Throws', async () => {
		answer(true, 'admin_reminders');
		await expect(run()).rejects.toThrow('boom');
	});

	it('Given_Admin_Then_PushedMeShell', async () => {
		answer(true);
		const data = (await run()) as { shell: unknown };
		expect(data.shell).toEqual({ template: 'pushed', section: 'me' });
	});
});
