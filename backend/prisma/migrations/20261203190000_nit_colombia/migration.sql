-- Colombia: el identificador tributario del negocio es el NIT
ALTER TABLE "configuracion_negocio" RENAME COLUMN "rfc" TO "nit";
