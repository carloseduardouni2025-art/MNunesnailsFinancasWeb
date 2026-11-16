import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterTransactions, summarize } from '../public/finance.js';

const clients = [{ id: 1, name: 'Márcia' }];
const records = [
  { id: 1, description: 'Manicure', type: 'income', amount: 1001, date: '2026-11-01', category: 'Atendimento', client_id: 1 },
  { id: 2, description: 'Pedicure', type: 'income', amount: 2000, date: '2026-11-30', category: 'Atendimento', client_id: null },
  { id: 3, description: 'Esmaltes', type: 'expense', amount: 4000, date: '2026-11-15', category: 'Materiais', client_id: null },
  { id: 4, description: 'Anterior', type: 'income', amount: 9000, date: '2026-10-31', category: 'Outros', client_id: null },
];
test('Filtros combinados, limites do mês e busca sem acentos', () => {
  assert.deepEqual(filterTransactions(records, clients, { month: '2026-11' }).map(row => row.id), [2, 3, 1]);
  assert.deepEqual(filterTransactions(records, clients, { month: '2026-11', type: 'income', category: 'Atendimento', client_id: '1', q: 'MARCIA' }).map(row => row.id), [1]);
  assert.equal(filterTransactions(records, clients, { q: 'inexistente' }).length, 0);
  assert.equal(filterTransactions(records, clients, {}).length, 4);
  for (const filters of [{ month: '2026-13' }, { type: 'invalid' }, { client_id: '-1' }]) assert.throws(() => filterTransactions(records, clients, filters));
});
test('Resumo exato em centavos, saldo negativo, categorias e período vazio', () => {
  const result = summarize(filterTransactions(records, clients, { month: '2026-11' }));
  assert.equal(result.income, 3001); assert.equal(result.expense, 4000);
  assert.equal(result.balance, -999); assert.equal(result.averageIncome, 1501);
  assert.equal(result.incomeCount, 2); assert.equal(result.expenseCount, 1);
  assert.deepEqual(result.categories, [{ category: 'Atendimento', income: 3001, expense: 0 }, { category: 'Materiais', income: 0, expense: 4000 }]);
  const empty = summarize([]);
  assert.equal(empty.balance, 0); assert.equal(empty.averageIncome, 0); assert.deepEqual(empty.categories, []);
  assert.throws(() => summarize([{ type: 'income', amount: Number.MAX_SAFE_INTEGER, category: 'A' }, { type: 'income', amount: 1, category: 'A' }]));
});

test('Evolução mensal inclui meses vazios e atravessa a virada do ano', async () => {
  const { monthlyEvolution } = await import('../public/finance.js');
  const trend = monthlyEvolution(records, '2027-02');
  assert.deepEqual(trend.map(row => row.month), ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02']);
  assert.equal(trend[1].income, 9000);
  assert.equal(trend[2].expense, 4000);
  assert.equal(trend[2].income, 3001);
  assert.equal(trend[5].expense, 0);
  assert.throws(() => monthlyEvolution(records, '2026-13'));
});

test('Períodos: meses, ano, histórico, dia e intervalo inclusivo', async () => {
  const { periodBounds, monthlyEvolution } = await import('../public/finance.js');
  const select = options => filterTransactions(records, clients, periodBounds(options));
  assert.equal(select({ mode: 'months', month: '2026-10', endMonth: '2026-11' }).length, 4);
  assert.equal(select({ mode: 'year', year: '2026' }).length, 4);
  assert.equal(select({ mode: 'year', year: '2025' }).length, 0);
  assert.equal(select({ mode: 'all' }).length, 4);
  assert.deepEqual(select({ mode: 'day', day: '2026-11-15' }).map(row => row.id), [3]);
  const range = periodBounds({ mode: 'dates', start: '2026-11-01', end: '2026-11-15' });
  const selected = filterTransactions(records, clients, range);
  assert.deepEqual(selected.map(row => row.id), [3, 1]);
  assert.equal(monthlyEvolution(selected, '2026-11', '2026-11')[0].income, 1001);
  assert.equal(monthlyEvolution(records, '2026-12', '2026-01').length, 12);
  assert.deepEqual(periodBounds({ mode: 'month', month: '2024-02' }), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(periodBounds({ mode: 'months', month: '2025-12', endMonth: '2026-02' }), { start: '2025-12-01', end: '2026-02-28' });
  for (const options of [{ mode: 'day', day: '2026-02-29' }, { mode: 'dates', start: '2026-11-15', end: '2026-11-01' }, { mode: 'months', month: '2026-12', endMonth: '2026-01' }, { mode: 'dates', start: '', end: '' }]) assert.throws(() => periodBounds(options));
  assert.throws(() => filterTransactions(records, clients, { start: '2026-02-30' }));
  assert.throws(() => filterTransactions(records, clients, { start: '2026-11-30', end: '2026-11-01' }));
});
