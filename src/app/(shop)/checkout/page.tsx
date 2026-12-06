import type { Metadata } from "next";
import { getPublicSettings } from "@/lib/settings";
import { mpesaEnabled } from "@/lib/mpesa";
import { CheckoutForm } from "@/components/cart/CheckoutForm";

export const metadata: Metadata = { title: "Checkout" };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const settings = await getPublicSettings();
  const mpesa = mpesaEnabled();
  return (
    <div className="container-x pt-8">
      <p className="kicker text-g7">Almost done</p>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-g9 sm:text-5xl">{mpesa ? "Checkout" : "Send your order request"}</h1>
      <p className="mt-3 max-w-2xl text-muted">
        {mpesa
          ? "Tell us where to deliver, then pay with M-Pesa. You'll get a prompt on your phone to enter your PIN."
          : "No payment now. Tell us where to reach you and we'll confirm stock, delivery and payment before anything is sent."}
      </p>
      <CheckoutForm whatsappEnabled={Boolean(settings.whatsapp_number)} deliveryText={settings.delivery_text} mpesaEnabled={mpesa} />
    </div>
  );
}
