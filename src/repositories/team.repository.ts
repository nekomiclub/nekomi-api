import EventEmitter from 'events';
import { ObjectId } from 'mongodb';
import { nanoid } from 'nanoid';
import { transliterate } from 'transliteration';

import conf from '~/conf.js';
import { NUS_UPLOAD_TYPE } from '~/interfaces/external-api/INekomiUploadService.api.js';
import TeamEntity, { CreateTeamSchema, ICreateTeamEntityPayload, TeamSchema, TeamValidators } from '~/repositories/domain/team.schema.js';
import UnifiedRepositoryClass, { UnifiedCollectionClass } from '~/repositories/unified.repository.js';
import { NekoError } from '~/services/exceptions.service.js';
import Logger from '~/services/logger.service.js';
import Mongo from '~/services/mongo-db.service.js';
import createId from '~/utils/create-id.js';
import createSlug from '~/utils/create-slug.js';
import replaceUpload from '~/utils/replace-upload.js';
import { getUTC } from '~/utils/utils.js';



type RepositoryType = TeamEntity // Repository object interface



const _schema = TeamSchema; // General data schema
const _collection = Mongo.collection('teams', _schema); // Mongo collection

export const TeamRepositoryEvents = new EventEmitter<{
  update_search: [_id: ObjectId];
}>();



export class TeamCollectionClass extends UnifiedCollectionClass<RepositoryType> {
  readonly RepositoryName = 'TeamCollection';

  constructor() { super(_collection, _schema); }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this._save();

    this._doc.updated_at = getUTC().ISO;

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }
}

export class TeamRepositoryClass extends UnifiedRepositoryClass<RepositoryType> {
  readonly RepositoryName = 'TeamRepository';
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

    await this._save();

    this._doc.updated_at = getUTC().ISO;

    // Emit event
    if (this.args.updateSearch) TeamRepositoryEvents.emit('update_search', this._doc._id);

    Logger.debug(`[${this.RepositoryName}]: Document updated. [id=${this._doc.id}]`);
  }




  /** Insert single team entity document. Will initialize repository document */
  async insertOne(input: ICreateTeamEntityPayload): Promise<RepositoryType> {
    const parsed = CreateTeamSchema.parse(input) as ICreateTeamEntityPayload;

    // === Validate input
    let slug = createSlug(transliterate(parsed.name));

    const sameSlugDocument = await this.safeFindOne({ slug });
    if (sameSlugDocument) slug = `${slug}-${nanoid(6)}`;

    // === Insert document
    const id = createId();

    const body: RepositoryType = {
      id,
      slug,
      name: parsed.name,
      about: parsed.about ?? null,
      avatar: parsed.avatar ?? conf.variables.default_avatar_url,
      cover: parsed.cover ?? conf.variables.default_team_cover_url,
      members: [],
      socials: parsed.socials ?? {},
      support: parsed.support ?? {},
      created_at: getUTC().ISO,
      updated_at: getUTC().ISO,
    };

    await this._insertOne(body);

    Logger.info(`[${this.RepositoryName}]: New document was created. [id=${body.id};name=${body.name}]`);

    // Emit event
    this.args.updateSearch = true;

    return body;
  }



  /** Set team name & update them slug */
  async setName(name: string) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if name does not changed
    if (name === this._doc.name) return;

    // Validate input
    name = TeamValidators.name.parse(name);

    let slug = createSlug(transliterate(name));

    const sameSlugDocument = await this.safeFindOne({ slug });
    if (sameSlugDocument && sameSlugDocument.id !== this._doc.id) slug = `${slug}-${nanoid(6)}`; // Change slug if it is already reserved

    this._doc.name = name;
    this._doc.slug = slug;

    // Emit event
    this.args.updateSearch = true;
  }



  /** Set team about text */
  setAbout(about: string | null) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if about text does not changed
    if (about === this._doc.about) return;

    // Validate input
    about = TeamValidators.about_text.parse(about);

    // Assert about to null if it has no length
    if (about?.length === 0) about = null;

    this._doc.about = about;
  }



  /** Set team social link */
  setSocialLink(key: keyof TeamEntity['socials'], value: string | undefined) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if link does not changed
    if (this._doc.socials[key] === value) return;

    // Validate input
    value = TeamValidators.link.parse(value);

    // TODO: Add domain validation

    this._doc.socials[key] = value;
  }



  /** Set team support link */
  setSupportLink(key: keyof TeamEntity['support'], value: string | undefined) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    // Pass if link does not changed
    if (this._doc.support[key] === value) return;

    // Validate input
    value = TeamValidators.link.parse(value);

    // TODO: Add domain validation

    this._doc.support[key] = value;
  }



  /** 
   * Upload and replace previous avatar with a new one.
   * 
   * @todo write tests
   * @returns CDNString
   */
  async uploadAvatar(buffer: Buffer, actorId: string): Promise<string> {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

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

    return await replaceUpload(buffer, {
      actorId,
      uploadType: NUS_UPLOAD_TYPE.PHOTO_COVER,
      defaultUrl: conf.variables.default_team_cover_url,
      previousUrl: this._doc.cover
    });
  }
}



const TeamRepository = new TeamRepositoryClass(false);

export default TeamRepository;