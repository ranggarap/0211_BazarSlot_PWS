const { sendOk } = require('../utils/http');
const { isoLocal } = require('../utils/request');
const { one } = require('../utils/db');
const { baseUrl } = require('../utils/storage');

const APP_NAME = 'BazarSlot API';
const APP_VERSION = 'v1';

function rootInfo(req, res) {
  const base = baseUrl(req);
  return sendOk(res, {
    name: APP_NAME,
    version: APP_VERSION,
    base_url: `${base}/v1`,
    health: `${base}/v1/health`,
    documentation: `${base}/api-docs`,
    openapi: `${base}/openapi.json`,
    time: isoLocal(),
    endpoints: {
      auth: ['POST /v1/auth/register', 'POST /v1/auth/login', 'POST /v1/auth/refresh', 'POST /v1/auth/logout', 'GET|PUT /v1/auth/me'],
      users: ['GET /v1/users', 'PATCH /v1/users/{id}', 'DELETE /v1/users/{id}'],
      events: ['GET|POST /v1/events', 'GET|PUT|DELETE /v1/events/{id}', 'PATCH /v1/events/{id}/status', 'GET /v1/events/{id}/lapak'],
      lapak: ['GET|POST /v1/lapak', 'GET /v1/lapak/peta', 'GET|PUT|DELETE /v1/lapak/{id}', 'PATCH /v1/lapak/{id}/status'],
      pendaftaran: ['GET|POST /v1/pendaftaran', 'GET|PUT|DELETE /v1/pendaftaran/{id}', 'GET /v1/pendaftaran/{id}/dokumen', 'PATCH /v1/pendaftaran/{id}/verifikasi'],
      pembayaran: ['GET|POST /v1/pembayaran', 'GET|DELETE /v1/pembayaran/{id}', 'GET /v1/pembayaran/{id}/qris', 'GET|POST /v1/pembayaran/{id}/bukti', 'PATCH /v1/pembayaran/{id}/verifikasi'],
      produk: ['GET|POST /v1/produk', 'GET|PUT|DELETE /v1/produk/{id}'],
      qris: ['GET /v1/qris', 'POST /v1/qris'],
      dokumen: ['GET /v1/dokumen', 'GET /v1/dokumen/{id}', 'POST /v1/dokumen/generate', 'POST /v1/dokumen/{id}/berkas', 'PUT /v1/dokumen/{id}', 'GET /v1/dokumen/{id}/pdf', 'DELETE /v1/dokumen/{id}'],
      dashboard: ['GET /v1/dashboard/summary'],
      laporan: ['GET /v1/laporan/pendaftaran'],
    },
  }, 'BazarSlot API aktif.');
}

async function health(req, res) {
  let database = 'gagal';
  try {
    const row = await one('SELECT 1 AS ok');
    database = row && Number(row.ok) === 1 ? 'ok' : 'gagal';
  } catch (error) {
    console.error('[health] pemeriksaan database gagal:', error.message);
    database = 'gagal';
  }

  return sendOk(res, {
    name: APP_NAME,
    version: APP_VERSION,
    node: process.version,
    runtime: 'nodejs',
    database,
    time: isoLocal(),
  }, 'BazarSlot API berjalan.');
}

module.exports = { rootInfo, health, APP_NAME, APP_VERSION };
