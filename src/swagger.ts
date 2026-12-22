import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'docs';

/**
 * Monte la documentation OpenAPI :
 * - interface Swagger UI sur /docs
 * - document JSON sur /docs-json (YAML sur /docs-yaml)
 */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Compta API')
    .setDescription("API de l'assistant comptable")
    .setVersion('0.0.1')
    .addBearerAuth()
    .build();

  const documentFactory = () => SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(SWAGGER_PATH, app, documentFactory, {
    customSiteTitle: 'Compta API — Documentation',
    swaggerOptions: { persistAuthorization: true },
  });
}
