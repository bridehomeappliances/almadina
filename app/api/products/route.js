import { NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/store';
import { isSupabaseMode, requireMember, setupGuard } from '@/lib/supabase';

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
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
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
  return NextResponse.json({
    products: db.products.map(({ client_key, ...p }) => p),
    shop: db.shop,
  });
}

export async function POST(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  const body = await request.json().catch(() => ({}));
  const { product, error } = cleanProduct(body);
  if (error) return NextResponse.json({ error }, { status: 400 });
  // Duplicate guard: a repeated save with the same client_key returns
  // the product that was already created instead of making a copy.
  const clientKey = String(body.client_key || '').trim().slice(0, 128) || null;
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const row = { name: product.name, code: product.code || null, price: product.price, stock: product.stock };
    let { data, error: dbError } = await supabase
      .from('products')
      .insert(clientKey ? { ...row, client_key: clientKey } : row)
      .select()
      .single();
    if (dbError && clientKey && /client_key|column/i.test(dbError.message || '')) {
      // Older database without the duplicate-guard column yet.
      ({ data, error: dbError } = await supabase.from('products').insert(row).select().single());
    }
    if (dbError) {
      if (clientKey && (dbError.code === '23505' || /duplicate key/i.test(dbError.message || ''))) {
        const { data: existing } = await supabase
          .from('products')
          .select('*')
          .eq('client_key', clientKey)
          .maybeSingle();
        if (existing) return NextResponse.json({ product: mapProduct(existing), deduped: true });
      }
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }
    return NextResponse.json({ product: mapProduct(data) }, { status: 201 });
  }
  const db = readDb();
  if (clientKey) {
    const existing = db.products.find((p) => p.client_key === clientKey);
    if (existing) {
      const { client_key, ...pub } = existing;
      return NextResponse.json({ product: pub, deduped: true });
    }
    product.client_key = clientKey;
  }
  product.id = db.nextProductId++;
  db.products.push(product);
  writeDb(db);
  const { client_key, ...pub } = product;
  return NextResponse.json({ product: pub }, { status: 201 });
}

export async function PUT(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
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
  const { client_key, ...pub } = db.products[idx];
  return NextResponse.json({ product: pub });
}

export async function DELETE(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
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
