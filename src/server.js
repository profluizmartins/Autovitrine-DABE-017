const express = require('express');
const cors = require('cors');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./docs/swagger');
const apiRoutes = require('./routes/apiRoutes');
const errorHandler = require('./middlewares/errorMiddleware');
const { observabilityMiddleware, obterResumoRED } = require('./middlewares/observabilityMiddleware');
const { prisma, inicializarBanco } = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;
const provider = (process.env.DB_PROVIDER || 'json').toLowerCase();

app.use(cors());
app.use(express.json());

// 1. Middleware de Logs Estruturados JSON + Coleta de Métricas RED
app.use(observabilityMiddleware);

// 2. Front-End estático e Documentação Swagger UI
app.use(express.static(path.join(__dirname, '../public')));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/docs/api.json', (req, res) => res.json(swaggerSpec));

// 3. Endpoint de Health Check + Métricas RED (200 OK ou 503 Service Unavailable)
app.get('/health', async (req, res) => {
  const basePayload = {
    uptime_segundos: Math.floor(process.uptime()),
    metricas_red: obterResumoRED(),
    timestamp: new Date().toISOString()
  };

  if (provider === 'postgres') {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.status(200).json({
        status: 'UP',
        storage: 'POSTGRESQL (Prisma ORM)',
        ...basePayload
      });
    } catch (err) {
      return res.status(503).json({
        status: 'DOWN',
        storage: 'POSTGRESQL (Prisma ORM)',
        erro: err.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  return res.status(200).json({
    status: 'UP',
    storage: 'JSON_FILE (data/database.json)',
    ...basePayload
  });
});

// 4. Rotas Versionadas da API
app.use('/api/v1', apiRoutes);

// 5. Tratamento Global de Erros
app.use(errorHandler);

async function bootstrap() {
  if (provider === 'postgres') {
    await inicializarBanco();
  }
  app.listen(PORT, () => {
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'INFO',
      event: 'SERVER_STARTED',
      port: PORT,
      storage: provider.toUpperCase()
    }));
  });
}

bootstrap();