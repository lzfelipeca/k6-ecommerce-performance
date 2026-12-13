import { ENV } from './env.js';

// ---- Modelo FECHADO: carga baseada em quantidade de VUs, com ramp-up/ramp-down (stages)
const closedModel = {
  executor: 'ramping-vus',
  exec: 'shoppingJourney',
  startVUs: 0,
  stages: [
    { duration: '30s', target: Math.ceil(ENV.VUS / 3) }, // ramp-up inicial
    { duration: '30s', target: ENV.VUS },                // ramp-up até o pico
    { duration: '1m', target: ENV.VUS },                 // platô
    { duration: '30s', target: 0 },                      // ramp-down
  ],
  gracefulRampDown: '10s',
  tags: { load_model: 'closed' },
};

// ---- Modelo ABERTO: carga baseada em throughput (iterações por segundo)
const openModel = {
  executor: 'constant-arrival-rate',
  exec: 'shoppingJourney',
  rate: ENV.RATE,           // ENV.RATE iterações iniciadas...
  timeUnit: '1s',           // ...a cada 1 segundo, independente da resposta da API
  duration: ENV.OPEN_DURATION,
  preAllocatedVUs: 50,
  maxVUs: 200,
  tags: { load_model: 'open' },
};

function buildScenarios() {
  if (ENV.SCENARIO === 'closed') return { closed_model: closedModel };
  if (ENV.SCENARIO === 'open') return { open_model: openModel };
  // "all": executa o modelo fechado e, na sequência, o modelo aberto
  return { closed_model: closedModel, open_model: { ...openModel, startTime: '2m45s' } };
}

// Endpoints monitorados individualmente (geram sub-métricas por endpoint no resumo/dashboard)
export const ENDPOINTS = [
  'POST /auth/register', 'POST /auth/login', 'GET /categories', 'GET /products',
  'GET /search/products', 'GET /products/:id', 'GET /products/:id/stock',
  'POST /cart/items', 'GET /cart', 'POST /orders', 'GET /orders', 'GET /orders/:id',
];

// SLO da API: duração média <= 400ms e até 1% de erros
const thresholds = {
  http_req_duration: ['avg<400', 'p(95)<1500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.95'],
  // métricas customizadas
  app_errors: ['rate<0.01'],
  checkout_duration: ['avg<400'],
  orders_created: ['count>0'],
};
for (const ep of ENDPOINTS) {
  thresholds[`http_req_duration{endpoint:${ep}}`] = ['avg<400'];
  thresholds[`app_errors{endpoint:${ep}}`] = ['rate<0.01'];
}

export const options = {
  scenarios: buildScenarios(),
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};
