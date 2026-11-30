import ms from 'ms';
import z from 'zod';

import conf, { isDevelopment } from '~/conf.js';
import { UserSession } from '~/repositories/domain/user.schema.js';
import { UserCollectionClass } from '~/repositories/user.repository.js';
import { NekoError } from '~/services/exception.service.js';
import JwtService, { TOKEN_SIGN_METHOD } from '~/services/jwt.service.js';
import Logger from '~/services/logger.service.js';
import { registry } from '~/services/openapi/registry.js';
import { createNanoId, createUserSessionId } from '~/utils/create-id.js';
import { calcISO, getUTC } from '~/utils/utils.js';



type ICreateSessionArgs = {
  is_limited?: boolean
}



export enum AUTH_METHOD {
  GOOGLE = 'provider:google'
}

registry.register('AUTH_METHOD_ENUM', z.nativeEnum(AUTH_METHOD));



export const UserSessionTokenSchema = z.object({
  token_id: z.string().nonempty(),
  user_id: z.string().nonempty(),
  session_id: z.string().nonempty(),
});



export type SessionTokenType = z.infer<typeof UserSessionTokenSchema>

const REVALIDATE_TIMEOUT_MS = ms('1m');



export default class SessionServiceClass extends UserCollectionClass {
  protected RepositoryName = 'SessionService';

  private lastRevalidatedAt: string | undefined;



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.updated_at = getUTC().ISO;

    // Revalidate sessions
    await this.revalidate();
    await this._save();

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }



  /** Create new session */
  async create(args: ICreateSessionArgs) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const session: UserSession = {
      id: createUserSessionId(),
      is_limited: args.is_limited ?? true,
      created_at: getUTC().ISO,
      expires_at: getUTC(getUTC().timestamp + conf.variables.SESSION_LIFETIME_MS).ISO,
    };

    const token = JwtService.sign<SessionTokenType>(TOKEN_SIGN_METHOD.USER_SESSION_TOKEN, {
      token_id: createNanoId(),
      user_id: this._doc.id,
      session_id: session.id,
    });



    this._doc.sessions.push(session);

    Logger.verbose(`[${this.RepositoryName}]: New session was open. [userId=${this._doc.id};sessionId=${session.id}]`);

    return {
      token,
      session
    };
  }



  /** 
   * Revalidate each session, ensure that they are not expired & handle limitations
   * 
   * @param sessionId Will continue session expired at if specified
   */
  async revalidate(sessionId?: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Debounce revalidations
    if (this.lastRevalidatedAt && calcISO(this.lastRevalidatedAt, REVALIDATE_TIMEOUT_MS) > getUTC().timestamp) return;



    // Revalidate sessions
    const sessions: UserSession[] = [];

    this._doc.sessions.forEach(el => {
      // Delete session if it has expired
      if (getUTC().timestamp > calcISO(el.expires_at)) {
        if (isDevelopment) Logger.verbose(`[SessionService]: Session removed by revalidation (expired). [userId=${this._doc!.id};sessionId=${el.id}]`);

        return;
      }

      // Delete session if max age reached
      if (getUTC().timestamp > calcISO(el.created_at, conf.variables.SESSION_COOKIE_MAX_AGE_MS)) {
        if (isDevelopment) Logger.verbose(`[SessionService]: Session removed by revalidation (max age). [userId=${this._doc!.id};sessionId=${el.id}]`);

        return;
      }

      // Disable limitations if session is not new 
      if (el.is_limited && getUTC().timestamp > calcISO(el.created_at, conf.variables.SESSION_LIMITATION_TIMEOUT_MS)) {
        if (isDevelopment) Logger.verbose(`[SessionService]: Session limitation disabled. [userId=${this._doc!.id};sessionId=${el.id}]`);

        el.is_limited = false;
      }

      sessions.push(el);
    });

    this._doc.sessions = sessions;
    this.lastRevalidatedAt = getUTC().ISO;



    // Continue specified session
    if (sessionId) {
      const session = this._doc.sessions.find(el => el.id === sessionId);
      if (!session) throw new NekoError('auth:session_not_exist', `Session "${sessionId}" is not exist`);

      const newExpires = getUTC(getUTC().timestamp + conf.variables.SESSION_REFRESH_BY_MS).ISO;
      session.expires_at = newExpires;

      if (isDevelopment) Logger.verbose(`[${this.RepositoryName}]: Session continued. [userId=${this._doc.id};till=${newExpires}]`);
    }
  }



  /** 
   * Close target session with current
   * 
   * If current session does not match target, will check if current session is not limited
   */
  async close(currentSessionId: string, targetSessionId?: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const currentSession = this._doc.sessions.find(el => el.id === currentSessionId);
    if (!currentSession) throw new NekoError('auth:session_not_exist', `Session "${currentSessionId}" is not exist`);

    // Throw error if user try to remove not current session in limited mode
    if (targetSessionId !== currentSessionId && currentSession.is_limited) throw new NekoError('auth:session_limited');

    this._doc.sessions = this._doc.sessions.filter(el => el.id !== targetSessionId);

    Logger.verbose(`[${this.RepositoryName}]: Session logged out. [userId=${this._doc.id};targetId=${targetSessionId};currentId=${currentSessionId}]`);
  }



  /** Get user object from sesion token */
  async getSession(token: string) {
    const sessionData = JwtService.parse<SessionTokenType>(token, TOKEN_SIGN_METHOD.USER_SESSION_TOKEN);
    if (!UserSessionTokenSchema.safeParse(sessionData.data).success || !sessionData.verified) throw new NekoError('auth:session_token_invalid');

    await this.init({ id: sessionData.data.user_id });
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const sessionId = sessionData.data.session_id;
    const session = this._doc.sessions.find(el => el.id === sessionId);
    if (!session) throw new NekoError('auth:session_not_exist');



    return {
      user: this.document,
      sessionId
    };
  }
}