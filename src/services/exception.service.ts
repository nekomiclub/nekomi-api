import { AxiosError } from 'axios';
import express from 'express';
import z, { ZodError, ZodType } from 'zod';

import conf, { isDevelopment } from '~/conf.js';
import { zISO } from '~/interfaces/types.js';
import { SendResponse } from '~/utils/http-utils.js';
import { getUTC } from '~/utils/utils.js';

import errorsList from '../../errors_list.json' with {type: 'json'};
import Logger from './logger.service.js';



interface IError {
  status: number
  message: string
}



const httpDescribedStatusList: Record<number, string> = {
  // --- Client Errors (4xx) ---
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  407: 'Proxy Authentication Required',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  411: 'Length Required',
  412: 'Precondition Failed',
  413: 'Payload Too Large',
  414: 'URI Too Long',
  415: 'Unsupported Media Type',
  416: 'Range Not Satisfiable',
  417: 'Expectation Failed',
  418: "I'm a Teapot", // RFC 2324 (Used sometimes for fun/testing)
  421: 'Misdirected Request',
  422: 'Unprocessable Entity',
  423: 'Locked',
  424: 'Failed Dependency',
  425: 'Too Early',
  426: 'Upgrade Required',
  428: 'Precondition Required',
  429: 'Too Many Requests',
  431: 'Request Header Fields Too Large',
  451: 'Unavailable For Legal Reasons',

  // --- Server Errors (5xx) ---
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};



/** Base HTTP response schema */
export const BaseResponseSchema = z.object({
  ok: z.boolean(),
  code: z.string().nullish(),
  message: z.string().describe('Some user-friendly text to describe some error sort'),
}).openapi('BaseResponseSchema');

/** Base HTTP error reponse schema */
export const ErrorResponseSchema = BaseResponseSchema.extend({
  error: z.string().nullish().describe('Verbose error message for debug usage'),
  errors: z.record(z.string(), z.string()).optional().describe('Zod validation issues, where key is path joined with dot and value is joined errors with semicolon'),
  date: zISO,
  requestUrl: z.url().nullish(),
}).openapi('ErrorResponseSchema');



/** Create http response zod schema */
export function CreateResponseSchema<T extends ZodType>(payload: T) {
  return BaseResponseSchema.extend({
    data: payload
  });
}



export class NekoError extends Error {
  readonly status: number;
  readonly code: string;
  readonly error: string;

  constructor(code: keyof typeof errorsList, message?: string) {
    const error = errorsList[code] as IError;

    if (!error) {
      const status = 500;

      super(httpDescribedStatusList[status]);

      this.code = code;
      this.status = status;
      this.error = 'An HTTP error occured while processing this request';

      return;
    }

    const statusMessage = httpDescribedStatusList[error.status] ?? httpDescribedStatusList[500];

    super(statusMessage);

    this.code = code;
    this.status = error.status;
    this.error = message ?? error.message;
  }
}



/** Invoke callback and catch all errors that may occur while callback is running */
export async function HandleRequestError(req: express.Request, res: express.Response, callback: (req: express.Request, res: express.Response) => any | Promise<any>): Promise<boolean> {
  try {
    // Run callback
    await callback(req, res);

    return true;
  } catch (e) {
    const date = getUTC().ISO;

    // ---------------------------------------------------------------------------
    // Handle ErrorConstruction instances
    // ---------------------------------------------------------------------------
    if (e instanceof NekoError) {
      // Remove session cookie if token is invalid
      if (['auth:session_token_invalid', 'auth:session_not_exist'].includes(e.code)) res.clearCookie(conf.variables.SESSION_COOKIE_NAME);

      res.status(e.status ?? 500).json(SendResponse({
        ok: false,
        message: e.message,
        error: e.error,
        code: e.code,
        date,
      }, ErrorResponseSchema));

      return false;
    }



    // ---------------------------------------------------------------------------
    // Handle ZodError instances
    // ---------------------------------------------------------------------------
    if (e instanceof ZodError) {
      if (isDevelopment) console.error(`Validation error`, z.prettifyError(e));

      const errors: Record<string, string> = {};
      e.issues.forEach(el => errors[el.path.join('.')] = el.message);

      res.status(422).json(SendResponse({
        ok: false,
        message: 'Invalid payload',
        code: 'sys:validation_failed',
        errors,
        date,
      }, ErrorResponseSchema));

      return false;
    }



    // ---------------------------------------------------------------------------
    // Handle AxiosError instances
    // ---------------------------------------------------------------------------
    if (e instanceof AxiosError) {
      const status = e.response?.data.status ?? e.status ?? 502;
      const code = e.response?.data.code ?? e.code ?? 'sys:http';
      const error = e.response?.data.message ?? e.message ?? 'Message is not provided';
      const message = `Fetch failed. ${code} - ${error}`;

      let requestUrl = e.config?.baseURL;

      if (code === 'ECONNREFUSED') {
        Logger.error(`[AXIOS]: Connection to ${requestUrl} refused`);

        res.status(503).json(SendResponse({
          ok: false,
          message: 'Connection to third-party service refused',
          error,
          code,
          date,
          requestUrl
        }, ErrorResponseSchema));

        return false;
      } else {
        if (status >= 500) {
          Logger.error(`${message}. URL: ${requestUrl}`);
        } else {
          if (isDevelopment) console.error(message);
        }
      }

      res.status(status).json(SendResponse({
        ok: false,
        message: message,
        code,
        date,
        requestUrl
      }, ErrorResponseSchema));

      return false;
    }



    // ---------------------------------------------------------------------------
    // Handle uncaught instances
    // ---------------------------------------------------------------------------
    Logger.error(`[Uncaught]: Uncaught error occured at HandleRequest`, e);

    res.status(500).json(SendResponse({
      ok: false,
      message: `Something went wrong ...`,
      error: 'Uncaught error occured',
      date
    }, ErrorResponseSchema));

    return false;
  }
}