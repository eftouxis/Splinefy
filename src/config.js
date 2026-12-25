// Settings that are the same on every device.
// έκδοση της εφαρμογής (φαίνεται στις Ρυθμίσεις)
export const VERSION = '3.065', VDATE = '25/12';
export const CONFIG = {
  // Microsoft «Application (client) ID» από το portal.azure.com → App registrations
  clientId: 'b60aa1fa-8ae7-4a86-ab5f-b17e7566a1a0',
  // only for development / tests (local fake OneDrive), and only when the app itself runs on this computer.
  // Never on the live site: a link with ?dev=… would send all the data to whatever server it names.
  devServer: ['localhost', '127.0.0.1'].includes(location.hostname) ? new URLSearchParams(location.search).get('dev') || '' : '',
};
