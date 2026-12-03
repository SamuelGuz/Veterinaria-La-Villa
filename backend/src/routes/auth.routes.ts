import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { loginSchema, setupSchema, updateUserSchema } from '../validators';

const router = Router();

// Rutas públicas
router.post('/login', validateBody(loginSchema), authController.login);
router.get('/verify', authController.verifyToken);
router.get('/setup-status', authController.getSetupStatus);
router.post('/setup', validateBody(setupSchema), authController.setup);

// Rutas protegidas
router.get('/me', authenticate, authController.me);
router.put('/me', authenticate, validateBody(updateUserSchema), authController.updateMe);

export default router;
