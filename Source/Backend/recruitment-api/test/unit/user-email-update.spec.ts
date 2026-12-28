import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { UpdateUserDto } from '../../src/modules/users/dto/user.dto';

describe('UpdateUserDto email', () => {
  it('trims and lowercases an email address', async () => {
    const dto = plainToInstance(UpdateUserDto, { email: '  ADA@example.com  ', version: 1 });

    expect(dto.email).toBe('ada@example.com');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects invalid email addresses', async () => {
    const dto = plainToInstance(UpdateUserDto, { email: 'not-an-email', version: 1 });

    expect(await validate(dto)).toEqual(
      expect.arrayContaining([expect.objectContaining({ property: 'email' })])
    );
  });
});
