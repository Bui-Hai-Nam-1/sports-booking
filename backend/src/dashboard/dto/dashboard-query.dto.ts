
import {
  IsOptional,
  IsString,
  IsDateString,
} from 'class-validator';

export class DashboardQueryDto {
  @IsOptional()
  @IsDateString(
    {},
    { message: 'from phải là ngày hợp lệ theo định dạng ISO 8601' },
  )
  from?: string;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'to phải là ngày hợp lệ theo định dạng ISO 8601' },
  )
  to?: string;

  @IsOptional()
  @IsString({ message: 'venueId phải là chuỗi' })
  venueId?: string;
}
