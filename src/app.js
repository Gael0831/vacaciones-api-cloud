import { createHash, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { consultarSaldo, descontarSaldo } from './saldo.js';

const hash = value => createHash('sha256').update(value).digest();

function datosSolicitud(body) {
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const { diasSolicitados, solicitudId } = body ?? {};
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!Number.isInteger(diasSolicitados) || diasSolicitados < 1 || diasSolicitados > 32767) return null;
  return { email, diasSolicitados, solicitudId };
}

export function createApp(pool, apiKey) {
  const app = express();
  const expectedKey = hash(apiKey);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  });

  app.use('/api/vacaciones', (req, res, next) => {
    if (!timingSafeEqual(hash(req.get('X-API-Key') ?? ''), expectedKey)) {
      return res.status(401).json({ message: 'Clave de API inválida.' });
    }
    next();
  }, express.json({ limit: '8kb' }));

  app.post('/api/vacaciones/consultar', async (req, res) => {
    const datos = datosSolicitud(req.body);
    if (!datos) return res.status(400).json({ message: 'Envía un correo válido y una cantidad entera positiva de días.' });
    res.json(await consultarSaldo(pool, datos.email, datos.diasSolicitados));
  });

  app.post('/api/vacaciones/descontar', async (req, res) => {
    const datos = datosSolicitud(req.body);
    if (!datos || typeof datos.solicitudId !== 'string' || !/^[\w:.-]{1,100}$/.test(datos.solicitudId)) {
      return res.status(400).json({ message: 'Envía email, diasSolicitados y un solicitudId válido.' });
    }
    const { status, body } = await descontarSaldo(pool, datos);
    res.status(status).json(body);
  });

  app.use((_req, res) => res.status(404).json({ message: 'Ruta inexistente.' }));
  app.use((error, _req, res, _next) => {
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ message: 'El cuerpo JSON es inválido o demasiado grande.' });
    }
    console.error('Error en la API de vacaciones', error.code ?? error.name);
    res.status(500).json({ message: 'No se pudo completar la operación.' });
  });
  return app;
}
