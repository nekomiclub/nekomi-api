import { ensureUserAuthorization, ensureValidAPIKey, EUAPermissionCompareType } from '~/lib/auth-lib.js';
import { ROLE_PERMISSION_ENUM } from '~/repositories/domain/role.schema.js';
import Logger from '~/services/logger.service.js';
import { getAPIKey, getAuthorizationToken, getRequestIP, HandleMiddleware, SendResponse } from '~/utils/http-utils.js';
import { getUTC } from '~/utils/utils.js';

import { ErrorResponseSchema } from './exception.service.js';



export type MiddlewareType = 'checkAccess' | 'checkAPIKey';



class MiddlewareClass {
  /** Middleware wrapper for {@link ensureUserAuthorization} */
  CheckAccess = (permissions?: ROLE_PERMISSION_ENUM[], mode?: EUAPermissionCompareType) => HandleMiddleware(async (req, res) => {
    const token = getAuthorizationToken(req);
    const actor = await ensureUserAuthorization(token, permissions, { permissionCompareMode: mode });



    req._nekomi.middlewaresPassed?.push('checkAccess');

    req._nekomi.user = {
      id: actor.user.id,
      sessionId: actor.sessionId,
      permissions: actor.permissions,
    };
  });



  /** Middleware wrapper for {@link ensureValidAPIKey} */
  CheckAPIKey = () => HandleMiddleware(async (req) => {
    const token = getAPIKey(req);
    await ensureValidAPIKey(token);

    req._nekomi.middlewaresPassed?.push('checkAPIKey');
  });



  /** Trace request middleware */
  TraceRequest = () => HandleMiddleware(async (req, res) => {
    const ip = getRequestIP(req.headers) ?? req.ip;

    // Supress healthcheck & docs logging
    if (req.url.match('/healthcheck') || req.url.includes('/docs')) return;

    req._nekomi = {
      middlewaresPassed: []
    };

    Logger.http(`[Request/${ip ?? 'unknown'}]: ${req.method} ${req.url}`);
  });



  /** Handle not found middleware */
  HandleNotFound = () => HandleMiddleware(async (req, res) => {
    return res.status(404).json(SendResponse({
      ok: false,
      message: `Not found`,
      error: `Cannot ${req.method.toUpperCase()} ${req.path}`,
      date: getUTC().ISO
    }, ErrorResponseSchema));
  });
}



export const Middleware = new MiddlewareClass();