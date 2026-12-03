import { contextBridge, ipcRenderer } from 'electron';

// Lo único que la interfaz puede pedirle a Windows (lista blanca)
contextBridge.exposeInMainWorld('desktop', {
  printTicket: (html: string, opciones: { silent: boolean; deviceName: string | null; copies: number }) =>
    ipcRenderer.invoke('vlv:imprimir-ticket', html, opciones),
  listPrinters: () => ipcRenderer.invoke('vlv:listar-impresoras'),
  backupNow: () => ipcRenderer.invoke('vlv:respaldar'),
  openBackupsFolder: () => ipcRenderer.invoke('vlv:abrir-respaldos'),
  restoreBackup: () => ipcRenderer.invoke('vlv:restaurar'),
  appInfo: () => ipcRenderer.invoke('vlv:info'),
});
