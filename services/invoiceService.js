const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const brand = require('../config/brand');
const { formatINR, amountInWords } = require('../utils/currency');
const { resolveUpload } = require('../utils/fileUtils');

// A4 = 595.28 x 841.89 pt
const M = 40;
const W = 595.28;
const CONTENT_W = W - M * 2;
const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');

const COLS = [
  { key: 'idx', label: '#', w: 24, align: 'left' },
  { key: 'name', label: 'Item', w: 168, align: 'left' },
  { key: 'qty', label: 'Qty', w: 34, align: 'right' },
  { key: 'rate', label: 'Rate', w: 62, align: 'right' },
  { key: 'disc', label: 'Discount', w: 58, align: 'right' },
  { key: 'taxable', label: 'Taxable', w: 62, align: 'right' },
  { key: 'gst', label: 'GST', w: 35, align: 'right' },
  { key: 'total', label: 'Total', w: 72.28, align: 'right' },
];

const METHOD = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' };
const STATUS = { paid: 'Paid', unpaid: 'Unpaid', partial: 'Partially Paid' };

/**
 * Streams an A4 PDF for a saved Bill document into `stream`.
 * The data comes exclusively from the persisted invoice snapshot, never from the client.
 */
function streamInvoicePdf(bill, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: M, bufferPages: true, info: { Title: `Invoice ${bill.invoiceNumber}`, Author: bill.business?.name || 'Billing' } });
  doc.pipe(stream);

  // Fonts: bundled DejaVu has the rupee glyph. Fall back to Helvetica with "Rs." if missing.
  let regular = 'Helvetica';
  let bold = 'Helvetica-Bold';
  let rupee = 'Rs. ';
  try {
    const r = path.join(FONT_DIR, 'DejaVuSans.ttf');
    const b = path.join(FONT_DIR, 'DejaVuSans-Bold.ttf');
    if (fs.existsSync(r) && fs.existsSync(b)) {
      doc.registerFont('Regular', r);
      doc.registerFont('Bold', b);
      regular = 'Regular'; bold = 'Bold'; rupee = '₹';
    }
  } catch { /* use fallback */ }

  const money = (n) => `${rupee}${formatINR(n)}`;
  const t = bill.totals;
  const biz = bill.business || {};

  // ---------- Header band ----------
  doc.rect(0, 0, W, 112).fill(brand.black);
  doc.rect(0, 112, W, 4).fill(brand.purple);

  let textX = M;
  const logoPath = resolveUpload(biz.logo);
  if (logoPath && fs.existsSync(logoPath)) {
    try {
      doc.roundedRect(M, 24, 64, 64, 8).fill(brand.white);
      doc.image(logoPath, M + 4, 28, { fit: [56, 56], align: 'center', valign: 'center' });
      textX = M + 80;
    } catch { /* unreadable logo: skip */ }
  }
  doc.fillColor(brand.white).font(bold).fontSize(19).text(biz.name || 'Business', textX, 28, { width: 300, height: 26, ellipsis: true });
  doc.font(regular).fontSize(8.5).fillColor('#D4D4D4');
  const bizLines = [biz.address, [biz.phone, biz.email].filter(Boolean).join('  |  '), biz.gstin ? `GSTIN: ${biz.gstin}` : ''].filter(Boolean);
  doc.text(bizLines.join('\n'), textX, 54, { width: 300, height: 52, ellipsis: true, lineGap: 1.5 });

  doc.font(bold).fontSize(20).fillColor(brand.purple).text(bill.taxConfig?.gstEnabled ? 'TAX INVOICE' : 'INVOICE', W - M - 200, 28, { width: 200, align: 'right' });
  doc.font(regular).fontSize(9).fillColor(brand.white).text(bill.invoiceNumber, W - M - 200, 56, { width: 200, align: 'right' });
  doc.fillColor('#D4D4D4').text(new Date(bill.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }), W - M - 200, 70, { width: 200, align: 'right' });

  // ---------- Billed to / invoice details ----------
  let y = 136;
  const half = CONTENT_W / 2 - 8;
  const cust = bill.customer || {};
  const custLines = [cust.phone && `Phone: ${cust.phone}`, cust.email, cust.address, cust.gstin && `GSTIN: ${cust.gstin}`].filter(Boolean).join('\n');
  const custH = doc.font(regular).fontSize(9).heightOfString(custLines || ' ', { width: half - 24 });
  const nameH = doc.font(bold).fontSize(11).heightOfString(cust.name || '', { width: half - 24 });
  const boxH = Math.max(76, 34 + nameH + custH);

  doc.roundedRect(M, y, half, boxH, 6).fill(brand.surface);
  doc.rect(M, y, 3, boxH).fill(brand.purple);
  doc.fillColor(brand.purple).font(bold).fontSize(8).text('BILLED TO', M + 14, y + 10);
  doc.fillColor(brand.text).font(bold).fontSize(11).text(cust.name || '', M + 14, y + 24, { width: half - 24 });
  doc.fillColor(brand.muted).font(regular).fontSize(9).text(custLines, M + 14, y + 26 + nameH, { width: half - 24 });

  const x2 = M + half + 16;
  doc.roundedRect(x2, y, half, boxH, 6).fill(brand.surface);
  doc.rect(x2, y, 3, boxH).fill(brand.purple);
  doc.fillColor(brand.purple).font(bold).fontSize(8).text('INVOICE DETAILS', x2 + 14, y + 10);
  const details = [
    ['Invoice No.', bill.invoiceNumber],
    ['Date', new Date(bill.invoiceDate).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })],
    ['Place of supply', bill.placeOfSupplyName ? `${bill.placeOfSupplyName} (${bill.placeOfSupplyCode})` : '-'],
  ];
  let dy = y + 26;
  details.forEach(([k, v]) => {
    doc.fillColor(brand.muted).font(regular).fontSize(8.5).text(k, x2 + 14, dy, { width: 80 });
    doc.fillColor(brand.text).font(bold).fontSize(8.5).text(v, x2 + 96, dy, { width: half - 110 });
    dy += 14;
  });
  y += boxH + 20;

  // ---------- Items table ----------
  const drawTableHeader = (top) => {
    doc.rect(M, top, CONTENT_W, 22).fill(brand.black);
    let cx = M;
    doc.font(bold).fontSize(8.5).fillColor(brand.white);
    COLS.forEach((c) => {
      doc.text(c.label, cx + 5, top + 7, { width: c.w - 10, align: c.align });
      cx += c.w;
    });
    return top + 22;
  };
  y = drawTableHeader(y);

  bill.items.forEach((it, i) => {
    const sub = [it.hsnCode && `HSN/SAC: ${it.hsnCode}`, it.discountType !== 'none' && it.itemDiscount > 0 ? `Discount: ${it.discountType === 'percent' ? `${it.discountValue}%` : money(it.discountValue)}` : ''].filter(Boolean).join('   ');
    doc.font(bold).fontSize(9);
    const nH = doc.heightOfString(it.name, { width: COLS[1].w - 10 });
    const sH = sub ? doc.font(regular).fontSize(7.5).heightOfString(sub, { width: COLS[1].w - 10 }) : 0;
    const rowH = Math.max(24, nH + sH + 12);

    if (y + rowH > 760) {
      doc.addPage();
      y = drawTableHeader(M);
    }
    if (i % 2 === 1) doc.rect(M, y, CONTENT_W, rowH).fill(brand.surface);

    const cells = {
      idx: String(i + 1),
      qty: String(it.quantity),
      rate: formatINR(it.unitPrice),
      disc: formatINR(it.itemDiscount + (it.billDiscountShare || 0)),
      taxable: formatINR(it.taxableValue),
      gst: `${it.gstRate}%`,
      total: formatINR(it.lineTotal),
    };
    let cx = M;
    COLS.forEach((c) => {
      if (c.key === 'name') {
        doc.font(bold).fontSize(9).fillColor(brand.text).text(it.name, cx + 5, y + 6, { width: c.w - 10 });
        if (sub) doc.font(regular).fontSize(7.5).fillColor(brand.muted).text(sub, cx + 5, y + 7 + nH, { width: c.w - 10 });
      } else {
        doc.font(regular).fontSize(9).fillColor(brand.text).text(cells[c.key], cx + 5, y + 6, { width: c.w - 10, align: c.align });
      }
      cx += c.w;
    });
    doc.moveTo(M, y + rowH).lineTo(M + CONTENT_W, y + rowH).lineWidth(0.5).strokeColor(brand.border).stroke();
    y += rowH;
  });

  // ---------- Totals ----------
  y += 14;
  const rows = [['Subtotal', t.grossAmount]];
  if (t.totalDiscount > 0) rows.push(['Discount', -t.totalDiscount]);
  rows.push(['Taxable amount', t.taxableAmount]);
  if (bill.taxType === 'intra') { rows.push(['CGST', t.cgst]); rows.push(['SGST', t.sgst]); }
  if (bill.taxType === 'inter') rows.push(['IGST', t.igst]);
  if (t.roundOff !== 0) rows.push(['Round off', t.roundOff]);

  const totalsH = rows.length * 17 + 42;
  const payLines = [
    ['Payment method', METHOD[bill.payment.method] || bill.payment.method],
    ['Payment status', STATUS[bill.payment.status] || bill.payment.status],
    ['Amount paid', money(bill.payment.amountPaid)],
  ];
  if (bill.payment.status !== 'paid') payLines.push(['Balance due', money(t.finalAmount - bill.payment.amountPaid)]);
  const wordsH = doc.font(regular).fontSize(8.5).heightOfString(amountInWords(t.finalAmount), { width: 230 });
  const leftH = 18 + payLines.length * 15 + 14 + wordsH;
  if (y + Math.max(totalsH, leftH) > 770) { doc.addPage(); y = M; }

  // left: payment details + amount in words
  doc.fillColor(brand.purple).font(bold).fontSize(8).text('PAYMENT DETAILS', M, y);
  let py = y + 16;
  payLines.forEach(([k, v]) => {
    doc.fillColor(brand.muted).font(regular).fontSize(9).text(k, M, py, { width: 95 });
    doc.fillColor(brand.text).font(bold).fontSize(9).text(v, M + 100, py, { width: 130 });
    py += 15;
  });
  doc.fillColor(brand.muted).font(regular).fontSize(7.5).text('AMOUNT IN WORDS', M, py + 6);
  doc.fillColor(brand.text).font(regular).fontSize(8.5).text(amountInWords(t.finalAmount), M, py + 18, { width: 230 });

  // right: totals
  const tx = W - M - 250;
  let ty = y;
  rows.forEach(([k, v]) => {
    doc.fillColor(brand.muted).font(regular).fontSize(9.5).text(k, tx, ty, { width: 120 });
    doc.fillColor(brand.text).font(regular).fontSize(9.5).text(`${v < 0 ? '-' : ''}${money(Math.abs(v))}`, tx + 120, ty, { width: 130, align: 'right' });
    ty += 17;
  });
  ty += 6;
  doc.roundedRect(tx, ty, 250, 34, 6).fill(brand.purple);
  doc.fillColor(brand.white).font(bold).fontSize(10).text('GRAND TOTAL', tx + 12, ty + 12, { width: 100 });
  doc.fontSize(14).text(money(t.finalAmount), tx + 100, ty + 9, { width: 138, align: 'right' });

  // ---------- Footer on every page ----------
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(pages.start + i);
    const fy = 842 - 62;
    doc.moveTo(M, fy).lineTo(W - M, fy).lineWidth(0.5).strokeColor(brand.border).stroke();
    doc.fillColor(brand.text).font(bold).fontSize(9).text(biz.footerMessage || 'Thank you for your business.', M, fy + 10, { width: CONTENT_W - 80, lineBreak: true, height: 24, ellipsis: true });
    doc.fillColor(brand.muted).font(regular).fontSize(7.5).text('This is a computer generated invoice.', M, fy + 36, { width: CONTENT_W - 80, lineBreak: false });
    doc.text(`Page ${i + 1} of ${pages.count}`, W - M - 80, fy + 36, { width: 80, align: 'right', lineBreak: false });

    if (bill.status === 'void') {
      doc.save();
      doc.rotate(-30, { origin: [W / 2, 420] });
      doc.fillColor(brand.danger).opacity(0.18).font(bold).fontSize(120).text('VOID', 0, 360, { width: W, align: 'center', lineBreak: false });
      doc.restore();
    }
  }

  doc.end();
}

module.exports = { streamInvoicePdf };
