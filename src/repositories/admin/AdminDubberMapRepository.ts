import { isTesting } from '~/conf.js';
import { ADMIN_SLUG_ENUM, AdminEntityTeamMapData, AdminEntityTeamsMap } from '~/repositories/domain/admin.schema.js';
import DTS from '~/services/DataTransferService.js';
import { NekoError } from '~/services/ExceptionService.js';
import Logger from '~/services/LoggerService.js';
import createId, { createNanoId } from '~/utils/create-id.js';
import { getUTC } from '~/utils/utils.js';

import AdminRepository from './AdminRepository.js';



/** @deprecated */
export default class AdminTeamMapRepositoryClass extends AdminRepository {
  constructor() {
    super();

    this.RepositoryName = 'AdminTeamMapRepository';
  }



  async create() {
    const slug = ADMIN_SLUG_ENUM.enum.TEAMS_MAP;

    const exist = await this.safeGetOne({ slug });
    if (exist) throw new NekoError('sys:already_exist', `Admin document "${slug}" already exist`);

    const id = isTesting ? `~testing-${createNanoId()}` : createId();

    const payload: AdminEntityTeamsMap = {
      id,
      slug,
      created_at: getUTC().ISO,
      updated_at: getUTC().ISO,
      data: [],
    };

    const document = new this.model(payload);
    await document.save();

    Logger.info(`[${this.RepositoryName}]: New document has been created! [id: ${id}]`);
    this._doc = document;

    return DTS.parse(payload);
  }



  setTeams(data: AdminEntityTeamMapData[]) {
    if (!this._doc) throw new NekoError('sys:document_not_initialized');

    this._set('data', data);
  }
}