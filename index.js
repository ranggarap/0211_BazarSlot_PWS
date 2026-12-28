const app = require('./src/app');

// Jalankan server hanya saat dieksekusi langsung di komputer lokal.
// Vercel mengimpor app dari api/index.js tanpa membuka port tambahan.
if (require.main === module && !process.env.VERCEL) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => {
    const base = process.env.PUBLIC_BASE_URL || `http://localhost:${port}`;
    console.log(`BazarSlot API berjalan di ${base}`);
    console.log(`Root info   : ${base}/`);
    console.log(`Health      : ${base}/v1/health`);
    console.log(`Swagger UI  : ${base}/api-docs`);
    console.log(`OpenAPI JSON: ${base}/openapi.json`);
  });
}

module.exports = app;
