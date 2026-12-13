import { defineMiddleware } from 'astro:middleware';

import { acceptedLanguages, cookieLang, matchLang } from './i18n/lang';
import { isAdmin } from './lib/admin';
import { logFailed, logRefused } from './lib/log';

const LOGIN = '/backoffice/login';

/** The reason an API route gave for saying no (`fail()` in lib/http.ts), if there is one. */
async function reasonOf(response: Response): Promise<string | null> {
  if (response.headers.get('content-type')?.includes('application/json') !== true) return null;
  try {
    const { error } = await response.clone().json<{ error?: unknown }>();
    return typeof error === 'string' ? error.slice(0, 200) : null;
  } catch {
    return null;
  }
}

/**
 * Writes every failed request to the Cloudflare logs (see lib/log.ts). A crash or a 5xx is an
 * error, which Workers Issues alerts on. An API "no" (a taken name, a wrong code, a score that
 * didn't fit) is a warning, so how often players hit each one can be counted.
 */
async function logOutcome(request: Request, pathname: string, response: Response): Promise<void> {
  const { status } = response;
  if (status < 400) return;
  const fields = { route: pathname, method: request.method, status };
  if (status >= 500) {
    logFailed('request', { ...fields, reason: await reasonOf(response) });
    return;
  }
  if (!pathname.startsWith('/api/')) return;
  // Unreleased games report visits too while the organisers try them out: not worth a line.
  if (pathname === '/api/plays' && status === 404) return;
  logRefused('request', { ...fields, reason: await reasonOf(response) });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  context.locals.lang =
    cookieLang(context.request.headers.get('cookie') ?? '') ??
    matchLang(acceptedLanguages(context.request.headers.get('accept-language')));
  if (
    pathname.startsWith('/backoffice') &&
    pathname !== LOGIN &&
    !(await isAdmin(context.cookies))
  ) {
    return context.redirect(LOGIN);
  }
  let response: Response;
  try {
    response = await next();
  } catch (error) {
    logFailed('crash', { route: pathname, method: context.request.method }, error);
    throw error;
  }
  await logOutcome(context.request, pathname, response);
  // A family arcade: keep it out of search engines.
  response.headers.set('x-robots-tag', 'noindex, nofollow');
  // Pages are written in the visitor's language.
  response.headers.append('vary', 'Cookie, Accept-Language');
  return response;
});
