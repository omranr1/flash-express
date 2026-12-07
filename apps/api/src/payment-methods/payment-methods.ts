import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common'
import type { PaymentMethod } from '../generated/prisma/client.js'
import { paymentMethodSchema, type PaymentMethodDto } from '@flash/shared'
import type { z } from 'zod'
import { AdminGuard, CustomerGuard } from '../auth/session.js'
import { DomainError, NotFound } from '../common/errors.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'

type Input = z.output<typeof paymentMethodSchema>

const toDto = (m: PaymentMethod): PaymentMethodDto => ({ id: m.id, name: m.name, details: m.details, isActive: m.isActive })
const ORDER = [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }]

@Controller('payment-methods')
@UseGuards(CustomerGuard)
export class PaymentMethodsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<PaymentMethodDto[]> {
    return (await this.prisma.paymentMethod.findMany({ where: { isActive: true }, orderBy: ORDER })).map(toDto)
  }
}

@Controller('admin/payment-methods')
@UseGuards(AdminGuard)
export class AdminPaymentMethodsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<PaymentMethodDto[]> {
    return (await this.prisma.paymentMethod.findMany({ orderBy: ORDER })).map(toDto)
  }

  @Post()
  async create(@Body(zod(paymentMethodSchema)) body: Input) {
    const last = await this.prisma.paymentMethod.aggregate({ _max: { sortOrder: true } })
    const method = await this.prisma.paymentMethod.create({ data: { ...body, sortOrder: (last._max.sortOrder ?? 0) + 1 } })
    return { id: method.id }
  }

  @Put(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(zod(paymentMethodSchema)) body: Input) {
    await this.prisma.paymentMethod.update({ where: { id }, data: body })
    return { id }
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const method = await this.prisma.paymentMethod.findUnique({ where: { id }, include: { _count: { select: { topUps: true } } } })
    if (!method) throw new NotFound('الطريقة غير موجودة')
    if (method._count.topUps > 0) throw new DomainError('هذه الطريقة استُخدمت في عمليات سابقة، أوقفها بدلاً من حذفها')
    await this.prisma.paymentMethod.delete({ where: { id } })
  }
}
