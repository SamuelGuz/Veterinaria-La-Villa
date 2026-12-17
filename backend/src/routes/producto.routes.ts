import { Router } from 'express';
import * as productoController from '../controllers/producto.controller';
import { authenticate } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validate';
import { createProductoSchema, updateProductoSchema, queryProductosSchema, ajustarExistenciaSchema, importarProductosSchema } from '../validators';

const router = Router();

// Todas las rutas requieren autenticación
router.use(authenticate);

// Rutas de productos
router.get('/', validateQuery(queryProductosSchema), productoController.getProductos);
router.get('/stock-bajo', productoController.getProductosStockBajo);
router.get('/codigo/:codigo', productoController.getProductoByCodigo);
router.post('/importar', validateBody(importarProductosSchema), productoController.importar);
router.get('/:id', productoController.getProductoById);
router.post('/', validateBody(createProductoSchema), productoController.createProducto);
router.put('/:id', validateBody(updateProductoSchema), productoController.updateProducto);
router.post('/:id/existencia', validateBody(ajustarExistenciaSchema), productoController.ajustarExistencia);
router.delete('/:id', productoController.deleteProducto);

export default router;
