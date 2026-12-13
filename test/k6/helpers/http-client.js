import http from 'k6/http';
import { ENV } from '../config/env.js';
import { trackAppError } from './metrics.js';

function params(endpoint, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  // tag "endpoint" agrupa URLs dinâmicas (/products/123 -> GET /products/:id)
  return { headers, tags: { endpoint, name: endpoint } };
}

export function get(path, endpoint, token) {
  const res = http.get(`${ENV.BASE_URL}${path}`, params(endpoint, token));
  trackAppError(res, endpoint);
  return res;
}

export function post(path, body, endpoint, token) {
  const res = http.post(`${ENV.BASE_URL}${path}`, body ? JSON.stringify(body) : null, params(endpoint, token));
  trackAppError(res, endpoint);
  return res;
}
