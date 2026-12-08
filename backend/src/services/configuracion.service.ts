import prisma from '../config/database';
import { UpdateConfiguracionInput } from '../validators';

const ID_CONFIGURACION = 1;

// Datos del negocio con los que arranca el ticket (luego se editan en Configuración)
const DATOS_NEGOCIO = {
  nombreNegocio: 'Agroveterinaria La Villa',
  nit: '37548617-1',
  direccion: 'CL 4 #5-32 Cincelada - Coromoro',
  telefono: '315 323 0412',
  mensajePie: 'Salud y bienestar animal',
};

// Obtener la configuración (se crea con los datos del negocio si no existe)
export const getConfiguracion = async () => {
  return prisma.configuracionNegocio.upsert({
    where: { id: ID_CONFIGURACION },
    update: {},
    create: { id: ID_CONFIGURACION, ...DATOS_NEGOCIO },
  });
};

// Actualizar la configuración
export const updateConfiguracion = async (data: UpdateConfiguracionInput) => {
  return prisma.configuracionNegocio.upsert({
    where: { id: ID_CONFIGURACION },
    update: data,
    create: { id: ID_CONFIGURACION, ...DATOS_NEGOCIO, ...data },
  });
};
