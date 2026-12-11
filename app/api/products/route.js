import { NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/store';
import { isSupabaseMode, requireMember } from '@/lib/supabase';

function cleanProduct(body, existing = {}) {
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  if (!name) return { error: 'Product name is required' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Enter a valid price' };
  let stock = body.stock === '' || body.stock === null || body.stock === undefined
    ? null
    : Number(body.stock);
  if (stock !== null && (!Number.isFinite(stock) || stock < 0)) {
    return { error: 'Stock must be a number (or leave blank for unlimited)' };
  }
  return {
    product: {
      ...existing,
      name,
      code: String(body.code || '').trim(),
      price: Math.round(price * 100) / 100,
      stock: stock === null ? null : Math.floor(stock),
    },
  };
}

function mapProduct(row) {
  return {
    id: row.id,
    name: row.name,
    code: row.code || '',
    price: Number(row.price),
    stock: row.stock,
  };
}

export async function GET() {
  if (isSupabaseMode()) {
    const { supabase, error } = await requireMember();
    if (error) return NextResponse.json(error.body, { status: error.status });
    const [{ data: products, error: pErr }, { data: shop }] = await Promise.all([
      supabase.from('products').select('*').order('id'),
      supabase.from('shop_settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
    return NextResponse.json({
      products: (products || []).map(mapProduct),
      shop: shop
        ? { name: shop.name, phone: shop.phone, address: shop.address, ntn: shop.ntn }
        : { name: 'Al Madina', phone: '', address: '', ntn: '' },
    });
  }
  const db = readDb();
  return NextResponse.json({ products: db.products, shop: db.shop });
}

export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { product, error } = cleanProduct(body);
  if (error) return NextResponse.json({ error }, { status: 400 });
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data, error: dbError } = await supabase
      .from('products')
      .insert({ name: product.name, code: product.code || null, price: product.price, stock: product.stock })
      .select()
      .single();
    if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
    return NextResponse.json({ product: mapProduct(data) }, { status: 201 });
  }
  const db = readDb();
  product.id = db.nextProductId++;
  db.products.push(product);
  writeDb(db);
  return NextResponse.json({ product }, { status: 201 });
}

export async function PUT(request) {
  const body = await request.json().catch(() => ({}));
  const { product, error } = cleanProduct(body);
  if (error) return NextResponse.json({ error }, { status: 400 });
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data, error: dbError } = await supabase
      .from('products')
      .update({
        name: product.name,
        code: product.code || null,
        price: product.price,
        stock: product.stock,
        updated_at: new Date().toISOString(),
      })
      .eq('id', Number(body.id))
      .select()
      .maybeSingle();
    if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    return NextResponse.json({ product: mapProduct(data) });
  }
  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === Number(body.id));
  if (idx === -1) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  db.products[idx] = { ...db.products[idx], ...product, id: db.products[idx].id };
  writeDb(db);
  return NextResponse.json({ product: db.products[idx] });
}

export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get('id'));
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data, error: dbError } = await supabase
      .from('products')
      .delete()
      .eq('id', id)
      .select('id');
    if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }
  const db = readDb();
  const before = db.products.length;
  db.products = db.products.filter((p) => p.id !== id);
  if (db.products.length === before) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }
  writeDb(db);
  return NextResponse.json({ ok: true });
}
