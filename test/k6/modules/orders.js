import { check } from 'k6';
import { get, post } from '../helpers/http-client.js';
import { checkoutDuration, ordersCreated } from '../helpers/metrics.js';

export function createOrder(token) {
  const res = post('/orders', null, 'POST /orders', token);
  checkoutDuration.add(res.timings.duration);
  const ok = check(res, { 'order create: status 201': (r) => r.status === 201 });
  if (ok) ordersCreated.add(1);
  return ok ? res.json('id') : null;
}

export function listOrders(token) {
  const res = get('/orders', 'GET /orders', token);
  check(res, { 'orders: status 200': (r) => r.status === 200 });
  return res;
}

export function getOrder(token, id) {
  const res = get(`/orders/${id}`, 'GET /orders/:id', token);
  check(res, { 'order: status 200': (r) => r.status === 200 });
  return res;
}
