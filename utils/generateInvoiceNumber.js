// Builds an invoice number from the user's configured format.
// Supported tokens: {PREFIX} {YYYY} {YY} {MM} {SEQ}
// Example: "{PREFIX}-{YYYY}-{SEQ}" -> "INV-2026-00042"

const DEFAULT_FORMAT = '{PREFIX}-{YYYY}-{SEQ}';

function generateInvoiceNumber({ prefix = 'INV', format = DEFAULT_FORMAT, sequence, date = new Date() }) {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return (format || DEFAULT_FORMAT)
    .replace(/{PREFIX}/g, prefix)
    .replace(/{YYYY}/g, yyyy)
    .replace(/{YY}/g, yyyy.slice(-2))
    .replace(/{MM}/g, mm)
    .replace(/{SEQ}/g, String(sequence).padStart(5, '0'));
}

module.exports = { generateInvoiceNumber, DEFAULT_FORMAT };
