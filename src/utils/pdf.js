/**
 * Pembuat PDF satu halaman sederhana (PDF 1.4, font Helvetica).
 * Tidak memerlukan pustaka eksternal agar ringan di lingkungan serverless.
 */
const TRANSLITERATION = {
  '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"',
  '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u2022': '-',
  '\u00A0': ' ', '\u00AE': '(R)', '\u00A9': '(C)', '\u2122': 'TM',
};

function pdfEscape(text) {
  let value = String(text);
  value = value.replace(/[\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u2022\u00A0\u00AE\u00A9\u2122]/g, (char) => TRANSLITERATION[char] || char);
  value = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  value = value.replace(/[^\x20-\x7E]/g, '?');
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function pdfFromLines(lines) {
  let content = 'BT\n/F1 11 Tf\n50 792 Td\n15 TL\n';
  for (const line of lines) {
    content += `(${pdfEscape(line)}) Tj\nT*\n`;
  }
  content += 'ET\n';

  const objects = {
    1: '<< /Type /Catalog /Pages 2 0 R >>',
    2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] '
      + '/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    4: `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  };

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = {};
  for (const [number, object] of Object.entries(objects)) {
    offsets[number] = pdf.length;
    pdf += `${number} 0 obj\n${object}\nendobj\n`;
  }

  const xrefPosition = pdf.length;
  pdf += `xref\n0 ${Object.keys(objects).length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= Object.keys(objects).length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${Object.keys(objects).length + 1} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xrefPosition}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}

module.exports = { pdfEscape, pdfFromLines };
