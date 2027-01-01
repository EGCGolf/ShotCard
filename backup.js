import { dump, put, get } from './db.js';
export const stores = ['players', 'courses', 'rounds', 'shots'];
export async function exportBackup() {
  const data = { app: 'shotcard' };
  for (const s of stores) data[s] = await dump(s);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `shotcard-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}
export async function importBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'shotcard') throw new Error('Not a ShotCard backup');
  await merge(data);
  localStorage.setItem('shotcard-changed', Date.now());
}
// newest copy of each record wins
export async function merge(data) {
  for (const s of stores) for (const rec of data[s] || []) {
    const mine = await get(s, rec.id);
    if (!mine || mine.updatedAt < rec.updatedAt) await put(s, rec);
  }
}
