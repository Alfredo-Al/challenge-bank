import { validate } from 'class-validator';
import { CreateSaleDto } from './create-sale.dto.js';

function validInput(): CreateSaleDto {
  return Object.assign(new CreateSaleDto(), {
    customerId: '50578ef4-6a3c-4439-8099-e2d65213a8f8',
    productId: 'dce3a7be-17e7-4bb5-b93a-431c37e10207',
    quantity: 2,
    idempotencyKey: 'checkout-test',
    recipientName: 'Test Customer',
    recipientPhone: '3000000000',
    address: 'Calle 1 # 2-3',
    city: 'Bogota',
  });
}

describe('CreateSaleDto', () => {
  it('accepts a positive integer quantity', async () => {
    await expect(validate(validInput())).resolves.toHaveLength(0);
  });

  it.each([0, -1, 1.5])('rejects invalid quantity %s', async (quantity) => {
    const input = validInput();
    input.quantity = quantity;
    await expect(validate(input)).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ property: 'quantity' })]));
  });

  it('rejects missing identifiers and idempotency key', async () => {
    const input = validInput();
    input.customerId = 'invalid';
    input.productId = 'invalid';
    input.idempotencyKey = '';
    const errors = await validate(input);
    expect(errors.map((error) => error.property)).toEqual(expect.arrayContaining(['customerId', 'productId', 'idempotencyKey']));
  });
});
