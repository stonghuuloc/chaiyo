import { isAdmin } from '#lib/admin/admin.js';
import { adminReminders, adminUsage } from '#lib/admin/usage.js';
import { readDays } from '#lib/admin/usage-view.js';
import type { Shell } from '#lib/shell/template.js';
import { supabase } from '#lib/supabase.js';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ depends }) => {
	depends('app:admin-usage');
	if (!(await isAdmin(supabase))) error(403);
	const days = readDays(localStorage);
	const [usage, reminders] = await Promise.all([
		adminUsage(supabase, days),
		adminReminders(supabase, days)
	]);
	return {
		shell: { template: 'pushed', section: 'me' } satisfies Shell,
		days,
		usage,
		reminders
	};
};
