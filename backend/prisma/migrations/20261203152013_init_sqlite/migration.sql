-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" TEXT NOT NULL DEFAULT 'USER',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "categorias" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "distribuidores" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "contacto" TEXT,
    "telefono" TEXT,
    "email" TEXT,
    "direccion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "productos" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "codigo_barras" TEXT,
    "categoria_id" INTEGER NOT NULL,
    "stock_minimo" INTEGER NOT NULL DEFAULT 0,
    "unidad_medida" TEXT DEFAULT 'unidades',
    "venta_granel" BOOLEAN NOT NULL DEFAULT false,
    "precio_compra" DECIMAL DEFAULT 0,
    "precio_venta" DECIMAL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "productos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categorias" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ventas" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" INTEGER,
    "total" DECIMAL NOT NULL,
    "metodo_pago" TEXT NOT NULL DEFAULT 'EFECTIVO',
    "pago_con" DECIMAL,
    "cambio" DECIMAL,
    "notas" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ventas_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "movimientos_inventario" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "producto_id" INTEGER NOT NULL,
    "tipo_movimiento" TEXT NOT NULL,
    "cantidad" REAL NOT NULL,
    "precio_unitario" DECIMAL NOT NULL,
    "total" DECIMAL NOT NULL,
    "distribuidor_id" INTEGER,
    "venta_id" INTEGER,
    "factura" TEXT,
    "fecha" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" INTEGER,
    "notas" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "movimientos_inventario_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimientos_inventario_distribuidor_id_fkey" FOREIGN KEY ("distribuidor_id") REFERENCES "distribuidores" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "movimientos_inventario_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "ventas" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "movimientos_inventario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventario_actual" (
    "producto_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cantidad_actual" REAL NOT NULL DEFAULT 0,
    "ultima_actualizacion" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inventario_actual_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "productos" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "configuracion_negocio" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "nombre_negocio" TEXT NOT NULL DEFAULT 'Veterinaria La Villa',
    "direccion" TEXT,
    "telefono" TEXT,
    "rfc" TEXT,
    "mensaje_pie" TEXT DEFAULT '¡Gracias por su compra!',
    "logo" TEXT,
    "mostrar_logo" BOOLEAN NOT NULL DEFAULT true,
    "tamano_letra" TEXT NOT NULL DEFAULT 'GRANDE',
    "impresora" TEXT,
    "impresion_silenciosa" BOOLEAN NOT NULL DEFAULT true,
    "copias" INTEGER NOT NULL DEFAULT 1,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "numeros_autorizados" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "telefono" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "mensajes_procesados" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "message_id" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "hash_mensaje" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "procesado_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "confirmaciones_pendientes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "token" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "tipo_operacion" TEXT NOT NULL,
    "producto_id" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario" DECIMAL NOT NULL,
    "distribuidor_id" INTEGER,
    "notas" TEXT,
    "expires_at" DATETIME NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "confirmaciones_pendientes_telefono_fkey" FOREIGN KEY ("telefono") REFERENCES "numeros_autorizados" ("telefono") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "productos_codigo_barras_key" ON "productos"("codigo_barras");

-- CreateIndex
CREATE INDEX "idx_productos_categoria" ON "productos"("categoria_id");

-- CreateIndex
CREATE INDEX "idx_ventas_fecha" ON "ventas"("fecha");

-- CreateIndex
CREATE INDEX "idx_movimientos_fecha" ON "movimientos_inventario"("fecha" DESC);

-- CreateIndex
CREATE INDEX "idx_movimientos_producto" ON "movimientos_inventario"("producto_id");

-- CreateIndex
CREATE INDEX "idx_movimientos_tipo" ON "movimientos_inventario"("tipo_movimiento");

-- CreateIndex
CREATE INDEX "idx_movimientos_venta" ON "movimientos_inventario"("venta_id");

-- CreateIndex
CREATE UNIQUE INDEX "numeros_autorizados_telefono_key" ON "numeros_autorizados"("telefono");

-- CreateIndex
CREATE UNIQUE INDEX "mensajes_procesados_message_id_key" ON "mensajes_procesados"("message_id");

-- CreateIndex
CREATE INDEX "idx_mensajes_telefono" ON "mensajes_procesados"("telefono");

-- CreateIndex
CREATE INDEX "idx_mensajes_fecha" ON "mensajes_procesados"("procesado_at");

-- CreateIndex
CREATE UNIQUE INDEX "confirmaciones_pendientes_token_key" ON "confirmaciones_pendientes"("token");

-- CreateIndex
CREATE INDEX "idx_confirmaciones_telefono" ON "confirmaciones_pendientes"("telefono");

-- CreateIndex
CREATE INDEX "idx_confirmaciones_expiracion" ON "confirmaciones_pendientes"("expires_at");
