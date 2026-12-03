import { Router } from 'express';
import * as configuracionController from '../controllers/configuracion.controller';
import { authenticate, requireAdmin } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { updateConfiguracionSchema } from '../validators';

const router = Router();

router.use(authenticate);

router.get('/', configuracionController.getConfiguracion);
router.put('/', requireAdmin, validateBody(updateConfiguracionSchema), configuracionController.updateConfiguracion);

export default router;
