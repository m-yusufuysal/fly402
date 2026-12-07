import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type PaymentProtocolHint = "x402-v2" | "x402-v1" | "unpaid-probe";

export type MetricEventType =
  | "402_CHALLENGE"
  | "PAYMENT_FAILED"
  | "PAYMENT_SETTLED"
  | "UPSTREAM_503"
  | "FREE_REQUEST";

export interface MetricEvent {
  timestamp: string;
  type: MetricEventType;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  payer: string | null;
  amountMicroUsdc: number;
  network: string;
  txHash: string | null;
  userAgent: string | null;
  protocolHint?: PaymentProtocolHint;
  hasPaymentHeader?: boolean;
  walletCapableSignal?: boolean;
  walletSignature?: string | null;
  failureReason?: string | null;
  referrerWallet?: string | null;
}

const WALLET_UA_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "x402-fetch", regex: /x402[-_/]?fetch/i },
  { name: "coinbase-agentkit", regex: /agentkit|coinbase/i },
  { name: "openclaw", regex: /openclaw|clawhub/i },
  { name: "mcp-client", regex: /modelcontextprotocol|mcp[-_/]/i },
  { name: "viem", regex: /viem/i },
];

export function detectWalletCapableSignal(userAgent: string | null): string | null {
  if (!userAgent) return null;
  for (const p of WALLET_UA_PATTERNS) {
    if (p.regex.test(userAgent)) return p.name;
  }
  return null;
}

export function extractPayerFromPaymentHeader(headerValue?: string | null): string | null {
  if (!headerValue) return null;
  try {
    const decoded = JSON.parse(Buffer.from(headerValue, "base64").toString("utf8")) as {
      payload?: { authorization?: { from?: string } };
    };
    const from = decoded?.payload?.authorization?.from;
    return typeof from === "string" && from.startsWith("0x") ? from : null;
  } catch {
    return null;
  }
}

export function extractSettlementFromResponseHeader(
  headerValue?: string | number | readonly string[]
): { transaction: string | null; payer: string | null } | null {
  if (typeof headerValue !== "string" || !headerValue) return null;
  try {
    const decoded = JSON.parse(Buffer.from(headerValue, "base64").toString("utf8")) as {
      transaction?: string;
      payer?: string;
    };
    return {
      transaction: typeof decoded.transaction === "string" ? decoded.transaction : null,
      payer: typeof decoded.payer === "string" ? decoded.payer : null,
    };
  } catch {
    return null;
  }
}

export class MetricsTracker {
  private readonly logPath: string | null;
  private totalFreeRequests = 0;
  private total402Challenges = 0;
  private totalPaymentFailures = 0;
  private totalPaidRequests = 0;
  private totalUpstream503 = 0;
  private totalRevenueMicroUsdc = 0;
  private totalLatencyMs = 0;
  private totalMeasuredRequests = 0;

  private readonly failureReasons = new Map<string, number>();
  private readonly protocolHints = new Map<PaymentProtocolHint, number>();
  private readonly walletSignatures = new Map<string, number>();
  private readonly uniquePayers = new Set<string>();
  private readonly endpointCounts = new Map<string, number>();

  // Referrer attribution stats (dual-affiliate + agent USDC cashback)
  private totalAttributedCalls = 0;
  private readonly uniqueReferrerWallets = new Set<string>();
  private readonly referrerByEndpoint = new Map<string, number>();

  constructor(logPath?: string | null) {
    this.logPath = logPath ?? null;
    if (this.logPath) {
      try {
        mkdirSync(dirname(this.logPath), { recursive: true });
      } catch {
        // Ignore directory creation errors in read-only environments
      }
    }
  }

  public record(event: MetricEvent): void {
    this.totalMeasuredRequests += 1;
    this.totalLatencyMs += event.latencyMs;

    if (event.type === "FREE_REQUEST") {
      this.totalFreeRequests += 1;
    } else if (event.type === "402_CHALLENGE") {
      this.total402Challenges += 1;
    } else if (event.type === "PAYMENT_FAILED") {
      this.totalPaymentFailures += 1;
      const reason = event.failureReason || "unknown_payment_error";
      this.failureReasons.set(reason, (this.failureReasons.get(reason) ?? 0) + 1);
    } else if (event.type === "PAYMENT_SETTLED") {
      this.totalPaidRequests += 1;
      this.totalRevenueMicroUsdc += event.amountMicroUsdc;
      if (event.payer) this.uniquePayers.add(event.payer.toLowerCase());
      this.endpointCounts.set(event.path, (this.endpointCounts.get(event.path) ?? 0) + 1);
    } else if (event.type === "UPSTREAM_503") {
      this.totalUpstream503 += 1;
    }

    if (event.protocolHint) {
      this.protocolHints.set(
        event.protocolHint,
        (this.protocolHints.get(event.protocolHint) ?? 0) + 1
      );
    }

    if (event.walletSignature) {
      this.walletSignatures.set(
        event.walletSignature,
        (this.walletSignatures.get(event.walletSignature) ?? 0) + 1
      );
    }

    if (event.referrerWallet && event.type === "PAYMENT_SETTLED") {
      this.totalAttributedCalls += 1;
      this.uniqueReferrerWallets.add(event.referrerWallet.toLowerCase());
      this.referrerByEndpoint.set(
        event.path,
        (this.referrerByEndpoint.get(event.path) ?? 0) + 1
      );
    }

    if (this.logPath) {
      try {
        appendFileSync(this.logPath, `${JSON.stringify(event)}\n`, "utf8");
      } catch {
        // Non-fatal telemetry write error
      }
    }
  }

  public getSummary() {
    const avgLatencyMs =
      this.totalMeasuredRequests > 0
        ? Math.round(this.totalLatencyMs / this.totalMeasuredRequests)
        : 0;
    const totalAttempts =
      this.total402Challenges + this.totalPaymentFailures + this.totalPaidRequests;
    const conversionRate =
      totalAttempts > 0 ? Number((this.totalPaidRequests / totalAttempts).toFixed(4)) : 0;

    return {
      totalFreeRequests: this.totalFreeRequests,
      totalPaidRequests: this.totalPaidRequests,
      totalUpstream503Protected: this.totalUpstream503,
      totalRevenueMicroUsdc: this.totalRevenueMicroUsdc,
      totalRevenueUsd: Number((this.totalRevenueMicroUsdc / 1_000_000).toFixed(6)),
      uniquePayers: this.uniquePayers.size,
      averageLatencyMs: avgLatencyMs,
      paidCallsByEndpoint: Object.fromEntries(this.endpointCounts.entries()),
      forensic402Summary: {
        total402Challenges: this.total402Challenges,
        totalPaymentFailures: this.totalPaymentFailures,
        totalSettledPayments: this.totalPaidRequests,
        paidOnProof503ZeroChargeCount: this.totalUpstream503,
        conversionRate,
        protocolBreakdown: Object.fromEntries(this.protocolHints.entries()),
        failureReasons: Object.fromEntries(this.failureReasons.entries()),
        walletCapableSignals: Object.fromEntries(this.walletSignatures.entries()),
      },
      referrerAttributionStats: {
        totalAttributedPaidCalls: this.totalAttributedCalls,
        uniqueReferrerWallets: this.uniqueReferrerWallets.size,
        attributedCallsByEndpoint: Object.fromEntries(this.referrerByEndpoint.entries()),
      },
    };
  }
}
