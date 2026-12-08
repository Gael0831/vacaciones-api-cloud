import pg from 'pg';
import { createApp } from './app.js';

const { DATABASE_URL, API_KEY, PORT = 3000 } = process.env;
if (!DATABASE_URL || !API_KEY || API_KEY.length < 24) {
  throw new Error('Configura DATABASE_URL y una API_KEY de al menos 24 caracteres.');
}

const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 5,
  connectionTimeoutMillis: 10_000,
});
pool.on('error', error => console.error('Error de conexión con PostgreSQL', error.code ?? error.name));

createApp(pool, API_KEY).listen(Number(PORT), '0.0.0.0', () => {
  console.log('API de vacaciones lista.');
});
