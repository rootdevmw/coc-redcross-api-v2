import {
  IsOptional,
  IsString,
  IsDateString,
  IsBoolean,
  IsArray,
  ArrayUnique,
  ValidateIf,
} from 'class-validator';

export class CreateMemberDto {
  @IsOptional()
  @IsString()
  memberNumber?: string;

  @IsString()
  firstName!: string;

  @IsOptional()
  @IsString()
  middleName?: string;

  @IsString()
  lastName!: string;

  @IsString()
  prefix!: string; //PASTOR, DEACON, SISTER, BROTHER

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  emailAddress?: string;

  @IsOptional()
  @IsString()
  postalAddress?: string;

  @IsOptional()
  @IsString()
  physicalAddress?: string;

  @IsOptional()
  @IsString()
  dateOfBirthKnown?: string;

  @IsOptional()
  @IsString()
  dateOfBirthText?: string;

  @IsOptional()
  @IsString()
  baptismDateKnown?: string;

  @IsOptional()
  @IsString()
  baptismDateText?: string;

  @IsOptional()
  @IsString()
  maritalStatus?: string;

  @IsOptional()
  @IsString()
  ownChildren?: string;

  @IsOptional()
  @IsString()
  dependentChildren?: string;

  @IsOptional()
  @IsString()
  employmentStatus?: string;

  @IsOptional()
  @IsString()
  educationalQualifications?: string;

  @IsOptional()
  @IsString()
  belongsToHomeCell?: string;

  @IsOptional()
  @IsString()
  homeCellAffiliation?: string;

  @IsOptional()
  @IsString()
  lastCongregation?: string;

  @IsOptional()
  @IsString()
  joinedChurchDateKnown?: string;

  @IsOptional()
  @IsString()
  joinedChurchDateText?: string;

  @IsOptional()
  @IsString()
  homeVillage?: string;

  @IsOptional()
  @IsString()
  traditionalAuthority?: string;

  @IsOptional()
  @IsString()
  homeDistrict?: string;

  @IsOptional()
  @IsString()
  nextOfKin?: string;

  @IsOptional()
  @IsString()
  nextOfKinPhone?: string;

  @IsOptional()
  @IsString()
  householdHeadName?: string;

  @IsOptional()
  @IsString()
  householdHeadIsMember?: string;

  @IsOptional()
  @IsString()
  householdHeadPhone?: string;

  @IsString()
  status!: string; // Visitor | Member

  @IsBoolean()
  isBaptized!: boolean;

  @IsOptional()
  @ValidateIf((_object: unknown, value: unknown) => value !== '')
  @IsDateString()
  baptismDate?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  homecellId?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  ministryIds?: string[];

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  bio?: string;
}
