import 'dotenv/config';
import { createApp } from './app';
import { getJwtSecret } from './modules/auth/auth.jwt';

if (process.env.NODE_ENV === 'production') {
  getJwtSecret();
  if (!process.env.DATABASE_URL?.trim()) throw new Error('DATABASE_URL deve ser configurada.');
}

const port = Number(process.env.PORT ?? 3000);
createApp().listen(port, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${port}`);
});
