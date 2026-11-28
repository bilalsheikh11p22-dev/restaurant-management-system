/** Dependency-free receipt PDF generator (single page, Helvetica, text layout). */
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, '?');
const money = (n, sym = 'Rs.') => `${sym} ${Number(n || 0).toLocaleString('en-US')}`;
const pad = (l, r, width = 44) => `${l}${' '.repeat(Math.max(1, width - String(l).length - String(r).length))}${r}`;

export const buildReceiptLines = (order, settings = {}, payments = []) => {
  const sym = settings.currencySymbol || 'Rs.';
  const lines = [];
  lines.push({ t: settings.name || 'Restaurant', size: 14, center: true, bold: true });
  if (settings.address) lines.push({ t: settings.address, center: true });
  if (settings.phone) lines.push({ t: `Tel: ${settings.phone}`, center: true });
  lines.push({ t: '-'.repeat(44) });
  lines.push({ t: `Order: ${order.orderNumber}` });
  lines.push({ t: `Date : ${new Date(order.createdAt).toLocaleString('en-GB')}` });
  lines.push({ t: `Type : ${String(order.orderType).replace('_', ' ')}  (${order.orderSource})` });
  if (order.tableName) lines.push({ t: `Table: ${order.tableName}` });
  if (order.customerName) lines.push({ t: `Customer: ${order.customerName}` });
  lines.push({ t: '-'.repeat(44) });
  for (const it of order.items) {
    lines.push({ t: pad(`${it.qty} x ${it.name}${it.variantName ? ` (${it.variantName})` : ''}`.slice(0, 32), money(it.itemTotal, sym)) });
    for (const m of it.selectedModifiers || []) lines.push({ t: `    + ${m.name}` });
  }
  lines.push({ t: '-'.repeat(44) });
  lines.push({ t: pad('Subtotal', money(order.subtotal, sym)) });
  if (order.discount) lines.push({ t: pad('Discount', `- ${money(order.discount, sym)}`) });
  if (order.tax) lines.push({ t: pad(`Tax (${settings.taxPercent ?? ''}%)`, money(order.tax, sym)) });
  if (order.serviceCharge) lines.push({ t: pad('Service charge', money(order.serviceCharge, sym)) });
  if (order.deliveryFee) lines.push({ t: pad('Delivery fee', money(order.deliveryFee, sym)) });
  lines.push({ t: pad('TOTAL', money(order.total, sym)), bold: true, size: 12 });
  lines.push({ t: '-'.repeat(44) });
  for (const p of payments.filter((x) => x.status === 'completed')) {
    lines.push({ t: pad(`${p.type === 'refund' ? 'Refund' : 'Paid'} (${p.method})`, `${p.type === 'refund' ? '- ' : ''}${money(p.amount, sym)}`) });
  }
  lines.push({ t: pad('Payment status', String(order.paymentStatus).replace('_', ' ')) });
  if (order.changeDue) lines.push({ t: pad('Change', money(order.changeDue, sym)) });
  lines.push({ t: '' });
  lines.push({ t: 'Thank you for dining with us!', center: true });
  return lines;
};

export const renderReceiptPdf = (lines, watermark = '') => {
  const width = 300;
  const lineHeight = 14;
  const height = Math.max(300, lines.length * lineHeight + 60);
  let y = height - 30;
  let content = '';
  for (const l of lines) {
    const size = l.size || 9;
    const font = l.bold ? 'F2' : 'F1';
    const approx = esc(l.t).length * size * 0.6;
    const x = l.center ? Math.max(10, (width - approx) / 2) : 14;
    content += `BT /${font} ${size} Tf ${x.toFixed(1)} ${y} Td (${esc(l.t)}) Tj ET\n`;
    y -= size + 5;
  }
  // Diagonal watermark drawn first so the receipt text sits on top of it
  if (watermark) {
    const wsize = 26;
    const wx = (width - esc(watermark).length * wsize * 0.6 * 0.707) / 2;
    content = `q 0.707 0.707 -0.707 0.707 ${Math.max(10, wx).toFixed(1)} ${(height * 0.3).toFixed(1)} cm BT /F2 ${wsize} Tf 0.78 0.90 0.80 rg 0 0 Td (${esc(watermark)}) Tj ET Q\n${content}`;
  }
  const objs = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 6 0 R /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>');
  objs.push(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`);
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => { pdf += `${String(o).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
};
