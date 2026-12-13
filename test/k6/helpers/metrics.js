import { Counter, Rate, Trend } from 'k6/metrics';

// Métricas customizadas
export const appErrors = new Rate('app_errors');                    // % de respostas 5xx (erro da aplicação)
export const checkoutDuration = new Trend('checkout_duration', true); // tempo do POST /orders (fechamento do pedido)
export const ordersCreated = new Counter('orders_created');          // pedidos criados com sucesso
export const usersRegistered = new Counter('users_registered');      // usuários cadastrados com sucesso

// Registra se a resposta foi um erro da aplicação (5xx), separado por endpoint
export function trackAppError(res, endpoint) {
  appErrors.add(res.status >= 500, { endpoint });
}
