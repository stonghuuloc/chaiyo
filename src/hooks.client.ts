import * as Sentry from '@sentry/sveltekit';
import type { HandleClientError } from '@sveltejs/kit/hooks';
import { install } from '#lib/pwa/install.js';
import { sentryOptions } from '#lib/sentry.js';

Sentry.init(sentryOptions);
install.listen(window);

const handleClientError: HandleClientError = ({ error }) => {
	console.error(error);
};

export const handleError = Sentry.handleErrorWithSentry(handleClientError);
