import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import type { CreateMemberDto } from './dto/create-member.dto';

export const MEMBER_ROSTER_COLUMNS = [
  { header: 'ID', key: 'memberNumber', width: 14 },
  { header: 'First name', key: 'firstName', width: 20 },
  { header: 'Middle name', key: 'middleName', width: 20 },
  { header: 'Last Name', key: 'lastName', width: 20 },
  { header: 'Postal address', key: 'postalAddress', width: 28 },
  {
    header:
      'Physical address (description of current place of residence i.e. location, plot /house number)',
    key: 'physicalAddress',
    width: 48,
  },
  { header: 'Working Phone number(s)', key: 'phone', width: 24 },
  { header: 'E-mail address', key: 'emailAddress', width: 28 },
  { header: 'Is the date of birth of known', key: 'dateOfBirthKnown', width: 30 },
  { header: 'What is your date of birth?', key: 'dateOfBirthText', width: 24 },
  {
    header: 'Is the Date/Year of baptism into the Church known?',
    key: 'baptismDateKnown',
    width: 38,
  },
  {
    header: 'What is your Date/Year of baptism into the Church',
    key: 'baptismDateText',
    width: 40,
  },
  { header: 'Marital status', key: 'maritalStatus', width: 20 },
  { header: 'Name (s) of own children', key: 'ownChildren', width: 30 },
  {
    header: 'Name (s) of dependent children',
    key: 'dependentChildren',
    width: 32,
  },
  { header: 'Employment status', key: 'employmentStatus', width: 22 },
  { header: 'Educational qualifications', key: 'educationalQualifications', width: 34 },
  { header: 'Do you belong to any Home cell?', key: 'belongsToHomeCell', width: 30 },
  { header: 'Home Cell Affiliation', key: 'homeCellAffiliation', width: 25 },
  {
    header: 'Last Congregation before Church of Christ at Redcross',
    key: 'lastCongregation',
    width: 42,
  },
  {
    header: 'Is the Date of joining Church of Christ at Red-Cross known?',
    key: 'joinedChurchDateKnown',
    width: 46,
  },
  { header: 'Date added to\u00a0 Church of Christ', key: 'joinedChurchDateText', width: 28 },
  { header: 'What is your home village?', key: 'homeVillage', width: 26 },
  {
    header: 'Who is your home Traditional Authority?',
    key: 'traditionalAuthority',
    width: 34,
  },
  { header: 'What is your home district?', key: 'homeDistrict', width: 26 },
  { header: 'Next of kin', key: 'nextOfKin', width: 22 },
  {
    header: 'Next of kin working phone number (s)',
    key: 'nextOfKinPhone',
    width: 34,
  },
  {
    header: 'Name of the head of household',
    key: 'householdHeadName',
    width: 32,
  },
  {
    header: 'Is the\u00a0 head of household a member of Church of Christ?',
    key: 'householdHeadIsMember',
    width: 42,
  },
  {
    header: 'Head of household working phone number',
    key: 'householdHeadPhone',
    width: 36,
  },
] as const;

export type MemberImportRow = CreateMemberDto & { issues: string[] };

const heading = (value: string) =>
  value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, '');

function cellText(cell: ExcelJS.Cell): string {
  const value = cell.value;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && typeof value === 'object' && 'result' in value) {
    const result = value.result;
    if (result instanceof Date) return result.toISOString().slice(0, 10);
    if (result !== null && result !== undefined) return String(result).trim();
  }
  return String(cell.text ?? '').trim();
}

function dateOnly(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

function affirmative(value: string) {
  return /^(yes|y|true|1)$/i.test(value.trim());
}

export async function parseMemberWorkbook(
  fileName: string,
  buffer: Buffer,
): Promise<MemberImportRow[]> {
  if (buffer.length > 10 * 1024 * 1024)
    throw new BadRequestException('Choose a workbook smaller than 10 MB.');
  const workbook = new ExcelJS.Workbook();
  const extension = fileName.toLowerCase().split('.').pop();
  if (extension === 'xlsx') {
    const arrayBuffer = new ArrayBuffer(buffer.length);
    new Uint8Array(arrayBuffer).set(buffer);
    await workbook.xlsx.load(arrayBuffer);
  }
  else if (extension === 'csv')
    await workbook.csv.read(Readable.from([buffer]));
  else throw new BadRequestException('Choose an .xlsx or .csv member register.');

  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException('The workbook has no worksheet.');
  if (sheet.actualRowCount > 2_001)
    throw new BadRequestException('Import at most 2,000 members at a time.');

  const firstRow = sheet.getRow(1);
  const indexes = new Map<string, number>();
  firstRow.eachCell({ includeEmpty: false }, (cell, index) => {
    const key = heading(cellText(cell));
    if (key && !indexes.has(key)) indexes.set(key, index);
  });
  const hasHeader =
    indexes.has('firstname') || indexes.has('id') || indexes.has('membernumber');
  if (hasHeader && (!indexes.has('firstname') || !indexes.has('lastname')))
    throw new BadRequestException(
      'The header row needs First name and Last Name columns.',
    );

  const aliases: Record<string, string[]> = {
    memberNumber: ['id', 'memberid', 'membernumber'],
    firstName: ['firstname', 'givenname'],
    middleName: ['middlename'],
    lastName: ['lastname', 'surname', 'familyname'],
    postalAddress: ['postaladdress'],
    physicalAddress: [
      heading(
        'Physical address (description of current place of residence i.e. location, plot /house number)',
      ),
      'physicaladdress',
    ],
    phone: ['workingphonenumbers', 'phone', 'phonenumber'],
    emailAddress: ['emailaddress', 'email'],
    dateOfBirthKnown: ['isthedateofbirthofknown', 'dateofbirthknown'],
    dateOfBirthText: ['whatisyourdateofbirth', 'dateofbirth'],
    baptismDateKnown: [
      'isthedateyearofbaptismintothechurchknown',
      'baptismdateknown',
    ],
    baptismDateText: [
      'whatisyourdateyearofbaptismintothechurch',
      'baptismdate',
    ],
    maritalStatus: ['maritalstatus'],
    ownChildren: ['namesofownchildren', 'ownchildren'],
    dependentChildren: ['namesofdependentchildren', 'dependentchildren'],
    employmentStatus: ['employmentstatus'],
    educationalQualifications: ['educationalqualifications'],
    belongsToHomeCell: ['doyoubelongtoanyhomecell', 'belongstohomecell'],
    homeCellAffiliation: ['homecellaffiliation'],
    lastCongregation: [
      'lastcongregationbeforechurchofchristatredcross',
      'lastcongregation',
    ],
    joinedChurchDateKnown: [
      'isthedateofjoiningchurchofchristatredcrossknown',
      'joinedchurchdateknown',
    ],
    joinedChurchDateText: [
      'dateaddedtochurchofchrist',
      'joinedchurchdate',
    ],
    homeVillage: ['whatisyourhomevillage', 'homevillage'],
    traditionalAuthority: [
      'whoisyourhometraditionalauthority',
      'traditionalauthority',
    ],
    homeDistrict: ['whatisyourhomedistrict', 'homedistrict'],
    nextOfKin: ['nextofkin'],
    nextOfKinPhone: ['nextofkinworkingphonenumbers', 'nextofkinphone'],
    householdHeadName: ['nameoftheheadofhousehold', 'householdheadname'],
    householdHeadIsMember: [
      'istheheadofhouseholdamemberofchurchofchrist',
      'householdheadismember',
    ],
    householdHeadPhone: [
      'headofhouseholdworkingphonenumber',
      'householdheadphone',
    ],
  };
  const rows: MemberImportRow[] = [];
  for (let rowNumber = hasHeader ? 2 : 1; rowNumber <= sheet.actualRowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const raw: Record<string, string> = {};
    if (hasHeader) {
      for (const [key, candidates] of Object.entries(aliases)) {
        const index = candidates
          .map((candidate) => indexes.get(candidate))
          .find((value) => value !== undefined);
        raw[key] = index === undefined ? '' : cellText(row.getCell(index));
      }
      // Older CSV exports use a few application-specific headings.
      for (const key of ['status', 'prefix', 'location']) {
        const index = indexes.get(key);
        if (index !== undefined) raw[key] = cellText(row.getCell(index));
      }
    } else {
      raw.firstName = cellText(row.getCell(1));
      raw.lastName = cellText(row.getCell(2));
      raw.phone = cellText(row.getCell(3));
      raw.status = cellText(row.getCell(4));
      raw.prefix = cellText(row.getCell(5));
      raw.location = cellText(row.getCell(6));
    }
    if (Object.values(raw).every((value) => !value)) continue;
    const baptismDateText = raw.baptismDateText || '';
    const homeDistrict = raw.homeDistrict || '';
    const rowValue: MemberImportRow = {
      firstName: raw.firstName || '',
      middleName: raw.middleName || '',
      lastName: raw.lastName || '',
      memberNumber: raw.memberNumber || '',
      postalAddress: raw.postalAddress || '',
      physicalAddress: raw.physicalAddress || '',
      phone: raw.phone || '',
      emailAddress: raw.emailAddress || '',
      dateOfBirthKnown: raw.dateOfBirthKnown || '',
      dateOfBirthText: raw.dateOfBirthText || '',
      baptismDateKnown: raw.baptismDateKnown || '',
      baptismDateText,
      maritalStatus: raw.maritalStatus || '',
      ownChildren: raw.ownChildren || '',
      dependentChildren: raw.dependentChildren || '',
      employmentStatus: raw.employmentStatus || '',
      educationalQualifications: raw.educationalQualifications || '',
      belongsToHomeCell: raw.belongsToHomeCell || '',
      homeCellAffiliation: raw.homeCellAffiliation || '',
      lastCongregation: raw.lastCongregation || '',
      joinedChurchDateKnown: raw.joinedChurchDateKnown || '',
      joinedChurchDateText: raw.joinedChurchDateText || '',
      homeVillage: raw.homeVillage || '',
      traditionalAuthority: raw.traditionalAuthority || '',
      homeDistrict,
      nextOfKin: raw.nextOfKin || '',
      nextOfKinPhone: raw.nextOfKinPhone || '',
      householdHeadName: raw.householdHeadName || '',
      householdHeadIsMember: raw.householdHeadIsMember || '',
      householdHeadPhone: raw.householdHeadPhone || '',
      location: raw.location || '',
      status: raw.status || 'MEMBER',
      prefix: raw.prefix || '',
      isBaptized:
        affirmative(raw.baptismDateKnown || '') || Boolean(baptismDateText),
      ...(dateOnly(baptismDateText)
        ? { baptismDate: dateOnly(baptismDateText) }
        : {}),
      issues: [],
    };
    if (!rowValue.firstName) rowValue.issues.push('First name required');
    if (!rowValue.lastName) rowValue.issues.push('Last name required');
    if (!['VISITOR', 'MEMBER'].includes(rowValue.status))
      rowValue.issues.push('Status must be VISITOR or MEMBER');
    rows.push(rowValue);
  }

  const numbered = new Map<string, number[]>();
  const named = new Map<string, number[]>();
  rows.forEach((row, index) => {
    if (row.memberNumber?.trim()) {
      const key = row.memberNumber.trim().toLocaleLowerCase();
      numbered.set(key, [...(numbered.get(key) ?? []), index]);
    } else {
      const key = [row.firstName, row.middleName, row.lastName]
        .map((value) => value?.trim().toLocaleLowerCase() ?? '')
        .join('|');
      named.set(key, [...(named.get(key) ?? []), index]);
    }
  });
  for (const indexes of numbered.values())
    if (indexes.length > 1)
      for (const index of indexes)
        rows[index].issues.push('ID appears more than once in this file');
  for (const indexes of named.values())
    if (indexes.length > 1)
      for (const index of indexes)
        rows[index].issues.push(
          'Duplicate full name; add a unique ID before importing these rows',
        );
  return rows;
}
