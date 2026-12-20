import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { LocationType } from '../generated/prisma/client';

export class LocationDto {
  @IsEnum(LocationType) type: LocationType;
  @IsString() @MinLength(2) label: string;
}

export class UpdateLocationDto {
  @IsOptional() @IsString() @MinLength(2) label?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
