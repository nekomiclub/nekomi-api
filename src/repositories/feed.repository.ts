import { DeleteResult } from 'mongodb';

import AnimeRepository from '~/repositories/anime.repository.js';
import { CreateFeedSchema, FeedEntity, FeedSchema, ICreateFeedEntityPayload } from '~/repositories/domain/feed.schema.js';
import UnifiedRepositoryClass, { UnifiedCollectionClass } from '~/repositories/unified.repository.js';
import { NekoError } from '~/services/exceptions.service.js';
import Logger from '~/services/logger.service.js';
import Mongo from '~/services/mongo-db.service.js';
import { joinStrings } from '~/utils/utils.js';



type RepositoryType = FeedEntity // Repository object interface



const _schema = FeedSchema; // General data schema
const _collection = Mongo.collection('feeds', _schema); // Mongo collection


export class FeedCollectionClass extends UnifiedCollectionClass<RepositoryType> {
  readonly RepositoryName = 'FeedCollection';

  constructor() { super(_collection, _schema); }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this._save();

    Logger.debug(`[${this.RepositoryName}]: Document updated. [animeId=${this._doc.anime_id}]`);
  }
}

export class FeedRepositoryClass extends UnifiedRepositoryClass<RepositoryType> {
  readonly RepositoryName = 'FeedRepository';



  constructor(
    emit = true
  ) { super(_collection, _schema, emit); }



  async save() {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    await this._save();

    Logger.debug(`[${this.RepositoryName}]: Document updated. [animeId=${this._doc.anime_id}]`);
  }



  /** Insert single feed entity document. Will initialize repository document */
  async insertOne(input: ICreateFeedEntityPayload): Promise<RepositoryType> {
    const parsed = CreateFeedSchema.parse(input);

    // === Validate input
    const existFeedDocument = await this.safeFindOne({ anime_id: parsed.anime_id });
    if (existFeedDocument) throw new NekoError('sys:already_exist', `Feed entity with anime_id "${parsed.anime_id}" is already exist`);

    const existAnimeDocument = await AnimeRepository.safeFindOne({ id: parsed.anime_id });
    if (!existAnimeDocument) throw new NekoError('sys:not_found', `Anime entity with id "${parsed.anime_id}" is not found`);

    // === Insert documnent
    const body: RepositoryType = parsed;
    await this._insertOne(body);

    Logger.info(`[${this.RepositoryName}]: New document was created. [anime_id=${body.anime_id}]`);

    return body;
  }



  async deleteOne(anime_id: string): Promise<DeleteResult> {
    const result = await this._deleteOne({ anime_id });

    Logger.verbose(`[${this.RepositoryName}]: Document was deleted. [anime_id=${anime_id}]`);

    return result;
  }



  async deleteMany(anime_id?: string): Promise<DeleteResult> {
    const result = await this._deleteMany(anime_id ? { anime_id } : undefined);

    Logger.verbose(`[${this.RepositoryName}]: Many documents were deleted. [${joinStrings(anime_id && `anime_id=${anime_id};`, `count=${result.deletedCount}`)}]`);

    return result;
  }
}



const FeedRepository = new FeedRepositoryClass(false);

export default FeedRepository;