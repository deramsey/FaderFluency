import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StaticTestServer {
  baseUrl: string;
  setPage(path: string, html: string): void;
  close(): Promise<void>;
}

export async function startStaticTestServer(pages: Record<string, string> = {}): Promise<StaticTestServer> {
  const map = new Map<string, string>(Object.entries(pages));

  const server = createServer((req, res) => {
    const pathname = (req.url ?? '/').split('?')[0] ?? '/';
    const body = map.get(pathname);
    if (body === undefined) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    setPage(path: string, html: string) {
      map.set(path, html);
    },
    close() {
      return new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
