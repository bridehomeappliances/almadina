import { NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/store';
import { isSupabaseMode, requireMember, setupGuard } from '@/lib/supabase';

// Shop name/phone/address/NTN/RTM shown on the invoice.
export async function PUT(request) {
  const setup = setupGuard();
  if (setup) return NextResponse.json(setup.body, { status: setup.status });
  const body = await request.json().catch(() => ({}));
  const shop = {
    name: String(body.name || '').trim() || 'Al Madina',
    phone: String(body.phone || '').trim(),
    address: String(body.address || '').trim(),
    ntn: String(body.ntn || '').trim(),
    rtm: String(body.rtm || '').trim() || '232659-60',
  };
  if (isSupabaseMode()) {
    const { supabase, error: authError } = await requireMember();
    if (authError) return NextResponse.json(authError.body, { status: authError.status });
    const { data, error: dbError } = await supabase
      .from('shop_settings')
      .upsert({ id: 1, ...shop, updated_at: new Date().toISOString() })
      .select()
      .single();
    if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
    return NextResponse.json({
      shop: { name: data.name, phone: data.phone, address: data.address, ntn: data.ntn, rtm: data.rtm || '232659-60' },
    });
  }
  const db = readDb();
  db.shop = shop;
  writeDb(db);
  return NextResponse.json({ shop: db.shop });
}
