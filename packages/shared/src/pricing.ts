import { Decimal } from 'decimal.js'

/** Anything that can be turned into an exact decimal (Prisma Decimal, string, number). */
export type DecimalLike = Decimal.Value | { toString(): string }

const D = (value: DecimalLike) => new Decimal(typeof value === 'object' && !(value instanceof Decimal) ? value.toString() : value)

/** Libyan dinar amounts are shown with 2 decimals; rounding is half-up. */
export const LYD_DECIMALS = 2

export function roundLyd(value: DecimalLike): Decimal {
  return D(value).toDecimalPlaces(LYD_DECIMALS, Decimal.ROUND_HALF_UP)
}

export type PricingRules = {
  /** Flash profit as a percentage of the products value (e.g. 8 = 8%). */
  marginPercent: DecimalLike
  /** Minimum profit per request, in CNY. */
  minProfitCny: DecimalLike
  /** CNY → LYD exchange rate. */
  cnyToLyd: DecimalLike
}

export type QuoteLine = { unitPriceCny: DecimalLike; quantity: number }
export type QuoteSeller = { domesticShippingCny: DecimalLike }

export type QuoteBreakdown = {
  productsCny: string
  domesticShippingCny: string
  profitCny: string
  totalCny: string
  totalLyd: string
}

/**
 * Price of a buy request:
 *   products   = Σ unit price × quantity
 *   domestic   = Σ one domestic-shipping fee per seller (not per product)
 *   profit     = max(products × margin%, minimum profit)
 *   total LYD  = (products + domestic + profit) × CNY→LYD, rounded to 2 decimals
 */
export function calculateQuote(lines: QuoteLine[], sellers: QuoteSeller[], rules: PricingRules): QuoteBreakdown {
  const products = lines.reduce((sum, line) => sum.plus(D(line.unitPriceCny).times(line.quantity)), new Decimal(0))
  const domestic = sellers.reduce((sum, seller) => sum.plus(D(seller.domesticShippingCny)), new Decimal(0))
  const percentProfit = products.times(D(rules.marginPercent)).dividedBy(100)
  const profit = products.isZero() ? new Decimal(0) : Decimal.max(percentProfit, D(rules.minProfitCny))
  const totalCny = products.plus(domestic).plus(profit)
  return {
    productsCny: products.toFixed(2),
    domesticShippingCny: domestic.toFixed(2),
    profitCny: profit.toFixed(2),
    totalCny: totalCny.toFixed(2),
    totalLyd: roundLyd(totalCny.times(D(rules.cnyToLyd))).toFixed(LYD_DECIMALS),
  }
}

export type ShippingRules = {
  pricePerKgUsd: DecimalLike
  minWeightKg: DecimalLike
  usdToLyd: DecimalLike
}

export type ShippingBreakdown = { chargeableKg: string; totalUsd: string; totalLyd: string }

/** International shipping: max(weight, company minimum) × price per kg × USD→LYD. */
export function calculateShipping(weightKg: DecimalLike, rules: ShippingRules): ShippingBreakdown {
  const chargeable = Decimal.max(D(weightKg), D(rules.minWeightKg))
  const usd = chargeable.times(D(rules.pricePerKgUsd))
  return {
    chargeableKg: chargeable.toFixed(3),
    totalUsd: usd.toFixed(2),
    totalLyd: roundLyd(usd.times(D(rules.usdToLyd))).toFixed(LYD_DECIMALS),
  }
}

/** Formats a LYD amount for display: "1,234.50 د.ل". */
export function formatLyd(value: DecimalLike, withCurrency = true): string {
  const formatted = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    roundLyd(value).toNumber(),
  )
  return withCurrency ? `${formatted} د.ل` : formatted
}

export function formatCny(value: DecimalLike): string {
  return `¥${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(D(value).toNumber())}`
}

export { Decimal }
