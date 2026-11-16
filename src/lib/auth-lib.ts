import { ROLE_PERMISSION_ENUM } from '~/repositories/domain/role.schema.js';
import RoleRepository from '~/repositories/role.repository.js';
import { NekoError } from '~/services/exception.service.js';
import SessionService from '~/services/SessionService.js';
import env from '~/utils/env.js';



/** 
 * Ensure that provided token is a valid API key
 * 
 * @returns whether valid
 * @throws auth:api_key_invalid if key invalid
 */
export async function ensureValidAPIKey(token: string): Promise<boolean> {
  const isMatched = env('API_KEY_SK') === token;
  if (!isMatched) throw new NekoError('auth:api_key_invalid', `API key is invalid`);

  return isMatched;
}



export type EUAPermissionCompareType = 'any' | 'all'

/** 
 * Ensure that user is authorized and has valid session
 * 
 * @returns user object & permissions
 */
export async function ensureUserAuthorization(token: string, requiredPermissions?: ROLE_PERMISSION_ENUM[], args?: {
  permissionCompareMode?: EUAPermissionCompareType
}) {
  const sessionRepo = new SessionService();
  const session = await sessionRepo.parse(token);

  const permissions = await RoleRepository.getPermissions(sessionRepo.document.roles);

  if (requiredPermissions?.length) {
    const compare = args?.permissionCompareMode ?? 'any';

    if (compare === 'all' && !hasAllPermissions(permissions, requiredPermissions)) throw new NekoError('sys:action_prevented', `You do not have all required permissions to do this`);
    if (compare === 'any' && !hasAnyPermission(permissions, requiredPermissions)) throw new NekoError('sys:action_prevented', `You do not have any of required permissions to do this`);
  }



  return {
    permissions,
    user: session.user,
    sessionId: session.sessionId,
  };
}



/** Requires user to have any of required permissions */
export function hasAnyPermission(userPermissions: ROLE_PERMISSION_ENUM[], requiredPermissions: ROLE_PERMISSION_ENUM[]): boolean {
  // Ignore checks for absolute users
  if (userPermissions.includes(ROLE_PERMISSION_ENUM.enum.ABSOLUTE)) return true;

  return requiredPermissions.some(permission => userPermissions.includes(permission));
}



/** Requires user to have each required permissions */
export function hasAllPermissions(userPermissions: ROLE_PERMISSION_ENUM[], requiredPermissions: ROLE_PERMISSION_ENUM[]): boolean {
  // Ignore checks for absolute users
  if (userPermissions.includes(ROLE_PERMISSION_ENUM.enum.ABSOLUTE)) return true;

  return requiredPermissions.every(permission => userPermissions.includes(permission));
}