import ms from 'ms';
import z from 'zod';

/* --------------------- */
/* Enums                 */
/* --------------------- */

export const USER_RESTRICTION_ENUM = z.enum({
  BANNED: 'user:banned',
  UPLOAD_AVATAR: 'user:upload_avatar',
  UPLOAD_COVER: 'user:upload_cover',
  USERNAME_CHANGE: 'user:username_change',
}).openapi('USER_RESTRICTION_ENUM');

export const USER_LIB_TYPE_ENUM = z.enum({
  FAVORITE: 'favorite',
  WATCHING: 'watching',
  WATCHED: 'watched',
  DELAYED: 'delayed',
  PLANS: 'plans',
});

/* --------------------- */
/* Session schema        */
/* --------------------- */

export const UserSessionSchema = z.object({
  id: z.string(),

  is_limited: z.boolean(),

  expires_at: z.string(),
  created_at: z.string(),
});

/* --------------------- */
/* Lib schema            */
/* --------------------- */

export const UserLibSchema = z.object({
  id: z.string(),
  type: USER_LIB_TYPE_ENUM.openapi('USER_LIB_TYPE_ENUM'),

  anime_ids: z.string().array(),

  is_public: z.boolean(),
  created_at: z.string(),
}).openapi('UserLib');

/* --------------------- */
/* View progress schema  */
/* --------------------- */

export const UserViewProgressSchema = z.object({
  anime_id: z.string(),
  dubber_id: z.string(),

  episode: z.number(),
  progress: z.number(), // seconds

  updated_at: z.string(),
}).openapi('UserViewProgress');

/* --------------------- */
/* Base schema           */
/* --------------------- */

export const UserSchema = z.object({
  id: z.string(),
  username: z.string(),
  email: z.string().email(),

  avatar: z.string(),
  cover: z.string(),

  roles: z.string().array(),
  libs: UserLibSchema.array(),
  restrictions: USER_RESTRICTION_ENUM.array(),
  sessions: UserSessionSchema.array(),

  /** @deprecated */
  subscriptions: z.string().array(),

  total_viewtime: z.number(),
  view_progress: UserViewProgressSchema.array(),

  /** @deprecated till rework */
  telegram_id: z.number().nullable(),

  /** @deprecated till rework */
  dubber_team_member: z.string().nullable(),

  username_changed_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

/* --------------------- */
/* DTS                   */
/* --------------------- */

export const UserPublicSchema = UserSchema.pick({
  id: true,
  username: true,

  avatar: true,
  cover: true,

  dubber_team_member: true,

  username_changed_at: true,
  created_at: true,
  updated_at: true,
}).openapi('User');

export const UserMinifiedSchema = UserSchema.pick({
  id: true,
  username: true,
  avatar: true,
  cover: true,
}).openapi('UserMinified');

export const UserSearchResultSchema = UserMinifiedSchema.openapi('UserSearchResult');

/* --------------------- */
/* Repository schemas    */
/* --------------------- */

const l = {
  USERNAME_MIN_LENGTH: 6,
  USERNAME_MAX_LENGTH: 32,

  EMAIL_MAX_LENGTH: 64,

  INCREASE_VIEWTIME_MAX_SECONDS: ms('2hour') / 1000,
};

export const UserValidators = {
  limits: l,

  username: z.string().min(l.USERNAME_MIN_LENGTH).max(l.USERNAME_MAX_LENGTH).regex(/^[a-z0-9_.]+$/, 'Username can only contain letters, numbers and underscores'),
  email: z.email().nonempty().max(l.USERNAME_MAX_LENGTH)
};

export const CreateUserSchema = z.object({
  username: UserValidators.username,
  email: UserValidators.email,

  avatar: z.url().optional(),
  cover: z.url().optional(),
});

/* --------------------- */
/* Inferred types        */
/* --------------------- */

export type USER_RESTRICTION_ENUM = z.infer<typeof USER_RESTRICTION_ENUM>
export type USER_LIB_TYPE_ENUM = z.infer<typeof USER_LIB_TYPE_ENUM>

export type UserEntitySession = z.infer<typeof UserSessionSchema>

export type UserEntityLib = z.infer<typeof UserLibSchema>

export type UserEntityViewProgress = z.infer<typeof UserViewProgressSchema>

export type UserEntity = z.infer<typeof UserSchema>
export type UserEntityPublic = z.infer<typeof UserPublicSchema>
export type UserEntityMinified = z.infer<typeof UserMinifiedSchema>
export type UserEntitySearchResult = z.infer<typeof UserSearchResultSchema>

export type ICreateUserEntity = z.infer<typeof CreateUserSchema>



export default UserEntity;