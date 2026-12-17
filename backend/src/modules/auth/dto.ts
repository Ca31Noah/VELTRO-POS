import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Correo electrónico inválido' })
  email: string;

  @IsString()
  @MinLength(1, { message: 'La contraseña es obligatoria' })
  password: string;
}

export class RefreshTokenDto {
  @IsString()
  @MinLength(16, { message: 'Refresh token inválido' })
  refreshToken: string;
}
