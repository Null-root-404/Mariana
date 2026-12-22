declare module 'ws' {
  import type { IncomingMessage, Server } from 'http';

  export interface RawData {
    toString(encoding?: BufferEncoding): string;
  }

  export class WebSocket {
    static readonly CONNECTING: 0;
    static readonly OPEN: 1;
    static readonly CLOSING: 2;
    static readonly CLOSED: 3;

    readyState: number;
    send(data: string | Buffer, cb?: (err?: Error) => void): void;
    ping(data?: unknown, mask?: boolean, cb?: (err?: Error) => void): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
    on(event: 'message', listener: (data: RawData) => void): this;
    on(event: 'close', listener: (code: number, reason: Buffer) => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    on(event: 'pong', listener: () => void): this;
  }

  export interface WebSocketServerOptions {
    server?: Server;
    path?: string;
    maxPayload?: number;
    verifyClient?: (
      info: { origin: string; secure: boolean; req: IncomingMessage },
      callback: (res: boolean, code?: number, message?: string) => void
    ) => void;
  }

  export class WebSocketServer {
    constructor(options: WebSocketServerOptions);
    on(
      event: 'connection',
      listener: (socket: WebSocket, req: IncomingMessage) => void
    ): this;
    on(event: 'error', listener: (err: Error) => void): this;
    close(cb?: (err?: Error) => void): void;
  }

  export default WebSocket;
}
