import bcrypt from 'bcryptjs';

export const hashPassword = (plain: string, rounds = 10): Promise<string> =>
  bcrypt.hash(plain, rounds);

export const verifyPassword = (plain: string, hash: string): Promise<boolean> =>
  bcrypt.compare(plain, hash);
