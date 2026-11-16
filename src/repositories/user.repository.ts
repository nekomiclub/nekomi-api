
import EventEmitter from 'events';
import { ObjectId } from 'mongodb';

import conf from '~/conf.js';
import { NUS_UPLOAD_TYPE } from '~/interfaces/external-api/INekomiUploadService.api.js';
import AnimeRepository from '~/repositories/anime.repository.js';
import UserEntity, { CreateUserSchema, ICreateUserEntity, USER_LIB_TYPE_ENUM, USER_RESTRICTION_ENUM, UserEntityLib, UserEntityViewProgress, UserSchema, UserValidators, UserViewProgressSchema } from '~/repositories/domain/user.schema.js';
import RoleRepository from '~/repositories/role.repository.js';
import TeamRepository from '~/repositories/team.repository.js';
import UnifiedRepositoryClass, { UnifiedCollectionClass } from '~/repositories/unified.repository.js';
import { NekoError } from '~/services/ExceptionService.js';
import Logger from '~/services/LoggerService.js';
import Mongo from '~/services/MongoDB.service.js';
import createId, { createUserLibId } from '~/utils/create-id.js';
import replaceUpload from '~/utils/replace-upload.js';
import { calcISO, getUTC } from '~/utils/utils.js';



type RepositoryType = UserEntity // Repository object interface



const _schema = UserSchema; // General data schema
const _collection = Mongo.collection('users', _schema); // Mongo collection

export const UserRepositoryEvents = new EventEmitter<{
  update_search: [_id: ObjectId];
}>();



export class UserCollectionClass extends UnifiedCollectionClass<RepositoryType> {
  readonly RepositoryName = 'UserCollection';

  constructor() { super(_collection, _schema); }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.updated_at = getUTC().ISO;

    await this._save();

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }
}

export class UserRepositoryClass extends UnifiedRepositoryClass<RepositoryType> {
  readonly RepositoryName = 'UserRepository';
  private args = {
    updateSearch: false
  };



  constructor(
    emit = true
  ) { super(_collection, _schema, emit); }



  get __args() {
    return this.args;
  }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.updated_at = getUTC().ISO;

    await this._save();

    // Emit event
    if (this.args.updateSearch) UserRepositoryEvents.emit('update_search', this._doc._id);

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }



  /** Insert single user entity document. Will initialize repository document */
  async insertOne(input: ICreateUserEntity): Promise<RepositoryType> {
    const parsed = CreateUserSchema.parse(input);

    const sameUsernameDocument = await this.safeFindOne({ username: parsed.username });
    if (sameUsernameDocument) throw new NekoError('sys:already_exist', `Given username is occupied`);

    // === Insert document
    const id = createId();

    const body: RepositoryType = {
      id,
      username: parsed.username,
      email: parsed.email,

      avatar: parsed.avatar ?? conf.variables.default_avatar_url,
      cover: parsed.cover ?? conf.variables.default_user_cover_url,

      libs: [
        this._createLib(USER_LIB_TYPE_ENUM.enum.DELAYED, false),
        this._createLib(USER_LIB_TYPE_ENUM.enum.FAVORITE, true),
        this._createLib(USER_LIB_TYPE_ENUM.enum.PLANS, false),
        this._createLib(USER_LIB_TYPE_ENUM.enum.WATCHED, true),
        this._createLib(USER_LIB_TYPE_ENUM.enum.WATCHING, true),
      ],

      roles: ['user'],
      restrictions: [],
      sessions: [],
      subscriptions: [],

      total_viewtime: 0,
      view_progress: [],
      dubber_team_member: null,
      telegram_id: null,

      username_changed_at: getUTC(0).ISO,
      created_at: getUTC().ISO,
      updated_at: getUTC().ISO,
    };

    await this._insertOne(body);

    Logger.info(`[${this.RepositoryName}]: New document was created. [id=${body.id};username=${body.username}]`);

    // Emit event
    this.args.updateSearch = true;

    return body;
  }



  /** Set username */
  async setUsername(username: string, args?: {
    /** Bypass change restriction */
    bypassRestriction?: boolean

    /** Bypass timeout restriction */
    bypassTimeout?: boolean
  }) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    username = UserValidators.username.parse(username);

    // Ensure username was changed
    if (username === this._doc.username) return;

    // Ensure username change is not restricted
    if (!args?.bypassRestriction && this._doc.restrictions.includes(USER_RESTRICTION_ENUM.enum.USERNAME_CHANGE)) throw new NekoError(`sys:action_prevented`, `You cannot change the username due to administration restriction`);

    // Ensure that username change is not on timeout
    const usernameTimeoutTs = calcISO(this._doc.username_changed_at, conf.variables.USERNAME_UPDATE_TIMEOUT);
    if (!args?.bypassTimeout && usernameTimeoutTs > getUTC().timestamp) throw new NekoError('user:username_timeout', `You have change username recently. Wait untill ${getUTC(usernameTimeoutTs).ISO} to change it again`);

    // Ensure that username is unique
    const sameUsernameDocument = await this.safeFindOne({ username });
    if (sameUsernameDocument && sameUsernameDocument.id !== this._doc.id) throw new NekoError('sys:already_exist', `Given username is occupied`);

    this._doc.username = username;
    this._doc.username_changed_at = getUTC().ISO;

    // Emit event
    this.args.updateSearch = true;
  }



  /** Set email */
  async setEmail(email: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Ensure email was changed
    if (email === this._doc.email) return;

    email = UserValidators.email.parse(email);

    // Ensure that email is unique
    const sameUsernameDocument = await this.safeFindOne({ email: email });
    if (sameUsernameDocument && sameUsernameDocument.id !== this._doc.id) throw new NekoError('sys:already_exist', `User with this email is already exist`);

    this._doc.email = email;
  }



  /** Grant role */
  async grantRole(roleSlug: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if role is already assigned
    if (this._doc.roles.includes(roleSlug)) return;

    // Ensure that role exists
    const role = await RoleRepository.safeFindOne({ slug: roleSlug });
    if (!role) throw new NekoError('sys:not_found', `Role with slug "${roleSlug}" is not found`);

    this._doc.roles.push(roleSlug);
  }



  /** Revoke role */
  revokeRole(roleSlug: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if role is not assigned
    if (!this._doc.roles.includes(roleSlug)) return;

    this._doc.roles = this._doc.roles.filter(el => el !== roleSlug);
  }



  /** Edit if exist, append if not view progress record */
  async setViewProgress(input: Omit<UserEntityViewProgress, 'updated_at'>) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Validate input
    const { anime_id, dubber_id, episode, progress } = UserViewProgressSchema.omit({ updated_at: true }).parse(input);

    const anime = await AnimeRepository.safeFindOne({ id: anime_id });
    if (!anime) throw new NekoError('sys:not_found', `Anime with id "${anime_id}" is not found`);

    const team = await TeamRepository.safeFindOne({ id: dubber_id });
    if (!team) throw new NekoError('sys:not_found', `Team with id "${dubber_id}" is not found`);

    const record = this._doc.view_progress.find(el => el.anime_id === anime_id);

    if (record) {
      record.dubber_id = dubber_id;
      record.episode = episode;
      record.progress = progress;

      record.updated_at = getUTC().ISO;
    } else {
      this._doc.view_progress.push({ anime_id, dubber_id, episode, progress, updated_at: getUTC().ISO });
    }
  }



  /** Remove view progress record */
  removeViewProgress(animeId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._doc.view_progress = this._doc.view_progress.filter(el => el.anime_id !== animeId);
  }



  /** Append anime in lib */
  async appendLibAnime(libId: string, animeId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Ensure that lib exists
    const lib = this._doc.libs.find(el => el.id === libId);
    if (!lib) throw new NekoError(`sys:not_found`, `Lib with id "${libId}" is not found`);

    // Pass if anime already exist
    if (lib.anime_ids.includes(animeId)) return;

    // Ensure that anime document exists
    const anime = await AnimeRepository.safeFindOne({ id: animeId });
    if (!anime) throw new NekoError('sys:not_found', `Anime with id "${animeId}" is not found`);

    lib.anime_ids.push(animeId);
  }



  /** Remove anime from lib */
  removeLibAnime(libId: string, animeId: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Ensure that lib exists
    const lib = this._doc.libs.find(el => el.id === libId);
    if (!lib) throw new NekoError(`sys:not_found`, `Lib "${libId}" is not found`);

    lib.anime_ids = lib.anime_ids.filter(el => el !== animeId);
  }



  /** Append restriction */
  appendRestriction(slug: USER_RESTRICTION_ENUM) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    const parsed = USER_RESTRICTION_ENUM.parse(slug);

    // Pass if restriction is already assigned
    if (this._doc.restrictions.includes(parsed)) return;

    this._doc.restrictions.push(parsed);
  }



  /** Remove restriction */
  removeRestriction(slug: USER_RESTRICTION_ENUM) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if restriction is not assigned
    if (!this._doc.restrictions.includes(slug)) return;

    this._doc.restrictions = this._doc.restrictions.filter(el => el !== slug);
  }



  /** 
   * Upload and replace previous avatar with a new one.
   * 
   * @todo write tests
   * @returns CDNString
   */
  async uploadAvatar(buffer: Buffer, actorId: string): Promise<string> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Ensure cover upload is not restricted
    if (this._doc.restrictions.includes(USER_RESTRICTION_ENUM.enum.UPLOAD_AVATAR)) throw new NekoError(`sys:action_prevented`, `You cannot change the avatar due to administration restriction`);

    return await replaceUpload(buffer, {
      actorId,
      uploadType: NUS_UPLOAD_TYPE.PHOTO_AVATAR,
      defaultUrl: conf.variables.default_avatar_url,
      previousUrl: this._doc.avatar
    });
  }



  /** 
 * Upload and replace previous cover with a new one.
 * 
 * @todo write tests
 * @returns CDNString
 */
  async uploadCover(buffer: Buffer, actorId: string): Promise<string> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Ensure cover upload is not restricted
    if (this._doc.restrictions.includes(USER_RESTRICTION_ENUM.enum.UPLOAD_COVER)) throw new NekoError(`sys:action_prevented`, `You cannot change the cover due to administration restriction`);

    return await replaceUpload(buffer, {
      actorId,
      uploadType: NUS_UPLOAD_TYPE.PHOTO_COVER,
      defaultUrl: conf.variables.default_user_cover_url,
      previousUrl: this._doc.cover
    });
  }



  private _createLib(type: USER_LIB_TYPE_ENUM, is_public: boolean): UserEntityLib {
    return {
      id: createUserLibId(),
      anime_ids: [],
      type,
      is_public,
      created_at: getUTC().ISO
    };
  }
}



const UserRepository = new UserRepositoryClass(false);

export default UserRepository;