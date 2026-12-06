import { NextResponse } from "next/server";
import { readLimitedJson } from "@/lib/body";
import { addReceipt, checkCallbackToken, settlePayment } from "@/lib/mpesa";

export const dynamic = "force-dynamic";

type Callback = {
  Body?: {
    stkCallback?: {
      CheckoutRequestID?: string;
      ResultCode?: number | string;
      ResultDesc?: string;
      CallbackMetadata?: { Item?: { Name?: string; Value?: string | number }[] };
    };
  };
};

const ACCEPTED = { ResultCode: 0, ResultDesc: "Accepted" };

/**
 * Safaricom posts the result of each M-Pesa prompt here. The secret in the URL proves the
 * request came from a prompt we sent; the CheckoutRequestID must match one of our payments.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await checkCallbackToken(token))) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await readLimitedJson<Callback>(req, 16 * 1024);
  const cb = body?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID || cb.ResultCode === undefined) return NextResponse.json(ACCEPTED);

  const items = new Map((cb.CallbackMetadata?.Item ?? []).map((i) => [i.Name, i.Value]));
  const code = Number(cb.ResultCode);
  const receipt = String(items.get("MpesaReceiptNumber") ?? "").replace(/[^A-Z0-9]/gi, "").slice(0, 20);
  const amount = items.has("Amount") ? Number(items.get("Amount")) : undefined;

  const outcome = await settlePayment(cb.CheckoutRequestID, { code, desc: String(cb.ResultDesc ?? "").slice(0, 300), receipt, amount });
  // Already confirmed by a status check before this callback arrived: just add the receipt code.
  if (outcome === "ignored" && code === 0) await addReceipt(cb.CheckoutRequestID, receipt);
  console.log(`[mpesa] callback ${cb.CheckoutRequestID}: code ${code} -> ${outcome}`);
  return NextResponse.json(ACCEPTED);
}
