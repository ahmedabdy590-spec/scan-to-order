import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { webOrigins } from './common/origins';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: webOrigins(), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');
  Logger.log(`API listening on port ${port} (M-Pesa mode: ${process.env.MPESA_ENV || 'mock'})`, 'Bootstrap');
}
bootstrap();
