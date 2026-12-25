import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Delete,
  Req,
  UseGuards,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/decorator/roles.decorator';
import { MembersService } from './members.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { QueryMemberDto } from './dto/query-member.dto';
import { SessionAuthGuard } from '../auth/guard/session.guard';
import { Response } from 'express';
import type { LeadershipQuery } from '../../common/utils/church-group-editor';

@Controller('members')
@Roles('DEACON')
export class MembersController {
  constructor(private service: MembersService) {}

  @Get('import/template')
  @UseGuards(SessionAuthGuard)
  async importTemplate(@Res() res: Response) {
    const { buffer } = await this.service.importTemplate();
    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="church-member-template.xlsx"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Post('import/preview')
  @UseGuards(SessionAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  previewImport(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file)
      throw new BadRequestException('Choose an .xlsx or .csv member register.');
    return this.service.previewImport(file.originalname, file.buffer);
  }

  @Post('import')
  @UseGuards(SessionAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  importMembers(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: any,
  ) {
    if (!file)
      throw new BadRequestException('Choose an .xlsx or .csv member register.');
    return this.service.importMembers(file.originalname, file.buffer, req.user);
  }

  @Get('export/xlsx')
  @UseGuards(SessionAuthGuard)
  async exportXlsx(@Query() query: QueryMemberDto, @Res() res: Response) {
    const { buffer, meta } = await this.service.exportToXlsx(query);

    res.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="members-${Date.now()}.xlsx"`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  @Post()
  create(@Body() dto: CreateMemberDto, @Req() req: any) {
    return this.service.create(dto, req.user);
  }

  @UseGuards(SessionAuthGuard)
  @Get()
  findAll(@Query() query: QueryMemberDto) {
    return this.service.findAll(query);
  }

  @Get('leadership-options')
  leadershipOptions(@Query() query: LeadershipQuery) {
    return this.service.leadershipOptions(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateMemberDto,
    @Req() req: any,
  ) {
    return this.service.update(id, dto, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.service.remove(id, req.user);
  }

  @Post(':id/ministries')
  assignMinistry(
    @Param('id') memberId: string,
    @Body('ministryId') ministryId: string,
    @Req() req: any,
  ) {
    return this.service.assignMinistry(memberId, ministryId, req.user);
  }

  @Delete(':id/ministries/:ministryId')
  removeMinistry(
    @Param('id') memberId: string,
    @Param('ministryId') ministryId: string,
    @Req() req: any,
  ) {
    return this.service.removeMinistry(memberId, ministryId, req.user);
  }
}
