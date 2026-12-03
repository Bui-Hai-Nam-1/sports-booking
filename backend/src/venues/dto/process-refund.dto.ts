
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ProcessRefundDto {
  @IsIn(['COMPLETED', 'REJECTED'])
  status!: 'COMPLETED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  transactionReference?: string;
}
