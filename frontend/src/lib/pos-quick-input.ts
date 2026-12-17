export interface QuickInput {
  quantity: number;
  code: string;
}

export const MAX_QUICK_QUANTITY = 999;

/**
 * Parses the quick-quantity prefix used at the POS: "3*7501234567890" or
 * "12 x ABC-1" mean 3 and 12 units of the given code. Without a prefix the
 * quantity is 1 and the whole input is the code.
 */
export function parseQuickInput(raw: string): QuickInput {
  const match = /^\s*(\d+)\s*[x*]\s*(.*)$/i.exec(raw);
  if (!match) return { quantity: 1, code: raw.trim() };

  const quantity = Math.min(Math.max(Number(match[1]), 1), MAX_QUICK_QUANTITY);
  return { quantity, code: match[2].trim() };
}
