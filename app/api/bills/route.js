import { NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/store';
import { isSupabaseMode, requireMember } from '@/lib/supabase';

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
  };
}

async function loadShop(supabase) {
  const { data: shop } = await supabase
    .from('shop_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  return shop
    ? { name: shop.name, phone: shop.phone, address: shop.address, ntn: shop.ntn }
    : { name: 'Al Madina', phone: '', address: '', ntn: '' };
}

export async function GET() {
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
  return NextResponse.json({ bills, shop: db.shop });
}

// Create a bill. Prices are always taken from the product record on
// the server, never trusted from the client.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return NextResponse.json({ error: 'Add at least one product to the bill' }, { status: 400 });
  }

  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data: bill, error: rpcError } = await supabase.rpc('create_bill', {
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
      const msg = rpcError.message || 'Could not save the bill';
      const status = /in stock|Quantity|no items|not found/i.test(msg) ? 400 : 500;
      return NextResponse.json({ error: msg }, { status });
    }
    const { data: lines } = await supabase
      .from('bill_items')
      .select('*')
      .eq('bill_id', bill.id)
      .order('id');
    return NextResponse.json(
      { bill: mapBill(bill, lines), shop: await loadShop(supabase) },
      { status: 201 }
    );
  }

  const db = readDb();

  const lines = [];
  for (const item of items) {
    const product = db.products.find((p) => p.id === Number(item.product_id));
    if (!product) {
      return NextResponse.json({ error: 'One of the products no longer exists' }, { status: 400 });
    }
    const qty = Math.floor(Number(item.qty));
    if (!Number.isFinite(qty) || qty <= 0) {
      return NextResponse.json({ error: `Invalid quantity for ${product.name}` }, { status: 400 });
    }
    if (product.stock !== null && product.stock < qty) {
      return NextResponse.json(
        { error: `Only ${product.stock} × ${product.name} in stock` },
        { status: 400 }
      );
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

  // Decrement tracked stock.
  for (const line of lines) {
    const product = db.products.find((p) => p.id === line.product_id);
    if (product && product.stock !== null) product.stock -= line.qty;
  }

  const bill = {
    id: db.nextBillId++,
    number: `INV-${String(db.nextBillId - 1).padStart(4, '0')}`,
    customer: String(body.customer || '').trim(),
    buyer_ntn: String(body.buyer_ntn || '').trim(),
    buyer_address: String(body.buyer_address || '').trim(),
    procurement_ref: String(body.procurement_ref || '').trim(),
    items: lines,
    subtotal,
    discount,
    gst,
    total,
    received,
    change: change > 0 ? change : 0,
    due: change < 0 ? Math.abs(change) : 0,
    created_at: new Date().toISOString(),
  };
  db.bills.push(bill);
  writeDb(db);
  return NextResponse.json({ bill, shop: db.shop }, { status: 201 });
}

// Delete a bill and put its stock back.
export async function DELETE(request) {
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
  for (const line of bill.items) {
    const product = db.products.find((p) => p.id === line.product_id);
    if (product && product.stock !== null) product.stock += line.qty;
  }
  db.bills = db.bills.filter((b) => b.id !== id);
  writeDb(db);
  return NextResponse.json({ ok: true });
}
