import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Injectable, Post, Res, UnauthorizedException, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { hash, verify } from '@node-rs/argon2'
import type { Prisma, Role } from '../generated/prisma/client.js'
import { adminLoginSchema, isLibyanPhone, loginSchema, normalizeLibyanPhone, registerSchema, type UserDto } from '@flash/shared'
import type { Response } from 'express'
import type { z } from 'zod'
import { DomainError } from '../common/errors.js'
import { zod } from '../common/validation.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { AdminGuard, CurrentUser, CustomerGuard, SessionService, type SessionUser } from './session.js'

export const hashPassword = (password: string) => hash(password)

/** Compared against when the phone is unknown, so response time does not reveal which numbers exist. */
const DUMMY_HASH = hash('dummy-password-for-timing')

export const MAX_FAILED_LOGINS = 5
const LOCK_MINUTES = 15

const toUserDto = (user: SessionUser): UserDto => ({ id: user.id, name: user.name, phone: user.phone, role: user.role })

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async register(input: z.output<typeof registerSchema>, response: Response): Promise<UserDto> {
    const exists = await this.prisma.user.findUnique({ where: { phone: input.phone }, select: { id: true } })
    if (exists) throw new DomainError('هذا الرقم مسجل مسبقاً، سجّل الدخول بدلاً من ذلك')
    const user = await this.prisma.user.create({
      data: { name: input.name, phone: input.phone, passwordHash: await hashPassword(input.password), wallet: { create: {} } },
    })
    await this.sessions.issue(response, user)
    return toUserDto(user)
  }

  loginCustomer(input: z.output<typeof loginSchema>, response: Response) {
    return this.login({ phone: input.phone }, input.password, 'CUSTOMER', response)
  }

  loginAdmin(input: z.output<typeof adminLoginSchema>, response: Response) {
    const { username } = input
    const where = isLibyanPhone(username) ? { phone: normalizeLibyanPhone(username) } : { username }
    return this.login(where, input.password, 'ADMIN', response)
  }

  /**
   * Besides the per-IP rate limit, each account locks itself after
   * MAX_FAILED_LOGINS wrong passwords, so guessing a password stays
   * impossible even from many IPs (or with a spoofed X-Forwarded-For).
   */
  private async login(where: Prisma.UserWhereUniqueInput, password: string, role: Role, response: Response): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where })
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000)
      throw new HttpException({ message: `محاولات خاطئة كثيرة. حاول بعد ${minutes} دقيقة، أو تواصل مع فلاش` }, HttpStatus.TOO_MANY_REQUESTS)
    }
    const valid = await verify(user?.passwordHash ?? (await DUMMY_HASH), password)
    if (!user || !valid || user.role !== role) {
      if (user) await this.recordFailure(user.id)
      throw new UnauthorizedException({ message: role === 'ADMIN' ? 'اسم المستخدم أو كلمة المرور غير صحيحة' : 'رقم الهاتف أو كلمة المرور غير صحيحة' })
    }
    if (!user.isActive) throw new UnauthorizedException({ message: 'الحساب موقوف، تواصل مع فلاش' })
    if (user.failedLogins > 0) await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } })
    await this.sessions.issue(response, user)
    return toUserDto(user)
  }

  private async recordFailure(userId: string) {
    const { failedLogins } = await this.prisma.user.update({ where: { id: userId }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } })
    if (failedLogins >= MAX_FAILED_LOGINS) {
      await this.prisma.user.update({ where: { id: userId }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } })
    }
  }
}

@Controller('auth')
export class CustomerAuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@Body(zod(registerSchema)) body: z.output<typeof registerSchema>, @Res({ passthrough: true }) res: Response) {
    return this.auth.register(body, res)
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  login(@Body(zod(loginSchema)) body: z.output<typeof loginSchema>, @Res({ passthrough: true }) res: Response) {
    return this.auth.loginCustomer(body, res)
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    this.sessions.clear(res, 'CUSTOMER')
  }

  @Get('me')
  @UseGuards(CustomerGuard)
  me(@CurrentUser() user: SessionUser) {
    return toUserDto(user)
  }
}

@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body(zod(adminLoginSchema)) body: z.output<typeof adminLoginSchema>, @Res({ passthrough: true }) res: Response) {
    return this.auth.loginAdmin(body, res)
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    this.sessions.clear(res, 'ADMIN')
  }

  @Get('me')
  @UseGuards(AdminGuard)
  me(@CurrentUser() user: SessionUser) {
    return toUserDto(user)
  }
}
