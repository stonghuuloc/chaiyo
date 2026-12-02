import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Cta } from '#lib/lesson/types.js';
import HoldButton from './HoldButton.svelte';

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;

const render = (cta: Cta | null) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(HoldButton, { target, props: { cta } }) as Record<string, unknown>;
	flushSync();
	return target.querySelector<HTMLButtonElement>('button')!;
};

const holdCta = () => {
	const onpress = vi.fn();
	const onrelease = vi.fn();
	const onclick = vi.fn();
	return {
		cta: { label: 'Giữ để nói', hint: 'gợi ý', onclick, hold: { onpress, onrelease } },
		onpress,
		onrelease,
		onclick
	};
};

const fire = (el: Element, type: string) => el.dispatchEvent(new Event(type, { bubbles: true }));
const key = (el: Element, type: 'keydown' | 'keyup', k = ' ') =>
	el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
});

describe('HoldButton', () => {
	it('Given_Hold_When_PointerDownUp_Then_PressRelease', () => {
		const { cta, onpress, onrelease, onclick } = holdCta();
		const button = render(cta);
		fire(button, 'pointerdown');
		expect(onpress).toHaveBeenCalledOnce();
		fire(button, 'pointerup');
		button.click();
		expect(onrelease).toHaveBeenCalledOnce();
		expect(onclick).not.toHaveBeenCalled();
		expect(button.textContent).toContain('Giữ để nói');
		expect(target!.textContent).toContain('gợi ý');
	});

	it('Given_Space_When_DownUp_Then_PressReleaseNoClick', () => {
		const { cta, onpress, onrelease, onclick } = holdCta();
		const button = render(cta);
		key(button, 'keydown');
		button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true }));
		expect(onpress).toHaveBeenCalledOnce();
		key(button, 'keyup');
		button.click();
		expect(onrelease).toHaveBeenCalledOnce();
		expect(onclick).not.toHaveBeenCalled();
	});

	it('Given_Blur_When_Holding_Then_Release', () => {
		const { cta, onpress, onrelease } = holdCta();
		const button = render(cta);
		fire(button, 'pointerdown');
		expect(onpress).toHaveBeenCalledOnce();
		window.dispatchEvent(new Event('blur'));
		expect(onrelease).toHaveBeenCalledOnce();
		window.dispatchEvent(new Event('blur'));
		expect(onrelease).toHaveBeenCalledOnce();
	});

	it('Given_Hidden_When_Holding_Then_Release', () => {
		const { cta, onrelease } = holdCta();
		const button = render(cta);
		fire(button, 'pointerdown');
		const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
		document.dispatchEvent(new Event('visibilitychange'));
		hidden.mockRestore();
		expect(onrelease).toHaveBeenCalledOnce();
	});

	it('Given_Hold_When_ContextMenu_Then_Prevented', () => {
		const button = render(holdCta().cta);
		const e = new Event('contextmenu', { bubbles: true, cancelable: true });
		button.dispatchEvent(e);
		expect(e.defaultPrevented).toBe(true);
	});

	it('Given_NoHold_Then_ClickOnly', () => {
		const onclick = vi.fn();
		const button = render({ label: 'Tiếp tục', onclick });
		fire(button, 'pointerdown');
		key(button, 'keydown');
		button.click();
		expect(onclick).toHaveBeenCalledOnce();
	});

	it('Given_Disabled_Then_ButtonDisabled', () => {
		expect(render({ label: 'x', disabled: true, onclick: () => {} }).disabled).toBe(true);
	});

	it('Given_Null_Then_DisabledEmpty', () => {
		const button = render(null);
		expect(button.disabled).toBe(true);
		expect(button.textContent?.trim()).toBe('');
	});
});
