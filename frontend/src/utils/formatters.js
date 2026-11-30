const CURRENCY_SYMBOLS = { USD: '$', GBP: 'Â£', EUR: 'â‚¬', INR: 'â‚¹', CAD: 'CA$', AUD: 'A$' };

export function formatCurrency(amount, currencyCode = 'USD') {
  const num = Number(amount) || 0;
  const symbol = CURRENCY_SYMBOLS[currencyCode?.toUpperCase()] || `${currencyCode || '$'} `;
  return `${symbol}${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(value) {
  return (Number(value) || 0).toLocaleString('en-US');
}

export function formatPercent(value, decimals = 2) {
  return `${((Number(value) || 0) * 100).toFixed(decimals)}%`;
}

export function formatDate(dateString) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}