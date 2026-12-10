function normalizeBrazilianPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (/^\d{10,11}$/.test(digits)) return `55${digits}`;
  if (/^\d{12,13}$/.test(digits) && digits.startsWith('55')) return digits;
  throw new Error('Telefone inválido');
}

function formatBrazilianPhone(value) {
  const normalized = normalizeBrazilianPhone(value);
  const local = normalized.slice(2);
  const ddd = local.slice(0, 2);
  const number = local.slice(2);
  if (number.length === 8) return `+55 (${ddd}) ${number.slice(0, 4)}-${number.slice(4)}`;
  if (number.length === 9) return `+55 (${ddd}) ${number.slice(0, 5)}-${number.slice(5)}`;
  throw new Error('Telefone inválido');
}

module.exports = { normalizeBrazilianPhone, formatBrazilianPhone };
