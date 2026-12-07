import { Global, Injectable, Module, type OnModuleDestroy } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import { Prisma, PrismaClient } from '../generated/prisma/client.js'
import { config } from '../config.js'

export type Tx = Prisma.TransactionClient

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
      // Quoting a 30-product request is ~65 round trips; the 5s default is too tight for a remote database.
      transactionOptions: { maxWait: 5_000, timeout: 20_000 },
    })
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
