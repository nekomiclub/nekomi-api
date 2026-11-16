import { Index, Meilisearch } from 'meilisearch';
import { Filter, ObjectId, WithId } from 'mongodb';

import { isDevelopment, isProduction } from '~/conf.js';
import AnimeRepository, { AnimeRepositoryEvents } from '~/repositories/anime.repository.js';
import AnimeEntity from '~/repositories/domain/anime.schema.js';
import TeamEntity from '~/repositories/domain/team.schema.js';
import UserEntity from '~/repositories/domain/user.schema.js';
import TeamRepository, { TeamRepositoryEvents } from '~/repositories/team.repository.js';
import UnifiedRepositoryClass from '~/repositories/unified.repository.js';
import UserRepository, { UserRepositoryEvents } from '~/repositories/user.repository.js';
import DTS from '~/services/DataTransferService.js';
import { NekoError } from '~/services/ExceptionService.js';
import Logger from '~/services/LoggerService.js';
import env from '~/utils/env.js';
import { joinStrings } from '~/utils/utils.js';



class SearchService<T extends object> {
  private client: Meilisearch | undefined;
  private index: Index | undefined;

  constructor(
    private repository: UnifiedRepositoryClass<T>,
    private args: {
      indexName: string

      /** Highter order will be ranked higher */
      searchKeys: (keyof T)[]
    }
  ) { }



  /** Create search index */
  async init() {
    if (!env('MEILISEARCH_URI') || !env('MEILISEARCH_API_KEY')) throw new Error('Meilisearch creds are not specified in env');

    const keys = this.args.searchKeys.map(String);

    this.client = new Meilisearch({
      host: env('MEILISEARCH_URI')!,
      apiKey: env('MEILISEARCH_API_KEY')!,
    });

    this.index = this.client.index(joinStrings(isProduction && 'prod', isDevelopment && 'dev', this.args.indexName).replace(/\s/, '_'));

    await this.index.updateSettings({
      searchableAttributes: keys,
      displayedAttributes: ['id'],
      typoTolerance: {
        enabled: true,
        minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 },
      },
    });



    const project = Object.fromEntries(keys.map((k) => [k, 1]));
    const documents = await this.repository.find({}, { project });

    const slim = documents.map(el => this._toSlim(el, keys));

    // Sent in batches; indexing continues in the background
    this.index.addDocumentsInBatches(slim, 5000, { primaryKey: 'id' });
  }



  /** Update document keys */
  async updateDocument(_id: ObjectId) {
    if (!this.index) throw new NekoError('sys:document_not_initialized', 'Meilisearch index is not initialized');

    const keys = this.args.searchKeys.map(String);
    const document = await this.repository.findOne({ _id } as Filter<T>);

    await this.index.addDocuments([this._toSlim(document, keys)]);

    if (isDevelopment) Logger.verbose(`[${this.args.indexName}]: Document updated. [_id=${_id}]`);
  }



  /** Delete the document from index */
  async deleteDocument(_id: ObjectId) {
    if (!this.index) throw new NekoError('sys:document_not_initialized', 'Meilisearch index is not initialized');

    const task = await this.index.deleteDocument(_id.toHexString());
    const result = await this.client?.tasks.waitForTask(task);

    if (result?.status === 'failed') {
      Logger.error(`[${this.args.indexName}]: Delete failed`, result.error);
    }

    Logger.debug(`[${this.args.indexName}]: Document deleted. [status=${result?.status};deleted=${result?.details?.deletedDocuments}]`);
  }



  /** Fuzzy-search documents */
  async search(query: string, limit = 15): Promise<T[]> {
    if (!this.index) throw new NekoError('sys:document_not_initialized', 'Meilisearch index is not initialized');

    const { hits } = await this.index.search(query, {
      limit,
      matchingStrategy: 'frequency'
    });

    const ids = hits.map(el => new ObjectId(el.id));
    const documents = await this.repository.find({
      _id: { $in: ids },
    } as Filter<T>);

    // Keep meilisearch ranking
    const byId = new Map(documents.map((d) => [d._id.toHexString(), d]));

    return hits
      .map((h) => byId.get(h.id))
      .filter((d): d is NonNullable<typeof d> => d != null)
      .map(DTS.parse);
  }



  private _toSlim(doc: WithId<T>, keys: string[]) {
    const out: Record<string, unknown> = { id: doc._id.toHexString() };

    for (const k of keys) out[k] = (doc as any)[k];

    return out;
  }
}



export const TeamSearchService = new SearchService<TeamEntity>(TeamRepository, { indexName: 'TeamSearch', searchKeys: ['slug', 'name'] });
export const UserSearchService = new SearchService<UserEntity>(UserRepository, { indexName: 'UserSearch', searchKeys: ['username'] });
export const AnimeSearchService = new SearchService<AnimeEntity>(AnimeRepository, { indexName: 'AnimeSearch', searchKeys: ['title_ua', 'title_en', 'title_ja', 'title_synonims'] });



export async function setupSearch() {
  await Promise.all([
    TeamSearchService.init(),
    UserSearchService.init(),
    AnimeSearchService.init(),
  ]);

  // Handle search updates
  TeamRepositoryEvents.on('update_search', _id => TeamSearchService.updateDocument(_id));
  UserRepositoryEvents.on('update_search', _id => UserSearchService.updateDocument(_id));
  AnimeRepositoryEvents.on('update_search', _id => AnimeSearchService.updateDocument(_id));
}