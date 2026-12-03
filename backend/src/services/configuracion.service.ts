import prisma from '../config/database';
import { UpdateConfiguracionInput } from '../validators';

const ID_CONFIGURACION = 1;

// Obtener la configuración (se crea con valores por defecto si no existe)
export const getConfiguracion = async () => {
  return prisma.configuracionNegocio.upsert({
    where: { id: ID_CONFIGURACION },
    update: {},
    create: { id: ID_CONFIGURACION },
  });
};

// Actualizar la configuración
export const updateConfiguracion = async (data: UpdateConfiguracionInput) => {
  return prisma.configuracionNegocio.upsert({
    where: { id: ID_CONFIGURACION },
    update: data,
    create: { id: ID_CONFIGURACION, ...data },
  });
};
