import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common'
import { Prisma } from '../generated/prisma/client.js'
import type { ApiErrorBody } from '@flash/shared'
import type { Response } from 'express'

/** Business-rule violation the customer or admin can act on (HTTP 409). */
export class DomainError extends HttpException {
  constructor(message: string) {
    super({ message } satisfies ApiErrorBody, HttpStatus.CONFLICT)
  }
}

export class NotFound extends HttpException {
  constructor(message = 'غير موجود') {
    super({ message } satisfies ApiErrorBody, HttpStatus.NOT_FOUND)
  }
}

/** Every error leaves the API as `{ message, issues? }` with an Arabic message. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('API')

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    const { status, body } = this.toResponse(exception)
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : exception)
    response.status(status).json(body)
  }

  private toResponse(exception: unknown): { status: number; body: ApiErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      const raw = exception.getResponse()
      if (typeof raw === 'object' && raw && 'message' in raw && typeof raw.message === 'string') {
        return { status, body: raw as ApiErrorBody }
      }
      return { status, body: { message: DEFAULT_MESSAGES[status] ?? 'تعذر تنفيذ الطلب' } }
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') return { status: 409, body: { message: 'هذه البيانات مسجلة مسبقاً' } }
      if (exception.code === 'P2025') return { status: 404, body: { message: 'غير موجود' } }
    }
    return { status: 500, body: { message: 'حدث خطأ غير متوقع، حاول مرة أخرى' } }
  }
}

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'البيانات غير صحيحة',
  401: 'سجّل الدخول أولاً',
  403: 'ليس لديك صلاحية',
  404: 'غير موجود',
  413: 'الملف كبير جداً',
  429: 'محاولات كثيرة، انتظر قليلاً ثم حاول مجدداً',
}
