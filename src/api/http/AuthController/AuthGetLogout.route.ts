import z from 'zod';

import conf from '~/conf.js';
import { CreateResponseSchema, NekoError } from '~/services/exception.service.js';
import { Middleware } from '~/services/middleware.service.js';
import { registry } from '~/services/openapi/registry.js';
import SessionServiceClass from '~/services/user-session.service.js';
import { getSessionAuth } from '~/utils/auth-utils.js';
import { EndpointMiddlewares, HandleRequest, RequestHeaders, SendResponse } from '~/utils/http-utils.js';



const RequestParamsSchema = z.object({
  sessionId: z.string().nonempty().optional()
});

const ResponseSchema = CreateResponseSchema(z.null());



registry.registerPath({
  method: 'get',
  path: '/auth/logout',
  summary: 'Logout authenticated session',
  tags: ['Auth Router'],
  responses: {
    200: {
      description: 'Logged out',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});

registry.registerPath({
  method: 'get',
  path: '/auth/logout/{sessionId}',
  summary: 'Logout session with id',
  tags: ['Auth Router'],
  request: {
    params: RequestParamsSchema.required(),
    headers: RequestHeaders(['api_key'])
  },
  responses: {
    200: {
      description: 'Logged out',
      content: {
        'application/json': {
          schema: ResponseSchema
        }
      }
    }
  }
});



/**
 * Logout session
 */
const endpoint = HandleRequest(async (req, res) => {
  try {
    const { userId, sessionId } = await getSessionAuth(req, res);
    const params = RequestParamsSchema.parse(req.params);

    const repo = new SessionServiceClass();
    await repo.init({ id: userId });

    const targetSessionId = params.sessionId ?? sessionId;



    await repo.close(sessionId, targetSessionId);
    await repo.save();

    if (sessionId === targetSessionId) {
      // Logout current session
      res.clearCookie(conf.variables.SESSION_COOKIE_NAME);

      return res.status(200).json(SendResponse({
        ok: true,
        message: 'Session logged out',
        data: null
      }, ResponseSchema));
    } else {
      // Logout specified session
      return res.status(200).json(SendResponse({
        ok: true,
        message: `Session "${targetSessionId}" logged out`,
        data: null
      }, ResponseSchema));
    }
  } catch (e) {
    res.clearCookie(conf.variables.SESSION_COOKIE_NAME);

    if (e instanceof NekoError && (e.status && e.status < 500)) return res.status(200).json(SendResponse({
      ok: true,
      message: 'Session logged out',
      data: null
    }, ResponseSchema));

    throw e;
  }
}, { middlewares: ['checkAPIKey'] });



export default EndpointMiddlewares([
  Middleware.CheckAPIKey(),
], endpoint);



export const AuthGetLogoutRouteSchemas = {
  RequestParamsSchema,
  ResponseSchema,
};