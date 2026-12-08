// All money math is done in integer paise to avoid floating point drift.

const toPaise = (rupees) => Math.round((Number(rupees) + Number.EPSILON) * 100);
const fromPaise = (paise) => Math.round(paise) / 100;

const formatINR = (rupees) =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(rupees) || 0);

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n) {
  let s = '';
  if (n >= 100) { s += `${ONES[Math.floor(n / 100)]} Hundred `; n %= 100; }
  if (n >= 20) { s += `${TENS[Math.floor(n / 10)]} `; n %= 10; }
  if (n > 0) s += `${ONES[n]} `;
  return s;
}

// Indian numbering: crore, lakh, thousand
function amountInWords(rupees) {
  const paiseTotal = toPaise(rupees);
  let whole = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  if (whole === 0 && paise === 0) return 'Zero Rupees Only';
  let words = '';
  const crore = Math.floor(whole / 10000000); whole %= 10000000;
  const lakh = Math.floor(whole / 100000); whole %= 100000;
  const thousand = Math.floor(whole / 1000); whole %= 1000;
  if (crore) words += `${below1000(crore)}Crore `;
  if (lakh) words += `${below1000(lakh)}Lakh `;
  if (thousand) words += `${below1000(thousand)}Thousand `;
  if (whole) words += below1000(whole);
  words = words.trim();
  let out = words ? `${words} Rupees` : '';
  if (paise) out += `${out ? ' and ' : ''}${below1000(paise).trim()} Paise`;
  return `${out} Only`;
}

module.exports = { toPaise, fromPaise, formatINR, amountInWords };
