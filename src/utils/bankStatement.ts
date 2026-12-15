import type { ExpenseCategory, WorkPlatform } from '../types/app';
import { addDays, generateId, getTodayISO } from './format';

export type ImportedTransactionKind = 'income' | 'expense' | 'fixed_bill';

export interface ParsedStatementItem {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // Always positive magnitude
  rawSign: 'credit' | 'debit';
  kind: ImportedTransactionKind;
  category: ExpenseCategory;
  platform?: WorkPlatform;
  isInternalTransfer: boolean;
  transferReason?: string;
  selected: boolean;
}

export interface StatementParseResult {
  items: ParsedStatementItem[];
  formatDetected: 'ofx' | 'csv' | 'text';
  skippedLines: number;
}

function normalizeText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseFlexibleDate(raw: string, fallbackYear: number): string | null {
  const s = raw.trim();
  if (!s) return null;

  // OFX YYYYMMDD...
  const ofxMatch = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofxMatch) {
    const [, y, m, d] = ofxMatch;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Brazilian DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const brMatch = s.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?/);
  if (brMatch) {
    const [, d, m, yRaw] = brMatch;
    const dayNum = Number(d);
    const monthNum = Number(m);
    if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return null;
    let year = fallbackYear;
    if (yRaw) {
      year = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
    }
    return `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
  }

  // Brazilian text month dates common in PDF statements (e.g. "10 DEZ 2026", "05 nov")
  const ptMonths: Record<string, number> = {
    jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6,
    jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
  };
  const ptMatch = normalizeText(s).match(
    /^(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*(?:\s+(?:de\s+)?(\d{2,4}))?/
  );
  if (ptMatch) {
    const dayNum = Number(ptMatch[1]);
    const monthNum = ptMonths[ptMatch[2]];
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      const yRaw = ptMatch[3];
      const year = yRaw
        ? yRaw.length === 2
          ? 2000 + Number(yRaw)
          : Number(yRaw)
        : fallbackYear;
      return `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  return null;
}

function parseSignedCurrency(raw: string): number | null {
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/[dD]$/.test(s) && /\d/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (/[cC]$/.test(s) && /\d/.test(s)) {
    s = s.slice(0, -1);
  }

  s = s.replace(/[R$\s]/g, '');
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  } else if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1);
  }

  if (!s || !/\d/.test(s)) return null;

  // Handle Brazilian vs US decimal separators
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  let normalized = s;
  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      // 1.234,56
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56
      normalized = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 123,45 or 1,234 (assume comma is decimal in PT-BR unless 3 digits after)
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = s.replace(',', '.');
    } else {
      normalized = s.replace(/,/g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num === 0) return null;
  return negative ? -Math.abs(num) : num;
}

function detectInternalTransfer(description: string): { isTransfer: boolean; reason?: string } {
  const norm = normalizeText(description);
  const rules: { pattern: RegExp; reason: string }[] = [
    { pattern: /caixinha|cofrinho|dinheiro guardado|porquinho/, reason: 'Movimentação de reserva/caixinha' },
    { pattern: /aplicacao|resgate|cdb|rdb|tesouro|investimento|poupanca/, reason: 'Aplicação ou resgate financeiro' },
    { pattern: /mesma titularidade|entre contas|transferencia propria|para mim|minha conta/, reason: 'Transferência entre suas próprias contas' },
    { pattern: /pagamento de fatura|pagto fatura|fatura cartao/, reason: 'Pagamento de fatura (evita duplicar gastos já lançados)' },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(norm)) {
      return { isTransfer: true, reason: rule.reason };
    }
  }
  return { isTransfer: false };
}

function detectPlatform(description: string): WorkPlatform | undefined {
  const norm = normalizeText(description);
  if (/\buber\b|uber do brasil/.test(norm)) return 'Uber';
  if (/\b99\b|99pay|99 pop|99app|99 tecnologia/.test(norm)) return '99';
  if (/indrive|indriver/.test(norm)) return 'inDrive';
  if (/lalamove/.test(norm)) return 'Lalamove';
  if (/ifood|i-food/.test(norm)) return 'iFood';
  if (/rappi/.test(norm)) return 'Rappi';
  if (/keeta/.test(norm)) return 'Keeta';
  if (/frete|corrida|entrega|particular|cliente/.test(norm)) return 'Particular';
  return undefined;
}

function suggestExpenseCategoryAndKind(
  description: string
): { kind: ImportedTransactionKind; category: ExpenseCategory } {
  const norm = normalizeText(description);

  // Fixed monthly/recurring bills
  if (
    /aluguel|condominio|seguro|financiamento|parcela|consorcio|enel|light|cemig|copel|cpfl|energisa|sabesp|sanepar|cedae|conta de luz|conta de agua|energia|ipva|detran|licenciamento|mei|das mei|plano de saude/.test(
      norm
    )
  ) {
    return { kind: 'fixed_bill', category: 'Outros' };
  }

  // Fuel & street driving costs
  if (
    /posto|shell|ipiranga|petrobras|br mania|combust|gasolina|etanol|alcool|diesel|gnv|abastec|pedagio|sem parar|veloe|conectcar|estacionamento|zona azul/.test(
      norm
    )
  ) {
    return { kind: 'expense', category: 'Combustível' };
  }

  // Maintenance
  if (
    /oficina|mecan|troca de oleo|oleo|pneu|borracharia|auto peca|autopeca|bateria|freio|revisao|lava rapido|lavagem|funilaria|alinhamento|balanceamento/.test(
      norm
    )
  ) {
    return { kind: 'expense', category: 'Manutenção Moto/Carro' };
  }

  // Food & groceries
  if (
    /mercado|supermercado|atacad|assai|carrefour|extra|padaria|lanchonete|marmita|restaurante|acougue|hortifruti|ifood|rappi|cafe|almo|jantar|pizzaria|hamburg|mcdonald|burger/.test(
      norm
    )
  ) {
    return { kind: 'expense', category: 'Alimentação' };
  }

  // Subscriptions & phone
  if (
    /tim|vivo|claro|oi|recarga|internet|fibra|netflix|spotify|youtube|amazon prime|disney|globoplay|assinatura|mensalidade|plano celular/.test(
      norm
    )
  ) {
    return { kind: 'expense', category: 'Assinaturas' };
  }

  // Leisure
  if (/cinema|bar |boteco|cerveja|churrasco|lazer|viagem|hotel|parque|show|ingresso/.test(norm)) {
    return { kind: 'expense', category: 'Lazer' };
  }

  // Personal & health
  if (
    /farmacia|drogaria|drogasil|pague menos|raia|panvel|medico|clinica|dentista|exame|barbearia|salao|roupa|calcado|escola|curso/.test(
      norm
    )
  ) {
    return { kind: 'expense', category: 'Pessoal' };
  }

  return { kind: 'expense', category: 'Outros' };
}

function buildParsedItem(
  date: string,
  description: string,
  signedAmount: number
): ParsedStatementItem {
  const cleanDesc = description.replace(/\s+/g, ' ').trim() || 'Lançamento do extrato';
  const rawSign: 'credit' | 'debit' = signedAmount >= 0 ? 'credit' : 'debit';
  const amount = Math.abs(Number(signedAmount.toFixed(2)));
  const transfer = detectInternalTransfer(cleanDesc);

  if (rawSign === 'credit') {
    return {
      id: generateId('imp'),
      date,
      description: cleanDesc,
      amount,
      rawSign,
      kind: 'income',
      category: 'Outros',
      platform: detectPlatform(cleanDesc),
      isInternalTransfer: transfer.isTransfer,
      transferReason: transfer.reason,
      selected: !transfer.isTransfer,
    };
  }

  const suggested = suggestExpenseCategoryAndKind(cleanDesc);
  return {
    id: generateId('imp'),
    date,
    description: cleanDesc,
    amount,
    rawSign,
    kind: suggested.kind,
    category: suggested.category,
    isInternalTransfer: transfer.isTransfer,
    transferReason: transfer.reason,
    selected: !transfer.isTransfer,
  };
}

function parseOFX(content: string, fallbackYear: number): StatementParseResult {
  const items: ParsedStatementItem[] = [];
  const blocks = content.split(/<STMTTRN>/i).slice(1);

  for (const rawBlock of blocks) {
    const block = rawBlock.split(/<\/STMTTRN>/i)[0] || rawBlock;
    const getTag = (tag: string): string => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? m[1].trim() : '';
    };

    const dateRaw = getTag('DTPOSTED') || getTag('DTUSER');
    const amountRaw = getTag('TRNAMT');
    const memo = getTag('MEMO') || getTag('NAME') || getTag('CHECKNUM') || 'Lançamento OFX';
    const trnType = getTag('TRNTYPE').toUpperCase();

    const date = parseFlexibleDate(dateRaw, fallbackYear);
    let amount = parseSignedCurrency(amountRaw);
    if (!date || amount === null) continue;

    if (trnType === 'DEBIT' && amount > 0) {
      amount = -amount;
    }

    items.push(buildParsedItem(date, memo, amount));
  }

  return {
    items,
    formatDetected: 'ofx',
    skippedLines: Math.max(0, blocks.length - items.length),
  };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

function parseCSV(content: string, fallbackYear: number): StatementParseResult {
  const rawLines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { items: [], formatDetected: 'csv', skippedLines: 0 };
  }

  // Detect best delimiter among ; , and tab
  const sample = rawLines.slice(0, 8).join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  const delimiter =
    tabCount > semiCount && tabCount > commaCount
      ? '\t'
      : semiCount >= commaCount
        ? ';'
        : ',';

  // Detect header row
  let headerIdx = -1;
  let dateCol = -1;
  let descCol = -1;
  let amountCol = -1;
  let creditCol = -1;
  let debitCol = -1;
  let typeCol = -1;

  for (let i = 0; i < Math.min(5, rawLines.length); i++) {
    const cols = splitDelimitedLine(rawLines[i], delimiter).map(normalizeText);
    const hasDateHeader = cols.findIndex((c) => /^data|date|dt\b|dia/.test(c));
    const hasAmountHeader = cols.findIndex((c) => /valor|amount|quantia|credito|debito/.test(c));
    if (hasDateHeader !== -1 && hasAmountHeader !== -1) {
      headerIdx = i;
      dateCol = hasDateHeader;
      descCol = cols.findIndex((c) =>
        /descr|historic|lancamento|titulo|estabelec|memo|detalhe|nome/.test(c)
      );
      creditCol = cols.findIndex((c) => /credito|entrada|receita/.test(c));
      debitCol = cols.findIndex((c) => /debito|saida|despesa/.test(c));
      amountCol = cols.findIndex((c) => /^valor|valor\b|amount|quantia/.test(c));
      typeCol = cols.findIndex((c) => /^tipo|natureza|operacao/.test(c));
      break;
    }
  }

  const items: ParsedStatementItem[] = [];
  let skippedLines = 0;
  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;

  for (let i = startRow; i < rawLines.length; i++) {
    const cols = splitDelimitedLine(rawLines[i], delimiter);
    if (cols.length < 2) {
      skippedLines++;
      continue;
    }

    let date: string | null = null;
    if (dateCol >= 0 && cols[dateCol]) {
      date = parseFlexibleDate(cols[dateCol], fallbackYear);
    } else {
      for (const c of cols) {
        const parsed = parseFlexibleDate(c, fallbackYear);
        if (parsed) {
          date = parsed;
          break;
        }
      }
    }

    let signedAmount: number | null = null;
    if (creditCol >= 0 || debitCol >= 0) {
      const cr = creditCol >= 0 && cols[creditCol] ? parseSignedCurrency(cols[creditCol]) : null;
      const db = debitCol >= 0 && cols[debitCol] ? parseSignedCurrency(cols[debitCol]) : null;
      if (cr && Math.abs(cr) > 0) signedAmount = Math.abs(cr);
      else if (db && Math.abs(db) > 0) signedAmount = -Math.abs(db);
    }

    if (signedAmount === null && amountCol >= 0 && cols[amountCol]) {
      signedAmount = parseSignedCurrency(cols[amountCol]);
    }

    if (signedAmount === null) {
      // Search from right to left for a numeric amount column
      for (let cIdx = cols.length - 1; cIdx >= 0; cIdx--) {
        if (cIdx === dateCol) continue;
        const candidate = parseSignedCurrency(cols[cIdx]);
        if (candidate !== null) {
          signedAmount = candidate;
          break;
        }
      }
    }

    if (signedAmount !== null && typeCol >= 0 && cols[typeCol]) {
      const tNorm = normalizeText(cols[typeCol]);
      if (/debito|saida|despesa|\bd\b/.test(tNorm) && signedAmount > 0) {
        signedAmount = -signedAmount;
      } else if (/credito|entrada|receita|\bc\b/.test(tNorm) && signedAmount < 0) {
        signedAmount = Math.abs(signedAmount);
      }
    }

    if (!date || signedAmount === null) {
      skippedLines++;
      continue;
    }

    let description = descCol >= 0 && cols[descCol] ? cols[descCol] : '';
    if (!description) {
      // Pick longest non-date, non-number text column
      const textCols = cols.filter((c, idx) => {
        if (idx === dateCol || idx === amountCol || idx === creditCol || idx === debitCol) {
          return false;
        }
        return /[a-zA-ZÀ-ÿ]/.test(c);
      });
      description = textCols.sort((a, b) => b.length - a.length)[0] || 'Lançamento bancário';
    }

    items.push(buildParsedItem(date, description, signedAmount));
  }

  return {
    items,
    formatDetected: 'csv',
    skippedLines,
  };
}

function parseFreeText(content: string, fallbackYear: number): StatementParseResult {
  const rawLines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ParsedStatementItem[] = [];
  let skippedLines = 0;
  let lastSeenDate = getTodayISO();

  for (const line of rawLines) {
    const normLine = normalizeText(line);
    if (
      /^(saldo\s+(anterior|inicial|final|atual|do\s+dia|disponivel|bloqueado|total)|total\s+(de\s+)?(entradas|saidas|creditos|debitos|geral)|rendimento\s+liquido)/.test(
        normLine
      )
    ) {
      skippedLines++;
      continue;
    }

    // Extract date anywhere at start or inside line (numeric or PT-BR month name)
    const dateRegex =
      /(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\b\d{1,2}\s+(?:de\s+)?(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*(?:\s+(?:de\s+)?\d{2,4})?\b)/i;
    const dateMatch = line.match(dateRegex);
    let working = line;
    let date: string | null = null;

    if (dateMatch) {
      date = parseFlexibleDate(dateMatch[1], fallbackYear);
      if (date) {
        lastSeenDate = date;
        working = working.replace(dateMatch[0], ' ').trim();
      }
    }

    // Extract Brazilian currency amount at the end or with R$/sign
    const amountRegex = /([+-]?\s*R?\$?\s*\d{1,3}(?:\.\d{3})*,\d{2}|[+-]?\s*R?\$?\s*\d+[.,]\d{2}|[+-]\s*R?\$?\s*\d+)(?:\s*[CDcd])?\s*$/;
    const amountMatch = working.match(amountRegex);
    if (!amountMatch) {
      skippedLines++;
      continue;
    }

    let signedAmount = parseSignedCurrency(amountMatch[0]);
    if (signedAmount === null) {
      skippedLines++;
      continue;
    }

    const descPart = working.slice(0, amountMatch.index).replace(/^[-–—|:\s]+|[-–—|:\s]+$/g, '').trim();
    if (!descPart) {
      skippedLines++;
      continue;
    }

    // If line had no explicit sign (+ or -), infer negative for obvious expense keywords
    const hasExplicitSign = /[+-]|\(\d|[dD]$/.test(amountMatch[0].trim());
    if (!hasExplicitSign && signedAmount > 0) {
      const normDesc = normalizeText(descPart);
      const looksLikeIncome =
        /uber|99pay|99 pop|ifood|rappi|indrive|lalamove|recebido|credito|deposito|repasse|frete|corrida/.test(
          normDesc
        );
      if (!looksLikeIncome) {
        signedAmount = -signedAmount;
      }
    }

    items.push(buildParsedItem(date || lastSeenDate, descPart, signedAmount));
  }

  return {
    items,
    formatDetected: 'text',
    skippedLines,
  };
}

export function parseBankStatement(
  rawContent: string,
  referenceDate: string = getTodayISO()
): StatementParseResult {
  const trimmed = rawContent.trim();
  const fallbackYear = Number(referenceDate.slice(0, 4)) || new Date().getFullYear();

  if (!trimmed) {
    return { items: [], formatDetected: 'text', skippedLines: 0 };
  }

  // 1. OFX / QFX detection
  if (/<OFX>|<STMTTRN>/i.test(trimmed)) {
    return parseOFX(trimmed, fallbackYear);
  }

  // 2. CSV detection (multiple lines with consistent ; , or tab separators)
  const lines = trimmed.split(/\r?\n/).filter(Boolean);
  const delimitedLines = lines.filter((l) => (l.match(/[;\t]/g) || []).length >= 2 || (l.match(/,/g) || []).length >= 2);
  if (delimitedLines.length >= Math.max(1, Math.floor(lines.length * 0.5))) {
    const csvResult = parseCSV(trimmed, fallbackYear);
    if (csvResult.items.length > 0) {
      return csvResult;
    }
  }

  // 3. Fallback free-text statement parser
  return parseFreeText(trimmed, fallbackYear);
}

export function createSampleStatementCSV(referenceDate: string = getTodayISO()): string {
  const d1 = addDays(referenceDate, -4);
  const d2 = addDays(referenceDate, -3);
  const d3 = addDays(referenceDate, -2);
  const d4 = addDays(referenceDate, -1);
  const d5 = referenceDate;

  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  return [
    'Data;Descrição;Valor',
    `${fmt(d1)};Repasse Uber do Brasil;265,40`,
    `${fmt(d1)};Posto Ipiranga Gasolina;-82,50`,
    `${fmt(d2)};Repasse 99 Tecnologia;198,00`,
    `${fmt(d2)};Padaria Pão Quente Almoço;-26,90`,
    `${fmt(d2)};Transferência para Caixinha Reserva;-100,00`,
    `${fmt(d3)};Borracharia e Troca de Óleo;-135,00`,
    `${fmt(d3)};Pix Recebido Cliente Particular;120,00`,
    `${fmt(d4)};Seguro Automotivo Mensal;-245,00`,
    `${fmt(d4)};Repasse Uber do Brasil;289,70`,
    `${fmt(d5)};Posto Shell Abastecimento;-75,00`,
    `${fmt(d5)};Supermercado Assaí;-114,30`,
  ].join('\n');
}
