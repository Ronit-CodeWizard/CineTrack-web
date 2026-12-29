import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  fetchTitleDetails,
  injectMetaIntoHtml,
  parseMediaType,
  parseTmdbId,
  resolveSiteOrigin,
} from './_lib/title-meta.js';

let cachedTemplate: string | null = null;

async function loadTitleTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;

  const candidates = [
    path.resolve(process.cwd(), 'dist', 'title', 'index.html'),
    path.resolve(process.cwd(), 'title', 'index.html'),
  ];

  for (const filePath of candidates) {
    try {
      const content = await readFile(filePath, 'utf-8');
      if (content && content.includes('</html>')) {
        cachedTemplate = content;
        return content;
      }
    } catch {
      // Try next candidate path.
    }
  }

  // Minimal safe fallback shell in case file bundling paths vary.
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<!-- CINETRACK_META_START -->
<title>CineTrack</title>
<!-- CINETRACK_META_END -->
<!-- CINETRACK_SSR_DATA -->
</head>
<body style="margin:0;background:#0b0b0b;color:#fff;font-family:Arial,Helvetica,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px;text-align:center">
  <main style="max-width:460px">
    <h1 style="font-size:28px;margin:0 0 12px">CineTrack</h1>
    <p style="color:#999;line-height:1.6">Open this link in the CineTrack Android app or visit our downloads page.</p>
    <a href="/updates/" style="display:inline-block;margin-top:16px;padding:12px 20px;background:#fff;color:#000;border-radius:10px;text-decoration:none;font-weight:700">Get CineTrack</a>
  </main>
</body>
</html>`;
}

export default async function handler(req: IncomingMessage & { query?: Record<string, string | string[]> }, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost');
  const rawType = Array.isArray(req.query?.type) ? req.query.type[0] : req.query?.type ?? url.searchParams.get('type');
  const rawId = Array.isArray(req.query?.id) ? req.query.id[0] : req.query?.id ?? url.searchParams.get('id');

  const type = parseMediaType(rawType);
  const id = parseTmdbId(rawId);
  const template = await loadTitleTemplate();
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
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.end(html);
    return;
  }

  const result = await fetchTitleDetails(type, id, 6000);
  const html = injectMetaIntoHtml(template, { type, id, result, origin });

  res.statusCode = result.httpStatus;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  if (result.status === 'ok') {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  } else if (result.status === 'not_found') {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  } else {
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  }

  res.end(html);
}
