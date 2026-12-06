export interface ShippingEstimateInput {
  postalCode: string;
  country: string;
  items: Array<{ variantId: string; quantity: number }>;
}

export interface ShippingEstimateResult {
  ready: boolean;
  isInternational: boolean;
  distanceMiles: number;
  weightGrams: number;
  weightOz: number;
  shippingUsd: number;
  zoneLabel: string;
}

// Origin: Port St. Lucie, FL (34952)
const ORIGIN_LAT = 27.273;
const ORIGIN_LNG = -80.3582;

// Board weight in grams (28g per populated A15 PCB + packaging tare)
const BOARD_WEIGHT_GRAMS = 28;

export function getUnitCountForVariant(variantId: string): number {
  if (variantId === 'a15-pack-10') return 10;
  if (variantId === 'a15-pack-5') return 5;
  return 1;
}

export function calculateOrderWeightGrams(
  items: Array<{ variantId: string; quantity: number }>
): number {
  let totalBoards = 0;
  for (const item of items) {
    totalBoards += getUnitCountForVariant(item.variantId) * Math.max(0, item.quantity);
  }
  if (totalBoards === 0) return 0;
  const packagingGrams = totalBoards >= 10 ? 95 : totalBoards >= 5 ? 65 : 45;
  return totalBoards * BOARD_WEIGHT_GRAMS + packagingGrams;
}

// Representative lat/lng coordinates by 3-digit US ZIP prefix & 1-digit regional fallback
const ZIP3_COORDS: Record<string, [number, number]> = {
  // Florida (Port St. Lucie & surrounding Treasure Coast / state metros)
  '349': [27.27, -80.36], // Port St. Lucie / Stuart / Fort Pierce
  '334': [26.71, -80.05], // West Palm Beach
  '333': [26.12, -80.14], // Fort Lauderdale
  '330': [25.95, -80.24], // South Florida
  '331': [25.76, -80.19], // Miami
  '332': [25.76, -80.19],
  '329': [28.08, -80.61], // Melbourne / Space Coast
  '328': [28.54, -81.38], // Orlando
  '327': [28.75, -81.31], // Central FL
  '347': [28.29, -81.41], // Kissimmee
  '338': [28.04, -81.95], // Lakeland
  '335': [27.95, -82.46], // Tampa Bay
  '336': [27.95, -82.46], // Tampa
  '337': [27.77, -82.64], // St. Petersburg
  '339': [26.64, -81.87], // Fort Myers
  '341': [26.14, -81.79], // Naples
  '342': [27.34, -82.53], // Sarasota
  '344': [29.19, -82.14], // Ocala
  '346': [28.25, -82.72], // Brooksville
  '326': [29.65, -82.32], // Gainesville
  '320': [30.18, -81.65], // North FL
  '321': [29.21, -81.02], // Daytona Beach
  '322': [30.33, -81.66], // Jacksonville
  '323': [30.44, -84.28], // Tallahassee
  '324': [30.16, -85.66], // Panama City
  '325': [30.42, -87.22], // Pensacola

  // Major US Metros & Regional Hubs
  '010': [42.10, -72.59], // Western MA
  '021': [42.36, -71.06], // Boston
  '029': [41.82, -71.41], // Providence
  '031': [42.99, -71.45], // Manchester NH
  '041': [43.66, -70.26], // Portland ME
  '054': [44.48, -73.21], // Burlington VT
  '061': [41.76, -72.68], // Hartford CT
  '070': [40.73, -74.17], // Newark NJ
  '100': [40.71, -74.01], // New York NY
  '112': [40.68, -73.94], // Brooklyn NY
  '142': [42.89, -78.88], // Buffalo NY
  '152': [40.44, -79.99], // Pittsburgh PA
  '191': [39.95, -75.17], // Philadelphia PA
  '198': [39.75, -75.55], // Wilmington DE
  '200': [38.91, -77.04], // Washington DC
  '212': [39.29, -76.61], // Baltimore MD
  '232': [37.54, -77.44], // Richmond VA
  '253': [38.35, -81.63], // Charleston WV
  '276': [35.78, -78.64], // Raleigh NC
  '282': [35.23, -80.84], // Charlotte NC
  '292': [34.00, -81.03], // Columbia SC
  '294': [32.78, -79.93], // Charleston SC
  '303': [33.75, -84.39], // Atlanta GA
  '314': [32.08, -81.09], // Savannah GA
  '352': [33.52, -86.80], // Birmingham AL
  '372': [36.16, -86.78], // Nashville TN
  '381': [35.15, -90.05], // Memphis TN
  '392': [32.30, -90.18], // Jackson MS
  '402': [38.25, -85.76], // Louisville KY
  '432': [39.96, -82.99], // Columbus OH
  '441': [41.50, -81.69], // Cleveland OH
  '452': [39.10, -84.51], // Cincinnati OH
  '462': [39.77, -86.16], // Indianapolis IN
  '482': [42.33, -83.05], // Detroit MI
  '503': [41.59, -93.62], // Des Moines IA
  '532': [43.04, -87.91], // Milwaukee WI
  '554': [44.98, -93.27], // Minneapolis MN
  '571': [43.55, -96.73], // Sioux Falls SD
  '581': [46.88, -96.79], // Fargo ND
  '591': [45.78, -108.50], // Billings MT
  '606': [41.88, -87.63], // Chicago IL
  '631': [38.63, -90.20], // St. Louis MO
  '641': [39.10, -94.58], // Kansas City MO
  '672': [37.69, -97.34], // Wichita KS
  '681': [41.26, -95.93], // Omaha NE
  '701': [29.95, -90.07], // New Orleans LA
  '722': [34.75, -92.29], // Little Rock AR
  '731': [35.47, -97.52], // Oklahoma City OK
  '752': [32.78, -96.80], // Dallas TX
  '770': [29.76, -95.37], // Houston TX
  '782': [29.42, -98.49], // San Antonio TX
  '787': [30.27, -97.74], // Austin TX
  '802': [39.74, -104.99], // Denver CO
  '820': [41.14, -104.82], // Cheyenne WY
  '837': [43.62, -116.21], // Boise ID
  '841': [40.76, -111.89], // Salt Lake City UT
  '850': [33.45, -112.07], // Phoenix AZ
  '871': [35.08, -106.65], // Albuquerque NM
  '891': [36.17, -115.14], // Las Vegas NV
  '900': [34.05, -118.24], // Los Angeles CA
  '921': [32.72, -117.16], // San Diego CA
  '941': [37.77, -122.42], // San Francisco CA
  '958': [38.58, -121.49], // Sacramento CA
  '968': [21.31, -157.86], // Honolulu HI
  '972': [45.52, -122.68], // Portland OR
  '981': [47.61, -122.33], // Seattle WA
  '995': [61.22, -149.90], // Anchorage AK
};

// State/1-digit ZIP region centroid fallbacks for any 5-digit US ZIP
const ZIP2_FALLBACK: Array<[number, number, [number, number]]> = [
  [1, 27, [42.1, -71.8]], // New England
  [28, 29, [41.8, -71.4]], // RI
  [30, 89, [41.5, -74.2]], // NH/ME/VT/CT/NJ
  [100, 149, [42.0, -75.5]], // NY
  [150, 196, [40.6, -77.6]], // PA
  [197, 199, [39.2, -75.5]], // DE
  [200, 219, [39.0, -76.8]], // DC/MD
  [220, 246, [37.6, -78.5]], // VA
  [247, 268, [38.6, -80.6]], // WV
  [270, 289, [35.5, -79.4]], // NC
  [290, 299, [33.8, -80.9]], // SC
  [300, 319, [32.7, -83.4]], // GA
  [320, 326, [29.8, -82.4]], // North FL
  [327, 329, [28.3, -81.1]], // East Central FL
  [330, 333, [25.9, -80.2]], // South FL (Miami / Broward)
  [334, 334, [26.7, -80.1]], // Palm Beach
  [335, 338, [27.9, -82.3]], // Tampa / Central-West FL
  [339, 342, [26.8, -82.0]], // Southwest FL
  [344, 347, [28.7, -81.8]], // Central FL
  [349, 349, [27.27, -80.36]], // Port St. Lucie / Treasure Coast
  [350, 369, [32.8, -86.8]], // AL
  [370, 385, [35.8, -86.4]], // TN
  [386, 397, [32.7, -89.7]], // MS
  [400, 427, [37.6, -85.3]], // KY
  [430, 459, [40.3, -82.8]], // OH
  [460, 479, [39.9, -86.2]], // IN
  [480, 499, [43.2, -84.6]], // MI
  [500, 528, [41.9, -93.4]], // IA
  [530, 549, [44.2, -89.6]], // WI
  [550, 567, [45.7, -94.3]], // MN
  [570, 577, [44.3, -100.2]], // SD
  [580, 588, [47.4, -100.4]], // ND
  [590, 599, [46.9, -110.4]], // MT
  [600, 629, [40.2, -89.2]], // IL
  [630, 658, [38.4, -92.5]], // MO
  [660, 679, [38.5, -98.0]], // KS
  [680, 693, [41.5, -99.7]], // NE
  [700, 714, [31.1, -92.0]], // LA
  [716, 729, [34.9, -92.4]], // AR
  [730, 749, [35.5, -97.5]], // OK
  [750, 799, [31.5, -98.5]], // TX
  [800, 816, [39.1, -105.5]], // CO
  [820, 831, [42.8, -107.5]], // WY
  [832, 838, [44.2, -114.5]], // ID
  [840, 847, [39.4, -111.7]], // UT
  [850, 865, [34.2, -111.7]], // AZ
  [870, 884, [34.4, -106.0]], // NM
  [889, 898, [38.8, -117.0]], // NV
  [900, 961, [36.7, -119.8]], // CA
  [967, 968, [21.3, -157.8]], // HI
  [970, 979, [44.0, -120.6]], // OR
  [980, 994, [47.4, -120.5]], // WA
  [995, 999, [63.5, -152.0]], // AK
];

function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function lookupUsZipCoords(zip5: string): [number, number] | null {
  const prefix3Str = zip5.slice(0, 3);
  if (ZIP3_COORDS[prefix3Str]) {
    return ZIP3_COORDS[prefix3Str];
  }
  const prefix3Num = Number(prefix3Str);
  if (Number.isNaN(prefix3Num)) return null;
  for (const [min, max, coords] of ZIP2_FALLBACK) {
    if (prefix3Num >= min && prefix3Num <= max) {
      return coords;
    }
  }
  return [39.5, -98.35]; // Geographic center fallback
}

function isUsCountry(country: string): boolean {
  const c = country.trim().toLowerCase();
  return (
    c === '' ||
    c === 'us' ||
    c === 'usa' ||
    c === 'united states' ||
    c === 'united states of america'
  );
}

export function calculateShippingEstimate(
  input: ShippingEstimateInput
): ShippingEstimateResult {
  const weightGrams = calculateOrderWeightGrams(input.items);
  const weightOz = Number((weightGrams / 28.3495).toFixed(1));

  if (weightGrams === 0) {
    return {
      ready: false,
      isInternational: false,
      distanceMiles: 0,
      weightGrams: 0,
      weightOz: 0,
      shippingUsd: 0,
      zoneLabel: 'Empty bag',
    };
  }

  const trimmedZip = input.postalCode.trim();
  const us = isUsCountry(input.country);

  if (us) {
    const zipMatch = trimmedZip.match(/^(\d{5})(?:-\d{4})?$/);
    if (!zipMatch) {
      return {
        ready: false,
        isInternational: false,
        distanceMiles: 0,
        weightGrams,
        weightOz,
        shippingUsd: 0,
        zoneLabel: 'Enter 5-digit US ZIP',
      };
    }

    const zip5 = zipMatch[1];
    const coords = lookupUsZipCoords(zip5);
    let distanceMiles = coords
      ? haversineMiles(ORIGIN_LAT, ORIGIN_LNG, coords[0], coords[1])
      : 1000;

    // Slight intra-prefix variation so nearby Treasure Coast ZIPs show ~5-15 mi
    if (zip5.startsWith('349')) {
      distanceMiles = Math.max(5, Math.abs(Number(zip5) - 34952));
    } else if (distanceMiles < 25) {
      distanceMiles = 25;
    }

    // Domestic ground parcel formula from PSL, FL:
    // Base ($3.75) + Distance ($0.0026/mi) + Weight ($0.24/oz)
    const rawCost = 3.75 + distanceMiles * 0.0026 + weightOz * 0.24;
    const shippingUsd = Number(rawCost.toFixed(2));

    const zoneLabel =
      distanceMiles <= 150
        ? 'Local / Florida'
        : distanceMiles <= 600
          ? 'Southeast'
          : distanceMiles <= 1400
            ? 'Mid-Country'
            : 'Cross-Country';

    return {
      ready: true,
      isInternational: false,
      distanceMiles,
      weightGrams,
      weightOz,
      shippingUsd,
      zoneLabel,
    };
  }

  // International estimate by region + weight
  if (trimmedZip.length < 3) {
    return {
      ready: false,
      isInternational: true,
      distanceMiles: 0,
      weightGrams,
      weightOz,
      shippingUsd: 0,
      zoneLabel: 'Enter postal code',
    };
  }

  const countryLower = input.country.trim().toLowerCase();
  let intlMiles = 4800;
  if (countryLower.includes('canada') || countryLower.includes('mexico')) {
    intlMiles = 1400;
  } else if (
    countryLower.includes('uk') ||
    countryLower.includes('united kingdom') ||
    countryLower.includes('france') ||
    countryLower.includes('germany') ||
    countryLower.includes('spain') ||
    countryLower.includes('italy') ||
    countryLower.includes('europe')
  ) {
    intlMiles = 4400;
  } else if (
    countryLower.includes('australia') ||
    countryLower.includes('japan') ||
    countryLower.includes('new zealand')
  ) {
    intlMiles = 8500;
  }

  const rawIntl = 12.5 + intlMiles * 0.0018 + weightOz * 0.45;
  return {
    ready: true,
    isInternational: true,
    distanceMiles: intlMiles,
    weightGrams,
    weightOz,
    shippingUsd: Number(rawIntl.toFixed(2)),
    zoneLabel: 'International',
  };
}
