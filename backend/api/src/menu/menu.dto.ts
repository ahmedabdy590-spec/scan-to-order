import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUrl, Max, Min, MinLength } from 'class-validator';

export class CategoryDto {
  @IsString() @MinLength(2) name: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
}

export class UpdateCategoryDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
}

export class MenuItemDto {
  @IsString() @MinLength(2) name: string;
  @IsOptional() @IsString() description?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) priceKes: number;
  @IsOptional() @IsUrl() imageUrl?: string;
  @IsOptional() @IsBoolean() available?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(240) prepMinutes?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsString() categoryId: string;
}

export class UpdateMenuItemDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) priceKes?: number;
  @IsOptional() @IsUrl() imageUrl?: string;
  @IsOptional() @IsBoolean() available?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(240) prepMinutes?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[];
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsString() categoryId?: string;
}

export class AvailabilityDto {
  @IsBoolean() available: boolean;
}
