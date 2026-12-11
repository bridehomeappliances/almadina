import fs from 'node:fs';
import path from 'node:path';

// Simple JSON file store. One file, atomic writes (write temp + rename),
// so the system runs anywhere with zero database setup.
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function seed() {
  return {
    shop: { name: 'Al Madina', phone: '', address: '', ntn: '', rtm: '232659-60' },
    nextProductId: 9,
    nextBillId: 1,
    products: [
      { id: 1, name: 'Ceiling Fan 56"', code: 'FAN-56', price: 12500, stock: 15 },
      { id: 2, name: 'LED TV 32"', code: 'TV-32', price: 48500, stock: 8 },
      { id: 3, name: 'Washing Machine 10kg', code: 'WM-10', price: 68500, stock: 6 },
      { id: 4, name: 'Refrigerator 14 cu ft', code: 'FR-14', price: 112000, stock: 5 },
      { id: 5, name: 'Microwave Oven 20L', code: 'MW-20', price: 28500, stock: 10 },
      { id: 6, name: 'Electric Kettle 1.8L', code: 'KT-18', price: 4500, stock: 25 },
      { id: 7, name: 'Blender 2-in-1', code: 'BL-21', price: 6800, stock: 20 },
      { id: 8, name: 'Air Conditioner 1.5 Ton Inverter', code: 'AC-15', price: 185000, stock: 4 },
    ],
    bills: [],
  };
}

export function readDb() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(raw);
    if (!db.shop) db.shop = { name: 'Al Madina', phone: '', address: '', ntn: '', rtm: '232659-60' };
    if (db.shop.rtm === undefined) db.shop.rtm = '232659-60';
    if (!Array.isArray(db.products)) db.products = [];
    if (!Array.isArray(db.bills)) db.bills = [];
    return db;
  } catch {
    const db = seed();
    writeDb(db);
    return db;
  }
}

export function writeDb(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export function money(n) {
  return `Rs. ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
}
