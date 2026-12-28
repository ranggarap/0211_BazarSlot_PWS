/**
 * Header CORS seragam untuk seluruh endpoint (termasuk dokumentasi dan berkas
 * unggahan). Permintaan preflight OPTIONS dijawab 204 tanpa menyentuh database.
 */
function cors(req, res, next) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-HTTP-Method-Override');
  res.set('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
}

module.exports = cors;
