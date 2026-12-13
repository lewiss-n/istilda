import "server-only";
import crypto from "node:crypto";
import { one, query, tx } from "./db";
import { siteUrl } from "./site";
import { getSetting } from "./settings";
import { normalizePhone } from "./format";

/**
 * M-Pesa Express ("STK Push") through Safaricom's Daraja API.
 *
 * Settings come from .env:
 *   MPESA_ENV              sandbox (default) or production
 *   MPESA_CONSUMER_KEY     from your app on developer.safaricom.co.ke
 *   MPESA_CONSUMER_SECRET
 *   MPESA_PASSKEY          sandbox: on the Test Credentials page; production: emailed after Go Live
 *   MPESA_SHORTCODE        your paybill (or, for a till, the store / head office number). Sandbox: 174379
 *   MPESA_TILL_NUMBER      only for Buy Goods tills: the till number customers pay to
 *
 * Payments are confirmed two ways: Safaricom calls our callback URL, and, if that doesn't arrive
 * (or can't, e.g. on your own computer), the store asks Safaricom for the result itself.
 */

export type MpesaConfig = {
  env: "sandbox" | "production";
  baseUrl: string;
  key: string;
  secret: string;
  passkey: string;
  shortcode: string;
  partyB: string;
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
};

/** Reads a setting, ignoring anything after whitespace (e.g. a comment typed after the value in .env). */
function env(name: string) {
  return (process.env[name] ?? "").trim().split(/\s/)[0].replace(/^["']|["']$/g, "");
}

export function mpesaConfig(): MpesaConfig | null {
  const mode = env("MPESA_ENV") === "production" ? "production" : "sandbox";
  const key = env("MPESA_CONSUMER_KEY");
  const secret = env("MPESA_CONSUMER_SECRET");
  const passkey = env("MPESA_PASSKEY");
  const shortcode = (env("MPESA_SHORTCODE") || (mode === "sandbox" ? "174379" : "")).replace(/\D/g, "");
  const till = env("MPESA_TILL_NUMBER").replace(/\D/g, "");
  if (!key || !secret || !passkey || !shortcode) return null;
  return {
    env: mode,
    // MPESA_BASE_URL exists only for automated tests against a stand-in server.
    baseUrl: (env("MPESA_BASE_URL") || (mode === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke")).replace(/\/$/, ""),
    key,
    secret,
    passkey,
    shortcode,
    partyB: till || shortcode,
    transactionType: till ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
  };
}

export function mpesaEnabled() {
  return mpesaConfig() !== null;
}

// ---------- Safaricom API ----------

let cachedToken: { token: string; expires: number; key: string } | null = null;

async function accessToken(cfg: MpesaConfig): Promise<string> {
  if (cachedToken && cachedToken.key === cfg.key && cachedToken.expires > Date.now()) return cachedToken.token;
  const res = await fetch(`${cfg.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: "Basic " + Buffer.from(`${cfg.key}:${cfg.secret}`).toString("base64") },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: string | number };
  if (!res.ok || !data.access_token) {
    throw new MpesaError(`Couldn't sign in to M-Pesa (HTTP ${res.status}). Check MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET.`);
  }
  // Tokens last an hour; refresh a few minutes early.
  const life = Math.max(60, Number(data.expires_in) || 3599) - 300;
  cachedToken = { token: data.access_token, expires: Date.now() + life * 1000, key: cfg.key };
  return data.access_token;
}

export class MpesaError extends Error {}

/** Safaricom wants Kenyan time as YYYYMMDDHHmmss. */
function timestamp() {
  const t = new Date(Date.now() + 3 * 3600_000).toISOString();
  return t.slice(0, 19).replace(/[-T:]/g, "");
}

function password(cfg: MpesaConfig, ts: string) {
  return Buffer.from(cfg.shortcode + cfg.passkey + ts).toString("base64");
}

async function post<T>(cfg: MpesaConfig, path: string, body: unknown, timeoutMs = 20_000): Promise<{ ok: boolean; status: number; data: T }> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (res.status === 401) cachedToken = null;
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

/** A phone number M-Pesa will accept: 2547XXXXXXXX or 2541XXXXXXXX. */
export function mpesaPhone(input: string): string | null {
  const p = normalizePhone(input);
  return /^254[17]\d{8}$/.test(p) ? p : null;
}

// ---------- Callback address ----------

/** A random secret in the callback URL, so nobody else can post fake payment results to it. */
async function callbackToken(): Promise<string> {
  const existing = await getSetting("mpesa_callback_token");
  if (existing) return existing;
  // DO NOTHING on conflict: if two orders race to create it, both end up using the same one.
  await query("INSERT INTO settings (key, value) VALUES ('mpesa_callback_token', $1) ON CONFLICT (key) DO NOTHING", [
    crypto.randomBytes(24).toString("hex"),
  ]);
  return getSetting("mpesa_callback_token");
}

export async function checkCallbackToken(given: string) {
  const token = await getSetting("mpesa_callback_token");
  if (!token) return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(token).digest();
  return crypto.timingSafeEqual(a, b);
}

async function callbackUrl(requestOrigin?: string) {
  // Safaricom must reach this over HTTPS. On your own computer it can't, which is fine:
  // the store then checks the result with Safaricom directly.
  const base = process.env.MPESA_CALLBACK_BASE?.trim() || siteUrl()?.origin || requestOrigin || "";
  const origin = base.startsWith("https://") ? base.replace(/\/$/, "") : "https://example.com";
  return `${origin}/api/mpesa/callback/${await callbackToken()}`;
}

// ---------- Payments ----------

export type PaymentStatus = "pending" | "paid" | "failed";

export type MpesaPayment = {
  id: number;
  order_id: number;
  checkout_request_id: string | null;
  phone: string;
  amount: number;
  status: PaymentStatus;
  result_code: number | null;
  result_desc: string;
  receipt: string;
  created_at: number;
  updated_at: number;
  last_checked_at: number | null;
};

const PAY_COLS = `id, order_id, checkout_request_id, phone, amount, status, result_code, result_desc, receipt,
  (extract(epoch from created_at) * 1000)::float8 AS created_at,
  (extract(epoch from updated_at) * 1000)::float8 AS updated_at,
  (extract(epoch from last_checked_at) * 1000)::float8 AS last_checked_at`;

export async function latestPayment(orderId: number): Promise<MpesaPayment | null> {
  return one<MpesaPayment>(`SELECT ${PAY_COLS} FROM mpesa_payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1`, [orderId]);
}

export async function paymentsForOrder(orderId: number): Promise<MpesaPayment[]> {
  return query<MpesaPayment>(`SELECT ${PAY_COLS} FROM mpesa_payments WHERE order_id = $1 ORDER BY id DESC`, [orderId]);
}

/** Customer-friendly wording for Safaricom's result codes. */
export function resultMessage(code: number | null, desc = ""): string {
  switch (code) {
    case 0:
      return "Payment received.";
    case 1032:
      return "The payment was cancelled on your phone.";
    case 1037:
      return "The M-Pesa prompt timed out, or your phone couldn't be reached. Make sure it's on and unlocked, then try again.";
    case 1:
      return "Your M-Pesa balance isn't enough for this payment.";
    case 2001:
      return "The M-Pesa PIN entered was wrong.";
    case 1019:
      return "The payment request expired. Please try again.";
    case 1025:
    case 9999:
      return "M-Pesa couldn't send the prompt. Please try again.";
    case 1001:
      return "Another M-Pesa payment is already in progress on your phone. Finish or cancel it, then try again.";
    default:
      return desc || "The payment didn't go through. Please try again.";
  }
}

/**
 * Sends the M-Pesa prompt to the customer's phone for an order.
 * Returns the new payment row (status pending, or failed if Safaricom refused the request).
 */
export async function requestPayment(
  order: { id: number; ref: string; subtotal: number },
  phone: string,
  requestOrigin?: string,
): Promise<MpesaPayment> {
  const cfg = mpesaConfig();
  if (!cfg) throw new MpesaError("M-Pesa payments aren't set up.");
  const amount = Math.round(order.subtotal);
  const row = await one<{ id: number }>(
    "INSERT INTO mpesa_payments (order_id, phone, amount) VALUES ($1, $2, $3) RETURNING id",
    [order.id, phone, amount],
  );
  const paymentId = row!.id;

  let failure = "";
  try {
    const ts = timestamp();
    const { ok, data } = await post<{
      ResponseCode?: string;
      CheckoutRequestID?: string;
      MerchantRequestID?: string;
      ResponseDescription?: string;
      errorMessage?: string;
      errorCode?: string;
    }>(cfg, "/mpesa/stkpush/v1/processrequest", {
      BusinessShortCode: cfg.shortcode,
      Password: password(cfg, ts),
      Timestamp: ts,
      TransactionType: cfg.transactionType,
      Amount: amount,
      PartyA: phone,
      PartyB: cfg.partyB,
      PhoneNumber: phone,
      CallBackURL: await callbackUrl(requestOrigin),
      // Shows as the account number on the customer's M-Pesa message (max 12 characters).
      AccountReference: order.ref.slice(0, 12),
      TransactionDesc: "Istilda order",
    });
    if (ok && data.ResponseCode === "0" && data.CheckoutRequestID) {
      await query(
        `UPDATE mpesa_payments SET checkout_request_id = $1, merchant_request_id = $2, updated_at = now() WHERE id = $3`,
        [data.CheckoutRequestID, data.MerchantRequestID ?? "", paymentId],
      );
      await query("UPDATE orders SET payment_status = 'pending', updated_at = now() WHERE id = $1 AND payment_status <> 'paid'", [order.id]);
    } else {
      console.error("[mpesa] prompt refused:", data.errorCode ?? data.ResponseCode, data.errorMessage ?? data.ResponseDescription);
      failure = data.errorMessage || data.ResponseDescription || "M-Pesa couldn't send the prompt.";
    }
  } catch (e) {
    console.error("[mpesa] prompt failed:", e instanceof Error ? e.message : e);
    failure = "We couldn't reach M-Pesa just now.";
  }

  if (failure) {
    await query(`UPDATE mpesa_payments SET status = 'failed', result_desc = $1, updated_at = now() WHERE id = $2`, [failure, paymentId]);
    await query("UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1 AND payment_status <> 'paid'", [order.id]);
  }
  return (await one<MpesaPayment>(`SELECT ${PAY_COLS} FROM mpesa_payments WHERE id = $1`, [paymentId]))!;
}

/**
 * Records a result for a prompt. Safe to call more than once (callbacks can repeat):
 * only a pending payment changes, and a paid order is never un-paid.
 */
export async function settlePayment(
  checkoutRequestId: string,
  result: { code: number; desc: string; receipt?: string; amount?: number },
): Promise<"paid" | "failed" | "ignored"> {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: number; order_id: number; amount: number; status: string }>(
      "SELECT id, order_id, amount, status FROM mpesa_payments WHERE checkout_request_id = $1 FOR UPDATE",
      [checkoutRequestId],
    );
    const p = rows[0];
    if (!p || p.status === "paid") return "ignored";
    // A success from Safaricom always counts, even after we stopped waiting (the customer paid late):
    // the money has moved. Failures only apply to prompts still waiting.
    if (result.code !== 0 && p.status !== "pending") return "ignored";

    if (result.code === 0) {
      // The amount is fixed by us in the prompt; a mismatch would mean something is badly wrong.
      if (result.amount !== undefined && Math.round(result.amount) !== p.amount) {
        console.error(`[mpesa] amount mismatch on payment ${p.id}: expected ${p.amount}, got ${result.amount}`);
        await c.query(
          `UPDATE mpesa_payments SET status = 'failed', result_code = 0, result_desc = $1, receipt = $2, updated_at = now() WHERE id = $3`,
          [`Amount mismatch: paid ${result.amount}, expected ${p.amount}. Check this payment in the M-Pesa portal.`, result.receipt ?? "", p.id],
        );
        await c.query("UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1 AND payment_status <> 'paid'", [p.order_id]);
        return "failed";
      }
      await c.query(
        `UPDATE mpesa_payments SET status = 'paid', result_code = 0, result_desc = $1, receipt = $2, updated_at = now() WHERE id = $3`,
        [result.desc, result.receipt ?? "", p.id],
      );
      await c.query(
        `UPDATE orders SET payment_status = 'paid', paid_at = now(), mpesa_receipt = $1, updated_at = now() WHERE id = $2`,
        [result.receipt ?? "", p.order_id],
      );
      return "paid";
    }

    await c.query(
      `UPDATE mpesa_payments SET status = 'failed', result_code = $1, result_desc = $2, updated_at = now() WHERE id = $3`,
      [result.code, result.desc, p.id],
    );
    await c.query(
      `UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1 AND payment_status = 'pending'
         AND NOT EXISTS (SELECT 1 FROM mpesa_payments WHERE order_id = $1 AND status = 'pending' AND id <> $2)`,
      [p.order_id, p.id],
    );
    return "failed";
  });
}

/**
 * Asks Safaricom for the result of a prompt whose callback hasn't arrived.
 * Throttled per payment so a customer's page polling can't flood Safaricom.
 */
export async function checkPendingPayment(p: MpesaPayment): Promise<void> {
  const cfg = mpesaConfig();
  if (!cfg || p.status !== "pending" || !p.checkout_request_id) return;
  const age = Date.now() - p.created_at;
  if (age < 15_000) return; // give the customer time to enter their PIN
  if (p.last_checked_at && Date.now() - p.last_checked_at < 10_000) return;

  // Claim this check so two polls at once don't both ask Safaricom. A slow check (up to 45s)
  // isn't started again until it's had time to finish.
  const claimed = await one<{ id: number }>(
    `UPDATE mpesa_payments SET last_checked_at = now() + interval '35 seconds'
     WHERE id = $1 AND status = 'pending' AND (last_checked_at IS NULL OR last_checked_at < now() - interval '10 seconds')
     RETURNING id`,
    [p.id],
  );
  if (!claimed) return;

  try {
    const ts = timestamp();
    const { data } = await post<{ ResponseCode?: string; ResultCode?: string | number; ResultDesc?: string; errorCode?: string; errorMessage?: string }>(
      cfg,
      "/mpesa/stkpushquery/v1/query",
      { BusinessShortCode: cfg.shortcode, Password: password(cfg, ts), Timestamp: ts, CheckoutRequestID: p.checkout_request_id },
      // Safaricom's status service (especially the sandbox) can be slow; this runs in the background.
      45_000,
    );
    if (data.ResultCode !== undefined && data.ResultCode !== null && data.ResultCode !== "") {
      // The query doesn't return the M-Pesa receipt code; the callback does, when it arrives.
      await settlePayment(p.checkout_request_id, { code: Number(data.ResultCode), desc: data.ResultDesc ?? "" });
      return;
    }
    // Otherwise it's usually "still being processed": keep waiting.
  } catch (e) {
    console.error("[mpesa] status check failed:", e instanceof Error ? e.message : e);
  } finally {
    await query("UPDATE mpesa_payments SET last_checked_at = now() WHERE id = $1", [p.id]).catch(() => {});
  }

  // Prompts expire after about a minute; give up waiting after 4.
  if (age > 4 * 60_000) {
    await settlePayment(p.checkout_request_id, { code: 1037, desc: "No response from M-Pesa." });
  }
}

/** Fills in the receipt code when a late callback arrives for a payment already confirmed by a status check. */
export async function addReceipt(checkoutRequestId: string, receipt: string) {
  if (!receipt) return;
  const p = await one<{ order_id: number }>(
    "UPDATE mpesa_payments SET receipt = $1, updated_at = now() WHERE checkout_request_id = $2 AND status = 'paid' AND receipt = '' RETURNING order_id",
    [receipt, checkoutRequestId],
  );
  if (p) await query("UPDATE orders SET mpesa_receipt = $1 WHERE id = $2 AND mpesa_receipt = ''", [receipt, p.order_id]);
}

/** "07•• ••• 678": enough for the customer to recognise their number without showing it to anyone else. */
function maskPhone(p: string) {
  return p.length >= 12 ? `0${p.slice(3, 5)}•• ••• ${p.slice(-3)}` : "";
}

/** What the customer's order page shows about payment. Nothing personal beyond a masked number. */
export function paymentView(order: { payment_status: string; subtotal: number; mpesa_receipt: string }, p: MpesaPayment | null) {
  const status = (["paid", "failed", "pending"].includes(order.payment_status) ? order.payment_status : "none") as
    | "paid"
    | "failed"
    | "pending"
    | "none";
  return {
    status,
    amount: order.subtotal,
    phone: p ? maskPhone(p.phone) : "",
    receipt: status === "paid" ? order.mpesa_receipt : "",
    message:
      status === "failed" && p
        ? p.result_code === null
          ? "We couldn't send the M-Pesa prompt. Check the number and try again."
          : resultMessage(p.result_code, p.result_desc)
        : "",
  };
}
