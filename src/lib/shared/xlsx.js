import { showToast } from './feedback';

let cached = null;

export async function loadXLSX() {
  if (cached) return cached;
  try {
    const spreadsheetModule = await import('xlsx');
    cached = spreadsheetModule.default ?? spreadsheetModule;
    return cached;
  } catch {
    showToast('Pustaka Excel gagal dimuat. Periksa koneksi internet.', 'err');
    return null;
  }
}
