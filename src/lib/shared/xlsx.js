import { toast } from './feedback';

let cached = null;

export async function loadXLSX() {
  if (cached) return cached;
  try {
    const mod = await import('xlsx');
    cached = mod.default ?? mod;
    return cached;
  } catch {
    toast('Pustaka Excel gagal dimuat. Periksa koneksi internet.', 'err');
    return null;
  }
}
