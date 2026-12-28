/**
 * Amplop respons JSON yang seragam:
 *   sukses       : { success: true, message, data? }
 *   daftar       : { success: true, message, data, meta: { page, limit, total, total_pages } }
 *   gagal        : { success: false, message, errors? }
 */
function sendOk(res, data = null, message = 'OK', code = 200) {
  const payload = { success: true, message };
  if (data !== null && data !== undefined) {
    payload.data = data;
  }
  return res.status(code).json(payload);
}

function sendCreated(res, data, message = 'Data berhasil dibuat.') {
  return sendOk(res, data, message, 201);
}

function sendList(res, rows, page, limit, total, message = 'OK') {
  return res.status(200).json({
    success: true,
    message,
    data: rows,
    meta: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / Math.max(1, limit)),
    },
  });
}

function sendNoContent(res) {
  return res.status(204).end();
}

module.exports = {
  sendOk,
  sendCreated,
  sendList,
  sendNoContent,
};
