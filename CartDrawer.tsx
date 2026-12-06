import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Minus, Plus, Trash2, Check } from 'lucide-react';
import type { OrderRecord, ProductVariant } from '../types';
import { calculateShippingEstimate } from '../utils/shipping';

export interface BagEntry {
  variant: ProductVariant;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  items: BagEntry[];
  onClose: () => void;
  onUpdateQuantity: (variantId: string, quantity: number) => void;
  onRemoveItem: (variantId: string) => void;
  onOrderCompleted: (order: OrderRecord) => void;
}

function formatMoney(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onOrderCompleted,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('United States');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  const subtotal = items.reduce(
    (sum, entry) => sum + entry.variant.priceUsd * entry.quantity,
    0
  );

  const shippingEstimate = useMemo(
    () =>
      calculateShippingEstimate({
        postalCode,
        country,
        items: items.map((entry) => ({
          variantId: entry.variant.id,
          quantity: entry.quantity,
        })),
      }),
    [postalCode, country, items]
  );

  const shipping = shippingEstimate.ready ? shippingEstimate.shippingUsd : 0;
  const total = Number((subtotal + shipping).toFixed(2));

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (items.length === 0) return;

    if (!shippingEstimate.ready) {
      setError('Enter a valid ZIP / postal code to calculate shipping.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          email,
          address,
          city,
          postalCode,
          country,
          items: items.map((entry) => ({
            variantId: entry.variant.id,
            quantity: entry.quantity,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to place order.');
      }
      const order = data as OrderRecord;
      setConfirmedOrder(order);
      onOrderCompleted(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/75"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-dvh w-full max-w-md flex-col border-l border-white/15 bg-[#0B0B0D]"
            role="dialog"
            aria-modal="true"
            aria-label="Order Bag"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4">
              <h2 className="font-display text-lg font-semibold text-white">
                {confirmedOrder ? 'Order Confirmation' : 'Your Bag'}
              </h2>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close bag"
                className="flex h-10 w-10 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
              {confirmedOrder ? (
                <div className="space-y-6">
                  <div className="rounded-lg border border-white/20 bg-[#111114] p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Check className="h-4 w-4" />
                      <span>Order {confirmedOrder.orderNumber} Confirmed</span>
                    </div>
                    <p className="mt-2 text-xs text-zinc-400">
                      {confirmedOrder.status}. A receipt has been recorded for{' '}
                      <span className="text-zinc-200">{confirmedOrder.email}</span>.
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-white/10 pt-5 text-sm">
                    <div className="text-xs font-medium text-zinc-400">Items</div>
                    {confirmedOrder.items.map((item) => (
                      <div
                        key={item.sku}
                        className="flex items-baseline justify-between gap-4"
                      >
                        <span className="text-zinc-200">
                          A15 {item.label} × {item.quantity}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-white">
                          {formatMoney(item.unitPriceUsd * item.quantity)}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-baseline justify-between text-xs text-zinc-400">
                      <span>
                        Shipping
                        {confirmedOrder.shippingDistanceMiles
                          ? ` (${confirmedOrder.shippingDistanceMiles.toLocaleString()} mi · ${confirmedOrder.shippingWeightOz} oz)`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-200">
                        {formatMoney(confirmedOrder.shippingUsd)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-white/10 pt-3 font-semibold text-white">
                      <span>Total Paid</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(confirmedOrder.totalUsd)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 border-t border-white/10 pt-5 text-xs text-zinc-400">
                    <div className="font-medium text-zinc-200">Shipping To</div>
                    <div>{confirmedOrder.customerName}</div>
                    <div>{confirmedOrder.address}</div>
                    <div>
                      {confirmedOrder.city}, {confirmedOrder.postalCode}
                    </div>
                    <div>{confirmedOrder.country}</div>
                  </div>

                  <button
                    type="button"
                    onClick={handleClose}
                    className="inline-flex h-11 w-full items-center justify-center rounded-md bg-white text-sm font-semibold text-[#08080A] hover:bg-zinc-200 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="text-sm text-zinc-400">Your bag is empty.</p>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      document.getElementById('product')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="mt-4 inline-flex h-11 items-center rounded-md border border-white/20 px-5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                  >
                    Browse A15 Hardware
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Line items */}
                  <div className="divide-y divide-white/10 border-b border-white/10 pb-4">
                    {items.map((entry) => (
                      <div
                        key={entry.variant.id}
                        className="flex items-start justify-between gap-4 py-4 first:pt-0"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">
                            A15 · {entry.variant.label}
                          </div>
                          <div className="mt-0.5 font-mono text-xs text-zinc-400">
                            {entry.variant.sku}
                          </div>
                          <div className="mt-3 inline-flex h-10 items-center rounded-md border border-white/15 bg-[#111114]">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() =>
                                onUpdateQuantity(entry.variant.id, entry.quantity - 1)
                              }
                              className="flex h-full w-10 items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-8 text-center font-mono text-xs tabular-nums text-white">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() =>
                                onUpdateQuantity(entry.variant.id, entry.quantity + 1)
                              }
                              className="flex h-full w-10 items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="font-mono text-sm font-medium tabular-nums text-white">
                            {formatMoney(entry.variant.priceUsd * entry.quantity)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${entry.variant.label}`}
                            onClick={() => onRemoveItem(entry.variant.id)}
                            className="flex h-10 w-10 -mr-2 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-white/5 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Totals & Live PSL Distance/Weight Estimate */}
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums text-zinc-200">
                        {formatMoney(subtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>Package Weight</span>
                      <span className="font-mono text-xs tabular-nums text-zinc-300">
                        {shippingEstimate.weightOz} oz ({shippingEstimate.weightGrams} g)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-zinc-400">
                      <span className="truncate">
                        {shippingEstimate.ready
                          ? `Shipping (${shippingEstimate.distanceMiles.toLocaleString()} mi from PSL)`
                          : 'Shipping from Port St. Lucie, FL'}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-200 shrink-0">
                        {shippingEstimate.ready
                          ? formatMoney(shippingEstimate.shippingUsd)
                          : 'Enter ZIP'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/10 pt-2 font-semibold text-white">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">
                        {shippingEstimate.ready ? formatMoney(total) : formatMoney(subtotal)}
                      </span>
                    </div>
                  </div>

                  {/* Shipping Form */}
                  <form
                    id="checkout-form"
                    onSubmit={handleCheckout}
                    className="space-y-3 border-t border-white/10 pt-5"
                  >
                    <div className="text-xs font-medium text-zinc-300">
                      Shipping Details
                    </div>
                    <input
                      type="text"
                      name="name"
                      autoComplete="name"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Full name"
                      className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                    />
                    <input
                      type="email"
                      name="email"
                      inputMode="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                    />
                    <input
                      type="text"
                      name="address"
                      autoComplete="street-address"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street address"
                      className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        name="city"
                        autoComplete="address-level2"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="City"
                        className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                      />
                      <input
                        type="text"
                        name="postalCode"
                        autoComplete="postal-code"
                        required
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder="ZIP code (e.g. 34952)"
                        className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 font-mono text-base sm:text-sm text-white placeholder:font-sans placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      name="country"
                      autoComplete="country-name"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Country"
                      className="h-11 sm:h-10 w-full rounded-md border border-white/15 bg-[#141418] px-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                    />

                    {error && (
                      <p className="rounded border border-white/20 bg-white/5 px-3 py-2 text-xs text-white">
                        {error}
                      </p>
                    )}
                  </form>
                </div>
              )}
            </div>

            {/* Footer CTA */}
            {!confirmedOrder && items.length > 0 && (
              <div className="border-t border-white/10 p-4 sm:p-6">
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !shippingEstimate.ready}
                  className="inline-flex h-11 w-full items-center justify-center rounded-md bg-white text-sm font-semibold text-[#08080A] transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  {submitting
                    ? 'Submitting Order...'
                    : shippingEstimate.ready
                      ? `Place Order — ${formatMoney(total)}`
                      : 'Enter ZIP for Shipping'}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
