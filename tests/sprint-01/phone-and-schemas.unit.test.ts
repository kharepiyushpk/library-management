import {
  changePasswordSchema,
  createStaffSchema,
  isEmailIdentifier,
  loginSchema,
  normalizeIndianPhone,
  signupSchema,
} from '@libms/shared';

describe('Sprint 1 · normalizeIndianPhone', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['91-9876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
  ])('normalises %s', (input, expected) => {
    expect(normalizeIndianPhone(input)).toBe(expected);
  });

  it.each(['12345', '5876543210', '98765432101', 'abcdefghij'])('rejects %s', (input) => {
    expect(normalizeIndianPhone(input)).toBeNull();
  });

  it('tells emails from phone numbers', () => {
    expect(isEmailIdentifier('a@b.in')).toBe(true);
    expect(isEmailIdentifier('9876543210')).toBe(false);
  });
});

describe('Sprint 1 · signup schema', () => {
  const base = { libraryName: 'Gyan Library', ownerName: 'Ravi Kumar', password: 'Secret@1234' };

  it('accepts email only, and lowercases it', () => {
    const out = signupSchema.parse({ ...base, email: 'Ravi@Example.COM' });
    expect(out.email).toBe('ravi@example.com');
    expect(out.phone).toBeUndefined();
  });

  it('accepts phone only, and normalises it', () => {
    expect(signupSchema.parse({ ...base, phone: '98765 43210' }).phone).toBe('+919876543210');
  });

  it('treats empty form fields as not given', () => {
    const out = signupSchema.parse({ ...base, email: '', phone: '9876543210' });
    expect(out.email).toBeUndefined();
  });

  it('needs an email or a phone', () => {
    expect(signupSchema.safeParse(base).success).toBe(false);
  });

  it('rejects short passwords and bad phones', () => {
    expect(signupSchema.safeParse({ ...base, email: 'a@b.in', password: 'short' }).success).toBe(
      false,
    );
    expect(signupSchema.safeParse({ ...base, phone: '12345' }).success).toBe(false);
  });
});

describe('Sprint 1 · other auth schemas', () => {
  it('login needs identifier and password', () => {
    expect(loginSchema.safeParse({ identifier: '', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: 'a@b.in', password: 'x' }).success).toBe(true);
  });

  it('new password must differ from the current one', () => {
    const same = { currentPassword: 'Secret@1234', newPassword: 'Secret@1234' };
    expect(changePasswordSchema.safeParse(same).success).toBe(false);
  });

  it('staff can only be MANAGER or STAFF', () => {
    const staff = { name: 'Asha', email: 'asha@b.in', password: 'Secret@1234' };
    expect(createStaffSchema.safeParse({ ...staff, role: 'STAFF' }).success).toBe(true);
    expect(createStaffSchema.safeParse({ ...staff, role: 'OWNER' }).success).toBe(false);
  });
});
