// Banco dos personagens (SQLite num arquivo só, com as fotos dentro): sugestões à espera,
// personagens aprovados e o que o painel mudou nos escritos no código (src/engine/characters.ts).
// O pool do jogo é o do código, com essas mudanças, mais os aprovados.

import { DatabaseSync } from 'node:sqlite';
import { CLASS_IDS, CLASSES, TIER_NAME, TIERS, tierOf, type ClassId } from '../src/engine/classes';
import { comAjustes, POOL, slug, withExtras, type Character } from '../src/engine/characters';
import { limparNome, ovrValido, SUGESTAO, type FichaBody, type Mudancas, type SugestaoItem } from '../src/shared/sugestoes';

export interface Foto {
  tipo: string;
  dados: Uint8Array;
  /** Muda quando a foto muda (para o cache do navegador). */
  versao: number;
}

export type Erro = { erro: string; status: number };

const falha = (erro: string, status = 400): Erro => ({ erro, status });

/** Os primeiros bytes de cada formato aceito: o tipo declarado precisa bater com o arquivo. */
const ASSINATURAS: Record<string, (b: Buffer) => boolean> = {
  'image/webp': (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.toString('latin1', 1, 4) === 'PNG',
};

export function lerFoto(dataUrl: unknown): { tipo: string; dados: Buffer } | Erro {
  const m = typeof dataUrl === 'string' ? /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl) : null;
  if (!m) return falha('Envie uma foto.');
  const dados = Buffer.from(m[2], 'base64');
  if (dados.length > SUGESTAO.fotoBytes) return falha('A foto é grande demais.');
  if (!ASSINATURAS[m[1]](dados)) return falha('Esse arquivo não é uma imagem válida.');
  return { tipo: m[1], dados };
}

function lerNome(texto: unknown): string | Erro {
  const nome = limparNome(texto);
  if (!nome) return falha('Escreva o nome do personagem.');
  if (nome.length > SUGESTAO.nome) return falha(`O nome pode ter até ${SUGESTAO.nome} letras.`);
  return nome;
}

const ehClasse = (c: unknown): c is ClassId => CLASS_IDS.includes(c as ClassId);

const NO_CODIGO = new Set(POOL.map((c) => c.id));

export class Personagens {
  private db: DatabaseSync;
  private cache: Character[] | null = null;

  constructor(
    arquivo: string,
    private newId: () => string = () => crypto.randomUUID(),
    private now: () => number = Date.now,
  ) {
    this.db = new DatabaseSync(arquivo);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sugestoes (
        id TEXT PRIMARY KEY, nome TEXT NOT NULL, classe TEXT NOT NULL, nivel TEXT NOT NULL, autor TEXT NOT NULL,
        foto BLOB NOT NULL, tipo TEXT NOT NULL, criada_em INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS personagens (
        id TEXT PRIMARY KEY, nome TEXT NOT NULL, classe TEXT NOT NULL, ovr INTEGER NOT NULL, autor TEXT NOT NULL,
        foto BLOB NOT NULL, tipo TEXT NOT NULL, versao INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ajustes (
        id TEXT PRIMARY KEY, nome TEXT NOT NULL, classe TEXT NOT NULL, ovr INTEGER NOT NULL,
        foto BLOB, tipo TEXT, versao INTEGER
      );
      CREATE TABLE IF NOT EXISTS skins (
        id TEXT PRIMARY KEY, data TEXT NOT NULL, atualizada_em INTEGER NOT NULL
      );
    `);
  }

  fechar() {
    this.db.close();
  }

  /** Copia o banco inteiro (fotos junto) para um arquivo novo. */
  copiarPara(destino: string) {
    this.db.prepare('VACUUM INTO ?').run(destino);
  }

  // ---------- Pool ----------

  aprovados(): Character[] {
    this.cache ??= (this.db.prepare('SELECT id, nome, classe, ovr FROM personagens ORDER BY rowid').all() as unknown as Character[]).map((c) => ({ ...c }));
    return this.cache;
  }

  mudancas(): Mudancas {
    const linhas = this.db.prepare('SELECT id, nome, classe, ovr, versao FROM ajustes').all() as unknown as (Character & { versao: number | null })[];
    return {
      ajustes: linhas.map(({ id, nome, classe, ovr }) => ({ id, nome, classe, ovr })),
      fotos: Object.fromEntries(linhas.flatMap((l) => (l.versao === null ? [] : [[l.id, l.versao]]))),
    };
  }

  pool(): Character[] {
    return withExtras(this.aprovados(), comAjustes(this.mudancas().ajustes));
  }

  /** A foto de um aprovado, ou a que o painel pôs num personagem do código. */
  foto(id: string): Foto | null {
    const r =
      this.db.prepare('SELECT tipo, foto AS dados, versao FROM ajustes WHERE id = ? AND foto IS NOT NULL').get(id) ??
      this.db.prepare('SELECT tipo, foto AS dados, versao FROM personagens WHERE id = ?').get(id);
    return (r as unknown as Foto) ?? null;
  }

  // ---------- Sugestões ----------

  sugerir(body: unknown): { id: string } | Erro {
    const b = (body ?? {}) as Record<string, unknown>;
    const nome = lerNome(b.nome);
    if (typeof nome !== 'string') return nome;
    if (!ehClasse(b.classe)) return falha('Escolha a classe.');
    const nivel = TIERS.find((t) => t === b.nivel);
    if (!nivel) return falha('Escolha o nível.');
    const autor = limparNome(b.autor).slice(0, SUGESTAO.autor);
    const foto = lerFoto(b.foto);
    if ('erro' in foto) return foto;
    const id = this.newId();
    this.db
      .prepare('INSERT INTO sugestoes (id, nome, classe, nivel, autor, foto, tipo, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, nome, b.classe, nivel, autor, foto.dados, foto.tipo, this.now());
    return { id };
  }

  sugestoes(): SugestaoItem[] {
    const linhas = this.db.prepare('SELECT id, nome, classe, nivel, autor, criada_em AS criadaEm FROM sugestoes ORDER BY criada_em, rowid').all();
    return (linhas as unknown as SugestaoItem[]).map((s) => ({ ...s }));
  }

  fotoSugestao(id: string): Foto | null {
    const r = this.db.prepare('SELECT tipo, foto AS dados, criada_em AS versao FROM sugestoes WHERE id = ?').get(id);
    return (r as unknown as Foto) ?? null;
  }

  /** Rejeitar apaga de vez. */
  rejeitar(id: string): boolean {
    return this.db.prepare('DELETE FROM sugestoes WHERE id = ?').run(id).changes > 0;
  }

  /** Vira personagem do pool com os dados que o painel mandou (que podem ter mudado desde o envio). */
  aprovar(idSugestao: string, body: unknown): Character | Erro {
    const s = this.db.prepare('SELECT autor, foto, tipo FROM sugestoes WHERE id = ?').get(idSugestao) as { autor: string; foto: Uint8Array; tipo: string } | undefined;
    if (!s) return falha('Essa sugestão não existe mais.', 404);
    const ficha = this.lerFicha(body);
    if ('erro' in ficha) return ficha;
    const ids = new Set(this.pool().map((c) => c.id));
    let id = slug(ficha.nome);
    for (let n = 2; ids.has(id); n++) id = `${slug(ficha.nome)}-${n}`;
    const foto = ficha.foto ?? { tipo: s.tipo, dados: s.foto };
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT INTO personagens (id, nome, classe, ovr, autor, foto, tipo, versao) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, ficha.nome, ficha.classe, ficha.ovr, s.autor, foto.dados, foto.tipo, this.now());
      this.rejeitar(idSugestao);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.cache = null;
    return { id, nome: ficha.nome, classe: ficha.classe, ovr: ficha.ovr };
  }

  // ---------- Quem já está no pool ----------

  editar(id: string, body: unknown): Character | Erro {
    if (!this.pool().some((c) => c.id === id)) return falha('Esse personagem não existe mais.', 404);
    const ficha = this.lerFicha(body, id);
    if ('erro' in ficha) return ficha;
    const { nome, classe, ovr, foto } = ficha;
    if (NO_CODIGO.has(id)) {
      // Sem foto nova, fica a que já tinha sido trocada (ou a do código).
      this.db
        .prepare(
          `INSERT INTO ajustes (id, nome, classe, ovr, foto, tipo, versao) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET nome = excluded.nome, classe = excluded.classe, ovr = excluded.ovr,
             foto = COALESCE(excluded.foto, foto), tipo = COALESCE(excluded.tipo, tipo), versao = COALESCE(excluded.versao, versao)`,
        )
        .run(id, nome, classe, ovr, foto?.dados ?? null, foto?.tipo ?? null, foto ? this.now() : null);
    } else {
      this.db.prepare('UPDATE personagens SET nome = ?, classe = ?, ovr = ? WHERE id = ?').run(nome, classe, ovr, id);
      if (foto) this.db.prepare('UPDATE personagens SET foto = ?, tipo = ?, versao = ? WHERE id = ?').run(foto.dados, foto.tipo, this.now(), id);
      this.cache = null;
    }
    return { id, nome, classe, ovr };
  }

  /** Um aprovado sai do pool; um personagem do código volta a ser como está no código. */
  remover(id: string): boolean {
    const tabela = NO_CODIGO.has(id) ? 'ajustes' : 'personagens';
    const apagou = this.db.prepare(`DELETE FROM ${tabela} WHERE id = ?`).run(id).changes > 0;
    this.cache = null;
    return apagou;
  }

  // ---------- Skins 3D ----------

  skins(): Record<string, Record<string, unknown>> {
    const linhas = this.db.prepare('SELECT id, data FROM skins').all() as unknown as { id: string; data: string }[];
    const mapa: Record<string, Record<string, unknown>> = {};
    for (const l of linhas) {
      try {
        const parsed = JSON.parse(l.data);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          mapa[l.id] = parsed as Record<string, unknown>;
        }
      } catch {
        // ignora registro corrompido
      }
    }
    return mapa;
  }

  salvarSkin(id: string, body: unknown): { ok: true } | Erro {
    const limpo = typeof id === 'string' ? id.trim() : '';
    if (!limpo || limpo.length > 80 || /[\x00-\x1f]/.test(limpo)) {
      return falha('ID de personagem inválido.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return falha('Dados da skin inválidos.');
    }
    const serializado = JSON.stringify(body);
    if (serializado.length > 2_048) {
      return falha('Dados da skin grandes demais.');
    }
    this.db
      .prepare(
        `INSERT INTO skins (id, data, atualizada_em) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, atualizada_em = excluded.atualizada_em`,
      )
      .run(limpo, serializado, this.now());
    return { ok: true };
  }

  removerSkin(id: string): boolean {
    return this.db.prepare('DELETE FROM skins WHERE id = ?').run(id).changes > 0;
  }

  /** O pool inteiro nas colunas da planilha "Jogadores RPG". */
  csv(): string {
    // Um nome começando com = + - @ viraria fórmula ao abrir na planilha.
    const celula = (v: string | number) => {
      const t = typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
      return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const linhas = this.pool()
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((c) => [c.nome, c.id, CLASSES[c.classe].nome, TIER_NAME[tierOf(c.ovr)], c.ovr].map(celula).join(','));
    // O BOM faz o Excel ler os acentos.
    return `﻿${['nome,id,classe,nível,ovr', ...linhas].join('\r\n')}\r\n`;
  }

  private lerFicha(body: unknown, ignorarId?: string): { nome: string; classe: ClassId; ovr: number; foto?: { tipo: string; dados: Buffer } } | Erro {
    const b = (body ?? {}) as Partial<Record<keyof FichaBody, unknown>>;
    const nome = lerNome(b.nome);
    if (typeof nome !== 'string') return nome;
    if (!ehClasse(b.classe)) return falha('Escolha a classe.');
    if (!ovrValido(b.ovr)) return falha('OVR fora das faixas dos níveis.');
    const pool = this.pool();
    // Quem mantém o próprio nome passa: o código já tem nomes quase iguais ("Juan" e "Juan ???").
    const mesmoNome = pool.some((c) => c.id === ignorarId && c.nome === nome);
    const repetido = mesmoNome ? undefined : pool.find((c) => c.id !== ignorarId && slug(c.nome) === slug(nome));
    if (repetido) return falha(`Já existe um personagem chamado ${repetido.nome}. Mude o nome.`, 409);
    if (b.foto === undefined) return { nome, classe: b.classe, ovr: b.ovr };
    const foto = lerFoto(b.foto);
    return 'erro' in foto ? foto : { nome, classe: b.classe, ovr: b.ovr, foto };
  }
}
