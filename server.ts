import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { FileKind, FirmwareCategory, FirmwareRecord, OrderRecord, ProductInfo } from './src/types.ts';
import { calculateShippingEstimate } from './src/utils/shipping.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const FIRMWARE_DIR = path.join(DATA_DIR, 'firmware');
const DB_FILE = path.join(DATA_DIR, 'db.json');

interface DatabaseState {
  product: ProductInfo;
  firmware: FirmwareRecord[];
  orders: OrderRecord[];
  nextOrderSeq: number;
}

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(FIRMWARE_DIR, { recursive: true });
}

function buildFirmwarePayload(label: string, version: string, format: 'bin' | 'uf2' | 'hex', sizeTarget: number): Buffer {
  if (format === 'hex') {
    const lines: string[] = [];
    const headerComment = `:020000040800F2`;
    lines.push(headerComment);
    const totalRecords = Math.max(16, Math.floor(sizeTarget / 16));
    for (let i = 0; i < totalRecords; i++) {
      const addr = (i * 16) & 0xffff;
      const bytes = Buffer.alloc(16);
      const seedStr = `${label}:${version}:${i}`;
      const hash = crypto.createHash('sha256').update(seedStr).digest();
      hash.copy(bytes, 0, 0, 16);
      const record = Buffer.concat([
        Buffer.from([16, (addr >> 8) & 0xff, addr & 0xff, 0x00]),
        bytes,
      ]);
      let sum = 0;
      for (const b of record) sum = (sum + b) & 0xff;
      const checksum = ((~sum + 1) & 0xff).toString(16).padStart(2, '0').toUpperCase();
      lines.push(`:${record.toString('hex').toUpperCase()}${checksum}`);
    }
    lines.push(':00000001FF');
    return Buffer.from(lines.join('\n') + '\n', 'utf8');
  }

  if (format === 'uf2') {
    // Valid 512-byte UF2 blocks
    const blockCount = Math.max(8, Math.ceil(sizeTarget / 256));
    const blocks: Buffer[] = [];
    for (let i = 0; i < blockCount; i++) {
      const block = Buffer.alloc(512, 0);
      block.writeUInt32LE(0x0a324655, 0); // Magic0 "UF2\n"
      block.writeUInt32LE(0x9e5d5157, 4); // Magic1
      block.writeUInt32LE(0x00002000, 8); // FamilyID present flag
      block.writeUInt32LE(0x10000000 + i * 256, 12); // Target addr
      block.writeUInt32LE(256, 16); // Payload size
      block.writeUInt32LE(i, 20); // Block no
      block.writeUInt32LE(blockCount, 24); // Total blocks
      block.writeUInt32LE(0xe48bff56, 28); // RP2040 family ID
      const payload = crypto.createHash('sha512').update(`${label}:${version}:blk:${i}`).digest();
      for (let offset = 0; offset < 256; offset += 64) {
        payload.copy(block, 32 + offset, 0, Math.min(64, 256 - offset));
      }
      if (i === 0) {
        const meta = Buffer.from(`A15_FW:${label}:${version}`, 'utf8');
        meta.copy(block, 32, 0, Math.min(meta.length, 64));
      }
      block.writeUInt32LE(0x0ab16f30, 508); // Final magic
      blocks.push(block);
    }
    return Buffer.concat(blocks);
  }

  // Raw .bin image with deterministic ESP/MCU header + deterministic body
  const buf = Buffer.alloc(sizeTarget, 0xff);
  buf[0] = 0xe9; // Standard MCU binary image magic
  buf[1] = 0x04;
  buf[2] = 0x02;
  buf[3] = 0x3f;
  const header = Buffer.from(`A15|${label}|${version}|`, 'utf8');
  header.copy(buf, 16);
  for (let pos = 64; pos < sizeTarget; pos += 32) {
    const chunk = crypto.createHash('sha256').update(`${label}:${version}:${pos}`).digest();
    chunk.copy(buf, pos, 0, Math.min(32, sizeTarget - pos));
  }
  return buf;
}

function createInitialDatabase(): DatabaseState {
  const seedSpecs: Array<{
    id: string;
    kind: FileKind;
    name: string;
    version: string;
    category: FirmwareCategory;
    target: string;
    fileName: string;
    fileFormat: 'bin' | 'uf2' | 'hex';
    sizeTarget: number;
    sourceAssetPath?: string;
    author: string;
    notes: string;
    baudRate: number;
    flashAddress: string;
    downloads: number;
    flashes: number;
    createdAt: string;
  }> = [
    {
      id: 'fw-projector-protocols',
      kind: 'database',
      name: 'Projector Protocols',
      version: '1.0.0',
      category: 'Emitter',
      target: 'A15 Rev B · IR Database',
      fileName: 'PROJECTOR_POWER_ONLY.bin',
      fileFormat: 'bin',
      sizeTarget: 13226,
      sourceAssetPath: path.resolve(process.cwd(), 'public', 'assets', 'ir', 'PROJECTOR_POWER_ONLY.bin'),
      author: 'A15',
      notes: 'Transmits 119 infrared power button signals across 25 major projector brands, supporting multiple models through a compressed IR database.',
      baudRate: 460800,
      flashAddress: '0x00100000',
      downloads: 0,
      flashes: 0,
      createdAt: '2026-11-11T12:00:00Z',
    },
    {
      id: 'fw-tv-protocol',
      kind: 'database',
      name: 'TV Protocol',
      version: '1.0.0',
      category: 'Emitter',
      target: 'A15 Rev B · IR Database',
      fileName: 'TV_POWER_ONLY.bin',
      fileFormat: 'bin',
      sizeTarget: 17458,
      sourceAssetPath: path.resolve(process.cwd(), 'public', 'assets', 'ir', 'TV_POWER_ONLY.bin'),
      author: 'A15',
      notes: 'Transmits 274 infrared power button signals across 25 major TV brands, supporting multiple models through a compressed IR database.',
      baudRate: 460800,
      flashAddress: '0x00100000',
      downloads: 0,
      flashes: 0,
      createdAt: '2026-11-10T12:00:00Z',
    },
    {
      id: 'fw-core-100',
      kind: 'firmware',
      name: 'A15 Core Firmware',
      version: '1.0.0',
      category: 'Emitter',
      target: 'A15 Rev B · USB-CDC',
      fileName: 'a15-core-firmware-1.0.0.bin',
      fileFormat: 'bin',
      sizeTarget: 32768,
      author: 'A15',
      notes: 'Base A15 controller firmware for quad IR emitter output, USB serial flashing, and compressed protocol database playback.',
      baudRate: 460800,
      flashAddress: '0x00010000',
      downloads: 0,
      flashes: 0,
      createdAt: '2026-11-09T12:00:00Z',
    },
  ];

  const firmware: FirmwareRecord[] = seedSpecs.map((spec) => {
    const payload =
      spec.sourceAssetPath && fs.existsSync(spec.sourceAssetPath)
        ? fs.readFileSync(spec.sourceAssetPath)
        : buildFirmwarePayload(spec.name, spec.version, spec.fileFormat, spec.sizeTarget);
    const storedPath = path.join(FIRMWARE_DIR, `${spec.id}-${spec.fileName}`);
    fs.writeFileSync(storedPath, payload);
    const sha256 = crypto.createHash('sha256').update(payload).digest('hex');

    return {
      id: spec.id,
      kind: spec.kind,
      name: spec.name,
      version: spec.version,
      category: spec.category,
      target: spec.target,
      fileName: spec.fileName,
      fileFormat: spec.fileFormat,
      sizeBytes: payload.length,
      sha256,
      author: spec.author,
      notes: spec.notes,
      baudRate: spec.baudRate,
      flashAddress: spec.flashAddress,
      downloads: spec.downloads,
      flashes: spec.flashes,
      createdAt: spec.createdAt,
      isSystem: true,
    };
  });

  return {
    product: {
      id: 'a15-controller',
      name: 'A15',
      subtitle: 'Custom USB Hardware Module',
      summary:
        'Compact universal infrared remote featuring four powerful IR emitters, Wi-Fi connectivity, and a local web interface to wirelessly control compatible electronic devices.',
      imageUrl: '/assets/aistudio/TOP_51993422.png',
      variants: [
        {
          id: 'a15-single',
          label: '1 Unit',
          description: '$20 per board · Preloaded and ready to use',
          priceUsd: 20,
          sku: 'A15-1X',
          inStock: 120,
        },
        {
          id: 'a15-pack-5',
          label: '5-Pack',
          description: '$18 per board · Save $10 on bulk orders',
          priceUsd: 90,
          sku: 'A15-5X',
          inStock: 35,
        },
        {
          id: 'a15-pack-10',
          label: '10-Pack',
          description: '$16 per board · Best value for teams & builds',
          priceUsd: 160,
          sku: 'A15-10X',
          inStock: 20,
        },
      ],
    },
    firmware,
    orders: [],
    nextOrderSeq: 1001,
  };
}

function loadDatabase(): DatabaseState {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const parsed = JSON.parse(raw) as DatabaseState;

  // Migrate legacy $48/$64 catalog to $20 single + bulk packs if present, or sync updated product summary
  const oldSummary =
    'Compact matte-black board with four emitters and onboard USB controller. Works out of the box and reflashes directly from this site.';
  if (parsed.product?.variants?.some((v) => v.id === 'a15-assembled')) {
    const fresh = createInitialDatabase();
    parsed.product = fresh.product;
    saveDatabase(parsed);
  } else if (parsed.product && parsed.product.summary === oldSummary) {
    const fresh = createInitialDatabase();
    parsed.product.summary = fresh.product.summary;
    saveDatabase(parsed);
  }

  // Migrate legacy 5 factory firmwares to the 2 IR protocol firmwares
  const legacyFirmwareIds = new Set([
    'fw-emitter-core-142',
    'fw-optical-sync-120',
    'fw-diagnostic-104',
    'fw-uart-bridge-201',
    'fw-strobe-bench-095',
  ]);
  if (parsed.firmware?.some((f) => legacyFirmwareIds.has(f.id))) {
    const fresh = createInitialDatabase();
    const customBuilds = parsed.firmware.filter((f) => !f.isSystem && !legacyFirmwareIds.has(f.id));
    for (const old of parsed.firmware) {
      if (legacyFirmwareIds.has(old.id)) {
        const oldPath = path.join(FIRMWARE_DIR, `${old.id}-${old.fileName}`);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }
    parsed.firmware = [...customBuilds, ...fresh.firmware];
    saveDatabase(parsed);
  }

  // Migrate records missing `kind`, missing A15 Core Firmware, or using placeholder instead of real .bin files
  const needsRealBinSync =
    parsed.firmware?.some((f) => !f.kind) ||
    !parsed.firmware?.some((f) => f.id === 'fw-core-100') ||
    parsed.firmware?.some(
      (f) =>
        (f.id === 'fw-projector-protocols' && f.fileName !== 'PROJECTOR_POWER_ONLY.bin') ||
        (f.id === 'fw-tv-protocol' && f.fileName !== 'TV_POWER_ONLY.bin')
    );
  if (needsRealBinSync) {
    const fresh = createInitialDatabase();
    const customBuilds = parsed.firmware
      .filter((f) => !f.isSystem)
      .map((f) => ({ ...f, kind: f.kind || ('firmware' as FileKind) }));
    parsed.firmware = [...customBuilds, ...fresh.firmware];
    saveDatabase(parsed);
  }

  // Verify binary files exist for seeded records
  for (const fw of parsed.firmware) {
    const filePath = path.join(FIRMWARE_DIR, `${fw.id}-${fw.fileName}`);
    if (!fs.existsSync(filePath)) {
      const assetPath = path.resolve(process.cwd(), 'public', 'assets', 'ir', fw.fileName);
      if (fs.existsSync(assetPath)) {
        fs.copyFileSync(assetPath, filePath);
      } else {
        const regenerated = buildFirmwarePayload(fw.name, fw.version, fw.fileFormat, fw.sizeBytes || 16384);
        fs.writeFileSync(filePath, regenerated);
      }
    }
  }
  return parsed;
}

function saveDatabase(state: DatabaseState): void {
  ensureDirectories();
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2));
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'firmware.bin';
}

async function startServer(): Promise<void> {
  let db = loadDatabase();
  const app = express();

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/product', (_req, res) => {
    db = loadDatabase();
    res.json(db.product);
  });

  app.get('/api/firmware', (req, res) => {
    db = loadDatabase();
    const category = typeof req.query.category === 'string' ? req.query.category : 'All';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let list = [...db.firmware];
    if (category && category !== 'All') {
      list = list.filter((item) => item.category === category);
    }
    if (q) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.version.toLowerCase().includes(q) ||
          item.target.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.author.toLowerCase().includes(q) ||
          item.sha256.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(list);
  });

  app.post('/api/firmware', (req, res) => {
    db = loadDatabase();
    const body = req.body as {
      kind?: FileKind;
      name?: string;
      version?: string;
      category?: FirmwareCategory;
      target?: string;
      fileName?: string;
      fileBase64?: string;
      author?: string;
      notes?: string;
      baudRate?: number;
      flashAddress?: string;
    };

    const kind: FileKind = body.kind === 'database' ? 'database' : 'firmware';
    const name = (body.name || '').trim();
    const version = (body.version || '').trim();
    const fileName = sanitizeFileName((body.fileName || '').trim());
    const fileBase64 = body.fileBase64 || '';

    if (!name || !version || !fileBase64) {
      res.status(400).json({ error: 'Name, version, and binary file are required.' });
      return;
    }

    const validCategories: FirmwareCategory[] = ['Emitter', 'Sync', 'Diagnostic', 'Community'];
    const category: FirmwareCategory = validCategories.includes(body.category as FirmwareCategory)
      ? (body.category as FirmwareCategory)
      : 'Community';

    const ext = path.extname(fileName).toLowerCase().replace('.', '');
    const fileFormat: 'bin' | 'uf2' | 'hex' =
      ext === 'uf2' ? 'uf2' : ext === 'hex' ? 'hex' : 'bin';

    const buffer = Buffer.from(fileBase64, 'base64');
    if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
      return;
    }

    const id = `${kind === 'database' ? 'db' : 'fw'}-${crypto.randomBytes(4).toString('hex')}`;
    const storedPath = path.join(FIRMWARE_DIR, `${id}-${fileName}`);
    fs.writeFileSync(storedPath, buffer);

    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    const record: FirmwareRecord = {
      id,
      kind,
      name: name.slice(0, 80),
      version: version.slice(0, 24),
      category,
      target: (body.target || (kind === 'database' ? 'A15 Rev B · IR Database' : 'A15 Rev B · USB-CDC')).trim().slice(0, 48),
      fileName,
      fileFormat,
      sizeBytes: buffer.length,
      sha256,
      author: (body.author || 'Community').trim().slice(0, 40),
      notes: (body.notes || (kind === 'database' ? 'Custom IR protocol database.' : 'User-submitted firmware build.')).trim().slice(0, 400),
      baudRate: Number(body.baudRate) || 460800,
      flashAddress: (body.flashAddress || (kind === 'database' ? '0x00100000' : '0x00010000')).trim().slice(0, 16),
      downloads: 0,
      flashes: 0,
      createdAt: new Date().toISOString(),
      isSystem: false,
    };

    db.firmware.unshift(record);
    saveDatabase(db);
    res.status(201).json(record);
  });

  app.get('/api/firmware/:id/download', (req, res) => {
    db = loadDatabase();
    const record = db.firmware.find((item) => item.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Firmware build not found.' });
      return;
    }
    const storedPath = path.join(FIRMWARE_DIR, `${record.id}-${record.fileName}`);
    if (!fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Firmware binary missing on disk.' });
      return;
    }

    record.downloads += 1;
    saveDatabase(db);

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${record.fileName}"`);
    res.sendFile(storedPath);
  });

  app.get('/api/firmware/:id/binary', (req, res) => {
    db = loadDatabase();
    const record = db.firmware.find((item) => item.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Firmware build not found.' });
      return;
    }
    const storedPath = path.join(FIRMWARE_DIR, `${record.id}-${record.fileName}`);
    if (!fs.existsSync(storedPath)) {
      res.status(404).json({ error: 'Firmware binary missing on disk.' });
      return;
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(storedPath);
  });

  app.post('/api/firmware/:id/flash-complete', (req, res) => {
    db = loadDatabase();
    const record = db.firmware.find((item) => item.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Firmware build not found.' });
      return;
    }
    record.flashes += 1;
    saveDatabase(db);
    res.json(record);
  });

  app.delete('/api/firmware/:id', (req, res) => {
    db = loadDatabase();
    const index = db.firmware.findIndex((item) => item.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Firmware build not found.' });
      return;
    }
    const target = db.firmware[index];
    if (target.isSystem) {
      res.status(403).json({ error: 'Core A15 factory builds cannot be deleted.' });
      return;
    }
    const storedPath = path.join(FIRMWARE_DIR, `${target.id}-${target.fileName}`);
    if (fs.existsSync(storedPath)) {
      fs.unlinkSync(storedPath);
    }
    db.firmware.splice(index, 1);
    saveDatabase(db);
    res.json({ deleted: true, id: target.id });
  });

  app.post('/api/orders', (req, res) => {
    db = loadDatabase();
    const body = req.body as {
      customerName?: string;
      email?: string;
      address?: string;
      city?: string;
      postalCode?: string;
      country?: string;
      items?: Array<{ variantId: string; quantity: number }>;
    };

    const customerName = (body.customerName || '').trim();
    const email = (body.email || '').trim();
    const address = (body.address || '').trim();
    const city = (body.city || '').trim();
    const postalCode = (body.postalCode || '').trim();
    const country = (body.country || '').trim();

    if (!customerName || !email || !address || !city || !postalCode || !country) {
      res.status(400).json({ error: 'All shipping fields are required.' });
      return;
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      res.status(400).json({ error: 'Order bag cannot be empty.' });
      return;
    }

    const resolvedItems = [];
    for (const reqItem of body.items) {
      const variant = db.product.variants.find((v) => v.id === reqItem.variantId);
      const qty = Math.max(1, Math.min(20, Math.floor(Number(reqItem.quantity) || 0)));
      if (!variant || qty <= 0) {
        res.status(400).json({ error: 'Invalid item or quantity in order.' });
        return;
      }
      if (variant.inStock < qty) {
        res.status(409).json({ error: `Only ${variant.inStock} units of ${variant.label} remain in stock.` });
        return;
      }
      variant.inStock -= qty;
      resolvedItems.push({
        variantId: variant.id,
        label: variant.label,
        sku: variant.sku,
        unitPriceUsd: variant.priceUsd,
        quantity: qty,
      });
    }

    const subtotalUsd = resolvedItems.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0);
    const shippingCalc = calculateShippingEstimate({
      postalCode,
      country,
      items: resolvedItems.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    });
    if (!shippingCalc.ready) {
      res.status(400).json({ error: 'Enter a valid ZIP / postal code to calculate shipping.' });
      return;
    }

    const shippingUsd = shippingCalc.shippingUsd;
    const totalUsd = Number((subtotalUsd + shippingUsd).toFixed(2));
    const orderNumber = `A15-${db.nextOrderSeq}`;
    db.nextOrderSeq += 1;

    const order: OrderRecord = {
      orderNumber,
      customerName,
      email,
      address,
      city,
      postalCode,
      country,
      items: resolvedItems,
      subtotalUsd,
      shippingUsd,
      shippingDistanceMiles: shippingCalc.distanceMiles,
      shippingWeightOz: shippingCalc.weightOz,
      totalUsd,
      status: 'Confirmed — Preparing Shipment',
      createdAt: new Date().toISOString(),
    };

    db.orders.unshift(order);
    saveDatabase(db);
    res.status(201).json(order);
  });

  app.get('/api/orders/:orderNumber', (req, res) => {
    db = loadDatabase();
    const order = db.orders.find(
      (o) => o.orderNumber.toLowerCase() === req.params.orderNumber.toLowerCase()
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json(order);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`A15 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start A15 server:', err);
  process.exit(1);
});
