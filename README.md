# Testes de Performance com K6 — API de eCommerce

Projeto de testes de carga desenvolvido para a disciplina **Automação de Testes de Performance** da Pós-Graduação em Automação de Testes de Software.

O alvo dos testes é a [E-commerce Performance Lab API](https://github.com/tiagotaq/ecommerce_performance_lab_api). O teste simula a jornada completa de um cliente: **cadastro → login → navegação no catálogo → carrinho → checkout → consulta de pedidos**, sob dois modelos de carga (fechado e aberto).

---

## Sumário

1. [Pré-requisitos](#1-pré-requisitos)
2. [Como executar](#2-como-executar)
3. [Estrutura do projeto](#3-estrutura-do-projeto)
4. [Onde cada conceito foi aplicado](#4-onde-cada-conceito-foi-aplicado)
5. [Resultados e bônus](#5-resultados-e-bônus)

---

## 1. Pré-requisitos

- [Node.js 18+](https://nodejs.org/) (para subir a API)
- [k6 v1.x](https://grafana.com/docs/k6/latest/set-up/install-k6/) (testado com **k6 v1.4.2**)

## 2. Como executar

### 2.1 Subir a API de eCommerce (em um terminal separado)

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git
cd ecommerce_performance_lab_api
npm install
npm start          # API em http://localhost:3000
```

> A API guarda tudo em memória. **Reinicie a API antes de cada execução** para que os resultados não sejam influenciados por dados de execuções anteriores.

### 2.2 Executar o teste (na raiz deste repositório)

Execução padrão (modelo fechado + modelo aberto, ~5 minutos), gerando o **web dashboard em HTML**:

```bash
k6 run --out web-dashboard=export=test/k6/reports/dashboard.html test/k6/tests/ecommerce-load.test.js
```

Executar apenas um dos modelos de carga:

```bash
# Somente modelo FECHADO (VUs)
k6 run -e SCENARIO=closed test/k6/tests/ecommerce-load.test.js

# Somente modelo ABERTO (throughput)
k6 run -e SCENARIO=open -e RATE=12 -e OPEN_DURATION=2m test/k6/tests/ecommerce-load.test.js
```

Acompanhar o dashboard em tempo real: durante a execução, abra `http://127.0.0.1:5665`.

### 2.3 Variáveis de ambiente disponíveis

| Variável | Padrão | Descrição |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | URL base da API |
| `ADMIN_EMAIL` | `admin@ecommerce.local` | Usuário administrador usado no `setup()` |
| `ADMIN_PASSWORD` | `123456` | Senha do administrador |
| `SCENARIO` | `all` | `closed`, `open` ou `all` (os dois em sequência) |
| `VUS` | `30` | Pico de usuários virtuais do modelo fechado |
| `RATE` | `12` | Iterações (jornadas) iniciadas por segundo no modelo aberto |
| `OPEN_DURATION` | `2m` | Duração do modelo aberto |
| `THINK_MIN` / `THINK_MAX` | `0.5` / `1.5` | Intervalo (s) do think time aleatório |

Exemplo: `k6 run -e BASE_URL=http://192.168.0.10:3000 -e VUS=50 test/k6/tests/ecommerce-load.test.js`

> **Sobre o código de saída:** o k6 termina com código `99` quando algum threshold falha. Isso é **esperado** neste projeto: os thresholds representam o SLO da API, e alguns endpoints propositalmente não o atendem (ver [seção 5](#5-resultados-e-bônus)).

## 3. Estrutura do projeto

```
.
├── README.md
├── docs/
│   ├── BONUS-endpoints-fora-do-SLO.md   # documento do bônus (evidências)
│   └── evidencias/                      # prints do dashboard e saída do terminal
└── test/
    └── k6/
        ├── tests/
        │   └── ecommerce-load.test.js   # script principal: setup() + jornada de compra
        ├── config/
        │   ├── env.js                   # leitura das variáveis de ambiente
        │   └── options.js               # cenários (modelo fechado/aberto) e thresholds
        ├── modules/                     # requisições por domínio da API
        │   ├── auth.js                  #   cadastro e login
        │   ├── catalog.js               #   categorias, produtos, busca, estoque
        │   ├── cart.js                  #   carrinho
        │   └── orders.js                #   pedidos
        ├── helpers/
        │   ├── http-client.js           # wrapper HTTP (headers, token, tags por endpoint)
        │   ├── data-generator.js        # geração dinâmica de dados únicos
        │   └── metrics.js               # métricas customizadas
        ├── data/
        │   └── search-filters.json      # massa de dados externa (Data Driven)
        └── reports/
            ├── dashboard.html           # web dashboard de uma execução
            └── summary.json             # resumo exportado da mesma execução
```

### Jornada simulada (cada iteração)

| Grupo | Requisições |
|---|---|
| 01 - Cadastro e autenticação | `POST /auth/register` → `POST /auth/login` |
| 02 - Navegação no catálogo | `GET /categories` → `GET /products` → `GET /search/products` → `GET /products/:id` → `GET /products/:id/stock` |
| 03 - Carrinho | `POST /cart/items` → `GET /cart` |
| 04 - Checkout e pedidos | `POST /orders` → `GET /orders` → `GET /orders/:id` |

---

## 4. Onde cada conceito foi aplicado

### 4.1 Ramp-up e Ramp-down (stages)
**Arquivo:** `test/k6/config/options.js` — cenário `closed_model`

O executor `ramping-vus` usa `stages` para subir a carga gradualmente, manter um platô e depois descer:

```js
stages: [
  { duration: '30s', target: Math.ceil(ENV.VUS / 3) }, // ramp-up inicial
  { duration: '30s', target: ENV.VUS },                // ramp-up até o pico
  { duration: '1m',  target: ENV.VUS },                // platô
  { duration: '30s', target: 0 },                      // ramp-down
],
```

### 4.2 Think Time (sleep)
**Arquivo:** `test/k6/tests/ecommerce-load.test.js` — função `thinkTime()`

Entre cada grupo da jornada o VU "pensa" por um tempo aleatório entre `THINK_MIN` e `THINK_MAX` segundos, simulando o comportamento de um usuário real:

```js
function thinkTime() {
  sleep(ENV.THINK_MIN + Math.random() * (ENV.THINK_MAX - ENV.THINK_MIN));
}
```

### 4.3 Checks
**Arquivos:** `test/k6/modules/auth.js`, `catalog.js`, `cart.js`, `orders.js`

Toda requisição tem `check()` validando status HTTP e, quando relevante, o conteúdo da resposta. Exemplos:

```js
// modules/auth.js
check(res, {
  'login: status 200': (r) => r.status === 200,
  'login: retorna token': (r) => typeof r.json('token') === 'string',
});

// modules/catalog.js
'products: retorna lista paginada': (r) => r.status === 200 && Array.isArray(r.json('items')),
```

### 4.4 Thresholds
**Arquivo:** `test/k6/config/options.js` — objeto `thresholds`

Os thresholds traduzem o **SLO da API** (duração média ≤ 400 ms e até 1% de erros). Há thresholds globais, sobre métricas customizadas e **por endpoint** (usando a tag `endpoint`), o que permite apontar exatamente qual rota violou o SLO:

```js
const thresholds = {
  http_req_duration: ['avg<400', 'p(95)<1500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.95'],
  app_errors: ['rate<0.01'],          // métrica customizada
  checkout_duration: ['avg<400'],     // métrica customizada
  orders_created: ['count>0'],        // métrica customizada
};
for (const ep of ENDPOINTS) {
  thresholds[`http_req_duration{endpoint:${ep}}`] = ['avg<400'];
  thresholds[`app_errors{endpoint:${ep}}`] = ['rate<0.01'];
}
```

### 4.5 Geração dinâmica de dados únicos
**Arquivo:** `test/k6/helpers/data-generator.js` — função `generateUniqueUser()`

Cada iteração cadastra um usuário novo. O e-mail é único porque combina timestamp + id global do VU (`exec.vu.idInTest`) + número da iteração + sufixo aleatório — evitando o erro `409 E-mail já cadastrado`:

```js
const unique = `${Date.now()}${vu}${iter}${suffix}`;
return {
  name: `${randomItem(FIRST)} ${randomItem(LAST)}`,
  email: `k6.user.${unique}@perf.test`,
  password: `Senha@${suffix}`,
};
```

Usado em `tests/ecommerce-load.test.js`, grupo **01 - Cadastro e autenticação**.

### 4.6 Reaproveitamento de dados de outra request
**Arquivo:** `test/k6/tests/ecommerce-load.test.js`

Dois reaproveitamentos acontecem:

1. **Token JWT:** o `token` retornado por `POST /auth/login` é guardado e enviado no header `Authorization: Bearer` de todas as rotas protegidas (carrinho e pedidos). O header é montado em `helpers/http-client.js`.
2. **ID do pedido:** o `id` retornado por `POST /orders` é usado em seguida em `GET /orders/:id`.

Além disso, o `productId` criado no `setup()` é reaproveitado no `POST /cart/items` (ver 4.9).

```js
token = login(user.email, user.password);     // token reaproveitado nas próximas requests
...
addItem(token, data.productId, randomInt(1, 3));
...
const orderId = createOrder(token);
if (orderId) getOrder(token, orderId);
```

### 4.7 Variáveis de ambiente
**Arquivo:** `test/k6/config/env.js`

Todas as configurações (URL, credenciais, modelo de carga, VUs, taxa, think time) são lidas de `__ENV`, com valores padrão. Assim o mesmo script roda em qualquer ambiente sem alterar código (ver tabela na [seção 2.3](#23-variáveis-de-ambiente-disponíveis)).

```js
BASE_URL: __ENV.BASE_URL || 'http://localhost:3000',
SCENARIO: (__ENV.SCENARIO || 'all').toLowerCase(),
```

### 4.8 Massa de dados externa com SharedArray (Data Driven Test)
**Arquivos:** `test/k6/data/search-filters.json` e `test/k6/tests/ecommerce-load.test.js`

O arquivo JSON contém combinações de categoria, faixa de preço e termo de busca. Ele é carregado **uma única vez** com `SharedArray` (memória compartilhada entre todos os VUs) e a cada iteração um registro é sorteado para alimentar `GET /products` e `GET /search/products`:

```js
const searchFilters = new SharedArray('search-filters', () => JSON.parse(open('../data/search-filters.json')));
...
const filter = randomItem(searchFilters);
listProducts(filter);    // ?category=...&minPrice=...&maxPrice=...
searchProducts(filter);  // ?q=...
```

### 4.9 Função setup()
**Arquivo:** `test/k6/tests/ecommerce-load.test.js` — `export function setup()`

Executada **uma vez antes da carga**:
1. Autentica o administrador (`POST /auth/login`) e obtém o token;
2. Usa esse token para cadastrar um produto com estoque muito alto (`POST /products`);
3. Retorna `{ productId }`, que chega a todos os VUs como parâmetro `data` da função de cenário.

Isso evita falsos erros `409 Estoque insuficiente` causados pelo próprio teste ao comprar produtos com estoque limitado. Se a API estiver fora do ar, o `setup()` interrompe o teste com `fail()` e uma mensagem clara.

### 4.10 Métricas customizadas
**Arquivo:** `test/k6/helpers/metrics.js`

| Métrica | Tipo | O que mede | Onde é alimentada |
|---|---|---|---|
| `app_errors` | Rate | % de respostas **5xx** (erros da aplicação), com tag por endpoint | `helpers/http-client.js` (toda request) |
| `checkout_duration` | Trend | Duração do fechamento do pedido (`POST /orders`) | `modules/orders.js` |
| `orders_created` | Counter | Quantidade de pedidos criados com sucesso | `modules/orders.js` |
| `users_registered` | Counter | Quantidade de usuários cadastrados com sucesso | `modules/auth.js` |

A métrica `app_errors` separa **erros da aplicação** (5xx) de erros que o próprio teste poderia causar (4xx), exatamente como o SLO do enunciado pede.

### 4.11 Carga com modelo FECHADO (quantidade de VUs)
**Arquivo:** `test/k6/config/options.js` — cenário `closed_model`

Executor `ramping-vus`: a carga é definida pela **quantidade de usuários virtuais** simultâneos (até `VUS`, padrão 30). Cada VU só inicia uma nova jornada quando termina a anterior — se a API ficar lenta, o throughput cai.

### 4.12 Carga com modelo ABERTO (throughput)
**Arquivo:** `test/k6/config/options.js` — cenário `open_model`

Executor `constant-arrival-rate`: a carga é definida pela **taxa de chegada** (`RATE` jornadas por segundo, padrão 12), independente do tempo de resposta. O k6 aloca VUs sob demanda (`preAllocatedVUs: 50`, `maxVUs: 200`). Se a API fica lenta, mais VUs são necessários — e, se faltarem, o k6 reporta `dropped_iterations`.

No modo padrão (`SCENARIO=all`), o modelo aberto começa com `startTime: '2m45s'`, logo após o término do modelo fechado.

### 4.13 Modularização
O código está separado por responsabilidade (ver [seção 3](#3-estrutura-do-projeto)):
- `config/` — configuração (ambiente, cenários, thresholds);
- `modules/` — uma função por endpoint, agrupadas por domínio (auth, catálogo, carrinho, pedidos), cada uma com seus checks;
- `helpers/` — utilidades reutilizáveis (cliente HTTP, gerador de dados, métricas);
- `data/` — massa de dados;
- `tests/` — o script principal apenas **orquestra** a jornada usando `import` dos módulos.

Também foi usado `group()` para organizar a jornada em etapas no relatório.

---

## 5. Resultados e bônus

- **Web dashboard** da execução: [`test/k6/reports/dashboard.html`](test/k6/reports/dashboard.html) (baixe e abra no navegador)
- **Resumo exportado:** [`test/k6/reports/summary.json`](test/k6/reports/summary.json)
- **Documento do bônus:** [`docs/BONUS-endpoints-fora-do-SLO.md`](docs/BONUS-endpoints-fora-do-SLO.md)

Resumo do que foi encontrado (SLO: média ≤ 400 ms e erros ≤ 1%):

| Endpoint | Problema | Valor medido |
|---|---|---|
| `GET /products` | Latência | média **1,73 s** |
| `GET /search/products` | Latência | média **1,57 s** |
| `POST /orders` | Erros 503 | **89,84%** de erros |
| `GET /orders` | Erros 503 | **58,35%** de erros |

Todos os demais endpoints ficaram dentro do SLO (média abaixo de 20 ms e 0% de erros).
