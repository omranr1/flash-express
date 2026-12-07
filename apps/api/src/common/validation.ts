import { BadRequestException, type PipeTransform } from '@nestjs/common'
import type { ApiErrorBody } from '@flash/shared'
import type { z } from 'zod'

/** Turns zod issues into the API's error body. */
export function zodErrorBody(error: z.ZodError): ApiErrorBody {
  const issues = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
  return { message: issues[0]?.message ?? 'البيانات غير صحيحة', issues }
}

/** Validates and transforms a request part with a shared zod schema: `@Body(zod(schema))`. */
export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value)
    if (!result.success) throw new BadRequestException(zodErrorBody(result.error))
    return result.data
  }
}

export const zod = <S extends z.ZodType>(schema: S) => new ZodPipe(schema)
