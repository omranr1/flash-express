import { Controller, Get, Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { AdminAuthController, AuthService, CustomerAuthController } from './auth/auth.controller.js'
import { AdminGuard, CustomerGuard, SessionService } from './auth/session.js'
import { ApiExceptionFilter } from './common/errors.js'
import { config } from './config.js'
import { AdminCustomersController, AdminDashboardController } from './customers/admin-customers.js'
import { AdminPaymentMethodsController, PaymentMethodsController } from './payment-methods/payment-methods.js'
import { PrismaModule } from './prisma/prisma.service.js'
import { AdminRequestsController, RequestsController } from './requests/requests.controller.js'
import { RequestsService } from './requests/requests.service.js'
import { AdminSettingsController, PublicConfigController, SettingsService } from './settings/settings.js'
import { AdminShippingCompaniesController, ShippingCompaniesController } from './shipping/shipping.js'
import { Ledger } from './wallet/ledger.js'
import { AdminTopUpsController, WalletController } from './wallet/wallet.js'

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { ok: true }
  }
}

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({ secret: config.JWT_SECRET }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
  ],
  controllers: [
    HealthController,
    // customer
    CustomerAuthController,
    PublicConfigController,
    ShippingCompaniesController,
    PaymentMethodsController,
    WalletController,
    RequestsController,
    // admin
    AdminAuthController,
    AdminDashboardController,
    AdminRequestsController,
    AdminTopUpsController,
    AdminCustomersController,
    AdminShippingCompaniesController,
    AdminPaymentMethodsController,
    AdminSettingsController,
  ],
  providers: [
    SessionService,
    CustomerGuard,
    AdminGuard,
    AuthService,
    SettingsService,
    Ledger,
    RequestsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
