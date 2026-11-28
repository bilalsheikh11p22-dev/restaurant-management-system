import React, { useMemo } from 'react';
import { qrSvg } from '../lib/qr';

/** Renders a QR code locally (no internet / external service needed). */
export const QrCode = ({ value, size = 160, className = '', label }) => {
  const svg = useMemo(() => { try { return qrSvg(value); } catch { return ''; } }, [value]);
  if (!svg) return <div className="flex items-center justify-center text-[10px] text-rose-500" style={{ width: size, height: size }}>QR unavailable</div>;
  return <div role="img" aria-label={label || `QR code for ${value}`} className={className} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg.replace('<svg ', '<svg width="100%" height="100%" ') }} />;
};

export const qrUrlFor = (base, token) => `${(base || 'http://localhost:3002').replace(/\/$/, '')}/table/${token}`;

/** Opens a clean print window with one card per table. */
export const printQrCards = (cards, restaurantName = 'Scan to order') => {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { alert('Please allow pop-ups to print the QR codes.'); return; }
  const html = cards.map((c) => `<div class="card"><div class="brand">${restaurantName}</div><div class="svg">${qrSvg(c.url, { border: 2 })}</div><div class="tbl">Table ${c.name}</div><div class="hint">Scan to view the menu &amp; order from your seat</div></div>`).join('');
  w.document.write(`<!doctype html><html><head><title>Table QR codes</title><style>
    body{font-family:Georgia,serif;margin:20px;color:#16110e}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
    .card{border:2px solid #16110e;border-radius:14px;padding:16px;text-align:center;page-break-inside:avoid}
    .brand{font-size:18px;font-weight:bold;letter-spacing:.08em}
    .svg{width:190px;height:190px;margin:10px auto}.svg svg{width:100%;height:100%}
    .tbl{font-size:26px;font-weight:bold;margin-top:4px}.hint{font-family:Arial,sans-serif;font-size:11px;color:#555;margin-top:6px}
    @media print{body{margin:8mm}}
  </style></head><body><div class="grid">${html}</div><script>window.onload=function(){setTimeout(function(){window.print()},300)}</script></body></html>`);
  w.document.close();
};
