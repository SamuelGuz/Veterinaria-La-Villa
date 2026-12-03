import { Request, Response, NextFunction } from 'express';
import * as ventaService from '../services/venta.service';
import { CreateVentaInput, QueryVentasInput } from '../validators';

// Registrar venta
export const createVenta = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data: CreateVentaInput = req.body;
    const venta = await ventaService.createVenta(data, req.user?.id);

    res.status(201).json({
      success: true,
      message: 'Venta registrada correctamente',
      data: venta,
    });
  } catch (error) {
    next(error);
  }
};

// Listar ventas
export const getVentas = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = req.query as unknown as QueryVentasInput;
    const result = await ventaService.getVentas(query);

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// Obtener venta por ID (folio)
export const getVentaById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = parseInt(req.params.id, 10);
    const venta = await ventaService.getVentaById(id);

    res.status(200).json({
      success: true,
      data: venta,
    });
  } catch (error) {
    next(error);
  }
};
