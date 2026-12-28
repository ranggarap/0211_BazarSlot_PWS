require('dotenv').config();

/**
 * Konfigurasi Sequelize (dipakai sequelize-cli dan aplikasi).
 *
 * Urutan pemilihan koneksi:
 * 1. DATABASE_URL / POSTGRES_URL (connection string, mis. Supabase/Vercel)
 * 2. DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS (PostgreSQL lokal)
 *
 * SSL otomatis aktif untuk host non-lokal, atau paksa lewat DB_SSL=true/false.
 */
function urlNeedsSsl(url) {
  const flag = String(process.env.DB_SSL || '').toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  try {
    const host = new URL(url).hostname;
    return !['localhost', '127.0.0.1', '::1'].includes(host);
  } catch {
    return true;
  }
}

function buildConfig() {
  const env = process.env;
  const urlVar = env.DATABASE_URL ? 'DATABASE_URL' : (env.POSTGRES_URL ? 'POSTGRES_URL' : null);

  if (urlVar) {
    const ssl = urlNeedsSsl(env[urlVar]);
    return {
      use_env_variable: urlVar,
      dialect: 'postgres',
      dialectOptions: ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
      logging: false,
    };
  }

  const ssl = String(env.DB_SSL || '').toLowerCase() === 'true';
  return {
    username: env.DB_USER || 'postgres',
    password: env.DB_PASS || '',
    database: env.DB_NAME || 'bazarslot',
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT || 5432),
    dialect: 'postgres',
    dialectOptions: ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
    logging: false,
  };
}

const config = buildConfig();

module.exports = {
  development: config,
  test: config,
  production: config,
};
