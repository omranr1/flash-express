import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { Role } from '../generated/prisma/client.js'
import type { CookieOptions, Request, Response } from 'express'
import { isProduction } from '../config.js'
import { PrismaService } from '../prisma/prisma.service.js'

/**
 * Customers and admins use separate cookies so being signed in to the
 * dashboard and the customer app on the same machine never collide.
 */
export const SESSIONS = {
  CUSTOMER: { cookie: 'fx_customer', maxAgeMs: 30 * 24 * 60 * 60 * 1000 },
  ADMIN: { cookie: 'fx_admin', maxAgeMs: 12 * 60 * 60 * 1000 },
} as const satisfies Record<Role, { cookie: string; maxAgeMs: number }>

type TokenPayload = { sub: string; role: Role; v: number }

export type SessionUser = { id: string; name: string; phone: string; role: Role }
export type AuthedRequest = Request & { user: SessionUser }

const cookieOptions = (maxAge?: number): CookieOptions => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
  ...(maxAge ? { maxAge } : {}),
})

@Injectable()
export class SessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async issue(response: Response, user: { id: string; role: Role; tokenVersion: number }) {
    const session = SESSIONS[user.role]
    const payload: TokenPayload = { sub: user.id, role: user.role, v: user.tokenVersion }
    const token = await this.jwt.signAsync(payload, { expiresIn: Math.floor(session.maxAgeMs / 1000) })
    response.cookie(session.cookie, token, cookieOptions(session.maxAgeMs))
  }

  clear(response: Response, role: Role) {
    response.clearCookie(SESSIONS[role].cookie, cookieOptions())
  }

  /** Resolves the signed-in user for a role, or null. Checks the account is still active and the token not revoked. */
  async resolve(request: Request, role: Role): Promise<SessionUser | null> {
    const token = request.cookies?.[SESSIONS[role].cookie] as string | undefined
    if (!token) return null
    let payload: TokenPayload
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token)
    } catch {
      return null
    }
    if (payload.role !== role) return null
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, phone: true, role: true, isActive: true, tokenVersion: true },
    })
    if (!user || !user.isActive || user.role !== role || user.tokenVersion !== payload.v) return null
    return { id: user.id, name: user.name, phone: user.phone, role: user.role }
  }
}

@Injectable()
abstract class RoleGuard implements CanActivate {
  protected abstract readonly role: Role
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthedRequest>()
    const user = await this.sessions.resolve(request, this.role)
    if (!user) throw new UnauthorizedException({ message: 'انتهت الجلسة، سجّل الدخول من جديد' })
    if (user.role !== this.role) throw new ForbiddenException({ message: 'ليس لديك صلاحية' })
    request.user = user
    return true
  }
}

@Injectable()
export class CustomerGuard extends RoleGuard {
  protected readonly role = 'CUSTOMER' as const
}

@Injectable()
export class AdminGuard extends RoleGuard {
  protected readonly role = 'ADMIN' as const
}

/** The signed-in user (set by CustomerGuard / AdminGuard). */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): SessionUser => context.switchToHttp().getRequest<AuthedRequest>().user,
)
