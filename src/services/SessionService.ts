import ms from 'ms';

import conf, { isDevelopment } from '~/conf.js';
import { asUserSessionId, ISODateString, UserSessionId } from '~/interfaces/BrandedIds.js';
import UserEntity, { UserEntitySession } from '~/repositories/domain/user.schema.js';
import { UserRepositoryClass } from '~/repositories/user.repository.js';
import { SessionTokenSchema, SessionTokenType } from '~/schemas/auth.schema.js';
import { createNanoId, createUserSessionId } from '~/utils/create-id.js';
import { calcISO, getUTC } from '~/utils/utils.js';

import { NekoError } from './ExceptionService.js';
import Logger from './LoggerService.js';
import TokenService, { TOKEN_METHOD } from './TokenService.js';



interface IOpenSessionProps {
  is_limited?: boolean
}

interface IOpenSession {
  token: string
  session: UserEntitySession
}

interface IParseSession {
  user: UserEntity
  sessionId: UserSessionId
}



const REVALIDATE_TIMEOUT_MS = ms('30sec');



export default class SessionService extends UserRepositoryClass {
  revalidatedAt: ISODateString | undefined;



  /**
   * Open new session
   * 
   * @autosave
   * @testing
   */
  async open(props?: IOpenSessionProps): Promise<IOpenSession> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this.revalidate();

    const sessionId = createUserSessionId();

    const session: UserEntitySession = {
      id: sessionId,
      is_limited: props?.is_limited ?? true,
      expires_at: getUTC(getUTC().timestamp + conf.variables.SESSION_LIFETIME_MS).ISO,
      created_at: getUTC().ISO,
    };

    const token = TokenService.sign<SessionTokenType>(TOKEN_METHOD.USER_SESSION_TOKEN, {
      token_id: createNanoId(),
      user_id: this._doc.id,
      session_id: sessionId,
    });

    if (isDevelopment) Logger.verbose(`[${this.RepositoryName}]: New session has been opened. [userId=${this._doc.id};sessionId: ${sessionId}]`);

    this._doc.sessions.push(session);

    await this.save();

    return { token, session };
  }



  /**
   * Refresh session expiration
   * 
   * @autosave
   * @returns new session token
   * @testing
   */
  async refresh(sessionId: string): Promise<string> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this.revalidate();

    const session = this._doc.sessions.find(el => el.id === sessionId);
    if (!session) throw new NekoError('auth:session_not_exist', `Session "${sessionId}" is not exist`);

    const newExpires = getUTC(getUTC().timestamp + conf.variables.SESSION_REFRESH_BY_MS).ISO;

    if (getUTC(newExpires).timestamp > getUTC(session.expires_at).timestamp) {
      session.expires_at = newExpires;

      if (isDevelopment) Logger.verbose(`[${this.RepositoryName}]: Session continued. [userId=${this._doc.id};till=${newExpires}]`);
    }

    await this.save();



    return TokenService.sign<SessionTokenType>(TOKEN_METHOD.USER_SESSION_TOKEN, {
      token_id: createNanoId(),
      user_id: this._doc.id,
      session_id: session.id
    });
  }



  /**
   * Logout session
   * 
   * @testing
   */
  async logout(targetId: string, currentId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this.revalidate();

    const currentSession = this._doc.sessions.find(el => el.id === currentId);
    if (!currentSession) throw new NekoError('auth:session_not_exist', `Session "${currentId}" is not exist`);

    // Reject if user try to remove not current session, while current session is limited
    if (targetId !== currentId && currentSession.is_limited) throw new NekoError('auth:session_limited');

    this._doc.sessions = this._doc.sessions.filter(el => el.id !== targetId);

    if (isDevelopment) Logger.verbose(`[${this.RepositoryName}]: Session logged out. [targetId=${targetId};currentId=${currentId}]`);
  }



  /** 
   * Revalidate user sessions. Purge expired & disable session limitations
   * 
   * @testing
   */
  async revalidate() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Debounce revalidations
    if (this.revalidatedAt && calcISO(this.revalidatedAt, REVALIDATE_TIMEOUT_MS) > getUTC().timestamp) return;

    const sessions: UserEntitySession[] = [];

    this.document?.sessions.forEach(el => {
      // Delete session if it has expired
      if (getUTC().timestamp > calcISO(el.expires_at)) {
        if (isDevelopment) Logger.debug(`[SessionService (DEV)]: Session ${el.id} expired`);

        return;
      }

      // Delete session if max age reached
      if (getUTC().timestamp > calcISO(el.created_at, conf.variables.SESSION_COOKIE_MAX_AGE_MS)) {
        if (isDevelopment) Logger.debug(`[SessionService (DEV)]: Session ${el.id} max age reached`);

        return;
      }

      // Disable limitations if session is not new 
      if (el.is_limited && getUTC().timestamp > calcISO(el.created_at, conf.variables.SESSION_LIMITATION_TIMEOUT_MS)) {
        if (isDevelopment) Logger.debug(`[SessionService (DEV)]: Session ${el.id} limitation disabled`);

        el.is_limited = false;
      }

      sessions.push(el);
    });

    this._doc.sessions = sessions;

    if (isDevelopment) Logger.verbose(`[${this.RepositoryName}]: Sessions revalidated. [userId=${this._doc.id}]`);

    this.revalidatedAt = getUTC().ISO;
  }



  /** 
   * Parse user session
   * Ensure that token and session are valid
   * 
   * @testing
   */
  async parse(token: string): Promise<IParseSession> {
    const sessionData = TokenService.parse<SessionTokenType>(token, TOKEN_METHOD.USER_SESSION_TOKEN);
    if (!SessionTokenSchema.safeParse(sessionData.payload).success || !sessionData.verified) throw new NekoError('auth:session_token_invalid');

    await this.init({ id: sessionData.payload.user_id });
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const sessionId = asUserSessionId(sessionData.payload.session_id);
    const session = this._doc.sessions.find(el => el.id === sessionId);
    if (!session) throw new NekoError('auth:session_not_exist');

    return {
      user: this.document!,
      sessionId
    };
  }
}