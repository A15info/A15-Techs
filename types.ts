export type FileKind = 'database' | 'firmware';

export type FirmwareCategory = 'Emitter' | 'Sync' | 'Diagnostic' | 'Community';

export interface FirmwareRecord {
  id: string;
  kind: FileKind;
  name: string;
  version: string;
  category?: FirmwareCategory;
  target: string;
  fileName: string;
  fileFormat: 'bin' | 'uf2' | 'hex';
  sizeBytes: number;
  sha256: string;
  author: string;
  notes: string;
  baudRate: number;
  flashAddress: string;
  downloads: number;
  flashes: number;
  createdAt: string;
  isSystem?: boolean;
}

export interface ProductVariant {
  id: string;
  label: string;
  description: string;
  priceUsd: number;
  sku: string;
  inStock: number;
}

export interface ProductInfo {
  id: string;
  name: string;
  subtitle: string;
  summary: string;
  imageUrl: string;
  variants: ProductVariant[];
}

export interface OrderItem {
  variantId: string;
  label: string;
  sku: string;
  unitPriceUsd: number;
  quantity: number;
}

export interface OrderRecord {
  orderNumber: string;
  customerName: string;
  email: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  items: OrderItem[];
  subtotalUsd: number;
  shippingUsd: number;
  shippingDistanceMiles?: number;
  shippingWeightOz?: number;
  totalUsd: number;
  status: string;
  createdAt: string;
}
