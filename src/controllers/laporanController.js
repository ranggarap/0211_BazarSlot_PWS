const ApiError = require('../utils/ApiError');
const { sendOk } = require('../utils/http');
const {
  queryParam, trimString, toInt, validDate, dateTimePrint, dateTimeStamp, numberFormatId,
} = require('../utils/request');
const { all } = require('../utils/db');
const { requireAdmin } = require('../middleware/auth');
const { pdfFromLines } = require('../utils/pdf');
const { normalizeRow } = require('../utils/payloads');

const LAPORAN_STATUSES = ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'];

async function laporanPendaftaran(req, res) {
  requireAdmin(req.user);

  const from = trimString(queryParam(req, 'from', ''));
  const to = trimString(queryParam(req, 'to', ''));
  const format = trimString(queryParam(req, 'format', 'json')).toLowerCase();
  const status = trimString(queryParam(req, 'status', '')).toUpperCase();
  const rawEventId = queryParam(req, 'event_id');
  const eventId = rawEventId !== null && rawEventId !== '' ? toInt(rawEventId) : 0;

  const errors = {};
  if (from !== '' && !validDate(from)) {
    errors.from = 'Format tanggal awal harus YYYY-MM-DD.';
  }
  if (to !== '' && !validDate(to)) {
    errors.to = 'Format tanggal akhir harus YYYY-MM-DD.';
  }
  if (from !== '' && to !== '' && validDate(from) && validDate(to) && to < from) {
    errors.to = 'Tanggal akhir tidak boleh sebelum tanggal awal.';
  }
  if (status !== '' && !LAPORAN_STATUSES.includes(status)) {
    errors.status = 'Status harus MENUNGGU, DITERIMA, DITOLAK, atau DIBATALKAN.';
  }
  if (!['json', 'pdf'].includes(format)) {
    errors.format = 'Format harus json atau pdf.';
  }
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const where = [];
  const params = [];
  if (from !== '') {
    where.push('DATE(p.created_at) >= ?');
    params.push(from);
  }
  if (to !== '') {
    where.push('DATE(p.created_at) <= ?');
    params.push(to);
  }
  if (status !== '') {
    where.push('p.status = ?');
    params.push(status);
  }
  if (eventId > 0) {
    where.push('p.id_event = ?');
    params.push(eventId);
  }

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const rawRows = await all(
    `SELECT p.id_pendaftaran, p.nama_usaha, p.jenis_usaha, p.status, p.created_at,
            u.nama AS nama_tenant, u.email, u.no_hp,
            e.nama_event, e.tgl_mulai, e.tgl_selesai,
            l.kode_lapak, l.blok, l.biaya_sewa,
            (SELECT pb.status FROM pembayaran pb WHERE pb.id_pendaftaran = p.id_pendaftaran LIMIT 1) AS status_pembayaran
       FROM pendaftaran p
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE ${sqlWhere}
      ORDER BY p.created_at ASC, p.id_pendaftaran ASC`,
    params
  );

  const rows = rawRows.map((raw) => {
    const row = normalizeRow(raw);
    row.id_pendaftaran = Number(row.id_pendaftaran);
    row.biaya_sewa = Number(row.biaya_sewa);
    return row;
  });

  const perStatus = {};
  for (const key of LAPORAN_STATUSES) perStatus[key] = 0;
  let totalBiaya = 0;
  for (const row of rows) {
    if (Object.prototype.hasOwnProperty.call(perStatus, row.status)) {
      perStatus[row.status] += 1;
    }
    totalBiaya += Number(row.biaya_sewa || 0);
  }

  const periode = {
    from: from !== '' ? from : null,
    to: to !== '' ? to : null,
  };

  if (format === 'json') {
    return sendOk(res, {
      periode,
      ringkasan: {
        total: rows.length,
        per_status: perStatus,
        total_biaya_sewa: totalBiaya,
      },
      items: rows,
    }, 'Laporan pendaftaran.');
  }

  /* ------------------------------------------------------------ PDF */
  const judul = 'LAPORAN PENDAFTARAN BAZARSLOT';
  const lines = [
    judul,
    '='.repeat(judul.length),
    `Dicetak       : ${dateTimePrint()}`,
    `Periode       : ${from !== '' ? from : 'awal'} s.d. ${to !== '' ? to : 'sekarang'}`,
    `Status        : ${status !== '' ? status : 'SEMUA'}`,
    '',
    'RINGKASAN',
    `Total pendaftaran : ${rows.length}`,
    `MENUNGGU          : ${perStatus.MENUNGGU}`,
    `DITERIMA          : ${perStatus.DITERIMA}`,
    `DITOLAK           : ${perStatus.DITOLAK}`,
    `DIBATALKAN        : ${perStatus.DIBATALKAN}`,
    `Total biaya sewa  : Rp ${numberFormatId(totalBiaya)}`,
    '',
    'DAFTAR PENDAFTARAN',
    '-'.repeat(78),
  ];

  const maxRows = 30;
  rows.slice(0, maxRows).forEach((row, index) => {
    lines.push(`${index + 1}. ${row.nama_usaha} (${row.nama_tenant})`);
    lines.push(`   Event  : ${row.nama_event}`);
    lines.push(`   Lapak  : ${row.kode_lapak} | Status: ${row.status} | Bayar: ${row.status_pembayaran ?? 'BELUM_BAYAR'}`);
    lines.push(`   Tanggal: ${String(row.created_at ?? '').slice(0, 10)} | Biaya: Rp ${numberFormatId(row.biaya_sewa)}`);
  });

  if (rows.length > maxRows) {
    lines.push('');
    lines.push(`... dan ${rows.length - maxRows} pendaftaran lainnya.`);
    lines.push('Gunakan format=json untuk data lengkap.');
  }

  lines.push('');
  lines.push('Dicetak otomatis oleh BazarSlot API.');

  const buffer = pdfFromLines(lines);
  return res.status(200)
    .set('Content-Type', 'application/pdf')
    .set('Content-Disposition', `attachment; filename="laporan-pendaftaran-${dateTimeStamp()}.pdf"`)
    .set('Content-Length', String(buffer.length))
    .send(buffer);
}

module.exports = { laporanPendaftaran };
