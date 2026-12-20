import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderStatus } from '../generated/prisma/client';

export class OrderLineDto {
  @IsString() menuItemId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(50) quantity: number;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class CreateOrderDto {
  /** From the QR code, for dine-in and room service. */
  @IsOptional() @IsString() qrToken?: string;

  /** For ordering before arrival (instead of qrToken). */
  @IsOptional() @IsString() bookingReference?: string;
  @IsOptional() @IsString() bookingPhone?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => OrderLineDto)
  items: OrderLineDto[];

  @IsOptional() @IsString() @MaxLength(80) guestName?: string;
  @IsOptional() @IsString() @MaxLength(20) guestPhone?: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class AddItemsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => OrderLineDto)
  items: OrderLineDto[];
}

export class UpdateStatusDto {
  @IsEnum(OrderStatus) status: OrderStatus;
}

export class ListOrdersQuery {
  /** Comma separated, e.g. PLACED,ACCEPTED. Default: all open orders. */
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() locationId?: string;
  /** YYYY-MM-DD, Nairobi date. Default: open orders of any day. */
  @IsOptional() @IsString() date?: string;
}
