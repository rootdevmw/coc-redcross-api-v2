import {
  IsOptional,
  IsString,
  IsBoolean,
  IsDateString,
  IsArray,
  ValidateIf,
} from 'class-validator';

export class StreamDestinationDto {
  @IsOptional()
  @IsString()
  platformId?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  watchUrl?: string;
}

export class CreateStreamDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsBoolean()
  isLive?: boolean;

  @IsOptional()
  @ValidateIf((_object: unknown, value: unknown) => value !== '')
  @IsDateString()
  startsAt?: string | null;

  @IsOptional()
  @ValidateIf((_object: unknown, value: unknown) => value !== '')
  @IsDateString()
  endsAt?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  platformIds?: string[];

  @IsOptional()
  @IsArray()
  destinations?: StreamDestinationDto[];
}
