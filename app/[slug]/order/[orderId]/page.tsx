// Fallback landing spot for the rare payment method that redirects away to
// confirm (most cards finish inline on the ordering page itself, via
// redirect: "if_required"). Deliberately simple — no DB lookup, just the
// order number and name Checkout.tsx put on the return_url.
export default async function OrderConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ order_number?: string; name?: string; payment_intent?: string }>;
}) {
  const { order_number, name } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-4xl font-bold">{order_number ? `#${order_number}` : "Order placed"}</p>
      <p className="text-neutral-500">
        Thanks{name ? `, ${name}` : ""}! Your order is confirmed — we&apos;ll have it ready soon.
      </p>
    </main>
  );
}
