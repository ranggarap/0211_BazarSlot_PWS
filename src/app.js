require('dotenv').config();

const path = require('path');
const express = require('express');
const { connectDatabase } = require('../config/database');
const cors = require('./middleware/cors');
const parseBody = require('./middleware/parseBody');
const methodOverride = require('./middleware/methodOverride');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { rootInfo } = require('./controllers/metaController');
const swaggerRouter = require('../docs/swagger');
const v1Router = require('./routes');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

/**
 * Membuat aplikasi Express. Dipisah dari listener agar dapat diimpor oleh
 * Vercel (serverless) maupun pengujian tanpa membuka port.
 */
function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // CORS + pembacaan body (JSON, urlencoded, multipart) + method override.
  app.use(cors);
  app.use(parseBody);
  app.use(methodOverride);

  // Dokumentasi OpenAPI/Swagger dapat diakses tanpa login dan tanpa database.
  app.use(swaggerRouter);

  // Berkas unggahan lokal (driver "local"); di Supabase URL mengarah ke Storage.
  app.use('/uploads', express.static(UPLOAD_DIR, {
    fallthrough: true,
    index: false,
    maxAge: '1h',
  }));

  // Halaman informasi API (tanpa database).
  app.get('/', rootInfo);

  // Gerbang koneksi database yang malas (lazy): endpoint /v1/health memeriksa
  // koneksi sendiri sehingga tetap menjawab walau database sedang bermasalah.
  let databaseReady = false;
  let databasePromise = null;
  app.use('/v1', async (req, res, next) => {
    if (req.path === '/health') return next();
    try {
      if (!databaseReady) {
        if (!databasePromise) databasePromise = connectDatabase();
        await databasePromise;
        databaseReady = true;
      }
      return next();
    } catch (error) {
      console.error('[BazarSlot API] Koneksi database gagal:', error.message);
      databasePromise = null;
      return res.status(500).json({
        success: false,
        message: 'Koneksi database gagal. Pastikan PostgreSQL berjalan dan konfigurasi database pada .env sudah benar.',
        errors: { detail: error.message },
      });
    }
  });

  app.use('/v1', v1Router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;
