import { brotliCompress, constants as zlibConstants, gzip } from 'zlib';
import type { NextFunction, Request, Response } from 'express';

/** Below this size compression costs more than it saves. */
const MIN_BYTES = 1024;
const COMPRESSIBLE = /json|text\/|javascript|xml|csv|svg/i;

/**
 * Small, dependency-free response compression for API payloads (JSON lists are typically 5–10×
 * smaller on the wire). It only wraps `res.send`, so Server-Sent Event streams — which write
 * with `res.write` — are never buffered or delayed. Brotli (fast setting) is preferred, then gzip.
 */
export function compressResponses() {
  return (req: Request, res: Response, next: NextFunction) => {
    const accept = String(req.headers['accept-encoding'] ?? '');
    const encoding = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
    if (!encoding || req.method === 'HEAD') return next();

    const originalSend = res.send.bind(res);
    res.send = ((body?: unknown) => {
      if (res.headersSent || res.getHeader('Content-Encoding') || body === undefined || body === null) {
        return originalSend(body);
      }
      const isString = typeof body === 'string';
      if (!isString && !Buffer.isBuffer(body)) return originalSend(body); // objects: res.json re-enters as a string
      const raw = isString ? Buffer.from(body as string) : (body as Buffer);
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', isString ? 'text/html; charset=utf-8' : 'application/octet-stream');
      if (raw.length < MIN_BYTES || !COMPRESSIBLE.test(String(res.getHeader('Content-Type')))) {
        return originalSend(body);
      }

      const done = (err: Error | null, out: Buffer) => {
        if (err || res.headersSent) {
          originalSend(raw);
          return;
        }
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Vary', 'Accept-Encoding');
        res.removeHeader('Content-Length');
        originalSend(out);
      };
      if (encoding === 'br') {
        brotliCompress(
          raw,
          { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.length } },
          done,
        );
      } else {
        gzip(raw, { level: 6 }, done);
      }
      return res;
    }) as Response['send'];
    next();
  };
}
