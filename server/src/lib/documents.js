import sharp from 'sharp';

import { formatMinor } from './ledger.js';

const NAVY = '#0B1B33';
const EMERALD = '#0E9F6E';
const MUTED = '#5A6B84';

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

export function receiptLines(transaction, customer) {
  const recipient = transaction.recipient ?? {};
  return [
    ['Reference', transaction.reference],
    ['Date and time (UTC)', formatDateTime(transaction.created_at)],
    ['Sender', `${customer.full_name} (${customer.email})`],
    ['Recipient', recipient.label ?? 'Revolt Bank Wallet'],
    ['Type', transaction.type.replace(/_/g, ' ')],
    ['Status', transaction.status],
    ['Amount', `GBP ${formatMinor(transaction.amount_minor)}`],
    ['Fee', `GBP ${formatMinor(transaction.fee_minor)}`],
    ['Total debit', `GBP ${formatMinor(transaction.total_minor)}`],
    ['Environment', transaction.sandbox ? 'Sandbox (simulated)' : 'Live'],
  ];
}

export function buildReceiptSvg(transaction, customer) {
  const rows = receiptLines(transaction, customer)
    .map(
      ([label, value], index) => `
      <text x="72" y="${392 + index * 44}" font-family="Helvetica, Arial, sans-serif" font-size="17" fill="${MUTED}">${escapeXml(label)}</text>
      <text x="828" y="${392 + index * 44}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="600" fill="${NAVY}">${escapeXml(value)}</text>`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="980" viewBox="0 0 900 980">
    <rect width="900" height="980" fill="#FFFFFF"/>
    <rect width="900" height="210" fill="${NAVY}"/>
    <rect x="72" y="64" width="56" height="56" rx="16" fill="${EMERALD}"/>
    <text x="100" y="103" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="700" fill="#FFFFFF">R</text>
    <text x="148" y="90" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">Revolt Bank Wallet</text>
    <text x="148" y="116" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#9FD9C4">Transfer receipt</text>
    <text x="72" y="178" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="700" fill="#FFFFFF">GBP ${escapeXml(formatMinor(transaction.amount_minor))}</text>
    ${transaction.sandbox ? `<rect x="640" y="70" width="188" height="40" rx="20" fill="#123B2E"/><text x="734" y="96" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="700" fill="#9FD9C4">SANDBOX</text>` : ''}
    ${rows}
    <line x1="72" y1="860" x2="828" y2="860" stroke="#E2E8F0" stroke-width="2"/>
    <text x="72" y="900" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="${MUTED}">Simulated activity. Revolt Bank Wallet is running in Sandbox mode.</text>
    <text x="72" y="924" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="${MUTED}">Keep this receipt for your records.</text>
  </svg>`;
}

export async function receiptPng(transaction, customer) {
  return sharp(Buffer.from(buildReceiptSvg(transaction, customer))).png().toBuffer();
}

function escapePdfText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildPdf(lines) {
  let y = 800;
  const body = lines
    .map((line) => {
      if (line.gapBefore) {
        y -= line.gapBefore;
      }
      const size = line.size ?? 11;
      const font = line.bold ? '/F2' : '/F1';
      const color = line.muted ? '0.35 0.42 0.52 rg' : '0.04 0.10 0.20 rg';
      const text = `BT ${color} ${font} ${size} Tf 48 ${y} Td (${escapePdfText(line.text)}) Tj ET`;
      y -= size + 8;
      return text;
    })
    .join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefStart = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'binary');
}

export function receiptPdf(transaction, customer) {
  const lines = [
    { text: 'Revolt Bank Wallet', size: 20, bold: true },
    { text: 'Transfer receipt', size: 12, muted: true, gapBefore: 4 },
    { text: `GBP ${formatMinor(transaction.amount_minor)}`, size: 24, bold: true, gapBefore: 16 },
    { text: transaction.sandbox ? 'Sandbox (simulated activity)' : 'Live transaction', size: 11, muted: true },
  ];
  for (const [label, value] of receiptLines(transaction, customer)) {
    lines.push({ text: `${label}: ${value}`, gapBefore: 6 });
  }
  lines.push({ text: 'Keep this receipt for your records.', size: 10, muted: true, gapBefore: 24 });
  return buildPdf(lines);
}

export function statementPdf(transactions, customer, range) {
  const lines = [
    { text: 'Revolt Bank Wallet', size: 20, bold: true },
    { text: `Statement ${range.from} to ${range.to}`, size: 12, muted: true, gapBefore: 4 },
    { text: `${customer.full_name} · ${customer.email}`, size: 11, gapBefore: 10 },
    { text: 'All activity is simulated in Sandbox mode.', size: 10, muted: true, gapBefore: 2 },
  ];
  for (const transaction of transactions.slice(0, 24)) {
    lines.push({
      text: `${formatDateTime(transaction.created_at)}  ${transaction.reference}  ${transaction.type}  ${transaction.status}  GBP ${formatMinor(transaction.amount_minor)}`,
      size: 9,
      gapBefore: 8,
    });
  }
  if (transactions.length > 24) {
    lines.push({ text: `${transactions.length - 24} more rows in the CSV export.`, size: 9, muted: true, gapBefore: 8 });
  }
  return buildPdf(lines);
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows, columns) {
  const header = columns.map((column) => csvCell(column.label)).join(',');
  const body = rows.map((row) => columns.map((column) => csvCell(column.value(row))).join(','));
  return [header, ...body].join('\n');
}
