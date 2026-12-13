import exec from 'k6/execution';

const FIRST = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Felipe', 'Gabriela', 'Heitor', 'Isis', 'João'];
const LAST = ['Silva', 'Souza', 'Almeida', 'Oliveira', 'Santos', 'Lima', 'Costa', 'Pereira'];

export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Gera dados ÚNICOS para cadastro de usuário (e-mail nunca se repete):
// timestamp + id global do VU + número da iteração + sufixo aleatório
export function generateUniqueUser() {
  const vu = exec.vu.idInTest;
  const iter = exec.vu.iterationInScenario;
  const suffix = Math.random().toString(36).substring(2, 8);
  const unique = `${Date.now()}${vu}${iter}${suffix}`;
  return {
    name: `${randomItem(FIRST)} ${randomItem(LAST)}`,
    email: `k6.user.${unique}@perf.test`,
    password: `Senha@${suffix}`,
  };
}
