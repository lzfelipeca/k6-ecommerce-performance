import { check } from 'k6';
import { get, post } from '../helpers/http-client.js';

export function addItem(token, productId, quantity) {
  const res = post('/cart/items', { productId, quantity }, 'POST /cart/items', token);
  check(res, { 'cart add: status 201': (r) => r.status === 201 });
  return res;
}

export function getCart(token) {
  const res = get('/cart', 'GET /cart', token);
  check(res, {
    'cart: status 200': (r) => r.status === 200,
    'cart: possui itens': (r) => r.status === 200 && r.json('items').length > 0,
  });
  return res;
}
