const crypto = require('crypto');

const metricas = {
  totalRequisicoes: 0,
  totalErros: 0,
  somaLatenciaMs: 0
};

function observabilityMiddleware(req, res, next) {
  const inicio = process.hrtime.bigint();
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const fim = process.hrtime.bigint();
    const latenciaMs = Number(fim - inicio) / 1e6;

    metricas.totalRequisicoes += 1;
    metricas.somaLatenciaMs += latenciaMs;
    if (res.statusCode >= 400) {
      metricas.totalErros += 1;
    }

    const logEntry = {
      timestamp: new Date().toISOString(),
      level: res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO',
      request_id: requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      latency_ms: Number(latenciaMs.toFixed(2)),
      user_id: req.usuario?.sub || null
    };

    console.log(JSON.stringify(logEntry));
  });

  next();
}

function obterResumoRED() {
  const mediaMs = metricas.totalRequisicoes > 0
    ? Number((metricas.somaLatenciaMs / metricas.totalRequisicoes).toFixed(2))
    : 0;

  return {
    rate_total_requests: metricas.totalRequisicoes,
    errors_total_4xx_5xx: metricas.totalErros,
    duration_avg_ms: mediaMs
  };
}

module.exports = { observabilityMiddleware, obterResumoRED };