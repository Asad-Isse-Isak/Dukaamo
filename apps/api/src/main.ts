import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

export function configureApp(app: INestApplication): void {
  const corsOrigins = (
    process.env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:3002,http://localhost:8081'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(cookieParser());

  app.use(
    helmet({
      contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      const localDevelopmentOrigin =
        process.env.NODE_ENV !== 'production' &&
        /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin ?? '');
      callback(null, !origin || corsOrigins.includes(origin) || localDevelopmentOrigin);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Correlation-Id'],
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('DUKAAMO API')
    .setDescription('DUKAAMO Somali Wholesale & Retail Marketplace API')
    .setVersion('0.1.0')
    .addBearerAuth()
    .addTag('health', 'Service liveness & dependency readiness')
    .addTag('platform', 'Public platform metadata & feature flags')
    .addTag('auth', 'Identity, sessions, verification, recovery & MFA')
    .addTag('rbac', 'Role-based access control & CASL policies')
    .addTag('profile', 'User profiles, delivery addresses & SO/EN localization')
    .addTag('sellers', 'Seller registration, KYC document metadata & verification workflow')
    .addTag('admin-sellers', 'Admin seller verification queue & review actions')
    .addTag('businesses', 'Public discovery for verified Shops & Restaurants')
    .addTag('seller-businesses', 'Seller Center Shop & Restaurant profile management')
    .addTag('admin-businesses', 'Admin business visibility & public eligibility governance')
    .addTag('media', 'Cloudinary signed media uploads & private KYC document delivery')
    .addTag('catalog', 'Public category, brand & product discovery for buyers')
    .addTag('seller-catalog', 'Seller Center product, variant, pricing & inventory management')
    .addTag('admin-catalog', 'Admin product moderation & category/brand taxonomy governance')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  configureApp(app);

  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port, process.env.API_HOST ?? '0.0.0.0');
}

if (require.main === module) {
  void bootstrap();
}
