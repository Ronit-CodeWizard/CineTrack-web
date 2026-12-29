export type MediaType = 'movie' | 'tv';

export const SITE_ORIGIN = 'https://cinetrack-site.vercel.app';
export const DEFAULT_WORKER_URL = 'https://cinetrack-tmdb.official-ronit-codewizard.workers.dev';
export const ANDROID_PACKAGE_NAME = 'com.cinetrack.cw.app';
export const DEFAULT_APP_VERSION = '1.0';

const TMDB_ID_PATTERN = /^[1-9]\d{0,9}$/;
const TMDB_IMAGE_PATH_PATTERN = /^\/[a-zA-Z0-9_.-]+$/;
const SAFE_YOUTUBE_KEY_PATTERN = /^[a-zA-Z0-9_-]{6,20}$/;

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbCastMember {
  id: number;
  name: string;
  character?: string;
  profile_path?: string | null;
}

export interface TmdbVideo {
  id?: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official?: boolean;
}

export interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
}

export interface TmdbRegionProviders {
  link?: string;
  flatrate?: TmdbProvider[];
  rent?: TmdbProvider[];
  buy?: TmdbProvider[];
}

export interface TmdbRecommendation {
  id: number;
  type: MediaType;
  title: string;
  year: string;
  poster_path: string | null;
  vote_average: number | null;
}

export interface NormalizedTitle {
  id: number;
  type: MediaType;
  title: string;
  original_title: string;
  tagline: string;
  overview: string;
  release_date: string;
  year: string;
  status: string;
  certification: string;
  runtime: number | null;
  number_of_seasons: number | null;
  number_of_episodes: number | null;
  vote_average: number | null;
  vote_count: number;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: TmdbGenre[];
  imdb_id: string | null;
  directors: string[];
  writers: string[];
  language: string;
  studios: string[];
  budget: number | null;
  revenue: number | null;
  cast: TmdbCastMember[];
  videos: TmdbVideo[];
  watch_providers: Record<string, TmdbRegionProviders>;
  recommendations: TmdbRecommendation[];
}

export type FetchTitleResult =
  | { status: 'ok'; data: NormalizedTitle; httpStatus: 200 }
  | { status: 'not_found'; httpStatus: 404; message: string }
  | { status: 'rate_limited'; httpStatus: 429; message: string }
  | { status: 'error'; httpStatus: 502; message: string };

export function resolveSiteOrigin(): string {
  return SITE_ORIGIN;
}

export function resolveWorkerBase(): string {
  return DEFAULT_WORKER_URL;
}

export function parseMediaType(raw: unknown): MediaType | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase();
  if (val === 'movie' || val === 'tv') return val;
  return null;
}

export function parseTmdbId(raw: unknown): number | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const str = String(raw).trim();
  if (!TMDB_ID_PATTERN.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

export function safeTmdbImageUrl(path: unknown, size: string): string | null {
  if (typeof path !== 'string' || !TMDB_IMAGE_PATH_PATTERN.test(path)) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function truncateText(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd() + '…';
}

function extractCertification(raw: any, type: MediaType): string {
  if (type === 'movie') {
    const results = Array.isArray(raw?.release_dates?.results) ? raw.release_dates.results : [];
    const us = results.find((r: any) => r?.iso_3166_1 === 'US');
    const usCert = (us?.release_dates || []).find((x: any) => typeof x?.certification === 'string' && x.certification.trim());
    if (usCert) return String(usCert.certification).trim().slice(0, 12);
    for (const r of results) {
      const anyCert = (r?.release_dates || []).find((x: any) => typeof x?.certification === 'string' && x.certification.trim());
      if (anyCert) return String(anyCert.certification).trim().slice(0, 12);
    }
    return '';
  }

  const results = Array.isArray(raw?.content_ratings?.results) ? raw.content_ratings.results : [];
  const us = results.find((r: any) => r?.iso_3166_1 === 'US' && typeof r?.rating === 'string' && r.rating.trim());
  if (us) return String(us.rating).trim().slice(0, 12);
  const first = results.find((r: any) => typeof r?.rating === 'string' && r.rating.trim());
  return first ? String(first.rating).trim().slice(0, 12) : '';
}

function uniqueNames(list: string[], max: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const name = raw.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

export function normalizeTmdbPayload(raw: any, type: MediaType, id: number): NormalizedTitle {
  const title =
    String(type === 'movie' ? raw?.title || raw?.original_title || '' : raw?.name || raw?.original_name || '').trim() ||
    'Untitled';
  const originalTitle = String(type === 'movie' ? raw?.original_title || '' : raw?.original_name || '').trim();
  const releaseDate = String(type === 'movie' ? raw?.release_date || '' : raw?.first_air_date || '').trim();
  const yearMatch = /^(\d{4})/.exec(releaseDate);
  const year = yearMatch ? yearMatch[1] : '';

  const genres: TmdbGenre[] = Array.isArray(raw?.genres)
    ? raw.genres
        .filter((g: any) => g && typeof g.name === 'string')
        .map((g: any) => ({ id: Number(g.id) || 0, name: g.name.trim() }))
    : [];

  const rawCrew = Array.isArray(raw?.credits?.crew) ? raw.credits.crew : [];
  const directors =
    type === 'movie'
      ? uniqueNames(
          rawCrew.filter((c: any) => c?.job === 'Director' && typeof c?.name === 'string').map((c: any) => c.name),
          3
        )
      : uniqueNames(
          (Array.isArray(raw?.created_by) ? raw.created_by : [])
            .filter((c: any) => typeof c?.name === 'string')
            .map((c: any) => c.name),
          3
        );

  const writers = uniqueNames(
    rawCrew
      .filter(
        (c: any) =>
          c &&
          typeof c.name === 'string' &&
          (c.job === 'Screenplay' || c.job === 'Writer' || c.job === 'Story' || c.job === 'Teleplay')
      )
      .map((c: any) => c.name),
    3
  );

  const spokenLangs = Array.isArray(raw?.spoken_languages) ? raw.spoken_languages : [];
  const langMatch = spokenLangs.find((l: any) => l?.iso_639_1 === raw?.original_language && l?.english_name);
  const language = String(langMatch?.english_name || spokenLangs[0]?.english_name || raw?.original_language || '').trim();

  const studioSource =
    type === 'tv' && Array.isArray(raw?.networks) && raw.networks.length
      ? raw.networks
      : Array.isArray(raw?.production_companies)
        ? raw.production_companies
        : [];
  const studios = uniqueNames(
    studioSource.filter((s: any) => typeof s?.name === 'string').map((s: any) => s.name),
    3
  );

  const rawCast = Array.isArray(raw?.credits?.cast) ? raw.credits.cast : [];
  const cast: TmdbCastMember[] = rawCast
    .slice(0, 16)
    .map((c: any) => ({
      id: Number(c?.id) || 0,
      name: String(c?.name || '').trim(),
      character: String(c?.character || '').trim(),
      profile_path:
        typeof c?.profile_path === 'string' && TMDB_IMAGE_PATH_PATTERN.test(c.profile_path) ? c.profile_path : null,
    }))
    .filter((c: TmdbCastMember) => c.name.length > 0);

  const rawVideos = Array.isArray(raw?.videos?.results) ? raw.videos.results : [];
  const videos: TmdbVideo[] = rawVideos
    .filter(
      (v: any) => v && v.site === 'YouTube' && typeof v.key === 'string' && SAFE_YOUTUBE_KEY_PATTERN.test(v.key)
    )
    .sort((a: any, b: any) => {
      const score = (v: any) => (v.type === 'Trailer' ? 4 : v.type === 'Teaser' ? 2 : 0) + (v.official ? 1 : 0);
      return score(b) - score(a);
    })
    .slice(0, 8)
    .map((v: any) => ({
      id: typeof v.id === 'string' ? v.id : undefined,
      key: v.key,
      name: String(v.name || 'Trailer').trim(),
      site: 'YouTube',
      type: String(v.type || 'Video'),
      official: Boolean(v.official),
    }));

  const rawProviders = raw?.['watch/providers']?.results || {};
  const watchProviders: Record<string, TmdbRegionProviders> = {};
  const sanitizeList = (arr: any): TmdbProvider[] =>
    Array.isArray(arr)
      ? arr
          .slice(0, 8)
          .filter((p: any) => p && typeof p.provider_name === 'string')
          .map((p: any) => ({
            provider_id: Number(p.provider_id) || 0,
            provider_name: p.provider_name.trim(),
            logo_path:
              typeof p.logo_path === 'string' && TMDB_IMAGE_PATH_PATTERN.test(p.logo_path) ? p.logo_path : null,
          }))
      : [];

  for (const [regionCode, regionData] of Object.entries(rawProviders)) {
    if (!/^[A-Z]{2}$/.test(regionCode) || !regionData || typeof regionData !== 'object') continue;
    const rd = regionData as any;
    const safeLink = typeof rd.link === 'string' && rd.link.startsWith('https://') ? rd.link : undefined;
    const flatrate = sanitizeList(rd.flatrate);
    const rent = sanitizeList(rd.rent);
    const buy = sanitizeList(rd.buy);
    if (flatrate.length || rent.length || buy.length) {
      watchProviders[regionCode] = { link: safeLink, flatrate, rent, buy };
    }
  }

  const rawRecs = Array.isArray(raw?.recommendations?.results) ? raw.recommendations.results : [];
  const recommendations: TmdbRecommendation[] = rawRecs
    .map((r: any) => {
      const recType = parseMediaType(r?.media_type) || type;
      const recId = parseTmdbId(r?.id);
      if (!recId) return null;
      const recTitle = String(recType === 'movie' ? r?.title || '' : r?.name || '').trim();
      if (!recTitle) return null;
      const recDate = String(recType === 'movie' ? r?.release_date || '' : r?.first_air_date || '').trim();
      const recYear = /^(\d{4})/.exec(recDate)?.[1] || '';
      const recPoster =
        typeof r?.poster_path === 'string' && TMDB_IMAGE_PATH_PATTERN.test(r.poster_path) ? r.poster_path : null;
      const recVote =
        typeof r?.vote_average === 'number' && Number.isFinite(r.vote_average) && r.vote_average > 0
          ? Number(r.vote_average.toFixed(1))
          : null;
      return {
        id: recId,
        type: recType,
        title: recTitle,
        year: recYear,
        poster_path: recPoster,
        vote_average: recVote,
      };
    })
    .filter((r: TmdbRecommendation | null): r is TmdbRecommendation => r !== null)
    .slice(0, 8);

  const rawImdbId = type === 'movie' ? raw?.imdb_id || raw?.external_ids?.imdb_id : raw?.external_ids?.imdb_id;
  const imdbId = typeof rawImdbId === 'string' && /^tt\d{5,12}$/.test(rawImdbId) ? rawImdbId : null;

  const posterPath =
    typeof raw?.poster_path === 'string' && TMDB_IMAGE_PATH_PATTERN.test(raw.poster_path) ? raw.poster_path : null;
  const backdropPath =
    typeof raw?.backdrop_path === 'string' && TMDB_IMAGE_PATH_PATTERN.test(raw.backdrop_path) ? raw.backdrop_path : null;

  return {
    id: Number(raw?.id) || id,
    type,
    title,
    original_title: originalTitle,
    tagline: String(raw?.tagline || '').trim(),
    overview: String(raw?.overview || '').trim(),
    release_date: releaseDate,
    year,
    status: String(raw?.status || '').trim(),
    certification: extractCertification(raw, type),
    runtime: type === 'movie' && typeof raw?.runtime === 'number' && raw.runtime > 0 ? raw.runtime : null,
    number_of_seasons:
      type === 'tv' && typeof raw?.number_of_seasons === 'number' && raw.number_of_seasons >= 0
        ? raw.number_of_seasons
        : null,
    number_of_episodes:
      type === 'tv' && typeof raw?.number_of_episodes === 'number' && raw.number_of_episodes >= 0
        ? raw.number_of_episodes
        : null,
    vote_average:
      typeof raw?.vote_average === 'number' && Number.isFinite(raw.vote_average) && raw.vote_average > 0
        ? Number(raw.vote_average.toFixed(1))
        : null,
    vote_count: typeof raw?.vote_count === 'number' && raw.vote_count > 0 ? Math.floor(raw.vote_count) : 0,
    poster_path: posterPath,
    backdrop_path: backdropPath,
    genres,
    imdb_id: imdbId,
    directors,
    writers,
    language,
    studios,
    budget: type === 'movie' && typeof raw?.budget === 'number' && raw.budget > 0 ? raw.budget : null,
    revenue: type === 'movie' && typeof raw?.revenue === 'number' && raw.revenue > 0 ? raw.revenue : null,
    cast,
    videos,
    watch_providers: watchProviders,
    recommendations,
  };
}

export async function fetchTitleDetails(
  type: MediaType,
  id: number,
  timeoutMs = 6000
): Promise<FetchTitleResult> {
  const workerBase = resolveWorkerBase();
  const append =
    type === 'movie'
      ? 'credits,videos,watch/providers,external_ids,release_dates,recommendations'
      : 'credits,videos,watch/providers,external_ids,content_ratings,recommendations';
  const endpoint = `${workerBase}/3/${type}/${id}?append_to_response=${append}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return {
        status: 'not_found',
        httpStatus: 404,
        message: `This ${type === 'movie' ? 'movie' : 'TV series'} could not be found.`,
      };
    }

    if (response.status === 429) {
      return {
        status: 'rate_limited',
        httpStatus: 429,
        message: 'CineTrack is receiving too many requests right now. Please try again in a moment.',
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        httpStatus: 502,
        message: 'Unable to load details right now. Please try again.',
      };
    }

    const raw = await response.json();
    if (!raw || raw.success === false || typeof raw.id !== 'number') {
      return {
        status: 'not_found',
        httpStatus: 404,
        message: `This ${type === 'movie' ? 'movie' : 'TV series'} could not be found.`,
      };
    }

    return {
      status: 'ok',
      httpStatus: 200,
      data: normalizeTmdbPayload(raw, type, id),
    };
  } catch {
    return {
      status: 'error',
      httpStatus: 502,
      message: 'Network error while fetching details. Please try again.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface HeadMetaOptions {
  type: MediaType | null;
  id: number | null;
  result: FetchTitleResult | null;
  origin?: string;
}

export function buildTitleMetaTags(options: HeadMetaOptions): {
  title: string;
  tagsHtml: string;
  ssrScriptHtml: string;
} {
  const origin = options.origin || resolveSiteOrigin();
  const defaultImage = `${origin}/logo.png`;

  if (options.result && options.result.status === 'ok') {
    const item = options.result.data;
    const canonicalUrl = `${origin}/${item.type}/${item.id}`;
    const displayTitle = item.year ? `${item.title} (${item.year})` : item.title;
    const fullTitle = `${displayTitle} • CineTrack`;
    const typeLabel = item.type === 'movie' ? 'movie' : 'TV series';
    const fallbackDesc = `Track ${item.title}${item.year ? ` (${item.year})` : ''} on CineTrack — discover ratings, cast, trailers, and where to watch.`;
    const description = truncateText(item.overview || fallbackDesc, 200);
    const ogType = item.type === 'movie' ? 'video.movie' : 'video.tv_show';

    const backdropUrl = safeTmdbImageUrl(item.backdrop_path, 'w1280');
    const posterUrl = safeTmdbImageUrl(item.poster_path, 'w780');
    const ogImage = backdropUrl || posterUrl || defaultImage;
    const ogImageWidth = backdropUrl ? '1280' : posterUrl ? '780' : '512';
    const ogImageHeight = backdropUrl ? '720' : posterUrl ? '1170' : '512';
    const ogImageAlt = `${displayTitle} ${backdropUrl ? 'backdrop' : 'poster'} on CineTrack`;

    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': item.type === 'movie' ? 'Movie' : 'TVSeries',
      name: item.title,
      url: canonicalUrl,
      description,
      image: ogImage,
    };
    if (item.release_date) jsonLd.datePublished = item.release_date;
    if (item.genres.length) jsonLd.genre = item.genres.map((g) => g.name);
    if (item.directors.length) {
      jsonLd.director = item.directors.map((name) => ({ '@type': 'Person', name }));
    }
    if (item.vote_average !== null && item.vote_count > 0) {
      jsonLd.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: item.vote_average,
        bestRating: 10,
        worstRating: 1,
        ratingCount: item.vote_count,
      };
    }

    const tags = [
      `<title>${escapeHtml(fullTitle)}</title>`,
      `<meta name="description" content="${escapeHtml(description)}">`,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
      `<meta property="og:type" content="${escapeHtml(ogType)}">`,
      `<meta property="og:site_name" content="CineTrack">`,
      `<meta property="og:title" content="${escapeHtml(fullTitle)}">`,
      `<meta property="og:description" content="${escapeHtml(description)}">`,
      `<meta property="og:image" content="${escapeHtml(ogImage)}">`,
      `<meta property="og:image:width" content="${ogImageWidth}">`,
      `<meta property="og:image:height" content="${ogImageHeight}">`,
      `<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">`,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${escapeHtml(fullTitle)}">`,
      `<meta name="twitter:description" content="${escapeHtml(description)}">`,
      `<meta name="twitter:image" content="${escapeHtml(ogImage)}">`,
      `<meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt)}">`,
      `<script type="application/ld+json">${safeJsonForScript(jsonLd)}</script>`,
      `<!-- ${escapeHtml(typeLabel)} -->`,
    ];

    const payload = {
      type: item.type,
      id: item.id,
      status: 'ok',
      data: item,
    };

    return {
      title: fullTitle,
      tagsHtml: tags.join('\n'),
      ssrScriptHtml: `<script id="__CINETRACK_INITIAL_DATA__" type="application/json">${safeJsonForScript(payload)}</script>`,
    };
  }

  const isNotFound = !options.result || options.result.status === 'not_found';
  const pageTitle = isNotFound ? 'Title Not Found • CineTrack' : 'CineTrack — Track Movies & TV Shows';
  const description = isNotFound
    ? 'The requested movie or TV series could not be found on CineTrack.'
    : 'A cinematic movie and TV tracking experience for Android.';
  const canonicalUrl = options.type && options.id ? `${origin}/${options.type}/${options.id}` : `${origin}/`;

  const tags = [
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta name="robots" content="${isNotFound ? 'noindex, nofollow' : 'index, follow'}">`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="CineTrack">`,
    `<meta property="og:title" content="${escapeHtml(pageTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:image" content="${escapeHtml(defaultImage)}">`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(pageTitle)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(defaultImage)}">`,
  ];

  const payload = {
    type: options.type,
    id: options.id,
    status: options.result ? options.result.status : 'not_found',
    message: options.result ? options.result.message : 'Invalid or missing title ID.',
  };

  return {
    title: pageTitle,
    tagsHtml: tags.join('\n'),
    ssrScriptHtml: `<script id="__CINETRACK_INITIAL_DATA__" type="application/json">${safeJsonForScript(payload)}</script>`,
  };
}

export function injectMetaIntoHtml(html: string, options: HeadMetaOptions): string {
  const { tagsHtml, ssrScriptHtml } = buildTitleMetaTags(options);
  let output = html;

  const metaMarkerRegex = /<!--\s*CINETRACK_META_START\s*-->[\s\S]*?<!--\s*CINETRACK_META_END\s*-->/;
  if (metaMarkerRegex.test(output)) {
    output = output.replace(metaMarkerRegex, `<!-- CINETRACK_META_START -->\n${tagsHtml}\n<!-- CINETRACK_META_END -->`);
  } else {
    output = output.replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<\/head>/i, `${tagsHtml}\n</head>`);
  }

  const ssrMarkerRegex = /<!--\s*CINETRACK_SSR_DATA\s*-->/;
  if (ssrMarkerRegex.test(output)) {
    output = output.replace(ssrMarkerRegex, ssrScriptHtml);
  } else {
    output = output.replace(/<\/head>/i, `${ssrScriptHtml}\n</head>`);
  }

  return output;
}
