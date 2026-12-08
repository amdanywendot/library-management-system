import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

export async function createApp() {
  const app = await NestFactory.create(AppModule);
  const clientUrl = process.env.CLIENT_URL;

  if (process.env.NODE_ENV === 'production' && !clientUrl) {
    throw new Error('CLIENT_URL must be set in production');
  }

  app.enableCors({
    origin: clientUrl ? [clientUrl] : true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  return app;
}
