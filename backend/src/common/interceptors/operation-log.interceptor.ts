import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Observable, tap } from 'rxjs';
import { OperationLog } from '../../database/entities/operation-log.entity';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

/** 记录写操作（POST/PUT/PATCH/DELETE）到操作日志，失败不影响主流程 */
@Injectable()
export class OperationLogInterceptor implements NestInterceptor {
  constructor(private readonly dataSource: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(() => {
        const user: AuthenticatedUser | undefined = req.user;
        const module = context.getClass().name.replace(/Controller$/, '').toLowerCase();
        const path = req.route?.path ?? req.originalUrl;

        this.dataSource
          .getRepository(OperationLog)
          .insert({
            userId: user?.userId ?? null,
            action: `${req.method} ${path}`,
            module,
            ip: req.ip ?? null,
            userAgent: req.headers['user-agent'] ?? null,
          })
          .catch(() => undefined);
      }),
    );
  }
}
