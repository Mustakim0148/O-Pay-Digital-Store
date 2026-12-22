import { Router } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import { rateLimit } from '../middleware.ts';

export const mediaRouter = Router();

const MAX_HTML_BYTES = 256 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 7000;
const MAX_REDIRECTS = 4;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const GENERIC_PLACEHOLDER_PATTERNS = [
  /kommodo-og\.jpg/i,
  /favicon\.(ico|png)/i,
  /apple-touch-icon/i,
  /default-og/i,
];

function isPrivateOrReservedIp(ip: string): boolean {
  let cleanIp = ip.trim().toLowerCase();
  if (cleanIp.startsWith('::ffff:')) {
    cleanIp = cleanIp.slice(7);
  }
  const kind = net.isIP(cleanIp);
  if (kind === 4) {
    const parts = cleanIp.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / Metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 192 && b === 0) return true; // IETF protocol / TEST-NET-1
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (kind === 6) {
    if (cleanIp === '::' || cleanIp === '::1') return true;
    if (cleanIp.startsWith('fc') || cleanIp.startsWith('fd')) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(cleanIp)) return true; // Link-local fe80::/10
    if (cleanIp.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Image URL is empty or too long.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Please enter a valid URL starting with https://');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// image links are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are not allowed.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or loopback IP addresses are not allowed.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Could not reach that image domain.');
  }

  if (!records || records.length === 0) {
    throw new Error('Could not resolve that image domain.');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Target domain resolves to a restricted network address.');
    }
  }

  return parsed;
}

function normalizeKnownShareUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/^["']+|["']+$/g, '');
  if (!trimmed) return '';

  // Google Drive share links -> direct CDN image URL
  const driveFileMatch = trimmed.match(/^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }
  const driveIdMatch = trimmed.match(/^https?:\/\/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
  if (driveIdMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}`;
  }

  // Dropbox links -> raw=1
  if (/^https?:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      u.searchParams.delete('dl');
      u.searchParams.set('raw', '1');
      return u.toString();
    } catch {
      return trimmed;
    }
  }

  // GitHub blob links -> raw.githubusercontent.com
  const ghBlobMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
  if (ghBlobMatch) {
    return `https://raw.githubusercontent.com/${ghBlobMatch[1]}/${ghBlobMatch[2]}/${ghBlobMatch[3]}`;
  }

  // Single Imgur page link (e.g. https://imgur.com/aBc123 -> https://i.imgur.com/aBc123.jpg)
  const imgurPageMatch = trimmed.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]{5,12})\/?$/i);
  if (imgurPageMatch?.[1]) {
    return `https://i.imgur.com/${imgurPageMatch[1]}.jpg`;
  }

  return trimmed;
}

async function fetchExternalWithVerifiedRedirects(initialUrl: string): Promise<{
  response: Response;
  finalUrl: string;
}> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,text/html;q=0.9,*/*;q=0.8',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Remote server returned an incomplete redirect.');
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return { response: res, finalUrl: safeUrl.toString() };
  }

  throw new Error('Too many redirects while loading this image URL.');
}

async function readBoundedBytes(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error('Remote file exceeds the maximum allowed size.');
    }
  }

  const reader = response.body?.getReader();
  if (!reader) {
    return Buffer.alloc(0);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw new Error('Remote file exceeds the maximum allowed size.');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractImageCandidateFromHtml(html: string, pageUrl: string): {
  candidateUrl: string | null;
  errorHint?: string;
} {
  // Detect Kommodo share pages that no longer have an image ("initialData":null)
  if (
    /kommodo\.ai\/i\//i.test(pageUrl) &&
    (/"initialData"\s*:\s*null/i.test(html) || /Image not found/i.test(html))
  ) {
    return {
      candidateUrl: null,
      errorHint:
        'This Kommodo link is empty or expired ("Image not found"). Upload the image to ImgBB or Postimages and copy the Direct Image URL.',
    };
  }

  const candidates: string[] = [];

  // ImgBB direct CDN URL inside page HTML
  const ibbMatch = html.match(/https:\/\/i\.ibb\.co\/[a-zA-Z0-9_-]+\/[^"'\s<>]+\.(?:png|jpe?g|webp|gif)/i);
  if (ibbMatch?.[0]) candidates.push(ibbMatch[0]);

  // Postimages direct CDN URL inside page HTML
  const postimgMatch = html.match(
    /https:\/\/i\.postimg\.cc\/[a-zA-Z0-9_-]+\/[^"'\s<>]+\.(?:png|jpe?g|webp|gif)/i
  );
  if (postimgMatch?.[0]) candidates.push(postimgMatch[0]);

  // Lightshot / prnt.sc screenshot image URL
  const prntMatch = html.match(/https:\/\/image\.prntscr\.com\/image\/[^"'\s<>]+/i);
  if (prntMatch?.[0]) candidates.push(prntMatch[0]);

  // Standard OpenGraph & Twitter image meta tags
  const metaPatterns = [
    /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
    /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
    /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
  ];

  for (const regex of metaPatterns) {
    const m = html.match(regex);
    if (m?.[1]) {
      candidates.push(decodeHtmlEntities(m[1].trim()));
    }
  }

  for (const raw of candidates) {
    try {
      const resolved = new URL(raw, pageUrl).toString();
      if (GENERIC_PLACEHOLDER_PATTERNS.some((p) => p.test(resolved))) {
        continue;
      }
      return { candidateUrl: resolved };
    } catch {
      // Ignore malformed candidate
    }
  }

  return {
    candidateUrl: null,
    errorHint:
      'This URL is a webpage, not a direct image file. Right-click the photo and choose "Copy image address" (e.g. ending in .jpg, .png, or .webp).',
  };
}

function getNormalizedImageMime(contentTypeHeader: string | null): string | null {
  if (!contentTypeHeader) return null;
  const mime = contentTypeHeader.split(';')[0].trim().toLowerCase();
  return ALLOWED_IMAGE_MIMES.has(mime) ? mime : null;
}

mediaRouter.post('/resolve', rateLimit(60_000, 60), async (req, res) => {
  const rawInput = typeof req.body?.url === 'string' ? req.body.url : '';
  const normalized = normalizeKnownShareUrl(rawInput);

  if (!normalized) {
    res.status(400).json({ ok: false, error: 'Please enter an image URL.' });
    return;
  }

  try {
    const { response, finalUrl } = await fetchExternalWithVerifiedRedirects(normalized);
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      res.status(422).json({
        ok: false,
        error: `Could not load image (server returned HTTP ${response.status}). Check that the link is public.`,
      });
      return;
    }

    const imageMime = getNormalizedImageMime(response.headers.get('content-type'));
    if (imageMime) {
      await response.body?.cancel().catch(() => undefined);
      res.json({
        ok: true,
        resolvedUrl: finalUrl,
        contentType: imageMime,
        changed: finalUrl !== rawInput.trim(),
      });
      return;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      await response.body?.cancel().catch(() => undefined);
      res.status(422).json({
        ok: false,
        error: 'This URL does not point to a supported image (JPG, PNG, WebP, GIF).',
      });
      return;
    }

    const htmlBuf = await readBoundedBytes(response, MAX_HTML_BYTES);
    const html = htmlBuf.toString('utf8');
    const extracted = extractImageCandidateFromHtml(html, finalUrl);

    if (!extracted.candidateUrl) {
      res.status(422).json({
        ok: false,
        error:
          extracted.errorHint ||
          'No direct image was found at that link. Right-click the photo and select "Copy image address".',
      });
      return;
    }

    const second = await fetchExternalWithVerifiedRedirects(extracted.candidateUrl);
    const secondMime = getNormalizedImageMime(second.response.headers.get('content-type'));
    await second.response.body?.cancel().catch(() => undefined);

    if (!second.response.ok || !secondMime) {
      res.status(422).json({
        ok: false,
        error: 'Found a linked image URL, but it could not be loaded. Try pasting a direct .jpg/.png/.webp link.',
      });
      return;
    }

    res.json({
      ok: true,
      resolvedUrl: second.finalUrl,
      contentType: secondMime,
      changed: true,
    });
  } catch (err: any) {
    res.status(422).json({
      ok: false,
      error: err?.message || 'Could not load image from this URL.',
    });
  }
});

mediaRouter.get('/proxy', rateLimit(60_000, 180), async (req, res) => {
  const rawInput = typeof req.query?.url === 'string' ? req.query.url : '';
  const normalized = normalizeKnownShareUrl(rawInput);

  if (!normalized) {
    res.status(400).json({ error: 'Missing image URL.' });
    return;
  }

  try {
    let { response, finalUrl } = await fetchExternalWithVerifiedRedirects(normalized);
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      res.status(422).json({ error: `Remote server returned HTTP ${response.status}.` });
      return;
    }

    let imageMime = getNormalizedImageMime(response.headers.get('content-type'));

    if (!imageMime) {
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
        const htmlBuf = await readBoundedBytes(response, MAX_HTML_BYTES);
        const extracted = extractImageCandidateFromHtml(htmlBuf.toString('utf8'), finalUrl);
        if (!extracted.candidateUrl) {
          res.status(422).json({ error: extracted.errorHint || 'URL did not contain an image.' });
          return;
        }
        const second = await fetchExternalWithVerifiedRedirects(extracted.candidateUrl);
        response = second.response;
        finalUrl = second.finalUrl;
        imageMime = getNormalizedImageMime(response.headers.get('content-type'));
      } else {
        await response.body?.cancel().catch(() => undefined);
      }
    }

    if (!response.ok || !imageMime) {
      await response.body?.cancel().catch(() => undefined);
      res.status(422).json({ error: 'URL did not return a valid raster image.' });
      return;
    }

    const imageBuffer = await readBoundedBytes(response, MAX_IMAGE_BYTES);
    if (imageBuffer.length === 0) {
      res.status(422).json({ error: 'Image file is empty.' });
      return;
    }

    res.setHeader('Content-Type', imageMime);
    res.setHeader('Content-Length', String(imageBuffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(imageBuffer);
  } catch (err: any) {
    res.status(422).json({ error: err?.message || 'Unable to proxy image.' });
  }
});
