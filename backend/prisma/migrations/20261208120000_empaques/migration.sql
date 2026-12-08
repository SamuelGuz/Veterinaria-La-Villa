-- Cómo se compra el producto: Caja, Bulto, Paquete o Bolsa de N unidades (o kilos)
ALTER TABLE "productos" ADD COLUMN "empaque" TEXT;
ALTER TABLE "productos" ADD COLUMN "unidades_por_empaque" REAL NOT NULL DEFAULT 1;

-- La casilla vieja "a granel" se usó para productos comprados por caja: si la unidad
-- es "unidades" (o vacía) y la existencia es entera, en realidad se venden por unidad
UPDATE "productos" SET "venta_granel" = false
WHERE "venta_granel" = true
  AND ("unidad_medida" IS NULL OR "unidad_medida" = 'unidades')
  AND NOT EXISTS (
    SELECT 1 FROM "inventario_actual" i
    WHERE i."producto_id" = "productos"."id"
      AND i."cantidad_actual" <> CAST(i."cantidad_actual" AS INTEGER)
  );
