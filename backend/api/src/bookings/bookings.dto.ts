import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class VerifyBookingDto {
  @IsString() reference: string;
  @IsString() phone: string;
}

export class CreateBookingDto {
  @IsString() @MinLength(3) @MaxLength(30) reference: string;
  @IsString() guestName: string;
  @IsString() phone: string;
  @IsOptional() @IsString() roomLabel?: string;
  @IsDateString() arrivalDate: string;
}
