# Relatório de Bônus — Endpoints fora do SLO

- **Aluno:** Luiz Felipe Madera Almeida
- **Disciplina:** Automação de Testes de Performance
- **Sistema testado:** E-commerce Performance Lab API (`http://localhost:3000`)
- **Ferramenta:** k6 v1.4.2
- **Data da execução:** 09/12/2026, 19:10 às 19:15 (horário de Brasília)

---

## 1. Resumo

Durante o teste de carga, **4 endpoints** violaram o SLO definido para a API:

| # | Endpoint | Violação | SLO | Valor medido | Status |
|---|---|---|---|---|---|
| 1 | `GET /products` | Latência | média ≤ 400 ms | **média 1,73 s** (p95 2,51 s) | ❌ 4,3× acima |
| 2 | `GET /search/products` | Latência | média ≤ 400 ms | **média 1,57 s** (p95 2,01 s) | ❌ 3,9× acima |
| 3 | `POST /orders` | Erros da aplicação | ≤ 1% | **89,84%** (1.769 de 1.969) | ❌ HTTP 503 |
| 4 | `GET /orders` | Erros da aplicação | ≤ 1% | **58,35%** (1.149 de 1.969) | ❌ HTTP 503 |

Os outros 8 endpoints do fluxo ficaram dentro do SLO, com média abaixo de 20 ms e **0% de erros**. Isso mostra que os problemas são localizados nos 4 endpoints acima, e não uma lentidão geral do ambiente.

Os erros contabilizados são **erros da aplicação**: respostas `503 – Falha temporária ao processar a solicitação`. Requisições inválidas enviadas pelo teste (4xx) não entram na conta. A métrica customizada `app_errors` registra somente respostas com status ≥ 500.

---

## 2. Como o teste foi executado

### 2.1 Comando

```bash
k6 run --out web-dashboard=export=test/k6/reports/dashboard.html test/k6/tests/ecommerce-load.test.js
```

### 2.2 Perfil de carga

| Fase | Modelo | Configuração | Duração | Throughput observado |
|---|---|---|---|---|
| 1 | Fechado (`ramping-vus`) | 0 → 10 → 30 VUs, platô em 30, ramp-down até 0 | 2m30s | ~60 req/s |
| 2 | Aberto (`constant-arrival-rate`) | 12 jornadas/s (cerca de 11 requests cada) | 2m | ~130 req/s |

**Totais:** 21.861 requisições, 1.969 jornadas completas, 1.969 usuários cadastrados e 200 pedidos criados.

### 2.3 Como as métricas foram isoladas por endpoint

Cada request recebe uma tag `endpoint`. Isso agrupa URLs dinâmicas como `/products/123` em `GET /products/:id`:

```js
// test/k6/helpers/http-client.js
return { headers, tags: { endpoint, name: endpoint } };
```

A partir dessa tag foram criados thresholds por endpoint, que refletem o SLO:

```js
// test/k6/config/options.js
for (const ep of ENDPOINTS) {
  thresholds[`http_req_duration{endpoint:${ep}}`] = ['avg<400'];   // SLO de latência
  thresholds[`app_errors{endpoint:${ep}}`] = ['rate<0.01'];        // SLO de erros
}
```

Os erros da aplicação ficam na métrica customizada `app_errors`, que só considera respostas 5xx:

```js
// test/k6/helpers/metrics.js
export const appErrors = new Rate('app_errors');
export function trackAppError(res, endpoint) {
  appErrors.add(res.status >= 500, { endpoint });
}
```

---

## 3. Evidências por endpoint

### 3.1 `GET /products` — latência acima do SLO

**Request realizada** (`test/k6/modules/catalog.js`). Os filtros vêm da massa de dados `data/search-filters.json`.

```js
const qs = `category=${encodeURIComponent(filter.category)}&minPrice=${filter.minPrice}&maxPrice=${filter.maxPrice}&page=1&limit=10`;
const res = get(`/products?${qs}`, 'GET /products');
```

Exemplo: `GET http://localhost:3000/products?category=Computers&minPrice=500&maxPrice=5000&page=1&limit=10`

**Métricas:**

```
{ endpoint:GET /products }: avg=1.73s  min=50.08ms  med=2.5s  p(90)=2.5s  p(95)=2.51s  max=2.57s
{endpoint:GET /products}  ✗ 'avg<400' avg=1.73s
```

**Análise:** o endpoint responde em cerca de 50 ms com carga baixa. O tempo cresce **de forma gradual** conforme o throughput aumenta: passa por patamares de ~200 ms, ~800 ms e chega a ~2,5 s no pico. Sem erros (0%): o problema é só de latência. Mediana de 2,5 s significa que **mais da metade** das requisições levou 2,5 s.

### 3.2 `GET /search/products` — latência acima do SLO

**Request realizada** (`test/k6/modules/catalog.js`):

```js
const res = get(`/search/products?q=${encodeURIComponent(filter.q)}&page=1&limit=10`, 'GET /search/products');
```

Exemplo: `GET http://localhost:3000/search/products?q=notebook&page=1&limit=10`

**Métricas:**

```
{ endpoint:GET /search/products }: avg=1.57s  min=50.17ms  med=2s  p(90)=2s  p(95)=2.01s  max=2.04s
{endpoint:GET /search/products}  ✗ 'avg<400' avg=1.57s
```

**Análise:** o comportamento é diferente do `GET /products`. Não há degradação gradual: o tempo **salta de forma abrupta** de ~50 ms para ~2 s quando o throughput passa de um limite (cerca de 60 req/s). A distribuição tem só esses dois valores (mín. 50 ms, mediana/p90/p95 em 2 s), o que caracteriza um ponto de ruptura.

### 3.3 `POST /orders` — taxa de erros acima do SLO

**Request realizada** (`test/k6/modules/orders.js`). Usa o token JWT do login, e o carrinho já tem item adicionado antes.

```js
const res = post('/orders', null, 'POST /orders', token);
checkoutDuration.add(res.timings.duration);
const ok = check(res, { 'order create: status 201': (r) => r.status === 201 });
```

```
POST http://localhost:3000/orders
Authorization: Bearer <token obtido no POST /auth/login>
```

**Resposta de erro recebida:**

```
HTTP/1.1 503 Service Unavailable
{"error":"Falha temporária ao processar a solicitação"}
```

**Métricas:**

```
{ endpoint:POST /orders }: 89.84%  1769 out of 1969
{endpoint:POST /orders}  ✗ 'rate<0.01' rate=89.84%
✗ order create: status 201   ↳ 10% — ✓ 200 / ✗ 1769
orders_created: 200
```

**Análise:** é o endpoint **mais crítico**, porque é o fechamento da compra. Apenas **10%** dos checkouts foram concluídos. No smoke test, com apenas ~16 req/s, o endpoint já falhava em 85% dos casos. Ou seja, o problema aparece com **carga muito baixa** (cerca de 10 req/s) e de forma abrupta. A latência continua baixa (média de 58 ms, métrica `checkout_duration`): o servidor responde rápido, mas com erro.

**Por que não é erro causado pelo teste:** antes de cada `POST /orders`, a jornada adiciona um item ao carrinho com `POST /cart/items` (100% de sucesso) e confirma o item com `GET /cart` (check `cart: possui itens`, 100% de sucesso). O produto usado foi criado no `setup()` com estoque de 10 milhões, então não falta estoque. A resposta foi 503, não 400/409.

### 3.4 `GET /orders` — taxa de erros acima do SLO

**Request realizada** (`test/k6/modules/orders.js`):

```js
const res = get('/orders', 'GET /orders', token);
```

```
GET http://localhost:3000/orders
Authorization: Bearer <token>
```

**Métricas:**

```
{ endpoint:GET /orders }: 58.35%  1149 out of 1969
{endpoint:GET /orders}  ✗ 'rate<0.01' rate=58.35%
✗ orders: status 200   ↳ 41% — ✓ 820 / ✗ 1149
```

**Análise:** o endpoint também retorna `503`, mas a taxa de erro **cresce gradualmente** com o throughput. Durante a fase de modelo fechado (~60 req/s) uma parte das chamadas falha; no modelo aberto (~130 req/s) a maioria falha. É uma rota de leitura simples, que deveria ter 0% de erro.

---

## 4. Evidências visuais (web dashboard)

O arquivo completo está em `test/k6/reports/dashboard.html`.

### 4.1 Visão geral da execução

![Overview do dashboard](evidencias/02-overview-graficos.png)

O que observar nos gráficos:

- **HTTP Performance overview / Request Rate:** duas fases bem definidas. Na primeira (modelo fechado), cerca de 60 req/s. Na segunda (modelo aberto), cerca de 130 req/s.
- **HTTP Request Duration:** o p95 sobe para cerca de 2 s já na primeira fase e para cerca de 2,5 s na segunda. Esse aumento vem dos dois endpoints lentos.
- **Request Failed Rate:** fica entre 8% e 10% na fase 1 e entre 15% e 17% na fase 2. Os erros acompanham o aumento do throughput.
- **VUs (modelo aberto):** o k6 precisou alocar **até 110 VUs** para manter 12 jornadas/s, porque cada jornada demorou mais (iteration_duration média de 7,5 s). Mesmo assim houve **60 `dropped_iterations`**. Esse é um efeito direto da lentidão da API.

### 4.2 Tabelas de resumo

![Summary do dashboard](evidencias/03-summary-tabelas.png)

---

## 5. Resultado completo dos thresholds

Trecho da saída do k6 (arquivo completo em `docs/evidencias/04-saida-terminal-k6.txt`):

```
app_errors
✗ 'rate<0.01' rate=13.34%
  {endpoint:GET /orders}            ✗ 'rate<0.01' rate=58.35%
  {endpoint:POST /orders}           ✗ 'rate<0.01' rate=89.84%
  (demais endpoints)                ✓ 'rate<0.01' rate=0.00%

http_req_duration
✓ 'avg<400' avg=312.91ms
✗ 'p(95)<1500' p(95)=2.5s
  {endpoint:GET /products}          ✗ 'avg<400' avg=1.73s
  {endpoint:GET /search/products}   ✗ 'avg<400' avg=1.57s
  {endpoint:GET /cart}              ✓ 'avg<400' avg=1.64ms
  {endpoint:GET /categories}        ✓ 'avg<400' avg=3.52ms
  {endpoint:GET /orders}            ✓ 'avg<400' avg=55.95ms
  {endpoint:GET /orders/:id}        ✓ 'avg<400' avg=1.48ms
  {endpoint:GET /products/:id}      ✓ 'avg<400' avg=1.57ms
  {endpoint:GET /products/:id/stock}✓ 'avg<400' avg=1.32ms
  {endpoint:POST /auth/login}       ✓ 'avg<400' avg=18.51ms
  {endpoint:POST /auth/register}    ✓ 'avg<400' avg=19.68ms
  {endpoint:POST /cart/items}       ✓ 'avg<400' avg=3.93ms
  {endpoint:POST /orders}           ✓ 'avg<400' avg=58.26ms

http_req_failed
✗ 'rate<0.01' rate=13.34%
```

> Observação: a média **global** de latência (312 ms) ficou abaixo de 400 ms porque os endpoints rápidos "diluem" os lentos. Por isso foram criados thresholds **por endpoint**: sem eles, o problema de latência passaria despercebido na visão global.

---

## 6. Conclusão

| Endpoint | Tipo de problema | Padrão de degradação |
|---|---|---|
| `GET /products` | Latência | Gradual: piora à medida que o throughput sobe |
| `GET /search/products` | Latência | Abrupto: salta de ~50 ms para ~2 s acima de ~60 req/s |
| `POST /orders` | Erros 503 | Abrupto: falha já com throughput baixo (~10 req/s) |
| `GET /orders` | Erros 503 | Gradual: a taxa de erro cresce com o throughput |

O caso mais grave para o negócio é o **`POST /orders`**: 9 em cada 10 tentativas de finalizar uma compra falham, mesmo com carga baixa. Recomenda-se priorizar a investigação desse endpoint, seguido de `GET /products` e `GET /search/products`, que são as principais rotas de navegação do usuário.

### Como reproduzir

1. Subir a API com `npm start` (reiniciar antes de cada execução, porque os dados ficam em memória).
2. Executar `k6 run --out web-dashboard=export=test/k6/reports/dashboard.html test/k6/tests/ecommerce-load.test.js`.
3. Conferir o bloco `THRESHOLDS` na saída do terminal e o dashboard gerado.
