
import { Type } from "class-transformer";
import { PricingType } from "@prisma/client";
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from "class-validator";

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export class CreatePricingRuleDto {
  @IsEnum(PricingType)
  type!: PricingType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number | null;

  @IsString()
  @Matches(timePattern)
  startsAt!: string;

  @IsString()
  @Matches(timePattern)
  endsAt!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  pricePerHour!: number;
}
