// Variáveis de ambiente (k6 run -e CHAVE=valor ...)
export const ENV = {
  BASE_URL: __ENV.BASE_URL || 'http://localhost:3000',
  ADMIN_EMAIL: __ENV.ADMIN_EMAIL || 'admin@ecommerce.local',
  ADMIN_PASSWORD: __ENV.ADMIN_PASSWORD || '123456',
  // closed | open | all
  SCENARIO: (__ENV.SCENARIO || 'all').toLowerCase(),
  // Modelo fechado (VUs)
  VUS: parseInt(__ENV.VUS || '30', 10),
  // Modelo aberto (iterações por segundo)
  RATE: parseInt(__ENV.RATE || '12', 10),
  OPEN_DURATION: __ENV.OPEN_DURATION || '2m',
  // Think time (segundos)
  THINK_MIN: parseFloat(__ENV.THINK_MIN || '0.5'),
  THINK_MAX: parseFloat(__ENV.THINK_MAX || '1.5'),
};
