// Conexão com a sala: abre o WebSocket, autentica, guarda a última view e reconecta sozinho
// quando a rede cai. Os comandos voltam como Promise com a resposta da sala.

import { useCallback, useEffect, useRef, useState } from 'react';
import { API, type Command, type CommandResult, type Credenciais, type MotivoFechado, type RoomView, type ServerMessage } from '../../../shared/protocol';

export type Conexao = 'conectando' | 'aberta' | 'caiu' | 'fechada';

const PING_MS = 25_000;

function wsUrl(code: string) {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${API.ws(code)}`;
}

export interface RoomConnection {
  view: RoomView | null;
  conexao: Conexao;
  /** Por que a sala fechou a conexão (outra aba, expulso, sala encerrada, credenciais). */
  motivo: MotivoFechado | null;
  send: (cmd: Command) => Promise<CommandResult>;
  /** Abre de novo depois de um "fechado" (ex.: voltar a jogar nesta aba). */
  reconnect: () => void;
  /** Relógio do servidor, estimado a partir da última view. */
  serverNow: () => number;
}

export function useRoom(code: string, cred: Credenciais | null): RoomConnection {
  const [view, setView] = useState<RoomView | null>(null);
  const [conexao, setConexao] = useState<Conexao>('conectando');
  const [motivo, setMotivo] = useState<MotivoFechado | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<number, (r: CommandResult) => void>());
  const seq = useRef(0);
  const offset = useRef(0);

  useEffect(() => {
    if (!cred) return;
    let stopped = false;
    let retry = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const failPending = () => {
      for (const resolve of pending.current.values()) resolve({ ok: false, erro: 'A conexão caiu. Tente de novo.' });
      pending.current.clear();
    };

    function open() {
      clearTimeout(retryTimer);
      setConexao(retry ? 'caiu' : 'conectando');
      const ws = new WebSocket(wsUrl(code));
      wsRef.current = ws;
      ws.onopen = () => {
        retry = 0;
        ws.send(JSON.stringify({ t: 'auth', cred }));
      };
      ws.onmessage = (e) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (msg.t === 'estado') {
          offset.current = msg.view.agora - Date.now();
          setView(msg.view);
          setConexao('aberta');
        } else if (msg.t === 'expressao') {
          const { t: _t, id, ...carinha } = msg;
          setView((v) => {
            const bar = v?.tft?.liarsDraft;
            if (!v?.tft || !bar) return v;
            const players = bar.players.map((p) => (p.id === id ? { ...p, ...carinha } : p));
            return { ...v, tft: { ...v.tft, liarsDraft: { ...bar, players } } };
          });
        } else if (msg.t === 'resposta') {
          pending.current.get(msg.id)?.(msg.result);
          pending.current.delete(msg.id);
        } else if (msg.t === 'fechado') {
          stopped = true;
          setMotivo(msg.motivo);
          setConexao('fechada');
        } else if (msg.t === 'pong') offset.current = msg.agora - Date.now();
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        failPending();
        if (stopped) return;
        setConexao('caiu');
        retryTimer = setTimeout(open, Math.min(8_000, 500 * 2 ** retry++));
      };
    }

    open();
    const ping = setInterval(() => wsRef.current?.readyState === WebSocket.OPEN && wsRef.current.send(JSON.stringify({ t: 'ping' })), PING_MS);
    // Voltou a internet ou a aba: tenta na hora em vez de esperar o próximo intervalo.
    const wake = () => {
      if (!stopped && !wsRef.current && document.visibilityState === 'visible') {
        retry = 0;
        open();
      }
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(ping);
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
      wsRef.current?.close();
      wsRef.current = null;
      failPending();
    };
  }, [code, cred?.playerId, cred?.token, attempt]);

  const send = useCallback((cmd: Command): Promise<CommandResult> => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.resolve({ ok: false, erro: 'Sem conexão com a sala agora. Tentando de novo…' });
    const id = ++seq.current;
    ws.send(JSON.stringify({ t: 'cmd', id, cmd }));
    return new Promise((resolve) => pending.current.set(id, resolve));
  }, []);

  const reconnect = useCallback(() => {
    setMotivo(null);
    setAttempt((a) => a + 1);
  }, []);

  const serverNow = useCallback(() => Date.now() + offset.current, []);

  return { view, conexao, motivo, send, reconnect, serverNow };
}

/** Re-renderiza a cada `ms` (para contagens regressivas). */
export function useTicker(ms: number, active = true) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setT((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms, active]);
}
