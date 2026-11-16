// Shared by the browser and API. Monetary amounts are always integer cents.
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export function periodBounds({ mode, month, endMonth, year, day, start, end }) {
  const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
  const monthEnd = value => {
    const date = new Date(`${value}-01T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    return date.toISOString().slice(0, 10);
  };
  if (mode === 'all') return {};
  if (mode === 'month' || mode === 'months') {
    if (!validMonth(month) || (mode === 'months' && !validMonth(endMonth))) throw new Error('Preencha os meses do período.');
    start = `${month}-01`; end = monthEnd(mode === 'months' ? endMonth : month);
  } else if (mode === 'year') {
    if (!/^\d{4}$/.test(year) || Number(year) < 1) throw new Error('Informe um ano válido com quatro dígitos.');
    start = `${year}-01-01`; end = `${year}-12-31`;
  } else if (mode === 'day') { start = day; end = day; }
  else if (mode !== 'dates') throw new Error('Período inválido.');
  if (!validDate(start) || !validDate(end)) throw new Error('Preencha datas válidas para o período.');
  if (start > end) throw new Error('O início do período deve ser anterior ou igual ao fim.');
  return { start, end };
}
export function monthlyEvolution(records, endMonth, startMonth) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)) throw new Error('Mês inválido');
  const [year, month] = endMonth.split('-').map(Number);
  if (startMonth && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth) || startMonth > endMonth)) throw new Error('Mês inicial inválido');
  const endSerial = year * 12 + month - 1;
  const startSerial = startMonth ? Number(startMonth.slice(0, 4)) * 12 + Number(startMonth.slice(5)) - 1 : endSerial - 5;
  return Array.from({ length: endSerial - startSerial + 1 }, (_, index) => {
    const serial = startSerial + index;
    const key = `${String(Math.floor(serial / 12)).padStart(4, '0')}-${String(serial % 12 + 1).padStart(2, '0')}`;
    return { month: key, ...summarize(records.filter(row => row.date.startsWith(key))) };
  });
}
export function filterTransactions(records, clients = [], filters = {}) {
  const { month = '', start = '', end = '', type = '', category = '', client_id = '', q = '' } = filters;
  if ((start && !validDate(start)) || (end && !validDate(end))) throw new Error('Data inválida');
  if (start && end && start > end) throw new Error('Período invertido');
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Mês inválido');
  if (type && !['income', 'expense'].includes(type)) throw new Error('Tipo inválido');
  if (client_id && !/^[1-9]\d*$/.test(String(client_id))) throw new Error('Cliente inválido');
  const names = new Map(clients.map(client => [client.id, client.name]));
  return records.filter(row => (!month || row.date.startsWith(month)) &&
    (!start || row.date >= start) && (!end || row.date <= end) &&
    (!type || row.type === type) && (!category || row.category === category) &&
    (!client_id || row.client_id === Number(client_id)) &&
    normalize(`${row.description} ${row.category} ${names.get(row.client_id) || ''}`).includes(normalize(q).trim()))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}
export function summarize(records) {
  let income = 0, expense = 0, incomeCount = 0, expenseCount = 0;
  const categories = new Map();
  for (const row of records) {
    if (!Number.isSafeInteger(row.amount) || row.amount <= 0) throw new Error('Valor monetário inválido');
    if (row.type === 'income') { income += row.amount; incomeCount++; }
    else if (row.type === 'expense') { expense += row.amount; expenseCount++; }
    else throw new Error('Tipo inválido');
    if (!Number.isSafeInteger(income) || !Number.isSafeInteger(expense)) throw new Error('Total excede o limite suportado');
    const group = categories.get(row.category) || { category: row.category, income: 0, expense: 0 };
    group[row.type] += row.amount;
    categories.set(row.category, group);
  }
  return { income, expense, balance: income - expense, incomeCount, expenseCount,
    count: records.length, averageIncome: incomeCount ? Math.round(income / incomeCount) : 0,
    categories: [...categories.values()].sort((a, b) => a.category.localeCompare(b.category, 'pt-BR')) };
}
