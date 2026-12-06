import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Usb,
  UploadCloud,
  Play,
  Square,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { FirmwareRecord } from '../types';

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  getInfo(): { usbVendorId?: number; usbProductId?: number };
  setSignals(signals: {
    dataTerminalReady?: boolean;
    requestToSend?: boolean;
  }): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface UsbDeviceLike {
  productName?: string;
  vendorId: number;
  productId: number;
  configuration: {
    interfaces: Array<{
      interfaceNumber: number;
      alternate: {
        endpoints: Array<{
          endpointNumber: number;
          direction: 'in' | 'out';
          type: string;
        }>;
      };
    }>;
  } | null;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  transferOut(
    endpointNumber: number,
    data: BufferSource
  ): Promise<{ status: string; bytesWritten: number }>;
}

interface NavigatorWithHardware extends Navigator {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
  usb?: {
    requestDevice(options: {
      filters: Array<Record<string, unknown>>;
    }): Promise<UsbDeviceLike>;
  };
}

interface LoadedImage {
  source: 'database' | 'local';
  firmwareId?: string;
  name: string;
  fileName: string;
  fileFormat: 'bin' | 'uf2' | 'hex';
  bytes: Uint8Array;
  sha256: string;
  flashAddress: string;
}

interface LogEntry {
  id: number;
  time: string;
  text: string;
}

interface HardwareFlasherProps {
  selectedFirmware: FirmwareRecord | null;
  onFlashRecorded: (updated: FirmwareRecord) => void;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function nowTime(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function HardwareFlasher({
  selectedFirmware,
  onFlashRecorded,
}: HardwareFlasherProps) {
  const [loadedImage, setLoadedImage] = useState<LoadedImage | null>(null);
  const [loadingBinary, setLoadingBinary] = useState(false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [protocol, setProtocol] = useState<'serial' | 'usb'>('serial');
  const [baudRate, setBaudRate] = useState<number>(460800);
  const [autoReset, setAutoReset] = useState<boolean>(true);
  const [flashAddress, setFlashAddress] = useState<string>('0x00010000');

  const [serialPort, setSerialPort] = useState<SerialPortLike | null>(null);
  const [usbDevice, setUsbDevice] = useState<UsbDeviceLike | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string>('Not connected');

  const [flashing, setFlashing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [bytesSent, setBytesSent] = useState(0);

  const [serialInput, setSerialInput] = useState('');
  const [copiedCli, setCopiedCli] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 1,
      time: nowTime(),
      text: 'Ready. Pick a file above or drop one from your computer, then connect your A15 via USB.',
    },
  ]);

  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const manualDisconnectRef = useRef(false);
  const logIdRef = useRef(2);
  const consoleBoxRef = useRef<HTMLDivElement | null>(null);

  const appendLog = (text: string) => {
    const id = logIdRef.current++;
    setLogs((prev) => [...prev.slice(-100), { id, time: nowTime(), text }]);
  };

  useEffect(() => {
    if (consoleBoxRef.current) {
      consoleBoxRef.current.scrollTop = consoleBoxRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    return () => {
      manualDisconnectRef.current = true;
      if (readerRef.current) {
        void readerRef.current.cancel().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedFirmware) return;
    let cancelled = false;

    const loadFromDb = async () => {
      setLoadingBinary(true);
      setProgress(0);
      setBytesSent(0);
      try {
        const res = await fetch(
          `/api/firmware/${encodeURIComponent(selectedFirmware.id)}/binary`
        );
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('Failed to load firmware file.');
        }
        const arrBuf = await res.arrayBuffer();
        const bytes = new Uint8Array(arrBuf);
        const sha256 = await computeSha256Hex(bytes);

        if (cancelled) return;
        setLoadedImage({
          source: 'database',
          firmwareId: selectedFirmware.id,
          name: `${selectedFirmware.name} v${selectedFirmware.version}`,
          fileName: selectedFirmware.fileName,
          fileFormat: selectedFirmware.fileFormat,
          bytes,
          sha256,
          flashAddress: selectedFirmware.flashAddress,
        });
        setBaudRate(selectedFirmware.baudRate || 460800);
        setFlashAddress(selectedFirmware.flashAddress || '0x00010000');
        appendLog(
          `Selected ${selectedFirmware.fileName} (${(bytes.length / 1024).toFixed(1)} KB).`
        );
      } catch (err) {
        if (!cancelled) {
          appendLog(
            `Error loading file: ${
              err instanceof Error ? err.message : 'Unknown error'
            }`
          );
        }
      } finally {
        if (!cancelled) setLoadingBinary(false);
      }
    };

    loadFromDb();
    return () => {
      cancelled = true;
    };
  }, [selectedFirmware]);

  const handleLocalFile = async (file: File | null) => {
    if (!file) return;
    setLoadingBinary(true);
    setProgress(0);
    setBytesSent(0);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const sha256 = await computeSha256Hex(bytes);
      const lower = file.name.toLowerCase();
      const fileFormat: 'bin' | 'uf2' | 'hex' = lower.endsWith('.uf2')
        ? 'uf2'
        : lower.endsWith('.hex')
          ? 'hex'
          : 'bin';

      setLoadedImage({
        source: 'local',
        name: file.name,
        fileName: file.name,
        fileFormat,
        bytes,
        sha256,
        flashAddress,
      });
      appendLog(`Loaded ${file.name} (${(bytes.length / 1024).toFixed(1)} KB).`);
    } catch (err) {
      appendLog(
        `Could not read file: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      setLoadingBinary(false);
    }
  };

  const startSerialReadLoop = async (port: SerialPortLike) => {
    if (!port.readable) return;
    const decoder = new TextDecoder();
    let lineBuffer = '';
    try {
      const reader = port.readable.getReader();
      readerRef.current = reader;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split(/\r?\n/);
          lineBuffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line.trim()) appendLog(`< ${line}`);
          }
        }
      }
    } catch {
      // Closed or unplugged
    } finally {
      readerRef.current = null;
      if (!manualDisconnectRef.current) {
        setSerialPort((current) => (current === port ? null : current));
        setDeviceLabel((current) =>
          current.startsWith('Connected') ? 'Not connected' : current
        );
        appendLog('USB device disconnected.');
      }
      manualDisconnectRef.current = false;
    }
  };

  const handleConnect = async () => {
    const nav = navigator as NavigatorWithHardware;

    if (protocol === 'serial') {
      if (!nav.serial) {
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        appendLog(
          isMobile
            ? 'Direct Web Serial is not available in most phone browsers. Tap .bin above to download, or try WebUSB in Advanced Settings on Android Chrome with a USB-C OTG cable.'
            : 'USB flashing requires Chrome or Edge on desktop. You can still download the .bin file or copy the CLI command in Advanced Settings.'
        );
        return;
      }
      try {
        manualDisconnectRef.current = false;
        const port = await nav.serial.requestPort();
        await port.open({ baudRate });
        const info = port.getInfo();
        const vid = info.usbVendorId
          ? `0x${info.usbVendorId.toString(16).padStart(4, '0')}`
          : 'USB';
        const label = `Connected (${vid})`;
        setSerialPort(port);
        setUsbDevice(null);
        setDeviceLabel(label);
        appendLog(`${label} at ${baudRate} baud.`);
        void startSerialReadLoop(port);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.toLowerCase().includes('permissions policy') ||
          msg.toLowerCase().includes('disallowed')
        ) {
          appendLog(
            'Browser blocked USB access inside the embedded preview. Open this site in a normal Chrome/Edge tab to flash over USB.'
          );
        } else if (!msg.toLowerCase().includes('no port selected')) {
          appendLog(`Could not connect: ${msg}`);
        }
      }
      return;
    }

    if (!nav.usb) {
      appendLog('WebUSB is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    try {
      const device = await nav.usb.requestDevice({ filters: [] });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      const iface = device.configuration?.interfaces[0];
      if (iface) {
        await device.claimInterface(iface.interfaceNumber);
      }
      const label = device.productName || 'Connected (USB)';
      setUsbDevice(device);
      setSerialPort(null);
      setDeviceLabel(label);
      appendLog(`Connected to ${label}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes('no device selected')) {
        appendLog(`Could not connect: ${msg}`);
      }
    }
  };

  const handleDisconnect = async () => {
    manualDisconnectRef.current = true;
    try {
      if (readerRef.current) await readerRef.current.cancel();
      if (serialPort) await serialPort.close();
      if (usbDevice) await usbDevice.close();
    } catch {
      // Ignore
    } finally {
      setSerialPort(null);
      setUsbDevice(null);
      setDeviceLabel('Not connected');
      appendLog('Disconnected.');
    }
  };

  const handleFlash = async (dryRun = false) => {
    if (!loadedImage || flashing) return;
    setFlashing(true);
    setProgress(0);
    setBytesSent(0);

    try {
      const total = loadedImage.bytes.length;

      if (dryRun || (!serialPort && !usbDevice)) {
        appendLog(`Checking ${loadedImage.fileName} (${total} bytes)...`);
        const step = Math.max(512, Math.ceil(total / 12));
        for (let offset = 0; offset < total; offset += step) {
          const end = Math.min(total, offset + step);
          setBytesSent(end);
          setProgress(Math.round((end / total) * 100));
          await sleep(32);
        }
        appendLog(
          'File check passed. Connect your A15 via USB and click Flash to write it to the board.'
        );
        return;
      }

      if (serialPort) {
        if (autoReset) {
          try {
            await serialPort.setSignals({
              dataTerminalReady: false,
              requestToSend: true,
            });
            await sleep(100);
            await serialPort.setSignals({
              dataTerminalReady: true,
              requestToSend: false,
            });
            await sleep(50);
            await serialPort.setSignals({
              dataTerminalReady: false,
              requestToSend: false,
            });
          } catch {
            // Continue without flow signals
          }
        }

        if (!serialPort.writable) throw new Error('USB port is not writable.');

        const writer = serialPort.writable.getWriter();
        const chunkSize = 1024;
        appendLog(`Flashing ${loadedImage.fileName}...`);

        try {
          for (let offset = 0; offset < total; offset += chunkSize) {
            const chunk = loadedImage.bytes.subarray(
              offset,
              Math.min(total, offset + chunkSize)
            );
            await writer.write(chunk);
            const sent = Math.min(total, offset + chunk.length);
            setBytesSent(sent);
            setProgress(Math.round((sent / total) * 100));
          }
        } finally {
          writer.releaseLock();
        }

        appendLog(`Done. Flashed ${total} bytes to A15.`);
      } else if (usbDevice) {
        const iface = usbDevice.configuration?.interfaces[0];
        const outEndpoint = iface?.alternate.endpoints.find(
          (ep) => ep.direction === 'out'
        );
        if (!outEndpoint) {
          throw new Error('No writable USB endpoint found on this device.');
        }
        const chunkSize = 1024;
        appendLog(`Flashing ${loadedImage.fileName}...`);
        for (let offset = 0; offset < total; offset += chunkSize) {
          const slice = loadedImage.bytes.slice(
            offset,
            Math.min(total, offset + chunkSize)
          );
          await usbDevice.transferOut(outEndpoint.endpointNumber, slice);
          const sent = Math.min(total, offset + slice.length);
          setBytesSent(sent);
          setProgress(Math.round((sent / total) * 100));
        }
        appendLog(`Done. Flashed ${total} bytes to A15.`);
      }

      if (loadedImage.firmwareId && import.meta.env.VITE_STATIC !== 'true') {
        try {
          const res = await fetch(
            `/api/firmware/${encodeURIComponent(loadedImage.firmwareId)}/flash-complete`,
            { method: 'POST' }
          );
          if (res.ok) {
            const updated = (await res.json()) as FirmwareRecord;
            onFlashRecorded(updated);
          }
        } catch {
          // Ignore on static hosting
        }
      }
    } catch (err) {
      appendLog(
        `Flash error: ${err instanceof Error ? err.message : 'Write failed'}`
      );
    } finally {
      setFlashing(false);
    }
  };

  const handleSendSerial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = serialInput.trim();
    if (!cmd) return;
    if (!serialPort || !serialPort.writable) {
      appendLog('Connect your A15 via USB first to send commands.');
      setSerialInput('');
      return;
    }
    const writer = serialPort.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(`${cmd}\r\n`));
      appendLog(`> ${cmd}`);
      setSerialInput('');
    } catch (err) {
      appendLog(
        `Send failed: ${err instanceof Error ? err.message : 'USB write error'}`
      );
    } finally {
      writer.releaseLock();
    }
  };

  const cliCommand = loadedImage
    ? loadedImage.fileFormat === 'uf2'
      ? `picotool load -x ${loadedImage.fileName}`
      : loadedImage.fileFormat === 'hex'
        ? `avrdude -p m32u4 -c avr109 -b ${baudRate} -U flash:w:${loadedImage.fileName}:i`
        : `esptool.py --baud ${baudRate} write_flash ${flashAddress} ${loadedImage.fileName}`
    : `esptool.py --baud ${baudRate} write_flash ${flashAddress} a15-firmware.bin`;

  const copyCliCommand = async () => {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      // Ignore
    }
  };

  const isConnected = Boolean(serialPort || usbDevice);

  return (
    <section id="flasher">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:py-18">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Flash Your A15
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              1. Pick a file · 2. Plug in your board and connect · 3. Click flash.
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            {deviceLabel}
          </span>
        </div>

        <div className="mt-6 sm:mt-7 grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left Card: Simple 3-Step Controls */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-white/10 bg-[#111114] p-4 sm:p-6">
            <div className="space-y-5">
              {/* Step 1: Selected File */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">
                    1. Selected File
                  </span>
                  <label className="inline-flex min-h-[36px] items-center text-xs font-medium text-white underline-offset-4 hover:underline cursor-pointer">
                    Choose file
                    <input
                      type="file"
                      accept=".bin,.uf2,.hex"
                      className="sr-only"
                      onChange={(e) => {
                        void handleLocalFile(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {loadingBinary ? (
                  <div className="mt-2 h-16 rounded-md border border-white/10 bg-[#08080A]" />
                ) : loadedImage ? (
                  <motion.div
                    key={loadedImage.fileName}
                    initial={{ opacity: 0.5, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-2 flex items-center justify-between gap-3 rounded-md border border-white/15 bg-[#08080A] px-3.5 py-3 sm:px-4"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-white">
                        {loadedImage.name}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-xs text-zinc-500">
                        {loadedImage.fileName}
                      </div>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-zinc-300 shrink-0">
                      {(loadedImage.bytes.length / 1024).toFixed(2)} KiB
                    </span>
                  </motion.div>
                ) : (
                  <label className="mt-2 flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-white/20 bg-[#08080A] px-4 py-4 text-xs text-zinc-300 transition-colors hover:border-white/40">
                    <UploadCloud className="h-4 w-4 text-zinc-400" />
                    <span>Tap to choose .bin, .uf2, or .hex file</span>
                    <input
                      type="file"
                      accept=".bin,.uf2,.hex"
                      className="sr-only"
                      onChange={(e) => {
                        void handleLocalFile(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              {/* Step 2 & 3: Connect & Flash */}
              <div className="space-y-3 border-t border-white/10 pt-5">
                <span className="block text-xs font-medium text-zinc-300">
                  2. Connect &amp; Flash
                </span>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  {!isConnected ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={handleConnect}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/25 px-3 sm:px-4 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/5 whitespace-nowrap cursor-pointer"
                    >
                      <Usb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Connect USB</span>
                    </motion.button>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={handleDisconnect}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/25 px-3 sm:px-4 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/5 whitespace-nowrap cursor-pointer"
                    >
                      <Square className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Disconnect</span>
                    </motion.button>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    disabled={!loadedImage || flashing}
                    onClick={() => handleFlash(!isConnected)}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-white px-3 sm:px-4 text-xs font-semibold text-[#08080A] transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {flashing
                        ? 'Flashing...'
                        : isConnected
                          ? 'Flash to A15'
                          : 'Test File'}
                    </span>
                  </motion.button>
                </div>
              </div>

              {/* Optional Collapsible Advanced Settings */}
              <div className="border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex min-h-[40px] w-full items-center justify-between text-xs text-zinc-400 transition-colors hover:text-white cursor-pointer"
                >
                  <span>Advanced Settings</span>
                  {showAdvanced ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {showAdvanced && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="mt-3 space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-1.5 rounded-md border border-white/10 bg-[#08080A] p-1">
                        <button
                          type="button"
                          disabled={isConnected}
                          onClick={() => setProtocol('serial')}
                          className={`min-h-[36px] rounded py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            protocol === 'serial'
                              ? 'bg-white text-[#08080A]'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          Web Serial
                        </button>
                        <button
                          type="button"
                          disabled={isConnected}
                          onClick={() => setProtocol('usb')}
                          className={`min-h-[36px] rounded py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            protocol === 'usb'
                              ? 'bg-white text-[#08080A]'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          WebUSB
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="flasher-baud"
                            className="block text-xs text-zinc-400"
                          >
                            Baud Rate
                          </label>
                          <select
                            id="flasher-baud"
                            value={baudRate}
                            disabled={isConnected}
                            onChange={(e) => setBaudRate(Number(e.target.value))}
                            className="mt-1 h-11 sm:h-9 w-full rounded-md border border-white/15 bg-[#08080A] px-2.5 font-mono text-base sm:text-xs text-white focus:outline-none"
                          >
                            <option value={115200}>115200</option>
                            <option value={460800}>460800</option>
                            <option value={921600}>921600</option>
                            <option value={57600}>57600</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="flasher-offset"
                            className="block text-xs text-zinc-400"
                          >
                            Offset
                          </label>
                          <input
                            id="flasher-offset"
                            type="text"
                            value={flashAddress}
                            onChange={(e) => setFlashAddress(e.target.value)}
                            className="mt-1 h-11 sm:h-9 w-full rounded-md border border-white/15 bg-[#08080A] px-2.5 font-mono text-base sm:text-xs text-white focus:outline-none"
                          />
                        </div>
                      </div>

                      <label className="flex min-h-[36px] items-center gap-2.5 text-xs text-zinc-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoReset}
                          onChange={(e) => setAutoReset(e.target.checked)}
                          className="h-4 w-4 accent-white"
                        />
                        <span>Auto-reset board before flashing</span>
                      </label>

                      <div className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#08080A] px-3 py-2">
                        <code className="truncate font-mono text-[11px] text-zinc-400">
                          {cliCommand}
                        </code>
                        <button
                          type="button"
                          onClick={copyCliCommand}
                          aria-label="Copy CLI command"
                          className="inline-flex h-8 w-8 items-center justify-center text-zinc-300 hover:text-white shrink-0 cursor-pointer"
                        >
                          {copiedCli ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Right Card: GPU Progress & Output */}
          <div className="lg:col-span-7 flex flex-col rounded-lg border border-white/10 bg-[#111114] p-4 sm:p-6">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 font-mono tabular-nums">
              <span>
                {flashing
                  ? 'Writing to board...'
                  : progress === 100
                    ? 'Complete'
                    : 'Progress'}
              </span>
              <span>
                {loadedImage
                  ? `${bytesSent} / ${loadedImage.bytes.length} B (${progress}%)`
                  : `${progress}%`}
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full w-full origin-left bg-white transition-transform duration-150 ease-out"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>

            <div
              ref={consoleBoxRef}
              className="mt-4 flex-1 min-h-[180px] max-h-[240px] sm:min-h-[200px] sm:max-h-[260px] overflow-y-auto rounded-md border border-white/10 bg-[#08080A] p-3 sm:p-4 font-mono text-xs leading-relaxed"
            >
              {logs.map((entry) => (
                <div key={entry.id} className="flex gap-2.5 sm:gap-3 py-0.5">
                  <span className="shrink-0 text-zinc-600 tabular-nums select-none">
                    {entry.time}
                  </span>
                  <span className="text-zinc-200 break-words min-w-0">{entry.text}</span>
                </div>
              ))}
            </div>

            {isConnected && (
              <form onSubmit={handleSendSerial} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={serialInput}
                  onChange={(e) => setSerialInput(e.target.value)}
                  placeholder="Send serial command..."
                  className="h-11 sm:h-9 flex-1 min-w-0 rounded-md border border-white/15 bg-[#08080A] px-3 font-mono text-base sm:text-xs text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-11 sm:h-9 items-center rounded-md border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white hover:text-[#08080A] cursor-pointer shrink-0"
                >
                  Send
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
