import { filterTransactions, summarize, monthlyEvolution, periodBounds } from './finance.js';
const $ = selector => document.querySelector(selector);
const state = { view: 'dashboard', clients: [], services: [], transactions: [] };
const money = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const titles = { dashboard: ['Olá!', 'Veja o resumo financeiro do seu salão.'], transactions: ['Receitas', 'Registre e acompanhe os recebimentos do seu salão.'], clients: ['Clientes', 'Quem confia no seu cuidado, sempre por perto.'], services: ['Serviços', 'Mantenha os serviços do seu salão organizados.'] };
const names = { transactions: 'lançamento', clients: 'cliente', services: 'serviço' };
titles.comparison = ['Receitas × Despesas', 'Compare entradas, saídas e o saldo do seu salão no período.'];
titles.expenses = ['Despesas', 'Cada gasto organizado, mais clareza para cuidar do seu salão.'];
$('#month-filter').value = $('#end-month-filter').value = today().slice(0, 7);
$('#year-filter').value = today().slice(0, 4);
for (const id of ['day-filter', 'start-date-filter', 'end-date-filter']) $('#' + id).value = today();
let activePeriod = periodBounds({ mode: 'month', month: $('#month-filter').value });
function periodFields() {
  const mode = $('#period-mode').value;
  const visibility = { 'month-label': ['month', 'months'], 'end-month-label': ['months'], 'year-label': ['year'], 'day-label': ['day'], 'start-date-label': ['dates'], 'end-date-label': ['dates'] };
  for (const [id, modes] of Object.entries(visibility)) $('#' + id).hidden = !modes.includes(mode);
  $('#period-error').hidden = true;
}
function periodDescription() {
  const format = date => date.split('-').reverse().join('/');
  return !activePeriod.start ? 'Histórico total' : activePeriod.start === activePeriod.end ? 'Dia ' + format(activePeriod.start) : format(activePeriod.start) + ' a ' + format(activePeriod.end);
}
async function api(path, options = {}) {
  const response = await fetch(`/api/${path}`, { ...options, headers: { 'Content-Type': 'application/json' } });
  if (response.status === 401) { location.replace('/login'); throw new Error('Sua sessão expirou. Faça login novamente.'); }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os dados.');
  return data;
}
function notice(message) { $('#notice').textContent = message; $('#notice').hidden = !message; }
async function load() {
  const results = await Promise.all(['clients', 'services', 'transactions'].map(key => api(key)));
  ['clients', 'services', 'transactions'].forEach((key, index) => state[key] = results[index]);
  render();
}
function empty(title, text) { return `<div class="empty"><b>${title}</b><p>${text}</p></div>`; }
function transactionTable(rows, actions) {
  if (!rows.length) return empty('Nenhum lançamento encontrado', 'Confira o período e os filtros ou adicione um novo lançamento.');
  return `<div class="table-wrap"><table><thead><tr><th>Descrição</th><th>Data</th><th>Categoria</th><th>Valor</th>${actions ? '<th>Ações</th>' : ''}</tr></thead><tbody>${rows.map(row => `<tr><td>${escape(row.description)}${row.client_id ? `<br><small>${escape(state.clients.find(client => client.id === row.client_id)?.name || '')}</small>` : ''}</td><td>${row.date.split('-').reverse().join('/')}</td><td><span class="badge">${escape(row.category)}</span></td><td class="${row.type}">${row.type === 'income' ? '+' : '−'} ${money(row.amount)}</td>${actions ? `<td><span class="row-actions"><button data-edit-transaction="${row.id}" aria-label="Editar ${escape(row.description)}">Editar</button><button class="delete" data-delete="${row.id}" aria-label="Excluir ${escape(row.description)}">Excluir</button></span></td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
function render() {
  const [title, description] = titles[state.view];
  $('#page-title').textContent = title; $('#page-description').textContent = description;
  $('#add-button').textContent = state.view === 'expenses' ? '+ Nova despesa' : ['transactions', 'dashboard'].includes(state.view) ? '+ Nova receita' : `+ Novo ${names[state.view] || 'lançamento'}`;
  document.querySelectorAll('[data-view]').forEach(button => { const active = button.dataset.view === state.view; button.classList.toggle('active', active); active ? button.setAttribute('aria-current', 'page') : button.removeAttribute('aria-current'); });
  $('#add-button').hidden = state.view === 'comparison';
  $('.toolbar').hidden = ['clients', 'services'].includes(state.view);
  $('#record-filters').hidden = !['transactions', 'expenses'].includes(state.view);
  
  $('#record-client').closest('label').hidden = state.view === 'expenses';
  const categoryValue = $('#record-category').value;
  $('#record-category').innerHTML = '<option value="">Todas as categorias</option>' + [...new Set(state.transactions.filter(row => state.view === 'expenses' ? row.type === 'expense' : row.type === 'income').map(row => row.category))].sort().map(category => `<option value="${escape(category)}">${escape(category)}</option>`).join('');
  $('#record-category').value = [...$('#record-category').options].some(option => option.value === categoryValue) ? categoryValue : '';
  const clientValue = $('#record-client').value;
  $('#record-client').innerHTML = '<option value="">Todos os clientes</option>' + state.clients.map(client => `<option value="${client.id}">${escape(client.name)}</option>`).join('');
  $('#record-client').value = state.clients.some(client => String(client.id) === clientValue) ? clientValue : '';
  const filters = { ...activePeriod };
  if (['transactions', 'expenses'].includes(state.view)) Object.assign(filters, { q: $('#record-search').value, type: state.view === 'expenses' ? 'expense' : 'income', category: $('#record-category').value, client_id: state.view === 'expenses' ? '' : $('#record-client').value });
  const rows = filterTransactions(state.transactions, state.clients, filters);
  const summary = summarize(rows);
  if (state.view === 'dashboard') {
    const { income, expense } = summary;
    const totalIncome = summarize(state.transactions).income;
    $('#content').innerHTML = `<div class="dashboard-top"><div class="cards"><article class="card"><span class="card-icon">＄</span><div><p>Receitas do mês</p><strong class="pink">${money(income)}</strong><small>Recebimentos no período</small></div></article><article class="card"><span class="card-icon">▦</span><div><p>Total de receitas</p><strong>${money(totalIncome)}</strong><small>Todos os meses</small></div></article><article class="card"><span class="card-icon">✂</span><div><p>Serviços cadastrados</p><strong>${state.services.length}</strong><small>Seu catálogo de serviços</small></div></article></div><div class="beauty-art" aria-hidden="true"><span>Beleza<br>também é<br>resultado ♡</span><div class="nail nail-one"></div><div class="nail nail-two"></div><div class="nail nail-three"></div></div></div><div class="dashboard-grid"><div><section class="panel quick-panel"><div class="panel-heading"><h2>Ações rápidas</h2></div><div class="quick-actions"><button data-create="transactions"><i>⊕</i><span>Registrar<br>Receita</span></button><button data-create="services"><i>✂</i><span>Cadastrar<br>Serviço</span></button><button data-go="transactions"><i>▤</i><span>Consultar<br>Receitas</span></button><button data-summary><i>▥</i><span>Ver Resumo</span></button></div></section><div class="quote"><span class="quote-mark">“</span><p>Organização hoje,<br>mais conquistas amanhã. <span>♡</span></p></div></div><section class="panel recent-panel"><div class="panel-heading"><h2>Últimos lançamentos</h2><div><button class="text-button" data-go="transactions">Receitas</button><button class="text-button" data-go="expenses">Despesas</button></div></div>${transactionTable(rows.slice(0, 5), false)}</section></div><section class="monthly-summary" id="monthly-summary"><div>Entradas <strong class="income">${money(income)}</strong></div><div>Saídas <strong class="expense">${money(expense)}</strong></div><div>Saldo do mês <strong>${money(income - expense)}</strong></div></section>`;
  } else if (['expenses', 'transactions', 'comparison'].includes(state.view)) {
    renderFinancial(rows, summary);
  } else {
    const clients = state.view === 'clients'; const records = state[state.view];
    $('#content').innerHTML = `<section class="panel"><div class="panel-heading"><h2>${title} cadastrados</h2><small>${records.length} registro(s)</small></div>${records.length ? `<div class="table-wrap"><table><thead><tr><th>Nome</th><th>${clients ? 'Telefone' : 'Preço'}</th><th>Ações</th></tr></thead><tbody>${records.map(row => `<tr><td>${escape(row.name)}</td><td>${clients ? escape(row.phone || '—') : money(row.price)}</td><td><span class="row-actions">${clients ? '' : `<button data-edit-service="${row.id}" aria-label="Editar ${escape(row.name)}">Editar</button>`}<button class="delete" data-delete="${row.id}" aria-label="Excluir ${escape(row.name)}">Excluir</button></span></td></tr>`).join('')}</tbody></table></div>` : empty(clients ? 'Um espaço para suas clientes' : 'Cada serviço tem seu valor', `Cadastre o primeiro ${names[state.view]} usando o botão acima.`)}</section>`;
  }
  if (state.view === 'dashboard') {
    const heading = state.view === 'transactions' ? 'Resumo dos registros filtrados' : 'Detalhamento do período';
    $('#content').insertAdjacentHTML('beforeend', `<section class="panel"><div class="panel-heading"><h2>${heading}</h2><small>${summary.count} registro(s)</small></div><div class="financial-details"><p>Receitas <strong class="income">${money(summary.income)}</strong></p><p>Despesas <strong class="expense">${money(summary.expense)}</strong></p><p>Saldo <strong class="${summary.balance < 0 ? 'expense' : 'income'}">${money(summary.balance)}</strong></p><p>Valor médio por receita <strong>${money(summary.averageIncome)}</strong></p></div>${summary.categories.length ? `<div class="table-wrap"><table><thead><tr><th>Categoria</th><th>Receitas</th><th>Despesas</th></tr></thead><tbody>${summary.categories.map(group => `<tr><td>${escape(group.category)}</td><td>${money(group.income)}</td><td>${money(group.expense)}</td></tr>`).join('')}</tbody></table></div>` : empty('Sem movimentações no período', 'Os totais serão atualizados quando houver registros.')}</section>`);
  }
  document.querySelectorAll('#content .card p, #monthly-summary > div:last-child').forEach(element => {
    element.innerHTML = element.innerHTML.replace('do mês', 'do período');
  });
  $('#period-label').textContent = 'Período aplicado: ' + periodDescription();
  // Keep table semantics while presenting each record as a labeled card on phones.
  document.querySelectorAll('#content table').forEach(table => {
    table.setAttribute('role', 'table');
    const headings = [...table.querySelectorAll('th')];
    headings.forEach(heading => { heading.scope = 'col'; heading.setAttribute('role', 'columnheader'); });
    table.querySelectorAll('thead, tbody').forEach(group => group.setAttribute('role', 'rowgroup'));
    table.querySelectorAll('tr').forEach(row => row.setAttribute('role', 'row'));
    table.querySelectorAll('tbody tr').forEach(row => {
      [...row.cells].forEach((cell, index) => {
        cell.setAttribute('role', 'cell');
        const value = document.createElement('span');
        value.className = 'cell-value';
        value.append(...cell.childNodes);
        const label = document.createElement('span');
        label.className = 'mobile-cell-label';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = headings[index].textContent;
        cell.append(label, value);
      });
    });
  });
}
function navigate(view) { if (state.view !== view) for (const id of ['record-search', 'record-category', 'record-client']) $('#' + id).value = ''; state.view = view; notice(''); render(); }
function renderFinancial(rows, summary) {
  const comparison = state.view === 'comparison';
  const type = state.view === 'expenses' ? 'expense' : 'income';
  const label = type === 'expense' ? 'Despesas' : 'Receitas';
  const singular = type === 'expense' ? 'despesa' : 'receita';
  const total = summary[type];
  const count = summary[type + 'Count'];
  const colors = ['#ff075b', '#a9346a', '#f58bad', '#704568', '#d35787', '#b799bd'];
  const categories = summary.categories.filter(group => group[type] > 0).sort((a,b) => b[type] - a[type]);
  const card = (title, value, detail, featured = false) => `<article class="expense-card ${featured ? 'featured' : ''}"><span>${title}</span><strong>${value}</strong><small>${detail}</small></article>`;
  const cards = comparison
    ? card('Receitas do período', money(summary.income), `${summary.incomeCount} recebimento(s)`) + card('Despesas do período', money(summary.expense), `${summary.expenseCount} saída(s)`) + card('Saldo do período', money(summary.balance), 'Receitas menos despesas', true)
    : card(`Total de ${label.toLowerCase()}`, money(total), 'No período e filtros selecionados', true) + card(`${label} registradas`, count, 'Quantidade de lançamentos') + card(`Valor médio por ${singular}`, money(count ? Math.round(total / count) : 0), 'Total dividido pela quantidade');
  const dates = rows.map(row => row.date).sort();
  const evolution = monthlyEvolution(rows, (activePeriod.end || dates.at(-1) || today()).slice(0,7), (activePeriod.start || dates[0] || today()).slice(0,7));
  const series = comparison ? ['income', 'expense'] : [type];
  const width = Math.max(510, evolution.length * 79 + 40);
  const max = Math.max(1, ...evolution.flatMap(month => series.map(key => month[key])));
  const chartTitle = comparison ? 'Receitas × despesas' : `Evolução das ${label.toLowerCase()}`;
  const chart = `<section class="panel"><div class="panel-heading"><div><h2>${chartTitle}</h2><small>${escape(periodDescription())}</small></div></div><div class="evolution-chart"><div class="chart-key">${series.map(key => `<span class="${key === 'income' ? 'income' : 'pink'}">● ${key === 'income' ? 'Receitas' : 'Despesas'}</span>`).join('')}</div><div class="chart-scroll" tabindex="0" role="region" aria-label="${chartTitle}: gráfico com rolagem horizontal"><svg width="${width}" height="190" viewBox="0 0 ${width} 190" role="img" aria-label="${chartTitle}; valores disponíveis abaixo"><line x1="20" y1="150" x2="${width-10}" y2="150" stroke="#eadfe4"/>${evolution.map((month,index) => `<g>${series.map((key,j) => `<rect x="${28+index*79+j*24}" y="${150-month[key]/max*125}" width="20" height="${month[key]/max*125}" rx="4" fill="${key === 'income' ? '#2d8b69' : '#ff075b'}"><title>${month.month}: ${key === 'income' ? 'Receitas' : 'Despesas'} ${money(month[key])}</title></rect>`).join('')}<text x="${50+index*79}" y="177" text-anchor="middle">${month.month.slice(5)}/${month.month.slice(2,4)}</text></g>`).join('')}</svg></div><details><summary>Ver valores por mês</summary><ul>${evolution.map(month => `<li><b>${month.month.split('-').reverse().join('/')}</b><span>${series.map(key => `${key === 'income' ? 'Receitas' : 'Despesas'}: ${money(month[key])}`).join('<br>')}</span></li>`).join('')}</ul></details></div></section>`;
  let offset = 0;
  const slices = categories.map((group,index) => {
    const share = group[type] / total * 100;
    const circle = `<circle cx="100" cy="100" r="72" fill="none" stroke="${colors[index % colors.length]}" stroke-width="25" pathLength="100" stroke-dasharray="${share} ${100-share}" stroke-dashoffset="${-offset}" transform="rotate(-90 100 100)"/>`;
    offset += share; return circle;
  }).join('');
  const distribution = `<section class="panel"><div class="panel-heading"><div><h2>${label} por categoria</h2><small>Distribuição no período e filtros selecionados</small></div></div>${categories.length ? `<div class="expense-distribution"><svg viewBox="0 0 200 200" role="img" aria-label="${label} por categoria; valores na lista ao lado">${slices}<text x="100" y="96" text-anchor="middle" class="donut-number">${categories.length}</text><text x="100" y="119" text-anchor="middle">${categories.length === 1 ? 'categoria' : 'categorias'}</text></svg><ul class="expense-legend">${categories.map((group,index) => `<li><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="${colors[index % colors.length]}"/></svg><span>${escape(group.category)}<small>${(group[type]/total*100).toLocaleString('pt-BR',{maximumFractionDigits:1})}% do total</small></span><b>${money(group[type])}</b></li>`).join('')}</ul></div>` : empty(`Nenhuma ${singular} encontrada`, 'Confira o período e os filtros ou registre um lançamento.')}</section>`;
  const percent = summary.income ? summary.expense/summary.income*100 : null;
  const impact = `<section class="expense-impact"><div><b>Quanto das receitas foi destinado a despesas?</b><p>${percent === null ? 'Sem receitas no período para calcular a proporção.' : `${percent.toLocaleString('pt-BR',{maximumFractionDigits:1})}% das receitas${percent > 100 ? ' — as saídas superaram as entradas.' : '.'}`}</p></div><progress max="100" value="${Math.min(percent || 0,100)}" aria-label="Percentual das receitas destinado a despesas" aria-valuetext="${percent === null ? 'Sem receitas para calcular' : percent.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '% das receitas'}"></progress></section>`;
  const balanceTable = `<section class="panel"><div class="panel-heading"><h2>Balanço por mês</h2></div><div class="table-wrap"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Saldo</th></tr></thead><tbody>${evolution.map(month => `<tr><td>${month.month.split('-').reverse().join('/')}</td><td class="income">${money(month.income)}</td><td class="expense">${money(month.expense)}</td><td class="${month.balance < 0 ? 'expense' : 'income'}">${money(month.balance)}</td></tr>`).join('')}</tbody></table></div></section>`;
  $('#content').innerHTML = `<div class="expense-intro"><span class="eyebrow">${comparison ? 'BALANÇO FINANCEIRO' : `CONTROLE DE ${label.toUpperCase()}`}</span>${comparison ? '' : '<a href="#financial-records">Consultar lançamentos ↓</a>'}</div><div class="expense-cards">${cards}</div>${comparison ? impact : ''}<div class="expense-charts ${comparison ? 'comparison-chart' : ''}">${comparison ? chart : distribution + chart}</div>${comparison ? balanceTable : `<section class="panel" id="financial-records"><div class="panel-heading"><div><h2>Lançamentos de ${label.toLowerCase()}</h2><small>${rows.length} resultado(s) · os filtros também atualizam os indicadores</small></div><button class="text-button" data-create="${state.view}">+ Registrar ${singular}</button></div>${transactionTable(rows,true)}</section>`}`;
}

document.querySelector('nav').addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (!button) return;
  navigate(button.dataset.view);
  if (window.matchMedia('(max-width: 700px)').matches) window.scrollTo(0, 0);
});
$('#period-mode').addEventListener('change', periodFields);
$('#period-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    activePeriod = periodBounds({ mode: $('#period-mode').value, month: $('#month-filter').value, endMonth: $('#end-month-filter').value, year: $('#year-filter').value, day: $('#day-filter').value, start: $('#start-date-filter').value, end: $('#end-date-filter').value });
    $('#period-error').hidden = true;
    render();
  } catch (error) { $('#period-error').textContent = error.message; $('#period-error').hidden = false; }
});
$('#record-search').addEventListener('input', render);

$('#record-category').addEventListener('change', render);
$('#record-client').addEventListener('change', render);
$('#clear-filters').addEventListener('click', () => {
  for (const selector of ['#record-search', '#record-category', '#record-client']) $(selector).value = '';
  render();
});
$('#refresh-data').addEventListener('click', async () => {
  $('#refresh-data').disabled = true;
  try { await load(); notice('Dados atualizados.'); } catch (error) { notice(error.message); }
  finally { $('#refresh-data').disabled = false; }
});
$('#content').addEventListener('click', async event => {
  const editTransaction = event.target.closest('[data-edit-transaction]');
  if (editTransaction) {
    const record = state.transactions.find(row => row.id === Number(editTransaction.dataset.editTransaction));
    if (!record) return notice('Lançamento não encontrado. Atualize os dados.');
    return openForm(record.type === 'expense' ? 'expenses' : 'transactions', record);
  }
  const edit = event.target.closest('[data-edit-service]');
  if (edit) return openForm('services', state.services.find(service => service.id === Number(edit.dataset.editService)));
  const create = event.target.closest('[data-create]'); if (create) return openForm(create.dataset.create);
  if (event.target.closest('[data-summary]')) { $('#monthly-summary').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#monthly-summary').classList.remove('highlight'); requestAnimationFrame(() => $('#monthly-summary').classList.add('highlight')); return; }
  const go = event.target.closest('[data-go]'); if (go) return navigate(go.dataset.go);
  const button = event.target.closest('[data-delete]');
  if (!button || !confirm('Excluir este registro? Esta ação não pode ser desfeita.')) return;
  button.disabled = true;
  try { await api(`${state.view === 'expenses' ? 'transactions' : state.view}/${button.dataset.delete}`, { method: 'DELETE' }); await load(); notice('Registro excluído.'); }
  catch (error) { notice(error.message); button.disabled = false; }
});
let formResource;
let editingId = null;
function openForm(resource, record = null) {
  const expenseOnly = resource === 'expenses';
  formResource = expenseOnly ? 'transactions' : resource;
  editingId = record?.id ?? null;
  $('#record-form').reset(); $('#form-error').textContent = '';
  $('#dialog-title').textContent = formResource === 'services' ? 'Cadastrar Serviço' : formResource === 'transactions' ? 'Registrar Receita' : 'Cadastrar Cliente';
  $('#form-tip').innerHTML = `<div class="tip-art" aria-hidden="true">${formResource === 'services' ? '✂' : formResource === 'transactions' ? '＄' : '♡'}</div><h3>${formResource === 'services' ? 'Cadastre seus serviços' : formResource === 'transactions' ? 'Registre suas receitas' : 'Cuide de cada conexão'}</h3><p>${formResource === 'services' ? 'Mantenha seus serviços organizados e facilite o registro das receitas.' : formResource === 'transactions' ? 'Acompanhe seus recebimentos e gastos de forma simples e organizada.' : 'Tenha os contatos de suas clientes sempre por perto.'}</p>`;
  $('#form-fields').innerHTML = formResource === 'clients' ? '<label>Nome<input name="name" required maxlength="200" autocomplete="name"></label><label>Telefone (opcional)<input name="phone" type="tel" maxlength="200" autocomplete="tel"></label>' : formResource === 'services' ? '<label>Nome do serviço<input name="name" required maxlength="200"></label><label>Preço (R$)<input name="price" type="number" min="0" step="0.01" required></label>' : `<label>Descrição<input name="description" required maxlength="200"></label><label>Tipo<select name="type"><option value="income">Entrada</option><option value="expense">Saída</option></select></label><label>Valor (R$)<input name="amount" type="number" min="0.01" step="0.01" required></label><label>Data<input name="date" type="date" value="${today()}" required></label><label>Categoria<select name="category"><option>Atendimento</option><option>Produtos</option><option>Materiais</option><option>Aluguel</option><option>Outros</option></select></label><label>Cliente (opcional)<select name="client_id"><option value="">Sem cliente</option>${state.clients.map(client => `<option value="${client.id}">${escape(client.name)}</option>`).join('')}</select></label>`;
  $('#form-fields').querySelectorAll('input[type="number"]').forEach(input => { input.inputMode = 'decimal'; });
  if (record && formResource === 'services') {
    $('#dialog-title').textContent = 'Editar Serviço';
    $('#record-form').elements.name.value = record.name;
    $('#record-form').elements.price.value = (record.price / 100).toFixed(2);
  }
  if (expenseOnly) {
    $('#dialog-title').textContent = 'Registrar Despesa';
    $('#form-tip').innerHTML = '<div class="tip-art" aria-hidden="true">↘</div><h3>Cuide dos seus gastos</h3><p>Registre uma saída e acompanhe seu impacto no balanço do salão.</p>';
    const fields = $('#record-form').elements;
    fields.type.value = 'expense';
    fields.type.closest('label').hidden = true;
    fields.client_id.closest('label').hidden = true;
    fields.category.innerHTML = ['Materiais', 'Produtos', 'Aluguel', 'Água e energia', 'Internet e telefone', 'Assinaturas', 'Manutenção', 'Impostos e taxas', 'Outros'].map(value => `<option>${value}</option>`).join('');
  }
  if (resource === 'transactions') {
    const fields = $('#record-form').elements;
    fields.type.value = 'income';
    fields.type.closest('label').hidden = true;
    fields.category.innerHTML = '<option>Atendimento</option><option>Produtos</option><option>Outros</option>';
    const label = document.createElement('label');
    label.textContent = 'Serviço (opcional)';
    const select = document.createElement('select');
    select.id = 'service-picker';
    select.innerHTML = '<option value="">Preencher manualmente</option>' + state.services.map(service => `<option value="${service.id}">${escape(service.name)} — ${money(service.price)}</option>`).join('');
    label.append(select);
    $('#form-fields').prepend(label);
    select.addEventListener('change', () => {
      const service = state.services.find(item => item.id === Number(select.value));
      if (!service) return;
      const fields = $('#record-form').elements;
      fields.description.value = service.name;
      fields.amount.value = (service.price / 100).toFixed(2);
      fields.category.value = 'Atendimento';
      fields.type.value = 'income';
    });
  }
  if (record && formResource === 'transactions') {
    $('#dialog-title').textContent = expenseOnly ? 'Editar despesa' : 'Editar receita';
    $('#form-tip h3').textContent = 'Revise o lançamento';
    $('#form-tip p').textContent = 'Ao salvar, os totais serão recalculados com os novos dados.';
    const fields = $('#record-form').elements;
    fields.description.value = record.description;
    fields.amount.value = (record.amount / 100).toFixed(2);
    fields.date.value = record.date;
    if (![...fields.category.options].some(option => option.value === record.category)) {
      fields.category.add(new Option(record.category, record.category));
    }
    fields.category.value = record.category;
    fields.client_id.value = record.client_id ?? '';
    if (record.client_id) fields.client_id.closest('label').hidden = false;
  }
  $('#form-dialog').showModal(); $('#form-fields input').focus();
}
$('#add-button').addEventListener('click', () => openForm(state.view === 'dashboard' ? 'transactions' : state.view));
for (const selector of ['#close-dialog', '#cancel-dialog']) $(selector).addEventListener('click', () => $('#form-dialog').close());
$('#record-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = $('#record-form button[type="submit"]'); button.disabled = true; $('#form-error').textContent = '';
  const body = Object.fromEntries(new FormData(event.target));
  for (const key of ['price', 'amount']) if (key in body) body[key] = Math.round(Number(body[key]) * 100);
  if ('client_id' in body) body.client_id = body.client_id ? Number(body.client_id) : null;
  try {
    const saved = await api(editingId ? `${formResource}/${editingId}` : formResource, { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(body) });
    state[formResource] = [saved, ...state[formResource].filter(record => record.id !== saved.id)];
    if (body.date && !filterTransactions([saved], [], activePeriod).length) {
      $('#period-mode').value = 'month';
      $('#month-filter').value = body.date.slice(0, 7);
      activePeriod = periodBounds({ mode: 'month', month: $('#month-filter').value });
      periodFields();
    }
    $('#form-dialog').close(); render(); notice('Registro salvo com sucesso.');
    try { await load(); } catch { notice('Registro salvo. Não foi possível atualizar a lista completa; recarregue a página.'); }
  }
  catch (error) { $('#form-error').textContent = error.message; }
  finally { button.disabled = false; }
});
load().catch(error => { $('#content').innerHTML = empty('Não foi possível carregar os dados', 'Verifique se o servidor está em execução e recarregue a página.'); notice(error.message); });

$('#logout-button').addEventListener('click', async () => {
  $('#logout-button').disabled = true;
  try { await api('auth/logout', { method: 'POST', body: '{}' }); location.replace('/login'); }
  catch (error) { notice(error.message); $('#logout-button').disabled = false; }
});
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
