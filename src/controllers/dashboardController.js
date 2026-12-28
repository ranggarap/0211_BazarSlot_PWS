const { sendOk } = require('../utils/http');
const { all, one } = require('../utils/db');
const { normalizeRow } = require('../utils/payloads');

const EVENT_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED'];
const LAPAK_STATUSES = ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'];
const PENDAFTARAN_STATUSES = ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'];
const PEMBAYARAN_STATUSES = ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'];

/** Melengkapi hasil GROUP BY status menjadi semua status (yang kosong bernilai 0). */
function statusCounts(rows, allowed) {
  const out = {};
  for (const status of allowed) out[status] = 0;
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(out, row.status)) {
      out[row.status] = Number(row.n);
    }
  }
  return out;
}

function totalOf(counts) {
  return Object.values(counts).reduce((sum, value) => sum + Number(value), 0);
}

async function adminSummary(res) {
  const eventCounts = statusCounts(
    await all('SELECT status, COUNT(*) AS n FROM events GROUP BY status'),
    EVENT_STATUSES
  );
  const lapakCounts = statusCounts(
    await all('SELECT status, COUNT(*) AS n FROM lapak GROUP BY status'),
    LAPAK_STATUSES
  );
  const pendaftaranCounts = statusCounts(
    await all('SELECT status, COUNT(*) AS n FROM pendaftaran GROUP BY status'),
    PENDAFTARAN_STATUSES
  );
  const pembayaranCounts = statusCounts(
    await all('SELECT status, COUNT(*) AS n FROM pembayaran GROUP BY status'),
    PEMBAYARAN_STATUSES
  );

  const pendapatanRow = await one(
    "SELECT COALESCE(SUM(jumlah), 0) AS total FROM pembayaran WHERE status = 'LUNAS'"
  );
  const penggunaRow = await one(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN role = 'TENANT' THEN 1 ELSE 0 END), 0) AS tenant,
            COALESCE(SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END), 0) AS admin
       FROM users`
  );
  const produkRow = await one('SELECT COUNT(*) AS n FROM produk');
  const dokumenRow = await one('SELECT COUNT(*) AS n FROM dokumen');

  const terbaru = (await all(
    `SELECT p.id_pendaftaran, p.nama_usaha, p.status, p.created_at,
            u.nama AS nama_tenant, e.nama_event, l.kode_lapak
       FROM pendaftaran p
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      ORDER BY p.created_at DESC, p.id_pendaftaran DESC
      LIMIT 5`
  )).map((row) => ({ ...normalizeRow(row), id_pendaftaran: Number(row.id_pendaftaran) }));

  return sendOk(res, {
    role: 'ADMIN',
    events: { total: totalOf(eventCounts), per_status: eventCounts },
    lapak: { total: totalOf(lapakCounts), per_status: lapakCounts },
    pendaftaran: { total: totalOf(pendaftaranCounts), per_status: pendaftaranCounts },
    pembayaran: {
      total: totalOf(pembayaranCounts),
      per_status: pembayaranCounts,
      total_pendapatan: Number(pendapatanRow ? pendapatanRow.total : 0),
    },
    pengguna: {
      total: Number(penggunaRow ? penggunaRow.total : 0),
      tenant: Number(penggunaRow ? penggunaRow.tenant : 0),
      admin: Number(penggunaRow ? penggunaRow.admin : 0),
    },
    produk: { total: Number(produkRow ? produkRow.n : 0) },
    dokumen: { total: Number(dokumenRow ? dokumenRow.n : 0) },
    pendaftaran_terbaru: terbaru,
  }, 'Ringkasan dashboard Admin.');
}

async function tenantSummary(req, res) {
  const userId = Number(req.user.id_user);

  const pendaftaranCounts = statusCounts(
    await all('SELECT status, COUNT(*) AS n FROM pendaftaran WHERE id_user = ? GROUP BY status', [userId]),
    PENDAFTARAN_STATUSES
  );
  const pembayaranCounts = statusCounts(
    await all(
      `SELECT pb.status, COUNT(*) AS n
         FROM pembayaran pb
         JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
        WHERE p.id_user = ?
        GROUP BY pb.status`,
      [userId]
    ),
    PEMBAYARAN_STATUSES
  );

  const dibayarRow = await one(
    `SELECT COALESCE(SUM(pb.jumlah), 0) AS total
       FROM pembayaran pb
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
      WHERE p.id_user = ? AND pb.status = 'LUNAS'`,
    [userId]
  );
  const produkRow = await one(
    `SELECT COUNT(*) AS n
       FROM produk pr
       JOIN pendaftaran p ON p.id_pendaftaran = pr.id_pendaftaran
      WHERE p.id_user = ?`,
    [userId]
  );
  const dokumenRow = await one(
    `SELECT COUNT(*) AS n
       FROM dokumen d
       JOIN pembayaran pb ON pb.id_pembayaran = d.id_pembayaran
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
      WHERE p.id_user = ?`,
    [userId]
  );
  const eventRow = await one("SELECT COUNT(*) AS n FROM events WHERE status = 'PUBLISHED'");
  const lapakRow = await one(
    `SELECT COUNT(*) AS n
       FROM lapak l
       JOIN events e ON e.id_event = l.id_event
      WHERE l.status = 'TERSEDIA' AND e.status = 'PUBLISHED'`
  );

  const terbaru = (await all(
    `SELECT p.id_pendaftaran, p.nama_usaha, p.status, p.created_at,
            e.nama_event, l.kode_lapak,
            (SELECT pb.status FROM pembayaran pb WHERE pb.id_pendaftaran = p.id_pendaftaran LIMIT 1) AS status_pembayaran
       FROM pendaftaran p
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE p.id_user = ?
      ORDER BY p.created_at DESC, p.id_pendaftaran DESC
      LIMIT 5`,
    [userId]
  )).map((row) => ({ ...normalizeRow(row), id_pendaftaran: Number(row.id_pendaftaran) }));

  return sendOk(res, {
    role: 'TENANT',
    pendaftaran: { total: totalOf(pendaftaranCounts), per_status: pendaftaranCounts },
    pembayaran: {
      total: totalOf(pembayaranCounts),
      per_status: pembayaranCounts,
      total_dibayar: Number(dibayarRow ? dibayarRow.total : 0),
    },
    produk: { total: Number(produkRow ? produkRow.n : 0) },
    dokumen: { total: Number(dokumenRow ? dokumenRow.n : 0) },
    event_tersedia: Number(eventRow ? eventRow.n : 0),
    lapak_tersedia: Number(lapakRow ? lapakRow.n : 0),
    pendaftaran_terbaru: terbaru,
  }, 'Ringkasan dashboard Tenant.');
}

async function summary(req, res) {
  if (req.user.role === 'ADMIN') return adminSummary(res);
  return tenantSummary(req, res);
}

module.exports = { summary };
