import { Body, Controller, Get, Injectable, Put, UseGuards } from '@nestjs/common'
import type { Settings } from '../generated/prisma/client.js'
import { settingsSchema, type AdminSettingsDto, type PublicConfigDto } from '@flash/shared'
import type { z } from 'zod'
import { AdminGuard } from '../auth/session.js'
import { zod } from '../common/validation.js'
import { PrismaService, type Tx } from '../prisma/prisma.service.js'
import { DEFAULT_SETTINGS } from './defaults.js'

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns the settings row, creating it with defaults on first use. */
  async get(tx: Tx = this.prisma): Promise<Settings> {
    const existing = await tx.settings.findUnique({ where: { id: 1 } })
    if (existing) return existing
    return tx.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...DEFAULT_SETTINGS } })
  }

  async update(input: z.output<typeof settingsSchema>): Promise<Settings> {
    return this.prisma.settings.upsert({
      where: { id: 1 },
      update: { ...input, supportPhone: input.supportPhone ?? null, chinaWarehouseAddress: input.chinaWarehouseAddress ?? null },
      create: { id: 1, ...input },
    })
  }
}

const toAdminDto = (s: Settings): AdminSettingsDto => ({
  marginPercent: s.marginPercent.toString(),
  minProfitCny: s.minProfitCny.toFixed(2),
  defaultDomesticShippingCny: s.defaultDomesticShippingCny.toFixed(2),
  cnyToLyd: s.cnyToLyd.toString(),
  usdToLyd: s.usdToLyd.toString(),
  quoteValidityHours: s.quoteValidityHours,
  supportPhone: s.supportPhone,
  chinaWarehouseAddress: s.chinaWarehouseAddress,
  terms: s.terms,
  updatedAt: s.updatedAt.toISOString(),
})

@Controller('config')
export class PublicConfigController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  async get(): Promise<PublicConfigDto> {
    const s = await this.settings.get()
    return { supportPhone: s.supportPhone, terms: s.terms, quoteValidityHours: s.quoteValidityHours }
  }
}

@Controller('admin/settings')
@UseGuards(AdminGuard)
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  async get() {
    return toAdminDto(await this.settings.get())
  }

  @Put()
  async update(@Body(zod(settingsSchema)) body: z.output<typeof settingsSchema>) {
    return toAdminDto(await this.settings.update(body))
  }
}
