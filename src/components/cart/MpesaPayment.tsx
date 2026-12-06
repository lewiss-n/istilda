"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "./CartProvider";
import { ksh } from "@/lib/format";
import { IconCheck, IconWhatsApp } from "../Icons";

export type PaymentView = {
  status: "pending" | "paid" | "failed" | "none";
  amount: number;
  phone: string;
  receipt: string;
  message: string;
};

const POLL_MS = 3000;
const GIVE_UP_MS = 5 * 60_000;

function PhoneIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

/**
 * The payment panel on the order page: waits for the customer to enter their PIN, then shows the result.
 * Checks the order's payment every few seconds; the server asks Safaricom when its callback is slow.
 */
export function MpesaPayment({ orderRef, initial, whatsappNumber }: { orderRef: string; initial: PaymentView; whatsappNumber: string }) {
  const [view, setView] = useState(initial);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showResend, setShowResend] = useState(false);
  const [stale, setStale] = useState(false);
  const started = useRef(Date.now());
  const { clear } = useCart();
  const cleared = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${orderRef}/payment`, { cache: "no-store" });
      if (res.ok) setView(await res.json());
    } catch {}
  }, [orderRef]);

  // Poll while waiting for the PIN.
  useEffect(() => {
    if (view.status !== "pending") return;
    const t = setInterval(() => {
      if (Date.now() - started.current > GIVE_UP_MS) {
        setStale(true);
        clearInterval(t);
        return;
      }
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    const r = setTimeout(() => setShowResend(true), 30_000);
    return () => {
      clearInterval(t);
      clearTimeout(r);
    };
  }, [view.status, refresh]);

  // The order is paid for: empty the cart.
  useEffect(() => {
    if (view.status === "paid" && !cleared.current) {
      cleared.current = true;
      clear();
    }
  }, [view.status, clear]);

  async function resend(e?: React.FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const phone = e ? String(new FormData(e.currentTarget).get("phone") ?? "") : "";
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${orderRef}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Something went wrong. Please try again.");
      else {
        setView(data);
        started.current = Date.now();
        setStale(false);
        setShowResend(false);
      }
    } catch {
      setError("We couldn't reach the shop. Check your connection and try again.");
    }
    setSending(false);
  }

  const wa = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello Istilda Importers! I need help paying for order ${orderRef}.`)}`
    : "";

  if (view.status === "paid") {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto grid h-16 w-16 animate-rise place-items-center rounded-full bg-lime text-g9">
          <IconCheck className="h-8 w-8" />
        </span>
        <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Payment received!</h1>
        <p className="mx-auto mt-3 max-w-lg text-mint">
          Thank you. Your order is confirmed and paid. We&apos;ll call or WhatsApp you shortly to arrange delivery.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <p className="inline-flex items-center gap-3 rounded-full bg-g7 px-5 py-2.5">
            <span className="text-sm text-mint">Order</span>
            <span className="font-display text-xl font-extrabold tracking-wider text-lime">{orderRef}</span>
          </p>
          {view.receipt && (
            <p className="inline-flex items-center gap-3 rounded-full bg-g7 px-5 py-2.5">
              <span className="text-sm text-mint">M-Pesa receipt</span>
              <span className="font-display text-xl font-extrabold tracking-wider text-lime">{view.receipt}</span>
            </p>
          )}
        </div>
      </div>
    );
  }

  if (view.status === "pending" && !stale) {
    return (
      <div className="text-center" role="status" aria-live="polite">
        <span className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-lime text-g9">
          <span className="absolute inset-0 animate-ping rounded-full bg-lime/40" aria-hidden="true" />
          <PhoneIcon className="relative h-10 w-10" />
        </span>
        <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Check your phone</h1>
        <p className="mx-auto mt-3 max-w-lg text-[17px] text-mint">
          We&apos;ve sent an M-Pesa prompt{view.phone ? <> to <b className="text-white">{view.phone}</b></> : null}. Enter your M-Pesa PIN to pay{" "}
          <b className="text-lime">{ksh(view.amount)}</b>.
        </p>
        <p className="mt-6 inline-flex items-center gap-3 text-sm text-mint">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-lime border-t-transparent" aria-hidden="true" />
          Waiting for your payment… keep this page open.
        </p>
        {showResend && (
          <p className="mt-5 text-sm text-mint">
            No prompt?{" "}
            <button type="button" onClick={() => resend()} disabled={sending} className="font-bold text-lime underline underline-offset-4">
              {sending ? "Sending…" : "Send it again"}
            </button>
          </p>
        )}
        {error && <p className="mx-auto mt-4 max-w-md rounded-[10px] bg-white/10 px-4 py-3 text-sm font-semibold text-white" role="alert">{error}</p>}
      </div>
    );
  }

  // Failed, or no result after several minutes.
  return (
    <div className="text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-g7 text-lime">
        <PhoneIcon className="h-8 w-8" />
      </span>
      <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
        {stale ? "Still waiting for M-Pesa" : "Payment not completed"}
      </h1>
      <p className="mx-auto mt-3 max-w-lg text-mint" role="alert">
        {stale
          ? "We haven't had a result from M-Pesa yet. If you paid, it will show here shortly. If not, send the prompt again."
          : view.message || "The payment didn't go through."}{" "}
        Your order {orderRef} is saved, so you can try again.
      </p>
      <form onSubmit={resend} className="mx-auto mt-6 flex max-w-md flex-col gap-3 text-left sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="pay-phone" className="mb-1.5 block text-sm font-semibold text-mint">M-Pesa number</label>
          <input
            id="pay-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={view.phone || "07XX XXX XXX"}
            className="field border-white/20 bg-white text-ink"
          />
        </div>
        <button disabled={sending} className="btn-lime h-[50px] px-6">
          {sending ? "Sending…" : `Pay ${ksh(view.amount)}`}
        </button>
      </form>
      <p className="mt-2 text-[13px] text-mint/80">Leave the number empty to use the same one again.</p>
      {error && <p className="mx-auto mt-4 max-w-md rounded-[10px] bg-white/10 px-4 py-3 text-sm font-semibold text-white" role="alert">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm">
        {stale && (
          <button type="button" onClick={() => { started.current = Date.now(); setStale(false); refresh(); }} className="font-bold text-lime underline underline-offset-4">
            Check again
          </button>
        )}
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold text-lime underline underline-offset-4">
            <IconWhatsApp className="h-4 w-4" /> Get help on WhatsApp
          </a>
        )}
        <Link href="/cart" className="font-bold text-lime underline underline-offset-4">Back to cart</Link>
      </div>
    </div>
  );
}
