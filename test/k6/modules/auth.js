import { check } from 'k6';
import { post } from '../helpers/http-client.js';
import { usersRegistered } from '../helpers/metrics.js';

export function register(user) {
  const res = post('/auth/register', user, 'POST /auth/register');
  const ok = check(res, {
    'register: status 201': (r) => r.status === 201,
    'register: retorna id do usuário': (r) => r.json('user.id') !== undefined,
  });
  if (ok) usersRegistered.add(1);
  return res;
}

export function login(email, password) {
  const res = post('/auth/login', { email, password }, 'POST /auth/login');
  check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: retorna token': (r) => typeof r.json('token') === 'string',
  });
  return res.status === 200 ? res.json('token') : null;
}
