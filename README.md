# MNunesnails Finanças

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

Para editar: abra **Serviços → Editar**, altere nome ou preço e salve. Para registrar uma receita: abra **Receitas → Nova receita**, selecione um serviço ou preencha manualmente, confira valor/data e salve. Consulte em **Receitas** ou **Despesas**, usando os filtros. Para incluir todos os meses, selecione **Histórico total → Aplicar período**.

## Sprint 3 — Persistência e controle financeiro

- Atualização automática do schema SQLite para a versão 2, preservando registros e adicionando índices. A aplicação rejeita bancos com versão posterior à suportada.
- Armazenamento de serviços e receitas verificado após fechar e reabrir banco e servidor.
- Filtros combináveis por período, categoria, cliente e texto; a busca ignora acentos e diferenças entre maiúsculas e minúsculas. Receitas e despesas têm abas próprias. **Limpar filtros** limpa busca, categoria e cliente, preservando o período aplicado.
- Resumo do período no painel e resumo dos resultados filtrados na consulta: receitas, despesas, saldo, quantidade, valor médio por receita e totais por categoria.
- Cálculos em centavos; média arredondada para o centavo mais próximo. Saldo corresponde somente aos registros selecionados, sem saldo bancário inicial. Nenhum registro produz totais zero.
- Botão **Atualizar dados** recarrega as informações do banco mantendo os filtros.
- Regras de filtro e cálculo compartilhadas entre navegador e API.

`GET /api/transactions` e `GET /api/summary` aceitam `month=2026-11`, `type=income|expense`, `category`, `client_id` e `q`. Parâmetros vazios não restringem a consulta. Mês, tipo e identificador de cliente inválidos retornam HTTP 400. `/api/summary` retorna os totais em centavos e o detalhamento por categoria.

Os testes automatizados usam bancos temporários, sem alterar os dados do salão. Cobrem operações da API, migração, persistência, histórico, filtros e cálculos. Testes técnicos não substituem validação com a responsável pelo salão.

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

Na execução local, o servidor escuta em `127.0.0.1`. A API exige login. Para acesso externo, utilize HTTPS e configure o proxy para enviar X-Forwarded-Proto: https para o cookie Secure.

Em Receitas ou Despesas, selecione **Editar** ao lado do lançamento e salve os dados corrigidos. A operação `PUT /api/transactions/:id` recebe o registro completo com valor em centavos, mantém o identificador e atualiza os totais. Dados inválidos retornam 400 e um lançamento inexistente retorna 404.

### Área de despesas

Receitas e Despesas têm painéis próprios com total, quantidade, valor médio, distribuição por categoria e evolução mensal. A aba Receitas × Despesas reúne os dois totais, saldo, proporção das saídas e balanço mensal. O seletor permite um mês, intervalo de meses, ano completo, histórico total, um dia ou intervalo de dias (inclusive entre meses). Clique em Aplicar período para atualizar o balanço e os gráficos. As datas inicial e final são inclusivas; períodos inválidos não substituem a seleção aplicada. Nas abas Receitas e Despesas, busca, categoria e cliente (quando disponível) atualizam a lista e os indicadores; Limpar filtros preserva o período. A API aceita start e end no formato AAAA-MM-DD para consultas e resumos. O cadastro registra uma saída no SQLite existente. A categoria Assinaturas classifica um gasto; não gera cobranças recorrentes automaticamente.

## Sprint 4 — Verificação e ajustes finais

Execução técnica em 29/11/2026. Os testes utilizam bancos isolados; os dados reais não são alterados.

- Corrigida a decodificação de JSON recebido em pacotes: caracteres UTF-8 divididos entre pacotes eram gravados incorretamente. O teste reproduziu a falha com João e passou após a correção. O limite de 16 KiB continua aplicado aos bytes recebidos.
- Nome MNunesnails Finanças padronizado no título, marca e rodapé.
- Gráficos com rolagem acessíveis por teclado e foco visível; a proporção de despesas informa também valores superiores a 100% às tecnologias assistivas.
- Documentação de navegação e comportamento dos filtros atualizada.

### Critérios e resultados técnicos

| Verificação | Procedimento e resultado |
| --- | --- |
| Serviços no navegador | Criado por R$ 50,25, editado para R$ 65,50; a seleção no formulário de receita preencheu o novo nome e valor. |
| Campos obrigatórios | Receita sem data permaneceu no formulário, sem envio. Na API, descrição, data e categoria vazias retornaram 400 sem inserir registros. |
| Controle financeiro | Receita de R$ 65,50 e despesa de R$ 80,10 no mesmo dia: saldo de −R$ 14,60 e proporção de 122,3% no navegador. Na API, receita adicional de R$ 10,00 em outubro resultou em receitas anuais de R$ 75,50. |
| Exclusão pela API | Após excluir a despesa, saldo total R$ 75,50; segunda exclusão do mesmo ID retornou 404. |
| Filtros | Testes automatizados cobrem mês, meses, ano, histórico, dia e intervalo inclusivo. No navegador, período invertido mostrou erro e preservou a seleção anterior. |
| Persistência | Testes fecham e reabrem SQLite e servidor, preservando valores e histórico, inclusive após editar/excluir serviço. |
| Requisições | Acentos preservados entre pacotes; corpo acima de 16 KiB rejeitado com 413; arquivos privados retornam 404. |

A suíte foi aprovada com 11 testes, executados por `npm test`. Os cenários adicionais estão em `tests/sprint4.test.js`. A validação técnica não representa aprovação pela responsável pelo salão.

No navegador Chromium integrado, as seis páginas (Início, Serviços, Receitas, Despesas, Comparativo e Clientes) foram verificadas nas larguras de 320, 390, 768 e 1366 px, sem transbordamento horizontal do documento. Os formulários de receita e despesa permaneceram utilizáveis em 320 px, com rolagem interna e ações visíveis. Foram conferidos também nome de serviço longo, gráficos, balanço anual e a descrição acessível da proporção de 122,3%. Não foram registrados erros de console durante essa sessão. Esta verificação simula tamanhos de tela; não substitui teste em aparelho físico ou em outros navegadores.

### Pendências para aceite externo

A avaliação pela responsável pelo salão e o uso em dispositivos físicos ainda precisam ser documentados. A autenticação (RNF04) e a edição de lançamentos financeiros (RF04) possuem testes técnicos.

## Login e sessões (01/12/2026)

A instalação local foi configurada com o usuário `admin`. A senha fica somente como hash scrypt com salt em `data/auth.json`, ignorado pelo Git. Não existe senha padrão no código ou no navegador. Guarde esse arquivo junto com o backup privado do banco.

Cada navegador/perfil precisa entrar separadamente, inclusive em um dispositivo novo. O cookie HttpOnly e SameSite=Strict dura 30 dias contados a partir do login, sem renovação automática. As sessões persistem no SQLite após reiniciar o servidor. Limpar cookies, usar navegação anônima, mudar o domínio ou clicar em **Sair** exige novo login. Sair revoga apenas a sessão atual no servidor. A API rejeita consultas e alterações sem sessão válida.

Em uma nova instalação, antes de iniciar o servidor, defina a variável de ambiente `MNUNES_ADMIN_PASSWORD` e execute `node scripts/configure-login.js`. Remova a variável após a configuração. O script não exibe a senha e gera somente o hash local; reinicie o servidor após reconfigurar. Alterar a configuração invalida as sessões antigas após o reinício.

Há limitação de 10 tentativas em uma janela de 15 minutos por endereço de conexão. Como um túnel local pode compartilhar esse endereço entre visitantes, esse bloqueio pode afetar temporariamente outros dispositivos também.

Os testes de autenticação verificam acesso bloqueado, senha incorreta, cookies independentes, persistência após reinício, saída, expiração em 30 dias, origem externa e limite de tentativas. A suíte completa passou com 13 testes. A entrada com a conta configurada, a recarga autenticada e a saída também foram verificadas no navegador; a tela foi conferida em desktop e em 390 px. Este incremento adiciona o controle de acesso antes pendente no RNF04, sem representar validação externa pelo salão.
