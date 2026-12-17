import { hashPassword, verifyPassword } from './password';

describe('password', () => {
  it('genera un hash distinto del texto plano y lo verifica', async () => {
    const hash = await hashPassword('Secreta123!', 4);
    expect(hash).not.toBe('Secreta123!');
    await expect(verifyPassword('Secreta123!', hash)).resolves.toBe(true);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const hash = await hashPassword('Secreta123!', 4);
    await expect(verifyPassword('Otra123!', hash)).resolves.toBe(false);
  });
});
