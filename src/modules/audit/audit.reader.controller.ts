import { Controller, Get, Query, Param } from '@nestjs/common';
import { Roles } from '../auth/decorator/roles.decorator';
import { AuditReaderService } from './audit.reader.service';

type AuditQuery = {
  page?: string;
  limit?: string;
  action?: string;
  search?: string;
  actionSearch?: string;
  actorId?: string;
  from?: string;
  to?: string;
};

@Controller('audit')
@Roles('ADMIN')
export class AuditController {
  constructor(private auditReader: AuditReaderService) {}

  // GLOBAL ACTIVITY FEED
  @Get()
  findRecent(@Query() query: AuditQuery) {
    return this.auditReader.findRecentActivity({
      limit: query.limit,
      actorId: query.actorId,
    });
  }

  // ENTITY LIST
  @Get(':entity')
  findByEntity(@Param('entity') entity: string, @Query() query: AuditQuery) {
    return this.auditReader.findByEntity({
      entity,
      page: query.page,
      limit: query.limit,
      action: query.action,
      search: query.search,
      actionSearch: query.actionSearch,
      actorId: query.actorId,
      from: query.from,
      to: query.to,
    });
  }

  // TIMELINE
  @Get(':entity/:id')
  findTimeline(@Param('entity') entity: string, @Param('id') id: string) {
    return this.auditReader.findEntityTimeline({
      entity,
      entityId: id,
    });
  }
}
