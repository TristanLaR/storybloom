// Lulu's Print API product sheet, square premium colour, 80 lb coated white,
// case wrap with matte lamination. Keep supplier rates separate from retail.
export const hardcover = {
  id: "0850X0850.FC.PRE.CW.080CW444.MXX",
  trim: 8.5,
  bleed: 0.125,
  minPages: 24,
  maxPages: 800,
  maxCopies: 10,
  baseCents: 1098,
  // USD 0.2148 per page. Hundredths of a cent avoid floating-point totals.
  pageHundredths: 2148,
} as const;

export function printItem(pageCount: number, quantity: number) {
  if (
    !Number.isInteger(pageCount) ||
    pageCount < hardcover.minPages ||
    pageCount > hardcover.maxPages
  )
    throw new Error("This hardcover requires 24 to 800 interior pages.");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > hardcover.maxCopies)
    throw new Error("Choose 1 to 10 copies.");
  return { pod_package_id: hardcover.id, page_count: pageCount, quantity };
}

export function printEstimate(pageCount: number, quantity: number) {
  printItem(pageCount, quantity);
  return Math.round(
    ((hardcover.baseCents * 100 + hardcover.pageHundredths * pageCount) * quantity) / 100,
  );
}

// Sandbox quotes use fixed public landmarks. No recipient details go to the printer.
export const destinations = [
  {
    label: "Washington, DC · US",
    city: "Washington",
    country: "US",
    state: "DC",
    postcode: "20540",
    street1: "101 Independence Ave SE",
  },
  {
    label: "Toronto, ON · Canada",
    city: "Toronto",
    country: "CA",
    state: "ON",
    postcode: "M5H 2N2",
    street1: "100 Queen St W",
  },
  {
    label: "London · UK",
    city: "London",
    country: "GB",
    state: "",
    postcode: "NW1 2DB",
    street1: "96 Euston Road",
  },
];

export const shippingLabels: Record<string, string> = {
  MAIL: "Standard mail",
  PRIORITY_MAIL: "Priority mail",
  GROUND: "Ground",
  GROUND_HD: "Home delivery",
  GROUND_BUS: "Business delivery",
  EXPEDITED: "Expedited",
  EXPRESS: "Express",
};

export type ShippingAddress = {
  name: string;
  street1: string;
  street2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
};

export function testAddress(index: number): ShippingAddress {
  const place = destinations[index];
  if (!Number.isInteger(index) || !place) throw new Error("Select a sample destination.");
  return {
    name: "StoryBloom Test",
    street1: place.street1,
    city: place.city,
    state: place.state,
    postalCode: place.postcode,
    country: place.country,
    phone: "+12025550123",
  };
}

export function luluAddress(a: ShippingAddress) {
  if (
    !a.name.trim() ||
    !a.street1.trim() ||
    !a.city.trim() ||
    !a.postalCode.trim() ||
    !/^[A-Z]{2}$/.test(a.country) ||
    !a.phone ||
    !/^\+?[\d\s\-./()]{8,20}$/.test(a.phone)
  )
    throw new Error("Incomplete shipping address.");
  return {
    name: a.name,
    street1: a.street1,
    street2: a.street2 || undefined,
    city: a.city,
    state_code: a.state || undefined,
    country_code: a.country,
    postcode: a.postalCode,
    phone_number: a.phone,
  };
}

export function shippingLevel(level: string) {
  if (!Object.prototype.hasOwnProperty.call(shippingLabels, level))
    throw new Error("Unknown shipping method.");
  return level;
}
