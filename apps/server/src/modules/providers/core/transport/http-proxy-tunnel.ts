import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { formatProxyUrl, isProxyBypassed } from './proxy-matcher';
import type { ProviderProxyConfig } from './proxy-types';

export interface HttpProxyConnectOptions {
  proxyHost: string;
  proxyPort: number;
  isProxyTls?: boolean;
  targetHost: string;
  targetPort: number;
  auth?: {
    username?: string;
    password?: string;
  };
  headers?: Record<string, string>;
  tlsOptions?: ProviderProxyConfig['tls'];
  timeoutMs?: number;
}

/**
 * Establishes an HTTP CONNECT tunnel socket through an HTTP or HTTPS forward proxy.
 */
export function createHttpConnectTunnel(options: HttpProxyConnectOptions): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const timeout = options.timeoutMs ?? 10_000;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cleanedUp = false;

    const cleanup = () => {
      cleanedUp = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const onConnect = (rawSocket: net.Socket) => {
      const connectHeaders: string[] = [
        `CONNECT ${options.targetHost}:${options.targetPort} HTTP/1.1`,
        `Host: ${options.targetHost}:${options.targetPort}`,
        'Proxy-Connection: Keep-Alive',
      ];

      if (options.auth?.username || options.auth?.password) {
        const user = options.auth.username || '';
        const pass = options.auth.password || '';
        const authBase64 = Buffer.from(`${user}:${pass}`).toString('base64');
        connectHeaders.push(`Proxy-Authorization: Basic ${authBase64}`);
      }

      if (options.headers) {
        for (const [k, v] of Object.entries(options.headers)) {
          connectHeaders.push(`${k}: ${v}`);
        }
      }

      connectHeaders.push('\r\n');
      rawSocket.write(connectHeaders.join('\r\n'));

      let buffer = '';
      const onData = (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        const headerEndIndex = buffer.indexOf('\r\n\r\n');
        if (headerEndIndex !== -1) {
          rawSocket.removeListener('data', onData);
          cleanup();

          const statusLine = buffer.split('\r\n')[0];
          const match = statusLine.match(/HTTP\/\d\.\d\s+(\d+)/i);
          const statusCode = match ? Number.parseInt(match[1], 10) : 0;

          if (statusCode >= 200 && statusCode < 300) {
            resolve(rawSocket);
          } else {
            rawSocket.destroy();
            reject(new Error(`HTTP CONNECT tunnel failed with status ${statusCode}: ${statusLine}`));
          }
        }
      };

      rawSocket.on('data', onData);
    };

    let socket: net.Socket;

    if (options.isProxyTls) {
      socket = tls.connect({
        host: options.proxyHost,
        port: options.proxyPort,
        servername: options.tlsOptions?.servername || options.proxyHost,
        rejectUnauthorized: options.tlsOptions?.rejectUnauthorized !== false,
        ca: options.tlsOptions?.ca,
        cert: options.tlsOptions?.cert,
        key: options.tlsOptions?.key,
      });
      (socket as tls.TLSSocket).once('secureConnect', () => onConnect(socket));
    } else {
      socket = net.connect({
        host: options.proxyHost,
        port: options.proxyPort,
      });
      socket.once('connect', () => onConnect(socket));
    }

    timer = setTimeout(() => {
      if (!cleanedUp) {
        cleanup();
        socket.destroy(
          new Error(`HTTP CONNECT to ${options.proxyHost}:${options.proxyPort} timed out after ${timeout}ms`),
        );
      }
    }, timeout);

    socket.on('error', (err) => {
      cleanup();
      reject(err);
    });
  });
}

function getAmbientNoProxyList(): string[] {
  const raw = [process.env.NO_PROXY, process.env.no_proxy].filter(Boolean).join(',');
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function buildNodeRequestHeaders(
  input: string | URL | Request,
  init: RequestInit | undefined,
  hostHeader: string,
  extraHeaders?: Record<string, string>,
): Record<string, string> {
  const merged = new Headers(input instanceof Request ? input.headers : undefined);
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => {
      merged.set(key, value);
    });
  }
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      merged.set(key, value);
    }
  }
  if (!merged.has('host')) {
    merged.set('host', hostHeader);
  }
  if (!merged.has('connection')) {
    merged.set('connection', 'close');
  }

  const result: Record<string, string> = {};
  merged.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

async function resolveRequestBody(input: string | URL | Request, init?: RequestInit): Promise<Buffer | undefined> {
  const body = init?.body;
  if (body === undefined || body === null) {
    if (input instanceof Request && input.body !== null) {
      return Buffer.from(await input.clone().arrayBuffer());
    }
    return undefined;
  }
  if (typeof body === 'string') return Buffer.from(body);
  if (Buffer.isBuffer(body)) return body;
  if (ArrayBuffer.isView(body)) return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  return Buffer.from(await new Response(body).arrayBuffer());
}

function executeNodeHttpRequest(options: {
  client: typeof http | typeof https;
  requestOptions: http.RequestOptions | https.RequestOptions;
  method: string;
  bodyBuffer?: Buffer;
  signal?: AbortSignal | null;
  timeoutMs?: number;
  onCleanup?: () => void;
}): Promise<Response> {
  const { client, requestOptions, method, bodyBuffer, signal, timeoutMs, onCleanup } = options;
  if (signal?.aborted) {
    onCleanup?.();
    return Promise.reject(new DOMException('The operation was aborted', 'AbortError'));
  }

  return new Promise<Response>((resolveFetch, rejectFetch) => {
    let settled = false;
    let onAbort: (() => void) | undefined;
    const cleanup = () => {
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const headers = { ...((requestOptions.headers as Record<string, string> | undefined) ?? {}) };
    if (bodyBuffer && headers['content-length'] === undefined && headers['Content-Length'] === undefined) {
      headers['content-length'] = String(bodyBuffer.byteLength);
    }

    const req = client.request(
      {
        ...requestOptions,
        method,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => {
          if (settled) return;
          settled = true;
          cleanup();

          const bodyBuf = Buffer.concat(chunks);
          const responseHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (v !== undefined) {
              if (Array.isArray(v)) {
                for (const val of v) responseHeaders.append(k, val);
              } else {
                responseHeaders.set(k, v);
              }
            }
          }

          const status = res.statusCode || 200;
          const isNullBodyStatus =
            status === 101 || status === 204 || status === 205 || status === 304 || method === 'HEAD';
          resolveFetch(
            new Response(isNullBodyStatus ? null : bodyBuf, {
              status,
              statusText: res.statusMessage || 'OK',
              headers: responseHeaders,
            }),
          );
        });
        res.on('error', (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          onCleanup?.();
          rejectFetch(err);
        });
      },
    );

    if (signal) {
      onAbort = () => {
        if (settled) return;
        settled = true;
        const abortErr = new DOMException('The operation was aborted', 'AbortError');
        req.destroy(abortErr);
        onCleanup?.();
        rejectFetch(abortErr);
      };
      signal.addEventListener('abort', onAbort, { once: true });
    }

    if (timeoutMs && timeoutMs > 0) {
      req.setTimeout(timeoutMs, () => {
        if (settled) return;
        settled = true;
        cleanup();
        const timeoutErr = new Error(`HTTP proxy request timed out after ${timeoutMs}ms`);
        req.destroy(timeoutErr);
        onCleanup?.();
        rejectFetch(timeoutErr);
      });
    }

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      onCleanup?.();
      rejectFetch(err);
    });

    if (bodyBuffer && bodyBuffer.byteLength > 0) {
      req.end(bodyBuffer);
    } else {
      req.end();
    }
  });
}

/**
 * Creates a drop-in fetch function that routes requests through an HTTP or HTTPS proxy.
 */
export function createHttpProxyFetch(proxyConfig: ProviderProxyConfig): typeof globalThis.fetch {
  const isHttpsProxy = proxyConfig.type === 'https' || proxyConfig.protocol === 'https:';

  const proxiedFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsedUrl = new URL(rawUrl);
    const isTargetHttps = parsedUrl.protocol === 'https:';

    // 1. Fast Path: Native Bun fetch for HTTP proxies when no custom mTLS certs or ambient NO_PROXY match apply
    const hasCustomClientCerts = Boolean(proxyConfig.tls?.cert || proxyConfig.tls?.key);
    const matchesAmbientNoProxy = isProxyBypassed(rawUrl, getAmbientNoProxyList());

    if (!hasCustomClientCerts && !isHttpsProxy && !matchesAmbientNoProxy) {
      try {
        const proxyUrlString = formatProxyUrl(proxyConfig, false);
        const mergedInit: RequestInit & { proxy?: string } = {
          ...init,
          proxy: proxyUrlString,
        };

        if (proxyConfig.headers) {
          const headers = new Headers(mergedInit.headers ?? (input instanceof Request ? input.headers : undefined));
          for (const [k, v] of Object.entries(proxyConfig.headers)) {
            headers.set(k, v);
          }
          mergedInit.headers = headers;
        }

        return await globalThis.fetch(input, mergedInit);
      } catch (_err: unknown) {
        // Fallback to explicit proxy transport if native fetch throws unsupported/network error
      }
    }

    const requestObj = input instanceof Request ? input : undefined;
    const method = (init?.method || requestObj?.method || 'GET').toUpperCase();
    const signal = init?.signal ?? requestObj?.signal;

    if (signal?.aborted) {
      throw new DOMException('The operation was aborted', 'AbortError');
    }

    const bodyBuffer = await resolveRequestBody(input, init);

    // 2. Explicit HTTP Forward Proxy Path (avoids Bun fetch's ambient NO_PROXY bypass while preserving forward-proxy semantics)
    if (!isHttpsProxy && !isTargetHttps) {
      const headers = buildNodeRequestHeaders(input, init, parsedUrl.host, proxyConfig.headers);
      if (proxyConfig.auth?.username || proxyConfig.auth?.password) {
        const user = proxyConfig.auth.username || '';
        const pass = proxyConfig.auth.password || '';
        headers['proxy-authorization'] = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
      }

      return executeNodeHttpRequest({
        client: http,
        requestOptions: {
          hostname: proxyConfig.host,
          port: proxyConfig.port,
          path: rawUrl,
          headers,
        },
        method,
        bodyBuffer,
        signal,
        timeoutMs: proxyConfig.timeoutMs,
      });
    }

    // 3. Resilient Socket Tunneling Path (Supports HTTPS-proxy, TLS-in-TLS, custom mTLS, and NO_PROXY-exempted HTTPS targets)
    const targetPort = parsedUrl.port ? Number.parseInt(parsedUrl.port, 10) : isTargetHttps ? 443 : 80;
    const targetHost = parsedUrl.hostname;

    const tunnelSocket = await createHttpConnectTunnel({
      proxyHost: proxyConfig.host,
      proxyPort: proxyConfig.port,
      isProxyTls: isHttpsProxy,
      targetHost,
      targetPort,
      auth: proxyConfig.auth,
      headers: proxyConfig.headers,
      tlsOptions: proxyConfig.tls,
      timeoutMs: proxyConfig.timeoutMs,
    });

    let transportSocket: net.Socket | tls.TLSSocket = tunnelSocket;

    if (isTargetHttps) {
      transportSocket = await new Promise<tls.TLSSocket>((resolveTls, rejectTls) => {
        const tlsSocket = tls.connect({
          socket: tunnelSocket,
          servername: proxyConfig.tls?.servername || targetHost,
          rejectUnauthorized: proxyConfig.tls?.rejectUnauthorized !== false,
          ca: proxyConfig.tls?.ca,
        });

        tlsSocket.once('secureConnect', () => resolveTls(tlsSocket));
        tlsSocket.once('error', (err) => {
          tunnelSocket.destroy();
          rejectTls(err);
        });
      });
    }

    const headers = buildNodeRequestHeaders(input, init, parsedUrl.host);
    return executeNodeHttpRequest({
      client: isTargetHttps ? https : http,
      requestOptions: {
        hostname: targetHost,
        port: targetPort,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        headers,
        createConnection: () => transportSocket,
      },
      method,
      bodyBuffer,
      signal,
      timeoutMs: proxyConfig.timeoutMs,
      onCleanup: () => transportSocket.destroy(),
    });
  };

  return proxiedFetch as unknown as typeof globalThis.fetch;
}
