// Respostas JSON e leitura do corpo dos pedidos, usadas pelas duas partes da API.

import type { IncomingMessage, ServerResponse } from 'node:http';

export const json = (res: ServerResponse, data: unknown, status = 200, headers: Record<string, string> = {}) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
};

/** Corpo JSON do pedido; null se passar do limite ou não for JSON. */
export async function readBody<T>(req: IncomingMessage, limite: number): Promise<T | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limite) return null;
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
  } catch {
    return null;
  }
}
