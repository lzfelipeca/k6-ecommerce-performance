import { check } from 'k6';
import { get } from '../helpers/http-client.js';

export function listCategories() {
  const res = get('/categories', 'GET /categories');
  check(res, { 'categories: status 200': (r) => r.status === 200 });
  return res;
}

export function listProducts(filter) {
  const qs = `category=${encodeURIComponent(filter.category)}&minPrice=${filter.minPrice}&maxPrice=${filter.maxPrice}&page=1&limit=10`;
  const res = get(`/products?${qs}`, 'GET /products');
  check(res, {
    'products: status 200': (r) => r.status === 200,
    'products: retorna lista paginada': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });
  return res;
}

export function searchProducts(filter) {
  const res = get(`/search/products?q=${encodeURIComponent(filter.q)}&page=1&limit=10`, 'GET /search/products');
  check(res, { 'search: status 200': (r) => r.status === 200 });
  return res;
}

export function getProduct(id) {
  const res = get(`/products/${id}`, 'GET /products/:id');
  check(res, { 'product: status 200': (r) => r.status === 200 });
  return res;
}

export function getStock(id) {
  const res = get(`/products/${id}/stock`, 'GET /products/:id/stock');
  check(res, { 'stock: status 200': (r) => r.status === 200 });
  return res;
}
