import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateDeliveryDto {
  @IsUUID()
  saleId!: string;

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
