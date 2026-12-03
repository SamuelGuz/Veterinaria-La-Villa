import { Router } from 'express';
import * as ventaController from '../controllers/venta.controller';
import { authenticate } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import { createVentaSchema, queryVentasSchema } from '../validators';

const router = Router();

// Todas las rutas requieren autenticación
router.use(authenticate);

router.get('/', validateQuery(queryVentasSchema), ventaController.getVentas);
router.get('/:id', ventaController.getVentaById);
router.post('/', validateBody(createVentaSchema), ventaController.createVenta);

export default router;
