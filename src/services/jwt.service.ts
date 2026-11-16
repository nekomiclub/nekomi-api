import jwt, { JwtPayload } from 'jsonwebtoken';
import z, { ZodType } from 'zod';

import conf from '~/conf.js';
import DTS from '~/services/dts.service.js';
import env from '~/utils/env.js';

import { NekoError } from './exceptions.service.js';



export type JWTPayloadType<T = object> = {
  data: T
  payload: JwtPayload
  verified: boolean
}



export enum TOKEN_SIGN_METHOD {
  USER_SESSION_TOKEN = 'user:session_token'
}



const JWTPayloadSchema = z.object({
  iss: z.string().optional(),
  sub: z.string().optional(),
  aud: z.string().array().optional(),
  exp: z.number().optional(),
  nbf: z.number().optional(),
  iat: z.number().optional(),
  jti: z.string().optional(),
});



class JwtServiceClass {
  /** Sign token with method */
  sign<T extends object>(method: TOKEN_SIGN_METHOD, payload: T): string {
    if (method === TOKEN_SIGN_METHOD.USER_SESSION_TOKEN) {
      return jwt.sign(payload, env('USER_SESSION_SK'), {
        expiresIn: conf.variables.SESSION_COOKIE_MAX_AGE_MS / 1000
      });
    }

    throw new NekoError('sys:type_invalid', `JWT sign method (${method}) is invalid`);
  }



  /** Decode and parse token */
  parse<T = object>(token: string, method: TOKEN_SIGN_METHOD, schema?: ZodType): JWTPayloadType<T> {
    const { data: payload, payload: headers } = this.decode<T>(token, schema);
    const verified = this.verify(token, method);

    return {
      data: payload,
      payload: headers,
      verified
    };
  }



  /** Decode token */
  decode<T = object>(token: string, schema?: ZodType): {
    data: T,
    payload: JwtPayload
  } {
    try {
      const payload = (jwt.decode(token) ?? {}) as JwtPayload & T;
      if (schema) JWTPayloadSchema.extend(schema).parse(payload);

      return {
        data: DTS.excludeKeys(payload, Object.keys(JWTPayloadSchema.shape)),
        payload: JWTPayloadSchema.parse(payload)
      };
    } catch (e) {
      throw new NekoError(`sys:invalid_payload`, `JWT token data is invalid`);
    }
  }



  /** 
   * Verify token with method
   * 
   * @returns whether verified
   */
  verify(token: string, method: TOKEN_SIGN_METHOD): boolean {
    try {
      if (method === TOKEN_SIGN_METHOD.USER_SESSION_TOKEN) return Boolean(jwt.verify(token, env('USER_SESSION_SK')));

      return false;
    } catch (e) {
      return false;
    }
  }
}



const JwtService = new JwtServiceClass();

export default JwtService;