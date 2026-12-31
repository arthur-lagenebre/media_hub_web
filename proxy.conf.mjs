// En développement, les adresses de l'API passent par `ng serve` : même origine qu'en production, donc pas de CORS.
const target = process.env.HUB_API ?? 'http://127.0.0.1:8080';

export default Object.fromEntries(
  ['/api', '/img', '/media', '/book'].map((path) => [`^${path}/`, { target, secure: true, changeOrigin: false }]),
);
