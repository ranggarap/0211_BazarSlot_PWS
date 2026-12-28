/**
 * Menghasilkan docs/openapi.json dari scripts/openapi-definition.js.
 * Jalankan: npm run openapi:generate
 */
const fs = require('fs');
const path = require('path');
const { buildSpec } = require('./openapi-definition');

const spec = buildSpec();
const target = path.join(__dirname, '..', 'docs', 'openapi.json');
fs.writeFileSync(target, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

const operations = Object.values(spec.paths)
  .reduce((total, methods) => total + Object.keys(methods).length, 0);
console.log(`OpenAPI ditulis ke ${target} (${operations} operasi pada ${Object.keys(spec.paths).length} path).`);
