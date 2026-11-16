# MNunesNails Finanças

Aplicação de gestão financeira do salão, com a base da Sprint 1, as operações do MVP da Sprint 2 e a consolidação da persistência e do controle financeiro na Sprint 3.

## Executar

Requer **Node.js 24 ou superior**. Não há dependências externas para instalar.

```sh
npm start
```

Abra http://127.0.0.1:3000. Para desenvolvimento com reinício automático do servidor, use `npm run dev`; recarregue o navegador após alterações no front-end.

## Implementado na Sprint 1

- Estrutura de front-end em `public/` e back-end em `server/`.
- Servidor HTTP e API REST com validação dos dados.
- Banco SQLite criado automaticamente, com tabelas de clientes, serviços e lançamentos e chaves estrangeiras.
- Painel com entradas, saídas, saldo e últimos lançamentos por mês.
- Cadastro, listagem e exclusão de lançamentos, clientes e serviços.
- Interface em português, responsiva, com formulários acessíveis e estados vazios.
- Testes de integração da API e de persistência do banco.

O banco inicia vazio, sem valores fictícios. Valores monetários são armazenados em centavos. Ao excluir um cliente, seus lançamentos são preservados e o vínculo é removido. O saldo exibido é o saldo do mês selecionado, não o saldo bancário acumulado.

## Sprint 2 — Funcionalidades do MVP

- Cadastro, edição de nome/preço e exclusão de serviços na interface e na API.
- Registro de receitas com seleção opcional de serviço, preenchendo descrição e valor; os campos podem ser ajustados antes de salvar.
- Consulta dos registros por mês, tipo (receita/despesa) e busca por descrição, categoria ou cliente.
- Histórico financeiro preservado: nome e valor são copiados no lançamento; editar ou excluir o serviço não altera receitas anteriores.
- Atualização da interface após salvar, com aviso específico se a gravação funcionar e a atualização da lista falhar.
- Teste integrado cobrindo edição válida/inválida, serviço inexistente, registro de receita e preservação do histórico após edição, exclusão e reabertura do banco.

Para editar: abra **Serviços → Editar**, altere nome ou preço e salve. Para registrar uma receita: abra **Novo lançamento**, selecione um serviço ou preencha manualmente, confira valor/data e salve. Consulte em **Receitas e despesas**, usando os filtros. O filtro de mês vazio inclui todos os meses.

## Sprint 3 — Persistência e controle financeiro

- Atualização automática do schema SQLite para a versão 2, preservando registros e adicionando índices. A aplicação rejeita bancos com versão posterior à suportada.
- Armazenamento de serviços e receitas verificado após fechar e reabrir banco e servidor.
- Filtros combináveis por mês, tipo, categoria, cliente e texto; a busca ignora acentos e diferenças entre maiúsculas e minúsculas. **Limpar filtros** exibe todos os períodos.
- Resumo do período no painel e resumo dos resultados filtrados na consulta: receitas, despesas, saldo, quantidade, valor médio por receita e totais por categoria.
- Cálculos em centavos; média arredondada para o centavo mais próximo. Saldo corresponde somente aos registros selecionados, sem saldo bancário inicial. Nenhum registro produz totais zero.
- Botão **Atualizar dados** recarrega as informações do banco mantendo os filtros.
- Regras de filtro e cálculo compartilhadas entre navegador e API.

`GET /api/transactions` e `GET /api/summary` aceitam `month=2026-11`, `type=income|expense`, `category`, `client_id` e `q`. Parâmetros vazios não restringem a consulta. Mês, tipo e identificador de cliente inválidos retornam HTTP 400. `/api/summary` retorna os totais em centavos e o detalhamento por categoria.

Os seis testes automatizados usam bancos temporários, sem alterar os dados do salão. Cobrem operações da API, migração, persistência, histórico, filtros e cálculos. Testes técnicos não substituem validação com a responsável pelo salão.

## Estrutura

```text
public/              Interface HTML, CSS e JavaScript
server/index.js      Servidor e rotas da API
server/database.js   Inicialização e atualização do SQLite (schema versão 2)
tests/               Testes automatizados
data/financas.sqlite Banco local (ignorado pelo Git)
```

## API

| Recurso | GET | POST | DELETE |
| --- | --- | --- | --- |
| Clientes | `/api/clients` | `/api/clients` | `/api/clients/:id` |
| Serviços | `/api/services` | `/api/services` | `/api/services/:id` |
| Lançamentos | `/api/transactions` | `/api/transactions` | `/api/transactions/:id` |

Corpos JSON:

A edição de serviços usa `PUT /api/services/:id` com o corpo completo `{ "name": "Manicure", "price": 5500 }`. Retorna 200 quando salva, 400 para dados inválidos e 404 quando o serviço não existe.

```json
{"name":"Ana","phone":"11999999999"}
```

```json
{"name":"Manicure","price":4500}
```

```json
{"description":"Manicure","type":"income","amount":4500,"date":"2026-10-11","category":"Atendimento","client_id":null}
```

`type` aceita `income` ou `expense`. `price` e `amount` são inteiros em centavos. `client_id` é opcional. As listas retornam registros com `id`.

## Verificação

```sh
npm test
```

## Configuração e limites

`PORT` altera a porta (padrão `3000`); `DATABASE_PATH` altera o caminho do SQLite. Para backup, pare o servidor e copie o arquivo do banco. O SQLite utiliza WAL durante a execução.

Esta base escuta somente em `127.0.0.1`. A edição está disponível para serviços; edição de clientes e lançamentos, autenticação, agenda e relatórios adicionais não estão incluídos nesta entrega. O uso de túnel externo não adiciona autenticação: antes de disponibilizar dados reais na internet, é necessário implementar controle de acesso.

### Área de despesas

Receitas e Despesas têm painéis próprios com total, quantidade, valor médio, distribuição por categoria e evolução mensal. A aba Receitas × Despesas reúne os dois totais, saldo, proporção das saídas e balanço mensal. O seletor permite um mês, intervalo de meses, ano completo, histórico total, um dia ou intervalo de dias (inclusive entre meses). Clique em Aplicar período para atualizar o balanço e os gráficos. As datas inicial e final são inclusivas; períodos inválidos não substituem a seleção aplicada. Nas abas Receitas e Despesas, busca, categoria e cliente (quando disponível) atualizam a lista e os indicadores; Limpar filtros preserva o período. A API aceita start e end no formato AAAA-MM-DD para consultas e resumos. O cadastro registra uma saída no SQLite existente. A categoria Assinaturas classifica um gasto; não gera cobranças recorrentes automaticamente.
