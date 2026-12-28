const ApiError = require('../utils/ApiError');

function pathPattern(path) {
  const escaped = String(path)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:[A-Za-z0-9_]+/g, '[^/]+');
  return new RegExp(`^${escaped}/?$`, 'i');
}

function collectRoutes(router) {
  const routes = [];
  for (const layer of router.stack) {
    if (!layer.route) continue;
    const methods = Object.keys(layer.route.methods)
      .filter((method) => layer.route.methods[method] && method !== '_all')
      .map((method) => method.toUpperCase());
    const regex = pathPattern(layer.route.path);
    const existing = routes.find((route) => route.regex.source === regex.source);
    if (existing) {
      for (const method of methods) {
        if (!existing.methods.includes(method)) existing.methods.push(method);
      }
    } else {
      routes.push({ regex, methods });
    }
  }
  return routes;
}

/**
 * Mengembalikan middleware 405 yang dibangkitkan otomatis dari daftar route
 * pada router: path dikenal tetapi metode tidak didukung -> 405 + header Allow.
 */
function createMethodGuard(router) {
  const routes = collectRoutes(router);
  return function methodGuard(req, res, next) {
    const path = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
    let allowed = null;
    for (const route of routes) {
      if (route.regex.test(path === '' ? '/' : path)) {
        allowed = allowed || [];
        for (const method of route.methods) {
          if (!allowed.includes(method)) allowed.push(method);
        }
      }
    }
    if (!allowed) return next();
    if (allowed.includes(req.method) || (req.method === 'HEAD' && allowed.includes('GET'))) {
      return next();
    }
    res.set('Allow', allowed.join(', '));
    return next(new ApiError(405, `Metode ${req.method} tidak didukung pada endpoint ini.`));
  };
}

module.exports = { createMethodGuard };
