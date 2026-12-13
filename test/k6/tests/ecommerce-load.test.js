import { group, sleep, fail } from 'k6';
import { SharedArray } from 'k6/data';
import { ENV } from '../config/env.js';
import { options as baseOptions } from '../config/options.js';
import { login, register } from '../modules/auth.js';
import { listCategories, listProducts, searchProducts, getProduct, getStock } from '../modules/catalog.js';
import { addItem, getCart } from '../modules/cart.js';
import { createOrder, listOrders, getOrder } from '../modules/orders.js';
import { generateUniqueUser, randomInt, randomItem } from '../helpers/data-generator.js';
import { post } from '../helpers/http-client.js';

export const options = baseOptions;

// Massa de dados externa (Data Driven) carregada uma única vez e compartilhada entre os VUs
const searchFilters = new SharedArray('search-filters', () => JSON.parse(open('../data/search-filters.json')));

function thinkTime() {
  sleep(ENV.THINK_MIN + Math.random() * (ENV.THINK_MAX - ENV.THINK_MIN));
}

// setup(): executa 1x antes da carga. Autentica o admin e cadastra um produto com estoque alto,
// usado no carrinho/pedidos (evita erros 409 de estoque causados pelo próprio teste).
export function setup() {
  const adminToken = login(ENV.ADMIN_EMAIL, ENV.ADMIN_PASSWORD);
  if (!adminToken) fail(`Não foi possível autenticar o admin em ${ENV.BASE_URL}. A API está rodando?`);

  const res = post('/products', {
    name: `Produto Performance k6 ${Date.now()}`,
    description: 'Produto criado no setup do teste de carga',
    categoryId: 1,
    price: 99.9,
    stock: 10000000,
  }, 'POST /products (setup)', adminToken);
  if (res.status !== 201) fail(`Falha ao criar produto no setup: ${res.status}`);

  return { productId: res.json('id') };
}

// Jornada de compra executada pelos dois modelos de carga (fechado e aberto)
export function shoppingJourney(data) {
  let token;

  group('01 - Cadastro e autenticação', () => {
    const user = generateUniqueUser();            // dados dinâmicos e únicos
    register(user);
    token = login(user.email, user.password);     // token reaproveitado nas próximas requests
  });
  if (!token) return;
  thinkTime();

  group('02 - Navegação no catálogo', () => {
    const filter = randomItem(searchFilters);     // registro da massa de dados (SharedArray)
    listCategories();
    listProducts(filter);
    searchProducts(filter);
    const productId = randomInt(1, 5000);
    getProduct(productId);
    getStock(productId);
  });
  thinkTime();

  group('03 - Carrinho', () => {
    addItem(token, data.productId, randomInt(1, 3)); // productId vindo do setup()
    getCart(token);
  });
  thinkTime();

  group('04 - Checkout e pedidos', () => {
    const orderId = createOrder(token);
    listOrders(token);
    if (orderId) getOrder(token, orderId);
  });
  thinkTime();
}

export default shoppingJourney;
