import type { Request, Response } from 'express';
import { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';

let appPromise: Promise<INestApplication> | undefined;

async function getApp(): Promise<INestApplication> {
  appPromise ??= createApp().then(async (app) => {
    await app.init();
    return app;
  });
  return appPromise;
}

export default async function handler(
  req: Request,
  res: Response,
): Promise<void> {
  const app = await getApp();
  const requestUrl = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const routePath = requestUrl.searchParams.get('path') ?? '/';
  requestUrl.searchParams.delete('path');
  req.url = `${routePath.startsWith('/') ? routePath : `/${routePath}`}${
    requestUrl.searchParams.size ? `?${requestUrl.searchParams}` : ''
  }`;
  app.getHttpAdapter().getInstance()(req, res);
}
