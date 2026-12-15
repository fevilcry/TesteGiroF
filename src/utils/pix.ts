import type { PixCharge, PlanTier } from '../types/app';

export interface PixPlanOption {
  tier: Exclude<PlanTier, 'trial'>;
  name: string;
  subtitle: string;
  savingsText?: string;
  price: number;
  days: number;
  highlight?: string;
}

export const WHATSAPP_REQUEST_CODE_URL =
  'https://wa.me/5511917068853?text=Ol%C3%A1,%20gostaria%20de%20um%20c%C3%B3digo%20para%20o%20app%20Giro%20na%20Rua.';

export const WHATSAPP_FREE_TRIAL_URL =
  'https://wa.me/5511917068853?text=Ol%C3%A1%2C%20gostaria%20de%20testar%2014%20dias%20gr%C3%A1tis%20do%20aplicativo%20Giro%20na%20Rua.';

export const PIX_PLANS: PixPlanOption[] = [
  {
    tier: 'monthly',
    name: 'Plano Mensal',
    subtitle: '30 dias de acesso completo',
    price: 29.9,
    days: 30,
  },
  {
    tier: 'annual',
    name: 'Plano Anual',
    subtitle: '365 dias de acesso completo',
    savingsText: 'Economia de R$ 190,90 no ano (equivale a R$ 13,99/mês)',
    price: 167.9,
    days: 365,
    highlight: 'Mais econômico',
  },
];

function emvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Standard CRC16-CCITT (0x1021, initial 0xFFFF) used by Banco Central Pix BR Code.
 */
function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function createPixCharge(plan: PixPlanOption): PixCharge {
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 60 * 1000);
  const txid = `GIRO${Date.now().toString(36).toUpperCase()}${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`.slice(0, 25);

  const amountStr = plan.price.toFixed(2);
  const merchantAccount = emvField(
    '26',
    `${emvField('00', 'br.gov.bcb.pix')}${emvField('01', 'pagamentos@gironarua.app.br')}${emvField(
      '02',
      `${plan.name.slice(0, 24)}`
    )}`
  );
  const additionalData = emvField('62', emvField('05', txid));

  const payloadWithoutCrc =
    emvField('00', '01') +
    emvField('01', '12') +
    merchantAccount +
    emvField('52', '0000') +
    emvField('53', '986') +
    emvField('54', amountStr) +
    emvField('58', 'BR') +
    emvField('59', 'GIRO NA RUA CONTROLE') +
    emvField('60', 'SAO PAULO') +
    additionalData +
    '6304';

  const crc = computeCrc16Ccitt(payloadWithoutCrc);
  const payload = `${payloadWithoutCrc}${crc}`;

  return {
    txid,
    planTier: plan.tier,
    planName: plan.name,
    daysAdded: plan.days,
    amount: plan.price,
    payload,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };
}

/**
 * Generates a deterministic 29x29 visual QR matrix with authentic QR finder,
 * alignment, and timing patterns plus payload-seeded data modules.
 */
export function buildQrMatrix(payload: string, size = 29): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const markFinder = (rowOffset: number, colOffset: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = rowOffset + r;
        const cc = colOffset + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (r === 0 || r === 6 || c === 0 || c === 6) {
          grid[rr][cc] = true;
        } else if (r >= 2 && r <= 4 && c >= 2 && c <= 4) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  // Three classic QR finder patterns
  markFinder(0, 0);
  markFinder(0, size - 7);
  markFinder(size - 7, 0);

  // Alignment pattern near bottom-right
  const alignCenter = size - 7;
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const rr = alignCenter + r;
      const cc = alignCenter + c;
      reserved[rr][cc] = true;
      const dist = Math.max(Math.abs(r), Math.abs(c));
      grid[rr][cc] = dist === 2 || dist === 0;
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    grid[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic PRNG seeded from the EMV payload bytes
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  const nextBit = (idx: number): boolean => {
    const charCode = payload.charCodeAt(idx % payload.length);
    seed = (Math.imul(seed ^ charCode, 1664525) + 1013904223) >>> 0;
    return ((seed >>> 13) & 1) === 1;
  };

  let bitIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      grid[r][c] = nextBit(bitIdx++);
    }
  }

  return grid;
}
