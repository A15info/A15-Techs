import { useState } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus, ArrowDownRight } from 'lucide-react';
import type { ProductInfo, ProductVariant } from '../types';

interface ProductShowcaseProps {
  product: ProductInfo | null;
  loading: boolean;
  onAddToBag: (variant: ProductVariant, quantity: number) => void;
}

export function ProductShowcase({
  product,
  loading,
  onAddToBag,
}: ProductShowcaseProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('a15-single');
  const [quantity, setQuantity] = useState<number>(1);
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  const variants = product?.variants ?? [];
  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0] ?? null;

  const handleAdd = () => {
    if (!activeVariant) return;
    onAddToBag(activeVariant, quantity);
  };

  return (
    <section id="product" className="border-b border-white/10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:py-16"
      >
        <div className="flex flex-col gap-6 sm:gap-8 md:flex-row md:items-start lg:gap-12">
          {/* Compact Framed Product Card */}
          <div className="w-full md:w-[240px] shrink-0">
            <div className="overflow-hidden rounded-lg border border-white/10 bg-[#111114] p-3.5 sm:p-4 transition-colors duration-200 hover:border-white/20">
              {!imgFailed ? (
                <div className="flex h-44 sm:h-52 items-center justify-center rounded bg-[#08080A] p-3">
                  <img
                    src={
                      product?.imageUrl
                        ? product.imageUrl.startsWith('http') ||
                          product.imageUrl.startsWith(import.meta.env.BASE_URL)
                          ? product.imageUrl
                          : `${import.meta.env.BASE_URL}${product.imageUrl.replace(/^(\.\/|\/)/, '')}`
                        : `${import.meta.env.BASE_URL}assets/aistudio/TOP_51993422.png`
                    }
                    alt="A15 custom black hardware module"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-auto rounded-sm object-contain transition-transform duration-200 ease-out hover:scale-[1.03]"
                  />
                </div>
              ) : (
                <div className="flex h-44 sm:h-52 items-center justify-center rounded bg-[#08080A] text-xs text-zinc-400">
                  A15 Hardware Module
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
                <span>A15 Rev B</span>
                <span className="font-mono text-zinc-300">USB-C</span>
              </div>
            </div>
          </div>

          {/* Right Column: Title, Pack Selector & Buy Controls */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {product?.name || 'A15'}
              </h1>
              <span className="font-mono text-2xl font-medium tabular-nums text-white">
                {activeVariant ? `$${activeVariant.priceUsd}` : '$20'}
              </span>
            </div>

            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              {product?.summary ||
                'Compact universal infrared remote featuring four powerful IR emitters, Wi-Fi connectivity, and a local web interface to wirelessly control compatible electronic devices.'}
            </p>

            {/* Single & Bulk Pack Selector */}
            <div className="mt-6">
              <span className="block text-xs font-medium text-zinc-400">
                Select Pack
              </span>

              {loading && variants.length === 0 ? (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
                  <div className="h-20 rounded-md border border-white/10 bg-[#111114]" />
                  <div className="h-20 rounded-md border border-white/10 bg-[#111114]" />
                  <div className="h-20 rounded-md border border-white/10 bg-[#111114]" />
                </div>
              ) : (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
                  {variants.map((variant) => {
                    const isSelected = activeVariant?.id === variant.id;
                    return (
                      <motion.button
                        key={variant.id}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`flex min-h-[60px] flex-col justify-between rounded-md border p-3.5 text-left transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'border-white bg-white/[0.06]'
                            : 'border-white/10 bg-[#111114] hover:border-white/30'
                        }`}
                      >
                        <div className="flex w-full items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-white">
                            {variant.label}
                          </span>
                          <span className="font-mono text-sm font-medium tabular-nums text-white">
                            ${variant.priceUsd}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-snug text-zinc-400">
                          {variant.description}
                        </p>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Purchase Action Row */}
            <div className="mt-6 border-t border-white/10 pt-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 items-center rounded-md border border-white/15 bg-[#111114] shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="flex h-full w-11 items-center justify-center text-zinc-300 transition-colors hover:text-white cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm tabular-nums text-white">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(activeVariant?.inStock ?? 20, q + 1)
                      )
                    }
                    className="flex h-full w-11 items-center justify-center text-zinc-300 transition-colors hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled
                  className="inline-flex h-11 flex-1 items-center justify-center rounded-md border border-white/15 bg-white/10 px-4 sm:px-6 text-sm font-semibold text-zinc-200 cursor-not-allowed whitespace-nowrap"
                >
                  Coming Soon
                </button>
              </div>

              <div className="mt-3.5 flex flex-col gap-2 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                  <span>Coming soon</span>
                  <span aria-hidden="true">·</span>
                  <span>Ships from Port St. Lucie, FL</span>
                  <span aria-hidden="true">·</span>
                  <span>ZIP &amp; weight shipping</span>
                </div>

                <a
                  href="#flasher"
                  className="inline-flex items-center gap-1 font-medium text-white underline-offset-4 hover:underline"
                >
                  <span>Flash your board</span>
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
