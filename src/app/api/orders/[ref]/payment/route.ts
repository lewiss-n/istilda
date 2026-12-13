import { NextResponse, after } from "next/server";
import { getOrderByRef } from "@/lib/orders";
import { clientIp, rateLimit } from "@/lib/auth";
import { readLimitedJson } from "@/lib/body";
import { checkPendingPayment, latestPayment, mpesaEnabled, mpesaPhone, paymentView as describe, requestPayment } from "@/lib/mpesa";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ ref: string }> };

const validRef = (ref: string) => /^IST-[A-Z0-9]{6}$/.test(ref);

/** Payment status for the order page, which checks every few seconds while waiting. */
export async function GET(_req: Request, { params }: Params) {
  const { ref } = await params;
  if (!validRef(ref)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const order = await getOrderByRef(ref);
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const payment = await latestPayment(order.id);
  if (order.payment_status === "pending" && payment?.status === "pending") {
    // No callback yet: ask Safaricom directly, in the background so this page check answers at once.
    // The result shows on one of the next checks (throttled inside).
    after(() => checkPendingPayment(payment));
  }
  return NextResponse.json(describe(order, payment), { headers: { "Cache-Control": "no-store" } });
}

/** Sends the prompt again, e.g. after a cancelled or timed-out payment, optionally to another number. */
export async function POST(req: Request, { params }: Params) {
  const { ref } = await params;
  if (!validRef(ref) || !mpesaEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const order = await getOrderByRef(ref);
  if (!order || order.payment_status === "none") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (order.payment_status === "paid") return NextResponse.json(describe(order, await latestPayment(order.id)));

  const body = (await readLimitedJson<{ phone?: string }>(req, 2048)) ?? {};
  const last = await latestPayment(order.id);
  const phone = mpesaPhone(typeof body.phone === "string" && body.phone.trim() ? body.phone : (last?.phone ?? order.phone));
  if (!phone) return NextResponse.json({ error: "Enter a Safaricom M-Pesa number, e.g. 0712 345 678." }, { status: 400 });

  // A prompt that's still live: don't send a second one on top of it.
  if (last?.status === "pending" && Date.now() - last.created_at < 60_000) {
    return NextResponse.json(describe(order, last));
  }
  const ip = await clientIp();
  const allowed =
    (await rateLimit(`stk-order:${order.id}`, 5, 15 * 60_000)) &&
    (await rateLimit(`stk:${phone}`, 5, 10 * 60_000)) &&
    (await rateLimit(`stk-ip:${ip}`, 10, 10 * 60_000));
  if (!allowed) {
    return NextResponse.json({ error: "Too many payment prompts. Please wait a few minutes, or contact us on WhatsApp." }, { status: 429 });
  }

  const payment = await requestPayment(order, phone, new URL(req.url).origin);
  const fresh = (await getOrderByRef(ref))!;
  return NextResponse.json(describe(fresh, payment));
}
