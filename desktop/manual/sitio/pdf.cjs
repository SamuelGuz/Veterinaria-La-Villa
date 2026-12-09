// Convierte imprimible.html en manual.pdf con el mismo Chromium de la app.
// Uso (desde desktop/): npx electron manual/sitio/pdf.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SITIO = path.join(__dirname, '..', 'salida', 'sitio');

app.whenReady().then(async () => {
  try {
    const ventana = new BrowserWindow({ show: false, width: 1000, height: 1400 });
    await ventana.loadFile(path.join(SITIO, 'imprimible.html'));
    await ventana.webContents.executeJavaScript(
      'Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))).then(() => document.fonts.ready)'
    );
    const pdf = await ventana.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;font-size:8px;color:#6b7280;text-align:center;font-family:Segoe UI,sans-serif">Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>',
    });
    fs.writeFileSync(path.join(SITIO, 'manual.pdf'), pdf);
    console.log(`PDF listo: ${(pdf.length / 1024 / 1024).toFixed(1)} MB`);
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
});
