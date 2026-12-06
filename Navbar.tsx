import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  bagCount: number;
  onOpenBag: () => void;
}

const NAV_LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#databases', label: 'Databases' },
  { href: '#firmware', label: 'Firmware' },
  { href: '#flasher', label: 'Flasher' },
];

export function Navbar({ bagCount, onOpenBag }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08080A]">
      <div className="mx-auto flex h-14 md:h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <a
          href="#product"
          onClick={() => setMobileMenuOpen(false)}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          A15
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm text-zinc-400">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onOpenBag}
            className="inline-flex h-10 md:h-9 items-center justify-center rounded-md bg-white px-4 text-xs font-semibold text-[#08080A] transition-colors duration-150 hover:bg-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {bagCount > 0 ? `Bag (${bagCount})` : 'Buy A15'}
          </motion.button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 text-zinc-300 transition-colors hover:text-white md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-white/10 bg-[#0B0B0D] px-4 py-2 md:hidden"
          >
            <div className="flex flex-col divide-y divide-white/10">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-11 items-center text-sm font-medium text-zinc-300 transition-colors hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
