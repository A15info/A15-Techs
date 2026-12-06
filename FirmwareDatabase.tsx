import { Fragment, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Download, Search, Zap, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import type { FirmwareRecord } from '../types';

interface FirmwareDatabaseProps {
  sectionId: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  selectedLabel: string;
  searchPlaceholder: string;
  items: FirmwareRecord[];
  loading: boolean;
  error: string | null;
  selectedFirmwareId: string | null;
  comingSoon?: boolean;
  strikeDownload?: boolean;
  onSelectForFlash: (fw: FirmwareRecord) => void;
  onDeleteFirmware: (id: string) => Promise<void>;
  onRetryLoad: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kib = bytes / 1024;
  return `${kib.toFixed(2)} KiB`;
}

export function FirmwareDatabase({
  sectionId,
  title,
  subtitle,
  actionLabel,
  selectedLabel,
  searchPlaceholder,
  items,
  loading,
  error,
  selectedFirmwareId,
  comingSoon = false,
  strikeDownload = false,
  onSelectForFlash,
  onDeleteFirmware,
  onRetryLoad,
}: FirmwareDatabaseProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.version.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteFirmware(id);
      if (expandedId === id) setExpandedId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section id={sectionId} className="border-b border-white/10">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {/* Section Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
              {subtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-11 sm:h-10 w-full rounded-md border border-white/10 bg-[#111114] pl-9 pr-3 text-base sm:text-xs text-white placeholder:text-zinc-500 transition-colors duration-150 focus:border-white/40 focus:outline-none"
            />
          </div>
        </div>

        {/* List Container */}
        <div className="mt-5 overflow-hidden rounded-lg border border-white/10 bg-[#111114]">
          {loading ? (
            <div className="divide-y divide-white/10">
              {[1, 2].map((row) => (
                <div key={row} className="flex items-center justify-between px-4 sm:px-6 py-4">
                  <div className="h-4 w-44 rounded bg-white/10" />
                  <div className="h-4 w-20 rounded bg-white/10" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <p className="text-sm text-zinc-300">{error}</p>
              <button
                type="button"
                onClick={onRetryLoad}
                className="mt-4 inline-flex h-10 items-center rounded-md bg-white px-4 text-xs font-semibold text-[#08080A] hover:bg-zinc-200 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <p className="text-sm text-zinc-300">
                No files match your search.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 inline-flex h-10 items-center rounded-md border border-white/20 px-4 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards (No Horizontal Scroll) */}
              <div className="divide-y divide-white/10 md:hidden">
                {filtered.map((fw) => {
                  const isExpanded = expandedId === fw.id;
                  const isSelected = !comingSoon && selectedFirmwareId === fw.id;
                  return (
                    <div
                      key={fw.id}
                      className={`p-4 transition-colors duration-150 ${
                        isSelected ? 'bg-white/[0.04]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId((cur) => (cur === fw.id ? null : fw.id))
                        }
                        className="flex w-full items-start justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white">
                            {fw.name}
                          </div>
                          <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-zinc-400 tabular-nums">
                            <span>v{fw.version}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatBytes(fw.sizeBytes)}</span>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="mt-1 h-4 w-4 shrink-0 text-zinc-500" />
                        ) : (
                          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-zinc-500" />
                        )}
                      </button>

                      <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                        {fw.notes}
                      </p>

                      {isExpanded && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#08080A] px-3 py-2 font-mono text-[11px] text-zinc-400 tabular-nums">
                          <span className="truncate">{fw.fileName}</span>
                          {!fw.isSystem && (
                            <button
                              type="button"
                              disabled={deletingId === fw.id}
                              onClick={() => handleDelete(fw.id)}
                              className="inline-flex items-center gap-1 text-zinc-300 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>{deletingId === fw.id ? 'Removing...' : 'Remove'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-3.5 flex items-center gap-2.5">
                        {comingSoon ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex h-11 flex-1 items-center justify-center rounded-md border border-white/15 bg-white/10 px-4 text-xs font-semibold text-zinc-200 cursor-not-allowed"
                          >
                            Coming Soon
                          </button>
                        ) : (
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => onSelectForFlash(fw)}
                            className={`inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-4 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                              isSelected
                                ? 'bg-zinc-200 text-[#08080A]'
                                : 'bg-white text-[#08080A] hover:bg-zinc-200'
                            }`}
                          >
                            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isSelected ? selectedLabel : actionLabel}</span>
                          </motion.button>
                        )}

                        {strikeDownload ? (
                          <button
                            type="button"
                            disabled
                            aria-label={`${fw.fileName} download unavailable`}
                            className="relative inline-flex h-11 items-center justify-center gap-1.5 overflow-hidden rounded-md border border-white/15 bg-white/[0.03] px-4 text-xs font-medium text-zinc-500 cursor-not-allowed shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>.bin</span>
                            <svg
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 h-full w-full text-zinc-400"
                            >
                              <line
                                x1="12"
                                y1="88"
                                x2="88"
                                y2="12"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                              />
                            </svg>
                          </button>
                        ) : (
                          <a
                            href={`/api/firmware/${encodeURIComponent(fw.id)}/download`}
                            aria-label={`Download ${fw.fileName}`}
                            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-md border border-white/20 px-4 text-xs font-medium text-zinc-200 transition-colors hover:border-white/50 hover:text-white shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>.bin</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/10 text-xs font-medium text-zinc-400">
                      <th className="px-6 py-3">File</th>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3 text-right">Size</th>
                      <th className="px-6 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {filtered.map((fw) => {
                      const isExpanded = expandedId === fw.id;
                      const isSelected = !comingSoon && selectedFirmwareId === fw.id;
                      return (
                        <Fragment key={fw.id}>
                          <tr
                            className={`transition-colors duration-150 ${
                              isSelected ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                            }`}
                          >
                            <td className="px-6 py-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId((cur) => (cur === fw.id ? null : fw.id))
                                }
                                className="flex items-start gap-2.5 text-left group cursor-pointer"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="mt-1 h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:text-white" />
                                ) : (
                                  <ChevronDown className="mt-1 h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform duration-150 group-hover:text-white" />
                                )}
                                <div>
                                  <div className="font-medium text-white group-hover:underline underline-offset-4">
                                    {fw.name}
                                  </div>
                                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-400">
                                    {fw.notes}
                                  </p>
                                </div>
                              </button>
                            </td>
                            <td className="px-4 py-4 font-mono text-xs tabular-nums text-zinc-200 whitespace-nowrap">
                              {fw.version}
                            </td>
                            <td className="px-4 py-4 text-right font-mono text-xs tabular-nums text-zinc-400 whitespace-nowrap">
                              {formatBytes(fw.sizeBytes)}
                            </td>
                            <td className="px-6 py-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                {comingSoon ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="inline-flex h-8 items-center rounded border border-white/15 bg-white/10 px-3 text-xs font-semibold text-zinc-200 cursor-not-allowed"
                                  >
                                    Coming Soon
                                  </button>
                                ) : (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.96 }}
                                    onClick={() => onSelectForFlash(fw)}
                                    className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                                      isSelected
                                        ? 'bg-zinc-200 text-[#08080A]'
                                        : 'bg-white text-[#08080A] hover:bg-zinc-200'
                                    }`}
                                  >
                                    <Zap className="h-3 w-3" aria-hidden="true" />
                                    <span>{isSelected ? selectedLabel : actionLabel}</span>
                                  </motion.button>
                                )}

                                {strikeDownload ? (
                                  <button
                                    type="button"
                                    disabled
                                    aria-label={`${fw.fileName} download unavailable`}
                                    title="Coming soon"
                                    className="relative inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded border border-white/15 bg-white/[0.03] text-zinc-500 cursor-not-allowed"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    <svg
                                      viewBox="0 0 100 100"
                                      preserveAspectRatio="none"
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-0 h-full w-full text-zinc-400"
                                    >
                                      <line
                                        x1="14"
                                        y1="86"
                                        x2="86"
                                        y2="14"
                                        stroke="currentColor"
                                        strokeWidth="1.5"
                                        strokeLinecap="round"
                                        vectorEffect="non-scaling-stroke"
                                      />
                                    </svg>
                                  </button>
                                ) : (
                                  <a
                                    href={`/api/firmware/${encodeURIComponent(fw.id)}/download`}
                                    aria-label={`Download ${fw.fileName}`}
                                    title={`Download ${fw.fileName}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 text-zinc-300 transition-colors duration-150 hover:border-white/40 hover:text-white"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#0B0B0D]">
                              <td colSpan={4} className="px-6 py-3.5">
                                <motion.div
                                  initial={{ opacity: 0, y: -4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                                    {fw.fileName} · {fw.sizeBytes.toLocaleString()} bytes · {fw.flashes} installs
                                  </div>

                                  {!fw.isSystem && (
                                    <button
                                      type="button"
                                      disabled={deletingId === fw.id}
                                      onClick={() => handleDelete(fw.id)}
                                      className="inline-flex h-8 items-center gap-1.5 rounded border border-white/15 px-3 text-xs font-medium text-zinc-300 transition-colors hover:border-white hover:text-white disabled:opacity-50 shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>
                                        {deletingId === fw.id ? 'Removing...' : 'Remove'}
                                      </span>
                                    </button>
                                  )}
                                </motion.div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
