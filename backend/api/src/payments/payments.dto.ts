import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PayMethod } from '../generated/prisma/client';

export class StkPushDto {
  @IsString() orderId: string;
  @IsString() phone: string;
}

export class ManualPaymentDto {
  @IsString() orderId: string;
  @IsIn([PayMethod.CASH, PayMethod.CARD, PayMethod.ROOM_CHARGE]) method: PayMethod;
  /** Defaults to the full balance. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) amountKes?: number;
}
