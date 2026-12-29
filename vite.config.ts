import { defineConfig, type Plugin } from 'vite';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import {
  fetchTitleDetails,
  injectMetaIntoHtml,
  parseMediaType,
  parseTmdbId,
  resolveSiteOrigin,
} from './api/_lib/title-meta';

function cinetrackDeepLinksPlugin(): Plugin {
  const createMiddleware = (mode: 'dev' | 'preview', server?: any) => {
    return async (req: any, res: any, next: any) => {
      const rawUrl = req.url || '/';
      const parsedUrl = new URL(rawUrl, 'http://localhost:3000');
      const pathname = parsedUrl.pathname;

      // 1. Digital Asset Links verification file
      if (pathname === '/.well-known/assetlinks.json') {
        const assetPath = path.resolve(
          __dirname,
          mode === 'preview' ? 'dist/.well-known/assetlinks.json' : 'public/.well-known/assetlinks.json'
        );
        try {
          const json = await readFile(assetPath, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.end(json);
          return;
        } catch {
          return next();
        }
      }

      // 2. Legacy query redirect: /?type=movie|tv&id=<positive-int>
      if (pathname === '/') {
        const type = parseMediaType(parsedUrl.searchParams.get('type'));
        const id = parseTmdbId(parsedUrl.searchParams.get('id'));
        if (type && id) {
          res.statusCode = 302;
          res.setHeader('Location', `/${type}/${id}`);
          res.end();
          return;
        }
      }

      // 3. Optional path alias: /title/movie/:id or /title/tv/:id
      const aliasMatch = /^\/title\/(movie|tv)\/([^/]+)\/?$/.exec(pathname);
      if (aliasMatch) {
        const type = parseMediaType(aliasMatch[1]);
        const id = parseTmdbId(aliasMatch[2]);
        if (type && id) {
          res.statusCode = 301;
          res.setHeader('Location', `/${type}/${id}`);
          res.end();
          return;
        }
      }

      // 4. Canonical deep link routes: /movie/:id and /tv/:id
      const routeMatch = /^\/(movie|tv)(?:\/([^/]*))?\/?$/.exec(pathname);
      if (routeMatch) {
        const type = parseMediaType(routeMatch[1]);
        const id = parseTmdbId(routeMatch[2]);
        const templatePath = path.resolve(
          __dirname,
          mode === 'preview' ? 'dist/title/index.html' : 'title/index.html'
        );
        try {
          let template = await readFile(templatePath, 'utf-8');
          if (mode === 'dev' && server?.transformIndexHtml) {
            template = await server.transformIndexHtml(pathname, template);
          }
          const origin = resolveSiteOrigin();
          if (!type || !id) {
            const html = injectMetaIntoHtml(template, {
              type,
              id: null,
              result: { status: 'not_found', httpStatus: 404, message: 'Invalid movie or TV series link.' },
              origin,
            });
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'public, s-maxage=300');
            res.end(html);
            return;
          }

          const result = await fetchTitleDetails(type, id, 6000);
          const html = injectMetaIntoHtml(template, { type, id, result, origin });
          res.statusCode = result.httpStatus;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader(
            'Cache-Control',
            result.status === 'ok' ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=300'
          );
          res.end(html);
          return;
        } catch {
          return next();
        }
      }

      return next();
    };
  };

  return {
    name: 'cinetrack-deep-links',
    configureServer(server) {
      server.middlewares.use(createMiddleware('dev', server));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware('preview'));
    },
  };
}

export default defineConfig({
  plugins: [cinetrackDeepLinksPlugin()],
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        search: path.resolve(__dirname, 'search/index.html'),
        updates: path.resolve(__dirname, 'updates/index.html'),
        title: path.resolve(__dirname, 'title/index.html'),
        resetPassword: path.resolve(__dirname, 'reset-password/index.html'),
        changeEmail: path.resolve(__dirname, 'change-email/index.html'),
        reauthenticate: path.resolve(__dirname, 'reauthenticate/index.html'),
        reauthentication: path.resolve(__dirname, 'reauthentication/index.html'),
        magicLink: path.resolve(__dirname, 'magic-link/index.html'),
        otp: path.resolve(__dirname, 'otp/index.html'),
        invite: path.resolve(__dirname, 'invite/index.html'),
        inviteUser: path.resolve(__dirname, 'invite-user/index.html'),
        confirmSignup: path.resolve(__dirname, 'confirm-signup/index.html'),
      },
    },
  },
});
