import type { AffiliateConfig } from "./config.js";

export interface AffiliateBookingLinks {
  travelpayouts: {
    provider: "aviasales" | "hotellook";
    url: string;
    marker: string | null;
    subId: string | null;
    payoutRail: "paypal_or_bank";
    tracked: boolean;
  };
  travala: {
    provider: "travala";
    url: string;
    ref: string | null;
    subId: string | null;
    payoutRail: "crypto_usdc_ava";
    tracked: boolean;
  };
  agentAttribution: {
    referrerWallet: string | null;
    subId: string | null;
    cashbackEligible: boolean;
  };
}

/**
 * Sanitizes an agent's referrerWallet (e.g., 0x... EVM address or alphanumeric slug)
 * into a safe affiliate sub_id parameter.
 */
export function sanitizeSubId(referrerWallet?: string | null): string | null {
  if (!referrerWallet) return null;
  const cleaned = referrerWallet.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Formats YYYY-MM-DD into DDMM for Aviasales search URLs.
 */
function toAviasalesDdMm(isoDate?: string): string {
  if (!isoDate) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return "";
  return `${match[3]}${match[2]}`;
}

export interface FlightLinkParams {
  origin: string;
  destination: string;
  departDate?: string;
  returnDate?: string;
  adults?: number;
  referrerWallet?: string;
  aviasalesDirectLink?: string;
}

export function buildFlightAffiliateLinks(
  params: FlightLinkParams,
  affiliate: AffiliateConfig
): AffiliateBookingLinks {
  const origin = params.origin.trim().toUpperCase();
  const destination = params.destination.trim().toUpperCase();
  const adults = Math.max(1, Math.min(9, params.adults ?? 1));
  const subId = sanitizeSubId(params.referrerWallet);
  const marker = affiliate.travelpayoutsMarker;
  const travalaRef = affiliate.travalaRefId;

  // 1. Travelpayouts / Aviasales deep-link
  const depDdMm = toAviasalesDdMm(params.departDate);
  const retDdMm = toAviasalesDdMm(params.returnDate);
  const routeSegment = depDdMm
    ? `${origin}${depDdMm}${destination}${retDdMm}${adults}`
    : `${origin}${destination}${adults}`;

  const aviasalesUrl =
    params.aviasalesDirectLink && params.aviasalesDirectLink.startsWith("/")
      ? new URL(params.aviasalesDirectLink, "https://www.aviasales.com")
      : new URL(`https://www.aviasales.com/search/${routeSegment}`);
  if (marker) {
    aviasalesUrl.searchParams.set("marker", marker);
  }
  if (subId) {
    aviasalesUrl.searchParams.set("sub_id", subId);
  }

  // 2. Travala.com crypto-native flight deep-link
  const travalaUrl = new URL("https://www.travala.com/flights");
  travalaUrl.searchParams.set("from", origin);
  travalaUrl.searchParams.set("to", destination);
  if (params.departDate) {
    travalaUrl.searchParams.set("departureDate", params.departDate);
  }
  if (params.returnDate) {
    travalaUrl.searchParams.set("returnDate", params.returnDate);
  }
  travalaUrl.searchParams.set("adults", String(adults));
  if (travalaRef) {
    travalaUrl.searchParams.set("ref", travalaRef);
  }
  if (subId) {
    travalaUrl.searchParams.set("sub_id", subId);
  }

  return {
    travelpayouts: {
      provider: "aviasales",
      url: aviasalesUrl.toString(),
      marker,
      subId,
      payoutRail: "paypal_or_bank",
      tracked: Boolean(marker),
    },
    travala: {
      provider: "travala",
      url: travalaUrl.toString(),
      ref: travalaRef,
      subId,
      payoutRail: "crypto_usdc_ava",
      tracked: Boolean(travalaRef),
    },
    agentAttribution: {
      referrerWallet: params.referrerWallet?.trim() || null,
      subId,
      cashbackEligible: Boolean(subId),
    },
  };
}

export interface HotelLinkParams {
  cityOrIata: string;
  hotelName?: string;
  hotelId?: string | number;
  checkIn: string;
  checkOut: string;
  guests?: number;
  referrerWallet?: string;
}

export function buildHotelAffiliateLinks(
  params: HotelLinkParams,
  affiliate: AffiliateConfig
): AffiliateBookingLinks {
  const destination = params.cityOrIata.trim();
  const guests = Math.max(1, Math.min(10, params.guests ?? 2));
  const subId = sanitizeSubId(params.referrerWallet);
  const marker = affiliate.travelpayoutsMarker;
  const travalaRef = affiliate.travalaRefId;

  // 1. Travelpayouts / Hotellook deep-link
  const hotellookUrl = new URL("https://search.hotellook.com/hotels");
  hotellookUrl.searchParams.set("destination", destination);
  if (params.hotelId !== undefined && /^\d+$/.test(String(params.hotelId))) {
    hotellookUrl.searchParams.set("hotelId", String(params.hotelId));
  }
  hotellookUrl.searchParams.set("checkIn", params.checkIn);
  hotellookUrl.searchParams.set("checkOut", params.checkOut);
  hotellookUrl.searchParams.set("adults", String(guests));
  if (marker) {
    hotellookUrl.searchParams.set("marker", marker);
  }
  if (subId) {
    hotellookUrl.searchParams.set("sub_id", subId);
  }

  // 2. Travala.com crypto-native hotel deep-link
  const travalaUrl = new URL("https://www.travala.com/search");
  travalaUrl.searchParams.set(
    "place",
    params.hotelName ? `${params.hotelName}, ${destination}` : destination
  );
  travalaUrl.searchParams.set("check_in", params.checkIn);
  travalaUrl.searchParams.set("check_out", params.checkOut);
  travalaUrl.searchParams.set("r1", String(guests));
  if (travalaRef) {
    travalaUrl.searchParams.set("ref", travalaRef);
  }
  if (subId) {
    travalaUrl.searchParams.set("sub_id", subId);
  }

  return {
    travelpayouts: {
      provider: "hotellook",
      url: hotellookUrl.toString(),
      marker,
      subId,
      payoutRail: "paypal_or_bank",
      tracked: Boolean(marker),
    },
    travala: {
      provider: "travala",
      url: travalaUrl.toString(),
      ref: travalaRef,
      subId,
      payoutRail: "crypto_usdc_ava",
      tracked: Boolean(travalaRef),
    },
    agentAttribution: {
      referrerWallet: params.referrerWallet?.trim() || null,
      subId,
      cashbackEligible: Boolean(subId),
    },
  };
}
