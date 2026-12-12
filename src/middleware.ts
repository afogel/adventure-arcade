import { defineMiddleware } from 'astro:middleware';

import { acceptedLanguages, cookieLang, matchLang } from './i18n/lang';
import { isAdmin } from './lib/admin';

const LOGIN = '/backoffice/login';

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
  const response = await next();
  // A family arcade: keep it out of search engines.
  response.headers.set('x-robots-tag', 'noindex, nofollow');
  // Pages are written in the visitor's language.
  response.headers.append('vary', 'Cookie, Accept-Language');
  return response;
});
