import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class CreateSaleDto {
  @IsUUID()
  customerId!: string;

  @IsUUID()
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  idempotencyKey!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  recipientName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  recipientPhone!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(320)
  address!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  additionalInformation?: string;
}
