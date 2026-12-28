/**
 * Method override: POST + _method (field form/query) atau header
 * X-HTTP-Method-Override diubah menjadi PUT/PATCH/DELETE sebelum routing.
 * Dipakai aplikasi Android saat mengubah data melalui multipart.
 */
function methodOverride(req, res, next) {
  if (req.method !== 'POST') return next();

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  const isForm = contentType.startsWith('multipart/form-data')
    || contentType.startsWith('application/x-www-form-urlencoded');
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const query = req.query && typeof req.query === 'object' ? req.query : {};

  let override;
  if (isForm && Object.prototype.hasOwnProperty.call(body, '_method')) {
    override = body._method;
  } else if (Object.prototype.hasOwnProperty.call(query, '_method')) {
    override = query._method;
  } else if (req.headers['x-http-method-override'] !== undefined) {
    override = req.headers['x-http-method-override'];
  }

  if (typeof override === 'string' && override !== '') {
    req.method = override.toUpperCase();
  }
  next();
}

module.exports = methodOverride;
