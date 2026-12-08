// NoBodyLogging (specs 4.3, NFR-RGPD-02, NFR-RGPD-08): for routes whose body holds list contents
// (imports, guest recommendations). The body is removed from the request before an error reaches
// the global filter, so neither the logs nor Sentry (T-110, which also reads the mark) can see it.
// Use with @UseInterceptors(NoBodyLoggingInterceptor) on the route or the controller.
import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { catchError, throwError } from 'rxjs';
import type { Observable } from 'rxjs';

const NO_BODY_LOGGING = Symbol('noBodyLogging');

interface MarkableRequest {
  body?: unknown;
  [NO_BODY_LOGGING]?: true;
}

/** True for a request whose body must never be logged nor sent to Sentry. */
export const isNoBodyLogging = (request: object): boolean =>
  (request as MarkableRequest)[NO_BODY_LOGGING] === true;

@Injectable()
export class NoBodyLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<MarkableRequest>();
    request[NO_BODY_LOGGING] = true;
    return next.handle().pipe(
      catchError((error: unknown) => {
        delete request.body;
        return throwError(() => error);
      }),
    );
  }
}
