import { defineMiddleware } from 'astro:middleware';

import { isAdmin } from './lib/admin';

const LOGIN = '/backoffice/login';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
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
  return response;
});
