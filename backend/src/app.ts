import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { Server } from 'http';

// Cargar variables de entorno
dotenv.config();

import { config, validateConfig } from './config';
import { connectDatabase } from './config/database';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import routes from './routes';

// WhatsApp Bot
import whatsappRoutes from './routes/whatsapp.routes';
import numeroAutorizadoRoutes from './routes/numeroAutorizado.routes';
import { initCleanupJobs } from './jobs/cleanup';

export interface CreateAppOptions {
  /** Modo app de escritorio: sin bot de WhatsApp y sirviendo el frontend. */
  desktop?: boolean;
  /** Carpeta con el build del frontend (index.html + assets). */
  frontendDir?: string;
  /** Carpeta del manual de uso (páginas y videos), servida en /manual. */
  manualDir?: string;
}

// Crear aplicación Express
export function createApp(options: CreateAppOptions = {}): Application {
  const { desktop = false, frontendDir, manualDir } = options;
  const app: Application = express();

  // Validar configuración
  validateConfig();

  // Middlewares globales
  if (!desktop) {
    app.use(cors({
      origin: config.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }));
  }

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Logging de requests (solo en desarrollo)
  if (config.isDevelopment) {
    app.use((req: Request, res: Response, next) => {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
      next();
    });
  }

  // Montar rutas de la API
  app.use('/api', routes);

  if (desktop) {
    // Rutas API inexistentes: 404 en JSON (no el index.html del frontend)
    app.use('/api', notFoundHandler);

    // Manual de uso: si falta un archivo (o todo el manual) es 404, no la pantalla de la caja
    if (manualDir) {
      app.use('/manual', express.static(manualDir, { index: 'index.html' }), notFoundHandler);
    }

    if (frontendDir) {
      app.use(express.static(frontendDir, { index: 'index.html' }));
      // Fallback SPA: cualquier GET que no sea un archivo devuelve index.html
      app.get('*', (req: Request, res: Response) => {
        res.sendFile(path.join(frontendDir, 'index.html'));
      });
    }
  } else {
    // Ruta raíz
    app.get('/', (req: Request, res: Response) => {
      res.json({
        success: true,
        message: 'API Veterinaria La Villa',
        version: '1.0.0',
        documentation: '/api/health',
      });
    });

    // Montar rutas de WhatsApp Bot
    app.use('/webhook/whatsapp', whatsappRoutes);
    app.use('/api/numeros-autorizados', numeroAutorizadoRoutes);
  }

  // Manejo de rutas no encontradas
  app.use(notFoundHandler);

  // Manejo global de errores
  app.use(errorHandler);

  return app;
}

// Iniciar servidor
export const startServer = async (
  port: number = config.port,
  options: CreateAppOptions & { host?: string } = {}
): Promise<Server> => {
  const { host, ...appOptions } = options;

  // Conectar a la base de datos
  await connectDatabase();

  // Inicializar cron jobs de limpieza (WhatsApp Bot)
  if (!appOptions.desktop) {
    initCleanupJobs();
  }

  const app = createApp(appOptions);

  // Iniciar servidor HTTP
  return new Promise((resolve, reject) => {
    const onListening = () => {
      console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   🐾 Veterinaria La Villa - API Server                     ║
║                                                            ║
║   ✅ Servidor corriendo en: http://localhost:${port}         ║
║   📊 Ambiente: ${config.nodeEnv.padEnd(20)}                    ║
║   🔗 Health check: http://localhost:${port}/api/health      ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
      `);
      resolve(server);
    };
    const server = host ? app.listen(port, host, onListening) : app.listen(port, onListening);
    server.once('error', reject);
  });
};

// Arranque directo (npm run dev / npm start)
if (require.main === module) {
  // Manejo de señales de terminación
  process.on('SIGINT', async () => {
    console.log('\n👋 Cerrando servidor...');
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('\n👋 Cerrando servidor...');
    process.exit(0);
  });

  startServer().catch((error) => {
    console.error('❌ Error al iniciar el servidor:', error);
    process.exit(1);
  });
}

export default createApp;
