import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('pdfscribbler', {
    openPdf: () => ipcRenderer.invoke('open-pdf'),

    onOpenPdfFromWindows: (
      callback: (
        filePath: string
      ) => void
    ): void => {
      ipcRenderer.on(
        'open-pdf-from-windows',
        (
          _event,
          filePath: string
        ) => {
          callback(
            filePath
          );
        }
      );
    },
  
    readPdf: (filePath: string) =>
      ipcRenderer.invoke('read-pdf', filePath),

    savePdf: (
      pdfBytes: Uint8Array,
      sourceFilePath: string,
      pageNumber: number | 'all' | 'selected',
      password?: string
    ): Promise<string | null> =>
      ipcRenderer.invoke(
        'save-pdf',
        pdfBytes,
        sourceFilePath,
        pageNumber,
        password
      ),
    
    savePdfDirect: (
      pdfBytes: Uint8Array,
      sourceFilePath: string,
      pageNumber: number
    ): Promise<string> =>
      ipcRenderer.invoke(
        'save-pdf-direct',
        pdfBytes,
        sourceFilePath,
        pageNumber
      ),
    
    closeApp: (): void =>
      ipcRenderer.send('close-app'),

      openLocalFile: (
        filePath: string
      ) =>
        ipcRenderer.invoke(
          'open-local-file',
          filePath
        ),
    
    openStampImage: (): Promise<{
      filePath: string;
      name: string;
    } | null> =>
      ipcRenderer.invoke('open-stamp-image'),

    installDefaultStamps: (): Promise<
    Array<{
      filePath: string;
      name: string;
    }>
  > =>
    ipcRenderer.invoke(
      'install-default-stamps'
    ),
  
    readStampImage: (filePath: string) =>
      ipcRenderer.invoke('read-stamp-image', filePath),

    deleteStampImage: (filePath: string): Promise<void> =>
      ipcRenderer.invoke('delete-stamp-image', filePath),
  });