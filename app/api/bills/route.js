import { NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/store';
import { isSupabaseMode, requireMember, setupGuard } from '@/lib/supabase';

function mapBill(row, items) {
  return {
    id: row.id,
    number: row.number,
    customer: row.customer || '',
    buyer_ntn: row.buyer_ntn || '',
    buyer_address: row.buyer_address || '',
    procurement_ref: row.procurement_ref || '',
    items: (items || []).map((l) => ({
      product_id: l.product_id,
      name: l.name,
      code: '',
      price: Number(l.price),
      qty: l.qty,
      amount: Number(l.amount),
      gst: Number(l.gst),
      total: Number(l.total),
    })),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    gst: Number(row.gst),
    total: Number(row.total),
    received: Number(row.received),
    change: Number(row.change),
    due: Number(row.due),
    created_at: row.created_at,
    updated_at: row.updated_at || null,
  };
}

async function loadShop(supabase) {
  const { data: shop } = await supabase
    .from('shop_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  return shop
    ? { name: shop.name, phone: shop.phone, address: shop.address, ntn: shop.ntn, rtm: shop.rtm || '232659-60' }
    : { name: 'Al Madina', phone: '', address: '', ntn: '', rtm: '232659-60' };
}

async function loadBillWithItems(supabase, billId) {
  const { data: bill } = await supabase
    .from('bills')
    .select('*')
    .eq('id', billId)
    .maybeSingle();
  if (!bill) return null;
  const { data: lines } = await supabase
    .from('bill_items')
    .select('*')
    .eq('bill_id', bill.id)
    .order('id');
  return mapBill(bill, lines);
}

function rpcMissing(err) {
  return /does not exist|schema cache|Could not find the function/i.test(err?.message || '');
}

export async function GET() {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  if (isSupabaseMode()) {
    const { supabase, error } = await requireMember();
    if (error) return NextResponse.json(error.body, { status: error.status });
    const { data: bills, error: bErr } = await supabase
      .from('bills')
      .select('*, bill_items(*)')
      .order('id', { ascending: false })
      .limit(50);
    if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });
    return NextResponse.json({
      bills: (bills || []).map((b) => mapBill(b, b.bill_items)),
      shop: await loadShop(supabase),
    });
  }
  const db = readDb();
  const bills = [...db.bills].sort((a, b) => b.id - a.id).slice(0, 50);
  return NextResponse.json({ bills: bills.map(publicBill), shop: db.shop });
}

// Build bill lines + totals from product records (server-side prices).
// `restored` maps product_id -> qty already sold on the bill being edited,
// so an edit validates against stock + the bill's own old quantities.
// Returns { lines, subtotal, discount, gst, total, received, change, due }
// or { error }.
function buildBill(db, body, items, restored = new Map()) {
  const lines = [];
  for (const item of items) {
    const product = db.products.find((p) => p.id === Number(item.product_id));
    if (!product) return { error: 'One of the products no longer exists' };
    const qty = Math.floor(Number(item.qty));
    if (!Number.isFinite(qty) || qty <= 0) {
      return { error: `Invalid quantity for ${product.name}` };
    }
    const available =
      product.stock === null ? null : product.stock + (restored.get(product.id) || 0);
    if (available !== null && available < qty) {
      return { error: `Only ${available} × ${product.name} in stock` };
    }
    lines.push({
      product_id: product.id,
      name: product.name,
      code: product.code || '',
      price: product.price,
      qty,
      amount: Math.round(product.price * qty * 100) / 100,
    });
  }

  const subtotal = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  let discount = Number(body.discount || 0);
  if (!Number.isFinite(discount) || discount < 0) discount = 0;
  if (discount > subtotal) discount = subtotal;
  discount = Math.round(discount * 100) / 100;

  // GST 18% on the discounted (taxable) amount. Each line carries its
  // share of GST so the invoice columns add up: Grand Total =
  // Subtotal - Discount + GST Total.
  const taxable = Math.round((subtotal - discount) * 100) / 100;
  const factor = subtotal > 0 ? taxable / subtotal : 0;
  for (const line of lines) {
    // GST rounds to whole rupees per line, like the sample invoice.
    line.gst = Math.round(line.amount * factor * 0.18);
    line.total = Math.round((line.amount + line.gst) * 100) / 100;
  }
  const gst = lines.reduce((s, l) => s + l.gst, 0);
  const total = Math.round((taxable + gst) * 100) / 100;
  let received = Number(body.received || 0);
  if (!Number.isFinite(received) || received < 0) received = 0;
  received = Math.round(received * 100) / 100;
  const change = Math.round((received - total) * 100) / 100;

  return {
    lines,
    subtotal,
    discount,
    gst,
    total,
    received,
    change: change > 0 ? change : 0,
    due: change < 0 ? Math.abs(change) : 0,
  };
}

function applyStockDelta(db, oldItems, newLines) {
  for (const line of oldItems || []) {
    const product = db.products.find((p) => p.id === line.product_id);
    if (product && product.stock !== null) product.stock += line.qty;
  }
  for (const line of newLines || []) {
    const product = db.products.find((p) => p.id === line.product_id);
    if (product && product.stock !== null) product.stock -= line.qty;
  }
}

function publicBill(bill) {
  if (!bill) return bill;
  const { client_key, ...rest } = bill;
  return rest;
}

function cleanClientKey(body) {
  const key = String(body.client_key || '').trim();
  return key ? key.slice(0, 128) : null;
}

// Create a bill. Prices are always taken from the product record on
// the server, never trusted from the client. A repeated save with the
// same client_key returns the bill that was already created, so a
// triple-click or a retried request can never create duplicate bills.
export async function POST(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  const body = await request.json().catch(() => ({}));
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return NextResponse.json({ error: 'Add at least one product to the bill' }, { status: 400 });
  }
  const clientKey = cleanClientKey(body);

  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const rpcArgs = {
      p_customer: String(body.customer || '').trim(),
      p_buyer_ntn: String(body.buyer_ntn || '').trim(),
      p_buyer_address: String(body.buyer_address || '').trim(),
      p_procurement_ref: String(body.procurement_ref || '').trim(),
      p_discount: Number(body.discount || 0) || 0,
      p_received: Number(body.received || 0) || 0,
      p_items: items.map((i) => ({
        product_id: Number(i.product_id),
        qty: Math.floor(Number(i.qty)),
      })),
    };
    let { data: bill, error: rpcError } = await supabase.rpc('create_bill', {
      ...rpcArgs,
      p_client_key: clientKey,
    });
    if (rpcError && rpcMissing(rpcError)) {
      // Older database without the duplicate-guard column yet: fall back
      // to the original function signature so billing keeps working.
      ({ data: bill, error: rpcError } = await supabase.rpc('create_bill', rpcArgs));
    }
    if (rpcError) {
      if (clientKey && (rpcError.code === '23505' || /duplicate key/i.test(rpcError.message || ''))) {
        const { data: existing } = await supabase
          .from('bills')
          .select('id')
          .eq('client_key', clientKey)
          .maybeSingle();
        if (existing) {
          return NextResponse.json({
            bill: await loadBillWithItems(supabase, existing.id),
            shop: await loadShop(supabase),
            deduped: true,
          });
        }
      }
      const msg = rpcError.message || 'Could not save the bill';
      const status = /in stock|Quantity|no items|not found/i.test(msg) ? 400 : 500;
      return NextResponse.json({ error: msg }, { status });
    }
    return NextResponse.json(
      { bill: await loadBillWithItems(supabase, bill.id), shop: await loadShop(supabase) },
      { status: 201 }
    );
  }

  const db = readDb();
  if (clientKey) {
    const existing = db.bills.find((b) => b.client_key === clientKey);
    if (existing) {
      return NextResponse.json({ bill: publicBill(existing), shop: db.shop, deduped: true });
    }
  }
  const built = buildBill(db, body, items);
  if (built.error) return NextResponse.json({ error: built.error }, { status: 400 });

  applyStockDelta(db, [], built.lines);
  const bill = {
    id: db.nextBillId++,
    number: `INV-${String(db.nextBillId - 1).padStart(4, '0')}`,
    customer: String(body.customer || '').trim(),
    buyer_ntn: String(body.buyer_ntn || '').trim(),
    buyer_address: String(body.buyer_address || '').trim(),
    procurement_ref: String(body.procurement_ref || '').trim(),
    client_key: clientKey,
    items: built.lines,
    subtotal: built.subtotal,
    discount: built.discount,
    gst: built.gst,
    total: built.total,
    received: built.received,
    change: built.change,
    due: built.due,
    created_at: new Date().toISOString(),
    updated_at: null,
  };
  db.bills.push(bill);
  writeDb(db);
  return NextResponse.json({ bill: publicBill(bill), shop: db.shop }, { status: 201 });
}

// Edit a bill: old stock is restored, new lines are validated and
// re-posted, and GST/totals are recomputed. The bill keeps its number.
export async function PUT(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  const body = await request.json().catch(() => ({}));
  const id = Number(body.id);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
  }
  if (items.length === 0) {
    return NextResponse.json({ error: 'A bill needs at least one product' }, { status: 400 });
  }

  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data: bill, error: rpcError } = await supabase.rpc('update_bill', {
      p_bill_id: id,
      p_customer: String(body.customer || '').trim(),
      p_buyer_ntn: String(body.buyer_ntn || '').trim(),
      p_buyer_address: String(body.buyer_address || '').trim(),
      p_procurement_ref: String(body.procurement_ref || '').trim(),
      p_discount: Number(body.discount || 0) || 0,
      p_received: Number(body.received || 0) || 0,
      p_items: items.map((i) => ({
        product_id: Number(i.product_id),
        qty: Math.floor(Number(i.qty)),
      })),
    });
    if (rpcError) {
      if (rpcMissing(rpcError)) {
        return NextResponse.json(
          { error: 'Bill editing needs the updated setup SQL — run al-madina-supabase-setup.sql once in Supabase, then try again.' },
          { status: 500 }
        );
      }
      const msg = rpcError.message || 'Could not update the bill';
      const status = /in stock|Quantity|no items|not found/i.test(msg) ? 400 : 500;
      return NextResponse.json({ error: msg }, { status });
    }
    return NextResponse.json({
      bill: await loadBillWithItems(supabase, bill.id),
      shop: await loadShop(supabase),
    });
  }

  const db = readDb();
  const bill = db.bills.find((b) => b.id === id);
  if (!bill) return NextResponse.json({ error: 'Bill not found' }, { status: 404 });

  const restored = new Map();
  for (const line of bill.items) {
    restored.set(line.product_id, (restored.get(line.product_id) || 0) + line.qty);
  }
  const built = buildBill(db, body, items, restored);
  if (built.error) return NextResponse.json({ error: built.error }, { status: 400 });

  applyStockDelta(db, bill.items, built.lines);
  bill.customer = String(body.customer || '').trim();
  bill.buyer_ntn = String(body.buyer_ntn || '').trim();
  bill.buyer_address = String(body.buyer_address || '').trim();
  bill.procurement_ref = String(body.procurement_ref || '').trim();
  bill.items = built.lines;
  bill.subtotal = built.subtotal;
  bill.discount = built.discount;
  bill.gst = built.gst;
  bill.total = built.total;
  bill.received = built.received;
  bill.change = built.change;
  bill.due = built.due;
  bill.updated_at = new Date().toISOString();
  writeDb(db);
  return NextResponse.json({ bill: publicBill(bill), shop: db.shop });
}

// Delete a bill and put its stock back.
export async function DELETE(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get('id'));
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data: existing } = await supabase
      .from('bills')
      .select('id')
      .eq('id', id)
      .maybeSingle();
    if (!existing) return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    const { error: rpcError } = await supabase.rpc('delete_bill', { p_bill_id: id });
    if (rpcError) return NextResponse.json({ error: rpcError.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  const db = readDb();
  const bill = db.bills.find((b) => b.id === id);
  if (!bill) return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
  applyStockDelta(db, bill.items, []);
  db.bills = db.bills.filter((b) => b.id !== id);
  writeDb(db);
  return NextResponse.json({ ok: true });
}
