import { Injectable } from '@nestjs/common'
import { Prisma, type WalletTxType } from '../generated/prisma/client.js'
import type { WalletTxDto } from '@flash/shared'
import { DomainError } from '../common/errors.js'
import type { Tx } from '../prisma/prisma.service.js'

export type LedgerEntry = {
  userId: string
  /** Signed amount in LYD: positive credits the wallet, negative debits it. */
  amount: Prisma.Decimal
  type: WalletTxType
  note?: string | null
  requestId?: string
  topUpId?: string
  actorId?: string
}

/**
 * The only place wallet balances change. Must run inside a transaction.
 * A debit only succeeds if the balance covers it — checked and applied in a
 * single UPDATE, so two concurrent payments can never overdraw the wallet.
 */
@Injectable()
export class Ledger {
  async post(tx: Tx, entry: LedgerEntry) {
    if (entry.amount.isZero()) throw new DomainError('المبلغ لا يمكن أن يكون صفراً')
    const debit = entry.amount.isNegative()
    const updated = await tx.wallet.updateMany({
      where: { userId: entry.userId, ...(debit ? { balance: { gte: entry.amount.abs() } } : {}) },
      data: { balance: { increment: entry.amount } },
    })
    if (updated.count === 0) {
      throw new DomainError(debit ? 'رصيد المحفظة غير كافٍ. اشحن محفظتك ثم حاول مجدداً' : 'المحفظة غير موجودة')
    }
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: entry.userId } })
    return tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: entry.type,
        amount: entry.amount,
        balanceAfter: wallet.balance,
        note: entry.note ?? null,
        requestId: entry.requestId ?? null,
        topUpId: entry.topUpId ?? null,
        actorId: entry.actorId ?? null,
      },
    })
  }
}

export const txInclude = { request: { select: { number: true } } } satisfies Prisma.WalletTransactionInclude

export const toTxDto = (t: Prisma.WalletTransactionGetPayload<{ include: typeof txInclude }>): WalletTxDto => ({
  id: t.id,
  type: t.type,
  amount: t.amount.toFixed(2),
  balanceAfter: t.balanceAfter.toFixed(2),
  note: t.note,
  requestId: t.requestId,
  requestNumber: t.request?.number ?? null,
  createdAt: t.createdAt.toISOString(),
})
