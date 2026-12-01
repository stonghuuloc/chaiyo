import { describe, expect, it } from 'vitest';
import { navFor } from '#lib/shell/template.js';
import { load } from './+page.js';

describe('credits route', () => {
	it('Given_Load_Then_PushedShellInMe', () => {
		const data = load();

		expect(data).toEqual({ shell: { template: 'pushed', section: 'me' } });
		expect(navFor(data.shell, '/credits')).toEqual({ mode: 'sidebar', active: 3 });
	});
});
