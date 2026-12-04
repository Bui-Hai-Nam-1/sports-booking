
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class BookingSlotInputDto {
  @IsDateString()
  startAt!: string;

  @IsDateString()
  endAt!: string;
}

/**
 * Một sân con trong đơn đặt nhiều sân.
 * Mỗi sân có danh sách các khung giờ cần đặt riêng.
 */
export class CourtBookingInputDto {
  @IsString()
  @MinLength(1)
  courtId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => BookingSlotInputDto)
  slots!: BookingSlotInputDto[];
}

export class CheckAvailabilityDto {
  /**
   * Cách đặt cũ: một sân.
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  courtId?: string;

  @IsOptional()
  @IsDateString()
  startAt?: string;

  @IsOptional()
  @IsDateString()
  endAt?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => BookingSlotInputDto)
  slots?: BookingSlotInputDto[];

  /**
   * Cách đặt mới: nhiều sân trong cùng một đơn.
   */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CourtBookingInputDto)
  courts?: CourtBookingInputDto[];
}

export class CreateBookingDto extends CheckAvailabilityDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
