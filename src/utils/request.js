/**
 * Utilitas pembacaan parameter, validasi sederhana, dan pagination.
 *
 * Aturan prioritas parameter meniru perilaku sebelumnya: field form/body
 * lebih diutamakan daripada query string.
 */
const OWN = Object.prototype.hasOwnProperty;

function unwrap(value) {
  if (Array.isArray(value)) {
    return value.length ? value[value.length - 1] : undefined;
  }
  return value;
}

function hasParam(req, key) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (OWN.call(body, key)) return true;
  const query = req.query && typeof req.query === 'object' ? req.query : {};
  return OWN.call(query, key);
}

function param(req, key, defaultValue = null) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (OWN.call(body, key)) return unwrap(body[key]);
  const query = req.query && typeof req.query === 'object' ? req.query : {};
  if (OWN.call(query, key)) return unwrap(query[key]);
  return defaultValue;
}

function queryParam(req, key, defaultValue = null) {
  const query = req.query && typeof req.query === 'object' ? req.query : {};
  if (OWN.call(query, key)) return unwrap(query[key]);
  return defaultValue;
}

/** Setara (string) pada PHP: null/undefined menjadi string kosong. */
function asString(value, defaultValue = '') {
  value = unwrap(value);
  if (value === undefined) return defaultValue;
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? '1' : '';
  return String(value);
}

function trimString(value, defaultValue = '') {
  return asString(value, defaultValue).trim();
}

/** Setara to_int() versi PHP. */
function toInt(value, defaultValue = 0) {
  value = unwrap(value);
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.trunc(value) : 0;
  }
  const text = String(value).trim();
  if (text === '') return defaultValue;
  if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(text)) {
    const numeric = Number(text);
    return Number.isFinite(numeric) ? Math.trunc(numeric) : 0;
  }
  const parsed = parseInt(text, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] || 0;
}

/** Validasi tanggal ketat YYYY-MM-DD (setara checkdate). */
function validDate(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 32767 || month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

function pagination(req) {
  const rawPage = queryParam(req, 'page');
  const rawLimit = queryParam(req, 'limit');
  const page = Math.max(1, rawPage === null || rawPage === undefined ? 1 : toInt(rawPage, 0));
  let limit = rawLimit === null || rawLimit === undefined ? 20 : toInt(rawLimit, 0);
  if (limit < 1) limit = 20;
  if (limit > 100) limit = 100;
  return { page, limit, offset: (page - 1) * limit };
}

/**
 * Menambahkan kondisi pencarian LIKE (case-insensitive) ke array where/params.
 * Karakter %, _, dan \ pada kata kunci di-escape agar dicari sebagai literal.
 */
function pushLike(columns, keyword, where, params) {
  const text = asString(keyword).trim();
  if (text === '') return;
  const escaped = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  const parts = [];
  for (const column of columns) {
    parts.push(`${column} ILIKE ?`);
    params.push(escaped);
  }
  where.push(`(${parts.join(' OR ')})`);
}

function two(n) {
  return String(n).padStart(2, '0');
}

function todayString(date = new Date()) {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function dateTimeStamp(date = new Date()) {
  return `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}

/** Format cetak Indonesia: "dd-mm-yyyy HH:ii". */
function dateTimePrint(date = new Date()) {
  return `${two(date.getDate())}-${two(date.getMonth() + 1)}-${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** ISO 8601 dengan offset zona waktu lokal (setara date('c') pada PHP). */
function isoLocal(date = new Date()) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
    + `T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
    + `${sign}${two(Math.floor(abs / 60))}:${two(abs % 60)}`;
}

/** Format angka ribuan Indonesia: 150000 -> "150.000". */
function numberFormatId(value) {
  const n = Math.trunc(Number(value) || 0);
  const sign = n < 0 ? '-' : '';
  return sign + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Validator email ringan yang cukup ketat untuk format umum. */
function isValidEmail(value) {
  if (typeof value !== 'string' || value.length > 254) return false;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(value);
}

function byteLength(value) {
  return Buffer.byteLength(String(value), 'utf8');
}

function isBlank(value) {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

module.exports = {
  hasParam,
  param,
  queryParam,
  asString,
  trimString,
  toInt,
  validDate,
  pagination,
  pushLike,
  todayString,
  dateTimeStamp,
  dateTimePrint,
  isoLocal,
  numberFormatId,
  isValidEmail,
  byteLength,
  isBlank,
};
