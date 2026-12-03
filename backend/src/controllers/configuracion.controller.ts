import { Request, Response, NextFunction } from 'express';
import * as configuracionService from '../services/configuracion.service';
import { UpdateConfiguracionInput } from '../validators';

// Obtener configuración del negocio / ticket
export const getConfiguracion = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const configuracion = await configuracionService.getConfiguracion();

    res.status(200).json({
      success: true,
      data: configuracion,
    });
  } catch (error) {
    next(error);
  }
};

// Actualizar configuración
export const updateConfiguracion = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data: UpdateConfiguracionInput = req.body;
    const configuracion = await configuracionService.updateConfiguracion(data);

    res.status(200).json({
      success: true,
      message: 'Configuración guardada',
      data: configuracion,
    });
  } catch (error) {
    next(error);
  }
};
