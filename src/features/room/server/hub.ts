// Várias salas num processo só (servidor de desenvolvimento e testes). Em produção cada sala
// vive no próprio objeto do servidor, mas a regra é a mesma: cada sala tem o seu relógio.

import { hashSeed } from '../../../core/rng';
import { newRoomCode, normalizeCode, type Credenciais, type Perfil, type RoomConfig } from '../../../shared/protocol';
import { Room, type JoinResult, type Tempos } from './room';

export class Hub {
  private rooms = new Map<string, Room>();

  constructor(
    private random: () => number = Math.random,
    private tempos?: Partial<Tempos>,
    private newId?: () => string,
  ) {}

  /** Cria uma sala com código novo; quem cria é o host. */
  create(host: Perfil, now: number, config?: Partial<RoomConfig>): { code: string; cred: Credenciais } {
    let code = newRoomCode(this.random);
    while (this.rooms.has(code)) code = newRoomCode(this.random);
    const seed = hashSeed(`${code}:${now}:${this.random()}`);
    const { room, cred } = Room.create({ code, seed, now, host, config, tempos: this.tempos }, this.newId);
    this.rooms.set(code, room);
    return { code, cred };
  }

  /** Aceita o código de qualquer jeito ou o link do convite. */
  get(codeOrLink: string): Room | undefined {
    const code = normalizeCode(codeOrLink);
    return code ? this.rooms.get(code) : undefined;
  }

  join(codeOrLink: string, cred: Credenciais | null, perfil: Perfil, now: number): (JoinResult & { code: string }) | { erro: string } {
    const room = this.get(codeOrLink);
    if (!room) return { erro: 'Sala não encontrada. Confira o código.' };
    const r = room.join(cred, perfil, now);
    return 'erro' in r ? r : { ...r, code: room.code };
  }

  /** Anda o relógio de todas as salas e apaga as que ficaram vazias por muito tempo. */
  tick(now: number) {
    for (const [code, room] of this.rooms) {
      room.tick(now);
      if (room.expired(now)) this.rooms.delete(code);
    }
  }

  get size() {
    return this.rooms.size;
  }
}
