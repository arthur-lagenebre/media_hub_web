// Enregistre dans api/openapi.json la description que publie une API en marche. Elle demande une session : HUB_USER et HUB_PASSWORD viennent de l'environnement.
import { writeFile } from 'node:fs/promises';

const base = process.env.HUB_API ?? 'http://127.0.0.1:8080';
const { HUB_USER: user = 'admin', HUB_PASSWORD: password } = process.env;

if (!password) {
  console.error('HUB_PASSWORD manque (et HUB_USER si le compte n’est pas « admin »).');
  process.exit(2);
}

async function read(path, options) {
  const answer = await fetch(new URL(path, base), options);

  if (!answer.ok) {
    throw new Error(`${path} : ${answer.status} ${(await answer.json().catch(() => ({}))).error ?? ''}`);
  }

  return answer.json();
}

try {
  const { token } = await read('/api/token', { method: 'POST', body: JSON.stringify({ user, password }) });
  const description = await read('/api/openapi.json', { headers: { Authorization: `Bearer ${token}` } });

  await writeFile(new URL('../api/openapi.json', import.meta.url), `${JSON.stringify(description, null, 2)}\n`);
  console.log(`api/openapi.json : ${description.info.title} ${description.info.version}, ${Object.keys(description.paths).length} chemins`);
} catch (error) {
  console.error(`${base} : ${error.cause?.message ?? error.message}`);
  process.exit(1);
}
