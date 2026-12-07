import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common'
import type { ShippingCompany } from '../generated/prisma/client.js'
import {
  roundLyd,
  shippingCompanySchema,
  type AdminShippingCompanyDto,
  type DecimalLike,
  type ShippingCompanyDto,
} from '@flash/shared'
import type { z } from 'zod'
import { AdminGuard } from '../auth/session.js'
import { DomainError, NotFound } from '../common/errors.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { SettingsService } from '../settings/settings.js'

type Input = z.output<typeof shippingCompanySchema>

const toDto = (c: ShippingCompany, usdToLyd: DecimalLike): ShippingCompanyDto => ({
  id: c.id,
  name: c.name,
  pricePerKgUsd: c.pricePerKgUsd.toFixed(2),
  pricePerKgLyd: roundLyd(c.pricePerKgUsd.times(usdToLyd.toString())).toFixed(2),
  minWeightKg: c.minWeightKg.toString(),
  estimatedDays: c.estimatedDays,
  notes: c.notes,
})

const toData = (input: Input) => ({ ...input, estimatedDays: input.estimatedDays ?? null, notes: input.notes ?? null })

@Controller('shipping-companies')
export class ShippingCompaniesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  async list(): Promise<ShippingCompanyDto[]> {
    const [companies, s] = await Promise.all([
      this.prisma.shippingCompany.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      this.settings.get(),
    ])
    return companies.map((c) => toDto(c, s.usdToLyd))
  }
}

@Controller('admin/shipping-companies')
@UseGuards(AdminGuard)
export class AdminShippingCompaniesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  async list(): Promise<AdminShippingCompanyDto[]> {
    const [companies, s] = await Promise.all([
      this.prisma.shippingCompany.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: { _count: { select: { requests: true } } },
      }),
      this.settings.get(),
    ])
    return companies.map((c) => ({
      ...toDto(c, s.usdToLyd),
      costPerKgUsd: c.costPerKgUsd.toFixed(2),
      isActive: c.isActive,
      requestCount: c._count.requests,
    }))
  }

  @Post()
  async create(@Body(zod(shippingCompanySchema)) body: Input) {
    const last = await this.prisma.shippingCompany.aggregate({ _max: { sortOrder: true } })
    const company = await this.prisma.shippingCompany.create({ data: { ...toData(body), sortOrder: (last._max.sortOrder ?? 0) + 1 } })
    return { id: company.id }
  }

  @Put(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(zod(shippingCompanySchema)) body: Input) {
    await this.prisma.shippingCompany.update({ where: { id }, data: toData(body) })
    return { id }
  }

  /** Companies already used by requests can only be deactivated, never deleted. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const company = await this.prisma.shippingCompany.findUnique({ where: { id }, include: { _count: { select: { requests: true } } } })
    if (!company) throw new NotFound('الشركة غير موجودة')
    if (company._count.requests > 0) throw new DomainError('الشركة مرتبطة بطلبات سابقة، أوقفها بدلاً من حذفها')
    await this.prisma.shippingCompany.delete({ where: { id } })
  }
}
