// Enhanced compression middleware with Brotli support
// Requires Node.js 10.16.0+ for native Brotli support

const compression = require('compression');
const accepts = require('accepts');

/**
 * Enhanced compression middleware that prefers Brotli when available
 * Falls back to gzip/deflate for older clients
 */
function compressionMiddleware(req, res, next) {
  // Check if client accepts compression
  const accept = accepts(req);
  const encoding = accept.encoding(['br', 'gzip', 'deflate', 'identity']);

  // If client doesn't accept compression, skip
  if (encoding === 'identity' || !encoding) {
    return next();
  }

  // Set appropriate content encoding
  if (encoding === 'br') {
    res.setHeader('Content-Encoding', 'br');
    // Use Node's built-in zlib for Brotli (Node 10.16.0+)
    const zlib = require('zlib');
    const brotli = zlib.createBrotliCompress({
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 6, // 0-11, 6 is balanced
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: 0,
      },
    });

    // Store original methods
    const originalEnd = res.end;
    const originalWrite = res.write;

    // Override write to compress
    res.write = function (chunk, encoding) {
      if (!res.getHeader('Content-Encoding')) {
        res.setHeader('Content-Encoding', 'br');
      }
      return originalWrite.call(this, chunk, encoding);
    };

    // Override end to compress final chunk
    res.end = function (chunk, encoding) {
      if (chunk) {
        res.write(chunk, encoding);
      }
      return originalEnd.call(this);
    };

    // Pipe through Brotli
    res.write = function (chunk, encoding, callback) {
      if (!this._brotliStarted) {
        this._brotliStarted = true;
        brotli.pipe(this);
      }
      return brotli.write(chunk, encoding, callback);
    };

    res.end = function (chunk, encoding, callback) {
      if (chunk) {
        this.write(chunk, encoding);
      }
      return brotli.end(callback);
    };
  }

  // For gzip/deflate, use standard compression middleware
  return compression({
    filter: (req, res) => {
      if (req.headers['x-no-compression']) {
        return false;
      }
      return compression.filter(req, res);
    },
    level: 6,
    threshold: 1024, // Only compress responses > 1KB
  })(req, res, next);
}

module.exports = compressionMiddleware;

