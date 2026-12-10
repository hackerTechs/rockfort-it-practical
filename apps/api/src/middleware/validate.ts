import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

type Source = 'body' | 'query' | 'params';

/**
 * Validate and COERCE a request part against a zod schema. On success the parsed
 * (typed, defaulted) value replaces the raw input so handlers read clean data.
 */
export const validate =
  (schema: ZodTypeAny, source: Source = 'body') =>
  (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(result.error);
      return;
    }
    // query is a getter-only on some Express setups; assign defensively.
    if (source === 'query') {
      Object.defineProperty(req, 'query', { value: result.data, configurable: true });
    } else {
      req[source] = result.data;
    }
    next();
  };
