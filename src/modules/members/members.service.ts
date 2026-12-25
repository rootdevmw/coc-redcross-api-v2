import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateMemberDto } from './dto/create-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { QueryMemberDto } from './dto/query-member.dto';
import { toBigInt } from 'src/common/utils/to-bigint';
import { AuditService } from '../audit/audit.service';
import ExcelJS from 'exceljs';
import { memberEditorInput, saveMemberEditor } from './member-editor';
import { MEMBER_ROSTER_COLUMNS, parseMemberWorkbook } from './member-import';
import { memberPrefixWhere } from './member-titles';
import { leadershipOptions, type LeadershipQuery } from '../../common/utils/church-group-editor';

@Injectable()
export class MembersService {
  private readonly logger = new Logger(MembersService.name);

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  async previewImport(fileName: string, buffer: Buffer) {
    const rows = await parseMemberWorkbook(fileName, buffer);
    return { success: true, data: rows, meta: { count: rows.length } };
  }

  async importTemplate() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Church Management System';
    const sheet = workbook.addWorksheet('Members', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    sheet.columns = MEMBER_ROSTER_COLUMNS.map((column) => ({
      header: column.header,
      key: column.key,
      width: column.width,
      style: { numFmt: '@' },
    }));
    const header = sheet.getRow(1);
    header.height = 44;
    header.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF2D3A8C' },
      };
      cell.alignment = { vertical: 'middle', wrapText: true };
    });
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return { buffer };
  }

  async importMembers(
    fileName: string,
    buffer: Buffer,
    user?: { id: bigint },
  ) {
    const previewRows = await parseMemberWorkbook(fileName, buffer);
    const rows = previewRows.filter((row) => row.issues.length === 0);
    if (previewRows.length > 2000)
      throw new BadRequestException('Import at most 2,000 members at a time.');
    if (rows.length === 0)
      throw new BadRequestException('There are no valid member rows to import.');
    const inputs = rows.map((row) => memberEditorInput(row));
    const memberNumbers = new Set<string>();
    const namesWithoutIds = new Set<string>();
    for (const member of inputs) {
      const number = member.memberNumber?.trim().toLocaleLowerCase();
      if (number) {
        if (memberNumbers.has(number))
          throw new BadRequestException(
            'A member ID appears more than once in this import.',
          );
        memberNumbers.add(number);
      } else {
        const name = [member.firstName, member.middleName, member.lastName]
          .map((value) => value?.trim().toLocaleLowerCase() ?? '')
          .join('|');
        if (namesWithoutIds.has(name))
          throw new BadRequestException(
            'A full name appears more than once. Add unique member IDs before importing duplicate names.',
          );
        namesWithoutIds.add(name);
      }
    }

    const counts = await this.prisma.$transaction(async (tx) => {
      let created = 0;
      let updated = 0;
      for (const member of inputs) {
        const memberNumber = member.memberNumber?.trim() || '';
        let current = memberNumber
          ? await tx.member.findUnique({ where: { memberNumber } })
          : null;
        if (current?.deletedAt)
          throw new BadRequestException(
            `Member ID ${memberNumber} belongs to a deleted profile. Review it before importing.`,
          );
        if (!current) {
          const matches = await tx.member.findMany({
            where: {
              firstName: member.firstName!,
              middleName: member.middleName?.trim() || null,
              lastName: member.lastName!,
              deletedAt: null,
            },
            take: 2,
          });
          if (matches.length > 1)
            throw new BadRequestException(
              `More than one current profile matches ${member.firstName!} ${member.lastName!}. Add a unique member ID before importing.`,
            );
          current = matches[0] ?? null;
        }

        if (current) {
          const update: Record<string, unknown> = {};
          const textKeys = [
            'memberNumber',
            'firstName',
            'middleName',
            'lastName',
            'phone',
            'emailAddress',
            'postalAddress',
            'physicalAddress',
            'dateOfBirthKnown',
            'dateOfBirthText',
            'baptismDateKnown',
            'baptismDateText',
            'maritalStatus',
            'ownChildren',
            'dependentChildren',
            'employmentStatus',
            'educationalQualifications',
            'belongsToHomeCell',
            'homeCellAffiliation',
            'lastCongregation',
            'joinedChurchDateKnown',
            'joinedChurchDateText',
            'homeVillage',
            'traditionalAuthority',
            'homeDistrict',
            'nextOfKin',
            'nextOfKinPhone',
            'householdHeadName',
            'householdHeadIsMember',
            'householdHeadPhone',
            'location',
          ] as const;
          for (const key of textKeys) {
            const value = member[key];
            if (typeof value === 'string' && value.trim()) update[key] = value.trim();
          }
          if (member.prefix?.trim()) update.prefix = member.prefix.trim();
          if (member.isBaptized) update.baptized = true;
          if (member.baptismDate && member.isBaptized)
            update.baptismDate = new Date(member.baptismDate);
          await tx.member.update({
            where: { id: current.id },
            data: update,
          });
          updated++;
          continue;
        }

        await tx.member.create({
          data: {
            memberNumber: memberNumber || null,
            firstName: member.firstName!,
            middleName: member.middleName?.trim() || null,
            lastName: member.lastName!,
            prefix: member.prefix?.trim() || '',
            status: member.status!,
            phone: member.phone?.trim() || null,
            emailAddress: member.emailAddress?.trim() || null,
            postalAddress: member.postalAddress?.trim() || null,
            physicalAddress: member.physicalAddress?.trim() || null,
            dateOfBirthKnown: member.dateOfBirthKnown?.trim() || null,
            dateOfBirthText: member.dateOfBirthText?.trim() || null,
            baptismDateKnown: member.baptismDateKnown?.trim() || null,
            baptismDateText: member.baptismDateText?.trim() || null,
            maritalStatus: member.maritalStatus?.trim() || null,
            ownChildren: member.ownChildren?.trim() || null,
            dependentChildren: member.dependentChildren?.trim() || null,
            employmentStatus: member.employmentStatus?.trim() || null,
            educationalQualifications:
              member.educationalQualifications?.trim() || null,
            belongsToHomeCell: member.belongsToHomeCell?.trim() || null,
            homeCellAffiliation: member.homeCellAffiliation?.trim() || null,
            lastCongregation: member.lastCongregation?.trim() || null,
            joinedChurchDateKnown: member.joinedChurchDateKnown?.trim() || null,
            joinedChurchDateText: member.joinedChurchDateText?.trim() || null,
            homeVillage: member.homeVillage?.trim() || null,
            traditionalAuthority: member.traditionalAuthority?.trim() || null,
            homeDistrict: member.homeDistrict?.trim() || null,
            nextOfKin: member.nextOfKin?.trim() || null,
            nextOfKinPhone: member.nextOfKinPhone?.trim() || null,
            householdHeadName: member.householdHeadName?.trim() || null,
            householdHeadIsMember: member.householdHeadIsMember?.trim() || null,
            householdHeadPhone: member.householdHeadPhone?.trim() || null,
            location: member.location?.trim() || null,
            baptized: member.isBaptized ?? false,
            baptismDate:
              member.baptismDate && member.isBaptized
                ? new Date(member.baptismDate)
                : null,
          },
        });
        created++;
      }
      return { created, updated, skipped: previewRows.length - rows.length };
    }, { maxWait: 10_000, timeout: 120_000 });
    await this.auditService.log({
      action: 'MEMBERS_IMPORTED',
      entity: 'Member',
      after: counts,
      userId: user?.id,
    });
    return { success: true, data: counts, meta: {} };
  }

  // -----------------------------
  // CREATE
  // -----------------------------
  async create(dto: CreateMemberDto, user?: { id: bigint }) {
    return saveMemberEditor(this.prisma, this.auditService, dto, user?.id);
  }

  leadershipOptions(query: LeadershipQuery) {
    return leadershipOptions(this.prisma, query);
  }

  // -----------------------------
  // FIND ALL
  // -----------------------------
  async findAll(query: QueryMemberDto) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;

    this.logger.log(`FETCH_MEMBERS_STARTED: page=${page} limit=${limit}`);

    const where: any = {};

    if (query.status) where.status = query.status;
    if (query.homecellId) where.homecellId = query.homecellId;
    if (query.prefix) where.prefix = memberPrefixWhere(query.prefix);

    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search } },
        { middleName: { contains: query.search } },
        { lastName: { contains: query.search } },
        { memberNumber: { contains: query.search } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.member.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          bio: true,
          homecell: true,
          ministries: {
            where: {
              ministry: { deletedAt: null },
            },
            include: {
              ministry: true,
            },
          },
        },
      }),
      this.prisma.member.count({ where }),
    ]);

    this.logger.log(
      `FETCH_MEMBERS_SUCCESS: returned=${data.length} total=${total}`,
    );

    return {
      success: true,
      data,
      meta: { page, limit, total },
    };
  }

  // -----------------------------
  // FIND ONE
  // -----------------------------
  async findOne(id: string) {
    this.logger.log(`FETCH_MEMBER_STARTED: ${id}`);

    const member = await this.prisma.member.findFirst({
      where: { id: toBigInt(id) },
      include: {
        bio: true,
        homecell: true,
        ministries: {
          where: {
            ministry: { deletedAt: null },
          },
          include: { ministry: true },
        },
      },
    });

    if (!member) throw new NotFoundException('Member not found');

    this.logger.log(`FETCH_MEMBER_SUCCESS: ${id}`);

    return {
      success: true,
      data: member,
    };
  }

  // -----------------------------
  // PUBLIC MEMBER LOOKUPS
  // -----------------------------
  async findByPrefix(prefix: string) {
    const normalizedPrefix = memberPrefixWhere(prefix);

    const members = await this.prisma.member.findMany({
      where: {
        prefix: normalizedPrefix,
        deletedAt: null,
      },
      orderBy: { firstName: 'asc' },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        prefix: true,
        imageUrl: true,
        bio: { select: { id: true, bio: true } },
      },
    });

    return {
      success: true,
      data: members,
      meta: { total: members.length },
    };
  }

  async findPastors() {
    return this.findByPrefix('PASTOR');
  }

  async findElders() {
    return this.findByPrefix('ELDER');
  }

  // -----------------------------
  // UPDATE
  // -----------------------------
  async update(id: string, dto: UpdateMemberDto, user?: { id: bigint }) {
    return saveMemberEditor(this.prisma, this.auditService, dto, user?.id, id);
  }

  // -----------------------------
  // DELETE
  // -----------------------------
  async remove(id: string, user?: any) {
    const memberId = toBigInt(id);

    this.logger.warn(`DELETE_MEMBER_STARTED: ${id}`);

    const before = await this.prisma.member.findFirst({
      where: { id: memberId },
    });

    if (!before) throw new NotFoundException('Member not found');

    await this.prisma.member.delete({
      where: { id: memberId },
    });

    await this.auditService.log({
      action: 'MEMBER_DELETED',
      entity: 'Member',
      entityId: id,
      before,
      userId: user?.id,
    });

    this.logger.warn(`DELETE_MEMBER_SUCCESS: ${id}`);

    return {
      success: true,
      data: {},
      meta: {},
    };
  }

  // -----------------------------
  // ASSIGN MINISTRY
  // -----------------------------
  async assignMinistry(memberId: string, ministryId: string, user?: any) {
    this.logger.log(
      `ASSIGN_MINISTRY_STARTED: member=${memberId} ministry=${ministryId}`,
    );

    await this.prisma.memberMinistry.create({
      data: {
        memberId: toBigInt(memberId),
        ministryId: toBigInt(ministryId),
      },
    });

    await this.auditService.log({
      action: 'MEMBER_ASSIGNED_MINISTRY',
      entity: 'Member',
      entityId: memberId,
      after: { ministryId },
      userId: user?.id,
    });

    this.logger.log(
      `ASSIGN_MINISTRY_SUCCESS: member=${memberId} ministry=${ministryId}`,
    );

    return {
      success: true,
      message: 'Member assigned to ministry',
      meta: {},
    };
  }

  // -----------------------------
  // REMOVE MINISTRY
  // -----------------------------
  async removeMinistry(memberId: string, ministryId: string, user?: any) {
    this.logger.warn(
      `REMOVE_MINISTRY_STARTED: member=${memberId} ministry=${ministryId}`,
    );

    await this.prisma.memberMinistry.delete({
      where: {
        memberId_ministryId: {
          memberId: toBigInt(memberId),
          ministryId: toBigInt(ministryId),
        },
      },
    });

    await this.auditService.log({
      action: 'MEMBER_REMOVED_MINISTRY',
      entity: 'Member',
      entityId: memberId,
      after: { ministryId },
      userId: user?.id,
    });

    this.logger.warn(
      `REMOVE_MINISTRY_SUCCESS: member=${memberId} ministry=${ministryId}`,
    );

    return {
      success: true,
      message: 'Member removed from ministry',
      meta: {},
    };
  }

  // -----------------------------
  // EXPORT xlsx
  // -----------------------------

  async exportToXlsx(query: QueryMemberDto): Promise<{
    success: boolean;
    buffer: Buffer;
    meta: { count: number };
  }> {
    this.logger.log(`EXPORT_MEMBERS_XLSX_STARTED`);

    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.homecellId) where.homecellId = query.homecellId;
    if (query.prefix) where.prefix = memberPrefixWhere(query.prefix);
    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search } },
        { middleName: { contains: query.search } },
        { lastName: { contains: query.search } },
        { memberNumber: { contains: query.search } },
      ];
    }

    const members = await this.prisma.member.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        bio: true,
        homecell: true,
        ministries: {
          where: { ministry: { deletedAt: null } },
          include: { ministry: true },
        },
      },
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Church Management System';
    wb.created = new Date();

    const ws = wb.addWorksheet('Members', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    // ── Column definitions ──────────────────────────────────────────────────
    ws.columns = [
      ...MEMBER_ROSTER_COLUMNS.map((column) => ({
        header: column.header,
        key: column.key,
        width: column.width,
      })),
      { header: 'Directory record ID', key: 'directoryId', width: 18 },
      { header: 'Church title', key: 'prefix', width: 14 },
      { header: 'Membership status', key: 'status', width: 18 },
      { header: 'Baptized', key: 'baptized', width: 12 },
      { header: 'Baptism date', key: 'baptismDate', width: 18 },
      { header: 'Location', key: 'location', width: 24 },
      { header: 'Homecell', key: 'homecell', width: 24 },
      { header: 'Ministries', key: 'ministries', width: 36 },
      { header: 'Biography', key: 'bio', width: 48 },
      { header: 'Created At', key: 'createdAt', width: 22 },
    ];

    // ── Header row styling ──────────────────────────────────────────────────
    const headerRow = ws.getRow(1);
    headerRow.eachCell((cell) => {
      cell.font = {
        name: 'Arial',
        bold: true,
        color: { argb: 'FFFFFFFF' },
        size: 11,
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF2D3A8C' },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'center',
        wrapText: true,
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFAAAAAA' } },
      };
    });
    headerRow.height = 52;

    // ── Data rows ───────────────────────────────────────────────────────────
    members.forEach((m, i) => {
      const row = ws.addRow({
        memberNumber: m.memberNumber ?? '',
        firstName: m.firstName ?? '',
        middleName: m.middleName ?? '',
        lastName: m.lastName ?? '',
        postalAddress: m.postalAddress ?? '',
        physicalAddress: m.physicalAddress ?? '',
        phone: m.phone ?? '',
        emailAddress: m.emailAddress ?? '',
        dateOfBirthKnown: m.dateOfBirthKnown ?? '',
        dateOfBirthText: m.dateOfBirthText ?? '',
        baptismDateKnown: m.baptismDateKnown ?? '',
        baptismDateText: m.baptismDateText ?? '',
        maritalStatus: m.maritalStatus ?? '',
        ownChildren: m.ownChildren ?? '',
        dependentChildren: m.dependentChildren ?? '',
        employmentStatus: m.employmentStatus ?? '',
        educationalQualifications: m.educationalQualifications ?? '',
        belongsToHomeCell: m.belongsToHomeCell ?? '',
        homeCellAffiliation: m.homeCellAffiliation ?? '',
        lastCongregation: m.lastCongregation ?? '',
        joinedChurchDateKnown: m.joinedChurchDateKnown ?? '',
        joinedChurchDateText: m.joinedChurchDateText ?? '',
        homeVillage: m.homeVillage ?? '',
        traditionalAuthority: m.traditionalAuthority ?? '',
        homeDistrict: m.homeDistrict ?? '',
        nextOfKin: m.nextOfKin ?? '',
        nextOfKinPhone: m.nextOfKinPhone ?? '',
        householdHeadName: m.householdHeadName ?? '',
        householdHeadIsMember: m.householdHeadIsMember ?? '',
        householdHeadPhone: m.householdHeadPhone ?? '',
        directoryId: m.id.toString(),
        prefix: m.prefix ?? '',
        status: m.status ?? '',
        baptized: m.baptized ? 'Yes' : 'No',
        baptismDate: m.baptismDate ? new Date(m.baptismDate) : '',
        location: m.location ?? '',
        homecell: m.homecell?.name ?? '',
        ministries: m.ministries.map((mm) => mm.ministry.name).join('; '),
        bio: m.bio?.bio ?? '',
        createdAt: new Date(m.createdAt),
      });

      // Alternate row shading
      const rowFill: ExcelJS.Fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: i % 2 === 0 ? 'FFFFFFFF' : 'FFF4F6FB' },
      };

      row.eachCell((cell) => {
        cell.font = { name: 'Arial', size: 10 };
        cell.fill = rowFill;
        cell.alignment = { vertical: 'middle', wrapText: true };
      });

      // Format date columns
      const baptismCell = row.getCell('baptismDate');
      const createdCell = row.getCell('createdAt');
      if (baptismCell.value) baptismCell.numFmt = 'yyyy-mm-dd';
      createdCell.numFmt = 'yyyy-mm-dd hh:mm';

      row.height = 20;
    });

    // ── Summary row ─────────────────────────────────────────────────────────
    const totalRow = ws.addRow({
      firstName: `Total: ${members.length} members`,
    });
    totalRow.getCell('firstName').font = {
      name: 'Arial',
      bold: true,
      size: 10,
    };
    totalRow.getCell('firstName').fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE8EAF6' },
    };

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    this.logger.log(`EXPORT_MEMBERS_XLSX_SUCCESS: count=${members.length}`);

    return {
      success: true,
      buffer,
      meta: { count: members.length },
    };
  }
}
