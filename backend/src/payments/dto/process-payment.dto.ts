import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';

/** Only provider tokens reach the API: the card itself is tokenized in the browser. */
export class ProcessPaymentDto {
  @IsUUID()
  saleId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  providerCardToken!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  acceptanceToken!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  personalDataAuthToken!: string;
}
