const env = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

async function start() {
  await connectDB();
  // Make sure unique / partial indexes exist before serving traffic.
  const models = ['User', 'Category', 'Food', 'Customer', 'Bill', 'BusinessSettings'];
  await Promise.all(models.map((m) => require(`./models/${m}`).init()));

  const server = app.listen(env.port, () => console.log(`API running on port ${env.port} (${env.isProd ? 'production' : 'development'})`));

  const shutdown = (sig) => {
    console.log(`${sig} received, shutting down`);
    server.close(() => require('mongoose').connection.close().then(() => process.exit(0)));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (e) => { console.error('Unhandled rejection:', e); });

start().catch((e) => { console.error('Failed to start server:', e.message); process.exit(1); });
