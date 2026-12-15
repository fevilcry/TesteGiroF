import type {
  AppData,
  DeliveryEntry,
  ExtraExpense,
  FinancialSummary,
  FixedBill,
} from '../types/app';
import {
  formatBRL,
  formatDateBR,
  formatMonthYearBR,
  isSameMonth,
} from './format';
import { isNetworkAvailable } from './network';
import { formatPlatformsList } from './platforms';
import { VEHICLE_LABELS } from './rodizio';
import { getCountedDeliveries } from './deliveryTotals';

export type ExportScope = 'month' | 'all';

export interface CategoryBreakdownItem {
  id: string;
  label: string;
  amount: number;
  count: number;
  pct: number;
  color: string;
}

export interface PeriodReportSnapshot {
  scopeLabel: string;
  periodSlug: string;
  deliveries: DeliveryEntry[];
  extras: ExtraExpense[];
  paidBills: FixedBill[];
  totalGross: number;
  totalStreetExpenses: number;
  totalExtras: number;
  totalPaidBills: number;
  totalOutflows: number;
  netResult: number;
  expenseCategories: CategoryBreakdownItem[];
  incomeSources: CategoryBreakdownItem[];
}

export const CATEGORY_COLORS: Record<string, string> = {
  Gasto: '#d97706',
  Combustível: '#d97706',
  'Contas Fixas': '#1e3a5f',
  Alimentação: '#15803d',
  'Manutenção Moto/Carro': '#2563eb',
  Assinaturas: '#7c3aed',
  Lazer: '#db2777',
  Pessoal: '#0284c7',
  Outros: '#64748b',
};

const INCOME_PALETTE = [
  '#0ea340',
  '#1e3a5f',
  '#2563eb',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#64748b',
];

export function buildPeriodReportSnapshot(
  data: AppData,
  targetMonthIso: string,
  scope: ExportScope
): PeriodReportSnapshot {
  const counted = getCountedDeliveries(data.deliveries);
  const deliveries =
    scope === 'month'
      ? counted.filter((d) => isSameMonth(d.date, targetMonthIso))
      : counted;

  const extras =
    scope === 'month'
      ? data.extraExpenses.filter((e) => isSameMonth(e.date, targetMonthIso))
      : data.extraExpenses;

  const paidBills = data.fixedBills.filter((b) => {
    if (b.status !== 'paid') return false;
    if (scope === 'all') return true;
    const effectiveDate = b.paidDate || b.dueDate;
    return isSameMonth(effectiveDate, targetMonthIso);
  });

  const totalGross = deliveries.reduce((acc, d) => acc + d.gross, 0);
  const workCosts = extras.filter((e) => e.category === 'Gasto de trabalho')
    .reduce((acc, e) => acc + e.amount, 0);
  const totalStreetExpenses = deliveries.reduce((acc, d) => acc + d.dailyExpense, 0) + workCosts;
  const totalExtras = extras.filter((e) => e.category !== 'Gasto de trabalho')
    .reduce((acc, e) => acc + e.amount, 0);
  const totalPaidBills = paidBills.reduce((acc, b) => acc + b.amount, 0);
  const totalOutflows = totalStreetExpenses + totalExtras + totalPaidBills;
  const netResult = totalGross - totalOutflows;

  // Build Expense Category Breakdown
  const catMap = new Map<string, { amount: number; count: number }>();
  const addCat = (key: string, amount: number) => {
    if (amount <= 0) return;
    const prev = catMap.get(key) || { amount: 0, count: 0 };
    catMap.set(key, { amount: prev.amount + amount, count: prev.count + 1 });
  };

  for (const d of deliveries) {
    if (d.dailyExpense > 0) {
      addCat('Gasto', d.dailyExpense);
    }
  }
  for (const e of extras) {
    const label = e.category === 'Combustível' || e.category === 'Gasto de trabalho' ? 'Gasto' : e.category;
    addCat(label, e.amount);
  }
  for (const b of paidBills) {
    addCat('Contas Fixas', b.amount);
  }

  const expenseCategories: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([label, stat]) => ({
      id: label,
      label,
      amount: stat.amount,
      count: stat.count,
      pct: totalOutflows > 0 ? (stat.amount / totalOutflows) * 100 : 0,
      color: CATEGORY_COLORS[label] || '#64748b',
    }))
    .sort((a, b) => b.amount - a.amount);

  // Build Income Sources Breakdown (by platform/app)
  const srcMap = new Map<string, { amount: number; count: number }>();
  for (const d of deliveries) {
    if (d.gross <= 0) continue;
    const key =
      d.platforms && d.platforms.length > 0
        ? d.platforms.length === 1
          ? d.platforms[0]
          : d.platforms.join(' + ')
        : 'Ganhos do trabalho';
    const prev = srcMap.get(key) || { amount: 0, count: 0 };
    srcMap.set(key, { amount: prev.amount + d.gross, count: prev.count + 1 });
  }

  const incomeSources: CategoryBreakdownItem[] = Array.from(srcMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([label, stat], idx) => ({
      id: label,
      label,
      amount: stat.amount,
      count: stat.count,
      pct: totalGross > 0 ? (stat.amount / totalGross) * 100 : 0,
      color: INCOME_PALETTE[idx % INCOME_PALETTE.length],
    }));

  const scopeLabel =
    scope === 'month' ? formatMonthYearBR(targetMonthIso) : 'Todo o histórico';
  const periodSlug =
    scope === 'month' ? targetMonthIso.slice(0, 7) : 'geral';

  return {
    scopeLabel,
    periodSlug,
    deliveries,
    extras,
    paidBills,
    totalGross,
    totalStreetExpenses,
    totalExtras,
    totalPaidBills,
    totalOutflows,
    netResult,
    expenseCategories,
    incomeSources,
  };
}

function escapeCSVCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return /[;"\n\r]/.test(safe) ? `"${safe}"` : safe;
}

function formatCSVNumber(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function generateSpreadsheetCSV(
  data: AppData,
  summary: FinancialSummary,
  snapshot: PeriodReportSnapshot
): string {
  const rows: string[][] = [
    ['Verba — Relatório de Ganhos e Gastos'],
    ['Perfil', data.profile.name || 'Usuário'],
    ['Veículo', VEHICLE_LABELS[data.profile.vehicle]],
    ['Período', snapshot.scopeLabel],
    ['Dinheiro na mão (Saldo atual)', formatCSVNumber(summary.currentBalance)],
    ['Total de entradas (R$)', formatCSVNumber(snapshot.totalGross)],
    ['Total de saídas (R$)', formatCSVNumber(snapshot.totalOutflows)],
    ['Resultado do período (R$)', formatCSVNumber(snapshot.netResult)],
    [],
    [
      'Data',
      'Tipo',
      'Descrição',
      'Categoria / Aplicativo',
      'Entrada (R$)',
      'Saída (R$)',
      'Líquido (R$)',
      'Observações',
    ],
  ];

  interface FlatRow {
    date: string;
    cols: string[];
  }

  const entries: FlatRow[] = [];

  for (const d of snapshot.deliveries) {
    const apps = formatPlatformsList(d.platforms) || 'Trabalho';
    entries.push({
      date: d.date,
      cols: [
        formatDateBR(d.date),
        'Ganho do dia',
        d.notes || `Trabalho (${apps})`,
        apps,
        formatCSVNumber(d.gross),
        formatCSVNumber(d.dailyExpense),
        formatCSVNumber(d.gross - d.dailyExpense),
        d.dailyExpense > 0 ? `Gasto: ${formatBRL(d.dailyExpense)}` : '',
      ],
    });
  }

  for (const e of snapshot.extras) {
    entries.push({
      date: e.date,
      cols: [
        formatDateBR(e.date),
        e.category === 'Gasto de trabalho' ? 'Gasto de trabalho' : 'Gasto extra',
        e.description,
        e.category,
        '0,00',
        formatCSVNumber(e.amount),
        formatCSVNumber(-e.amount),
        e.notes || '',
      ],
    });
  }

  for (const b of snapshot.paidBills) {
    const dt = b.paidDate || b.dueDate;
    entries.push({
      date: dt,
      cols: [
        formatDateBR(dt),
        'Conta fixa paga',
        b.name,
        'Contas Fixas',
        '0,00',
        formatCSVNumber(b.amount),
        formatCSVNumber(-b.amount),
        b.notes || `Vencimento: ${formatDateBR(b.dueDate)}`,
      ],
    });
  }

  entries.sort((a, b) => b.date.localeCompare(a.date));
  for (const entry of entries) {
    rows.push(entry.cols);
  }

  return '\uFEFF' + rows.map((r) => r.map(escapeCSVCell).join(';')).join('\r\n');
}

export function downloadSpreadsheetCSV(
  data: AppData,
  summary: FinancialSummary,
  snapshot: PeriodReportSnapshot
): void {
  const csv = generateSpreadsheetCSV(data, summary, snapshot);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `giro-na-rua-planilha-${snapshot.periodSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateAIReadyTextReport(
  data: AppData,
  summary: FinancialSummary,
  snapshot: PeriodReportSnapshot,
  includeAIPrompt: boolean = true
): string {
  const lines: string[] = [];

  if (includeAIPrompt) {
    lines.push(
      'Por favor, faça uma análise financeira simples e prática dos meus ganhos e gastos no meu trabalho abaixo. Me diga: (1) se meu lucro está saudável, (2) onde estou gastando demais e como economizar, (3) quanto guardar para custos do trabalho e (4) sugestões simples para o próximo mês.'
    );
    lines.push('');
    lines.push('========================================');
  }

  lines.push(`RESUMO FINANCEIRO — GIRO NA RUA (${snapshot.scopeLabel})`);
  lines.push('========================================');
  lines.push(`Motorista: ${data.profile.name || 'Motorista'}`);
  lines.push(
    `Veículo: ${VEHICLE_LABELS[data.profile.vehicle]}${
      data.profile.platforms.length > 0
        ? ` · Plataformas: ${formatPlatformsList(data.profile.platforms)}`
        : ''
    }`
  );
  lines.push(`Turno médio: ${data.profile.shiftStart} às ${data.profile.shiftEnd}`);
  lines.push('');
  lines.push('--- RESUMO GERAL ---');
  lines.push(`• Dinheiro na mão agora: ${formatBRL(summary.currentBalance)}`);
  lines.push(`• Ganhos no período: ${formatBRL(snapshot.totalGross)}`);
  lines.push(`• Gasto do dia: ${formatBRL(snapshot.totalStreetExpenses)}`);
  lines.push(`• Gastos extras: ${formatBRL(snapshot.totalExtras)}`);
  lines.push(`• Contas fixas pagas: ${formatBRL(snapshot.totalPaidBills)}`);
  lines.push(`• Total de saídas: ${formatBRL(snapshot.totalOutflows)}`);
  lines.push(`• Resultado líquido do período: ${formatBRL(snapshot.netResult)}`);
  lines.push(`• Contas fixas ainda a pagar: ${formatBRL(summary.pendingBillsTotal)}`);

  if (snapshot.expenseCategories.length > 0) {
    lines.push('');
    lines.push('--- GASTOS POR CATEGORIA ---');
    for (const cat of snapshot.expenseCategories) {
      lines.push(
        `• ${cat.label}: ${formatBRL(cat.amount)} (${cat.pct.toFixed(1).replace('.', ',')}%)`
      );
    }
  }

  if (snapshot.deliveries.length > 0) {
    lines.push('');
    lines.push(`--- GANHOS ANOTADOS (${snapshot.deliveries.length}) ---`);
    const sortedDel = [...snapshot.deliveries].sort((a, b) => b.date.localeCompare(a.date));
    for (const d of sortedDel) {
      const apps = d.platforms?.length ? ` [${d.platforms.join(', ')}]` : '';
      const street = d.dailyExpense > 0 ? ` | Gasto rua: ${formatBRL(d.dailyExpense)}` : '';
      const note = d.notes ? ` — ${d.notes}` : '';
      lines.push(
        `• ${formatDateBR(d.date)}: Bruto ${formatBRL(d.gross)}${street} | Sobrou ${formatBRL(
          d.gross - d.dailyExpense
        )}${apps}${note}`
      );
    }
  }

  if (snapshot.extras.length > 0) {
    lines.push('');
    lines.push(`--- GASTOS EXTRAS (${snapshot.extras.length}) ---`);
    const sortedExt = [...snapshot.extras].sort((a, b) => b.date.localeCompare(a.date));
    for (const e of sortedExt) {
      lines.push(
        `• ${formatDateBR(e.date)}: ${e.description} (${e.category}) — ${formatBRL(e.amount)}`
      );
    }
  }

  if (snapshot.paidBills.length > 0) {
    lines.push('');
    lines.push(`--- CONTAS FIXAS PAGAS (${snapshot.paidBills.length}) ---`);
    const sortedBills = [...snapshot.paidBills].sort((a, b) =>
      (b.paidDate || b.dueDate).localeCompare(a.paidDate || a.dueDate)
    );
    for (const b of sortedBills) {
      lines.push(
        `• ${formatDateBR(b.paidDate || b.dueDate)}: ${b.name} — ${formatBRL(b.amount)}`
      );
    }
  }

  return lines.join('\n');
}

export function downloadTextReport(text: string, periodSlug: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `giro-na-rua-resumo-${periodSlug}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderSummaryImageDataUrl(
  data: AppData,
  summary: FinancialSummary,
  snapshot: PeriodReportSnapshot
): string {
  const width = 1080;
  const topCats = snapshot.expenseCategories.slice(0, 6);
  const height = 1120 + Math.max(1, topCats.length) * 86;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Crisp neutral canvas background
  ctx.fillStyle = '#f3f5f7';
  ctx.fillRect(0, 0, width, height);

  // Sleek obsidian Verba top header band
  const grad = ctx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, '#080b0e');
  grad.addColorStop(1, '#121820');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, 230);
  ctx.quadraticCurveTo(width, 270, width - 40, 270);
  ctx.lineTo(40, 270);
  ctx.quadraticCurveTo(0, 270, 0, 230);
  ctx.closePath();
  ctx.fill();

  // Header text
  ctx.fillStyle = '#00dc82';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Verba · Resumo Financeiro', 64, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(snapshot.scopeLabel, 64, 150);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 26px "DM Sans", system-ui, sans-serif';
  const driverMeta = `${data.profile.name || 'Motorista'} · ${VEHICLE_LABELS[data.profile.vehicle]}`;
  ctx.fillText(driverMeta, 64, 198);

  // Overlapping Summary Metric Grid (2x2)
  const cardTop = 236;
  const cardW = 460;
  const cardH = 152;
  const metrics = [
    {
      label: 'Dinheiro na mão',
      value: formatBRL(summary.currentBalance),
      color: summary.currentBalance < 0 ? '#dc2626' : '#111827',
      x: 64,
      y: cardTop,
    },
    {
      label: 'Resultado do período',
      value: formatBRL(snapshot.netResult),
      color: snapshot.netResult < 0 ? '#dc2626' : '#0e963c',
      x: 556,
      y: cardTop,
    },
    {
      label: 'Ganhos',
      value: formatBRL(snapshot.totalGross),
      color: '#0e963c',
      x: 64,
      y: cardTop + cardH + 24,
    },
    {
      label: 'Total de saídas e contas',
      value: formatBRL(snapshot.totalOutflows),
      color: '#b45309',
      x: 556,
      y: cardTop + cardH + 24,
    },
  ];

  for (const m of metrics) {
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, m.x, m.y, cardW, cardH, 28);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#e6ece8';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, m.x, m.y, cardW, cardH, 28);
    ctx.stroke();

    ctx.fillStyle = '#5b6673';
    ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
    ctx.fillText(m.label, m.x + 32, m.y + 52);

    ctx.fillStyle = m.color;
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(m.value, m.x + 32, m.y + 114);
  }

  // Main Category Card
  const catCardY = cardTop + cardH * 2 + 56;
  const catCardH = height - catCardY - 108;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 64, catCardY, width - 128, catCardH, 32);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#e6ece8';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 64, catCardY, width - 128, catCardH, 32);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Gastos por categoria', 104, catCardY + 62);

  // Donut Chart inside Category Card
  const cx = width / 2;
  const cy = catCardY + 235;
  const radius = 120;
  const ringWidth = 34;

  if (topCats.length === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#e6ece8';
    ctx.lineWidth = ringWidth;
    ctx.stroke();

    ctx.fillStyle = '#5b6673';
    ctx.font = '600 26px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sem gastos registrados neste período', cx, cy + 185);
    ctx.textAlign = 'left';
  } else {
    let startAngle = -Math.PI / 2;
    const totalShown = snapshot.totalOutflows || 1;
    for (const cat of topCats) {
      const slice = (cat.amount / totalShown) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + slice - 0.03);
      ctx.strokeStyle = cat.color;
      ctx.lineWidth = ringWidth;
      ctx.stroke();
      startAngle += slice;
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#5b6673';
    ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Total saídas', cx, cy - 12);
    ctx.fillStyle = '#111827';
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(formatBRL(snapshot.totalOutflows), cx, cy + 30);
    ctx.textAlign = 'left';

    // Category list rows
    let rowY = catCardY + 410;
    for (let i = 0; i < topCats.length; i++) {
      const cat = topCats[i];
      if (i > 0) {
        ctx.strokeStyle = '#e6ece8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(104, rowY - 18);
        ctx.lineTo(width - 104, rowY - 18);
        ctx.stroke();
      }

      // Color circle
      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.arc(130, rowY + 20, 22, 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.fillStyle = '#111827';
      ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
      ctx.fillText(cat.label, 174, rowY + 28);

      // Right-aligned amount & pct
      ctx.textAlign = 'right';
      ctx.fillStyle = '#111827';
      ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(formatBRL(cat.amount), width - 104, rowY + 18);

      ctx.fillStyle = '#5b6673';
      ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`${cat.pct.toFixed(1).replace('.', ',')}%`, width - 104, rowY + 46);
      ctx.textAlign = 'left';

      rowY += 84;
    }
  }

  // Footer
  ctx.fillStyle = '#5b6673';
  ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Gerado em ${formatDateBR(summary.referenceDate)} · Verba`,
    width / 2,
    height - 46
  );
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:(.*?);base64/.exec(header || '');
  const mime = mimeMatch?.[1] || 'image/png';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function shareOrDownloadSummaryImage(
  dataUrl: string,
  periodSlug: string,
  scopeLabel: string,
  mode: 'download' | 'share'
): Promise<'shared' | 'downloaded' | 'downloaded-offline'> {
  const filename = `verba-resumo-${periodSlug}.png`;

  if (mode === 'share' && !isNetworkAvailable()) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return 'downloaded-offline';
  }

  if (mode === 'share' && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], filename, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
      };
      if (!nav.canShare || nav.canShare({ files: [file] })) {
        await navigator.share({
          title: `Resumo Financeiro — ${scopeLabel}`,
          text: `Resumo de ganhos e gastos (${scopeLabel}) — Verba`,
          files: [file],
        });
        return 'shared';
      }
    } catch {
      // Fall back cleanly to direct PNG download if share was cancelled or unsupported
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'downloaded';
}
