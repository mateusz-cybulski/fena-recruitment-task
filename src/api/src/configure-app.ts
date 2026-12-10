import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Environment } from './environment.js';

export function configureApp(
  app: NestExpressApplication,
  environment: Environment,
) {
  app.enableShutdownHooks();
  // TLS ends at the load balancer; trust its forwarded headers so generated URLs are https.
  app.set('trust proxy', true);
  if (environment.FRONTEND_URL) {
    app.enableCors({ origin: environment.FRONTEND_URL });
  }

  const openApiConfig = new DocumentBuilder()
    .setTitle('Orders API')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, openApiConfig),
  );
}
