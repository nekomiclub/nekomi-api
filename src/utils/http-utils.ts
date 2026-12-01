import axios from 'axios';
import express from 'express';
import { IncomingHttpHeaders } from 'http';
import z, { ZodObject, ZodType } from 'zod';

import conf, { isProduction } from '~/conf.js';
import { HandleRequestError, NekoError } from '~/services/exception.service.js';
import { MiddlewareType } from '~/services/middleware.service.js';



interface IHandleRequestProps {
  /** Ensure that request was passed throught middlewares, otherwise throw an error */
  middlewares?: MiddlewareType[]
}



/** 
 * Express endpoint handler with build-in error handling
 * Function cannot be async, unlike a callback 
 * 
 * Callback should return response object
 */
export const HandleRequest = (callback: (req: express.Request, res: express.Response) => Promise<express.Response>, props?: IHandleRequestProps) => {
  return async (req: express.Request, res: express.Response) => {
    await HandleRequestError(req, res, async () => {
      // Ensure that each required middleware has been passed
      props?.middlewares?.forEach(mw => {
        if (!req._nekomi.middlewaresPassed.includes(mw)) throw new NekoError(`sys:middleware_required`, `Required middleware "${mw}" is not passed`);
      });

      await callback(req, res);
    });
  };
};



/**
 * Express middleware handler with built-in error handling
 * Function cannot be async, unlike a callback 
 */
export function HandleMiddleware(callback: (req: express.Request, res: express.Response) => any) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    // Proceed to next middleware if request succeeded, otherwise do not
    if (await HandleRequestError(req, res, callback)) return next();
  };
}



const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;

/** Get request IP from HTTP headers */
export function getRequestIP(headers: IncomingHttpHeaders): string | undefined {
  return first(headers['x-client-ip']) ??
    first(headers['cf-connecting-ip']) ??
    first(headers['x-forwarded-for'])?.split(',')[0]?.trim() ??
    undefined;
}



/** 
 * Get authorization token
 * If user passed throught Middleware.CheckAccess() middleware, will retrieve fresh session token
 * 
 * @throws auth:token_miss if session cookie is missing
 */
export function getAuthorizationToken(req: express.Request): string {
  const token = req._nekomi.sessionToken ?? req.headers['authorization']?.replace('Bearer ', '') ?? req.cookies[conf.variables.SESSION_COOKIE_NAME] as string | undefined;
  if (!token) throw new NekoError('auth:token_miss');

  return token;
}



/** 
 * Get API key
 * 
 * @throws auth:api_key_miss if api key header is missing
 */
export function getAPIKey(req: express.Request): string {
  const token = req.header('x-api-key');
  if (!token) throw new NekoError('auth:api_key_miss');

  return token;
}



/** 
 * Set session cookie in response
 */
export function setSessionCookie(token: string, res: express.Response) {
  return res.cookie(conf.variables.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    maxAge: conf.variables.SESSION_COOKIE_MAX_AGE_MS,
    secure: isProduction,
    domain: isProduction ? conf.variables.SESSION_COOKIE_DOMAIN : undefined,
    sameSite: 'lax',
  });
}



/** Axios instance */
export const $http = axios.create({
  timeout: 10000
});



/** Send typed response */
export const SendResponse = <T extends ZodType>(payload: z.infer<T>, schema: T) => payload;



type RequestHeadersGlobalType = 'api_key' | 'weak_api_key' | 'auth' | 'weak_auth'

/** OpenAPI request headers */
export const RequestHeaders = (globals?: RequestHeadersGlobalType[], extend?: ZodObject) => z.object({
  ...(globals?.includes('api_key') && { 'X-API-KEY': z.string().describe('API key') }),
  ...(globals?.includes('weak_api_key') && { 'X-API-KEY': z.string().optional().describe('Optional API key') }),
  ...(globals?.includes('auth') && { 'Authorization': z.string().describe('Bearer xxx') }),
  ...(globals?.includes('weak_auth') && { 'Authorization': z.string().optional().describe('Optional Bearer xxx') }),
});



export const EndpointMiddlewares = (middlewares: express.RequestHandler[], endpoint: express.RequestHandler) => [...middlewares, endpoint];