import {
  chaveNormalizada,
  encontrarDocenteCanonico,
  getApelidoDocente,
  isDisciplinaOcultaTcc,
  normSemestre,
  toCodCompleto,
  toCodCurto
} from '../domain/normalization';
import { computeFilaCrossCheck } from '../domain/integration';
import { INITIAL_SALAS } from '../domain/seedData';
import type {
  AfastamentoRow,
  AlocacaoGrade,
  AuditEntry,
  DisciplinaCatalogo,
  DisciplinaEscolhaRegistro,
  DocenteUnificado,
  DossieAnualRegistro,
  EmentaRegistro,
  ExtensaoRegistro,
  FilaOptativaItem,
  FormFeederPayload,
  HistoricoSemestreSnapshot,
  IdentificacaoRegistro,
  LicencaRegistro,
  MapaSemestreData,
  OptativaInteresseRegistro,
  OrientacaoRegistro,
  PesquisaRegistro,
  ProjecaoDisciplinaCurso,
  RegraCH,
  SalaCadastro,
  SugestaoRegistro,
  TipoDisciplina,
  TurnoPreferencia,
  UnifiedPlatformState
} from '../domain/types';

export interface SheetIdsConfig {
  mapaId: string;
  filaId: string;
  afastId: string;
  cadId: string;
  baseId: string;
}

export type SheetWriteTargetId =
  | 'grade_base'
  | 'cadastros_base'
  | 'historico_acervo'
  | 'fila'
  | 'afastamentos'
  | 'mapa_validacoes'
  | 'mapa_alertas'
  | 'mapa_catalogo'
  | 'mapa_docentes';

export interface SheetSyncTargetInfo {
  id: SheetWriteTargetId;
  titulo: string;
  planilha: string;
  abas: string;
  itensAfetados: number;
}

export interface SheetsSyncReport {
  timestamp: string;
  items: Array<{
    modulo: string;
    ok: boolean;
    detalhe: string;
  }>;
}

export class SheetsAuthError extends Error {
  constructor(message = 'Sessão Google expirada ou sem permissão. Conecte novamente.') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export const DEFAULT_SHEET_IDS: SheetIdsConfig = {
  mapaId: '1-ULd2TdpL9HvHGBjFxXqLpX24g937_KvAe_0D4q1KKE',
  filaId: '1L_toe7u8uQ0WOJdlBlW0a7rjc1Z-WFXhlG0T5X3ABOo',
  afastId: '1w8u73hRY5AENtAqACp_PnP95goT8CTQYhBE5EHKQ9aE',
  cadId: '1kCtdWZ0TG22nUibUUbbmuCD9oxcfu_fPf2k841ud2B0',
  baseId: ''
};

const SHEET_IDS_STORAGE_KEY = 'ssn_sheets_ids_v1';

/** Extract and validate a Google Spreadsheet ID from either a raw ID or full Drive URL. */
export function extractSpreadsheetId(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const urlMatch = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})/);
  const candidate = urlMatch ? urlMatch[1] : s;
  return /^[a-zA-Z0-9_-]{10,120}$/.test(candidate) ? candidate : '';
}

export function loadSavedSheetIds(): SheetIdsConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_SHEET_IDS };
    const raw = window.localStorage.getItem(SHEET_IDS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHEET_IDS };
    const parsed = JSON.parse(raw) as Partial<SheetIdsConfig>;
    return {
      mapaId: extractSpreadsheetId(parsed.mapaId || '') || DEFAULT_SHEET_IDS.mapaId,
      filaId: extractSpreadsheetId(parsed.filaId || '') || DEFAULT_SHEET_IDS.filaId,
      afastId: extractSpreadsheetId(parsed.afastId || '') || DEFAULT_SHEET_IDS.afastId,
      cadId: extractSpreadsheetId(parsed.cadId || '') || DEFAULT_SHEET_IDS.cadId,
      baseId: extractSpreadsheetId(parsed.baseId || '') || ''
    };
  } catch {
    return { ...DEFAULT_SHEET_IDS };
  }
}

export function saveSheetIds(cfg: SheetIdsConfig): SheetIdsConfig {
  const sanitized: SheetIdsConfig = {
    mapaId: extractSpreadsheetId(cfg.mapaId) || DEFAULT_SHEET_IDS.mapaId,
    filaId: extractSpreadsheetId(cfg.filaId) || DEFAULT_SHEET_IDS.filaId,
    afastId: extractSpreadsheetId(cfg.afastId) || DEFAULT_SHEET_IDS.afastId,
    cadId: extractSpreadsheetId(cfg.cadId) || DEFAULT_SHEET_IDS.cadId,
    baseId: extractSpreadsheetId(cfg.baseId)
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SHEET_IDS_STORAGE_KEY, JSON.stringify(sanitized));
    }
  } catch {
    // ignore storage quota errors
  }
  return sanitized;
}

/** Sensitive PII header keys strictly discarded before entering React state */
const PII_HEADER_KEYS = new Set([
  'siape',
  'substitutosiape',
  'email',
  'cress',
  'cressrj',
  'datavalidacao'
]);

function normHeaderKey(h: string): string {
  return String(h || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export type ZeroPiiSheetRow = Record<string, string | boolean> & { __temEmail: boolean };

export function mapRowsWithHeadersZeroPii(matrix: string[][]): ZeroPiiSheetRow[] {
  if (!matrix || matrix.length < 2) return [];
  const headers = matrix[0].map(h => String(h || '').trim());
  const keys = headers.map(normHeaderKey);
  const out: ZeroPiiSheetRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i] || [];
    if (!row.some(cell => String(cell || '').trim() !== '')) continue;
    const obj: ZeroPiiSheetRow = { __temEmail: false };
    for (let c = 0; c < keys.length; c++) {
      const k = keys[c];
      if (!k) continue;
      const val = String(row[c] ?? '').trim();
      if (k === 'email' && val.includes('@')) {
        obj.__temEmail = true;
      }
      if (PII_HEADER_KEYS.has(k)) {
        continue; // Strictly discard PII columns before state mapping
      }
      obj[k] = val;
    }
    out.push(obj);
  }
  return out;
}

const MAPA_TAB_ALIASES: Record<string, string[]> = {
  Identificacao: ['Identificacao', '03_IDENTIFICACAO', 'Identificação'],
  Disciplinas: ['Disciplinas', '04_DISCIPLINAS', 'Disciplinas_Graduacao'],
  Optativas: ['Optativas', '05_OPTATIVAS', 'Interesse_Optativas'],
  Orientacao: ['Orientacao', '06_ORIENTACAO', 'Orientação'],
  Pesquisa: ['Pesquisa', '08_PESQUISA', '08 - PESQUISA', 'Projetos_Pesquisa'],
  Extensao: ['Extensao', '09_EXTENSAO', '09 - EXTENSAO', 'Acoes_Extensao'],
  Licencas: ['Licencas', '11_LICENCAS', 'Programacao_Licenca'],
  Sugestoes: ['Sugestoes', '10_SUGESTOES', '10 - SUGESTOES'],
  Validacoes: ['Validações', '13_VALIDACOES', 'Validacoes'],
  Docentes: ['Docentes', '01_CADASTRO_DOCENTES'],
  DisciplinasCatalogo: ['DisciplinasCatalogo', 'Catalogo_Disciplinas'],
  AlertasConferidos: ['AlertasConferidos'],
  Semestres: ['Semestres', '00_CONFIG'],
  Audit: ['_AUDIT', 'Auditoria', '14_AUDITORIA']
};

function resolveSheetTitle(availableTitles: string[], canonical: keyof typeof MAPA_TAB_ALIASES): string | null {
  const aliases = MAPA_TAB_ALIASES[canonical] || [canonical];
  const byNorm = new Map<string, string>();
  for (const t of availableTitles) {
    byNorm.set(normHeaderKey(t), t);
  }
  for (const alias of aliases) {
    const found = byNorm.get(normHeaderKey(alias));
    if (found) return found;
  }
  return null;
}

function escapeSheetTitleForRange(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {})
    }
  });
  if (res.status === 401) {
    throw new SheetsAuthError('Token Google expirado. Faça login novamente para continuar.');
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const apiMsg = json?.error?.message || `Erro Google Sheets (${res.status})`;
    if (res.status === 403 && /insufficient|scope|permission/i.test(apiMsg)) {
      throw new SheetsAuthError(`Permissão insuficiente na planilha: ${apiMsg}`);
    }
    throw new Error(apiMsg);
  }
  return json as T;
}

interface SpreadsheetMeta {
  spreadsheetId: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

const META_CACHE_TTL_MS = 60_000;
const metaCache = new Map<string, { meta: SpreadsheetMeta; ts: number }>();

export function clearSheetsMetaCache(): void {
  metaCache.clear();
}

async function getSpreadsheetMeta(
  spreadsheetId: string,
  token: string,
  forceRefresh = false
): Promise<SpreadsheetMeta> {
  const id = extractSpreadsheetId(spreadsheetId);
  if (!id) throw new Error('ID de planilha inválido.');
  const cached = metaCache.get(id);
  if (!forceRefresh && cached && Date.now() - cached.ts < META_CACHE_TTL_MS) {
    return cached.meta;
  }
  const meta = await sheetsFetch<SpreadsheetMeta>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title)`,
    token
  );
  metaCache.set(id, { meta, ts: Date.now() });
  return meta;
}

async function batchGetSheets(
  spreadsheetId: string,
  titles: string[],
  token: string
): Promise<Record<string, string[][]>> {
  if (!titles.length) return {};
  const id = extractSpreadsheetId(spreadsheetId);
  if (!id) throw new Error('ID de planilha inválido.');
  const params = titles
    .map(t => `ranges=${encodeURIComponent(escapeSheetTitleForRange(t))}`)
    .join('&');
  const data = await sheetsFetch<{
    valueRanges?: Array<{ range?: string; values?: string[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${params}&valueRenderOption=FORMATTED_VALUE`,
    token
  );
  const out: Record<string, string[][]> = {};
  (data.valueRanges || []).forEach((vr, idx) => {
    const title = titles[idx];
    out[title] = vr.values || [];
  });
  return out;
}

async function ensureSheetTabs(
  spreadsheetId: string,
  meta: SpreadsheetMeta,
  titles: string[],
  token: string
): Promise<void> {
  const existing = new Set(
    (meta.sheets || []).map(s => normHeaderKey(s.properties?.title || ''))
  );
  const missing = titles.filter(t => !existing.has(normHeaderKey(t)));
  if (!missing.length) return;
  const id = extractSpreadsheetId(spreadsheetId);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map(title => ({ addSheet: { properties: { title } } }))
      })
    }
  );
  meta.sheets = [
    ...(meta.sheets || []),
    ...missing.map(title => ({ properties: { title } }))
  ];
  metaCache.set(id, { meta, ts: Date.now() });
}

async function ensureSheetTab(
  spreadsheetId: string,
  meta: SpreadsheetMeta,
  title: string,
  token: string
): Promise<void> {
  return ensureSheetTabs(spreadsheetId, meta, [title], token);
}

async function batchReplaceSheets(
  spreadsheetId: string,
  entries: Array<{ title: string; rows: string[][] }>,
  token: string
): Promise<void> {
  if (!entries.length) return;
  const id = extractSpreadsheetId(spreadsheetId);
  if (!id) throw new Error('ID de planilha inválido.');

  const clearRanges = entries.map(e => `${escapeSheetTitleForRange(e.title)}!A1:ZZ`);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchClear`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ ranges: clearRanges })
    }
  );

  const valueData = entries
    .filter(e => e.rows.length > 0)
    .map(e => ({
      range: `${escapeSheetTitleForRange(e.title)}!A1`,
      majorDimension: 'ROWS',
      values: e.rows
    }));
  if (!valueData.length) return;

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: valueData
      })
    }
  );
}

async function replaceSheetRows(
  spreadsheetId: string,
  title: string,
  rows: string[][],
  token: string
): Promise<void> {
  return batchReplaceSheets(spreadsheetId, [{ title, rows }], token);
}

async function appendSheetRows(
  spreadsheetId: string,
  title: string,
  rows: string[][],
  token: string
): Promise<void> {
  if (!rows.length) return;
  const id = extractSpreadsheetId(spreadsheetId);
  const rangePrefix = escapeSheetTitleForRange(title);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(`${rangePrefix}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: rows
      })
    }
  );
}

const AULAS_HEADERS = ['Semestre', 'Código', 'Turma', 'Sala', 'Dia', 'Horário', 'Docentes', 'Período', 'Ênfase', 'Vagas', 'ModuloSala'];

/** Creates a brand-new "Planejamento SSN — Base Integrada" Google Sheet compatible with Project 2 & v2.9.0 memory tabs. */
export async function createBaseIntegradaSpreadsheet(
  token: string,
  seedState: UnifiedPlatformState
): Promise<string> {
  const created = await sheetsFetch<{ spreadsheetId: string }>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: 'Planejamento SSN — Base Integrada', locale: 'pt_BR' },
        sheets: [
          { properties: { title: 'Aulas' } },
          { properties: { title: 'Semestres' } },
          { properties: { title: 'Disciplinas' } },
          { properties: { title: 'Salas' } },
          { properties: { title: 'RegrasCH' } },
          { properties: { title: 'Config' } },
          { properties: { title: 'DocentesCfg' } },
          { properties: { title: 'ProjecaoCoordenacao' } },
          { properties: { title: 'BancoEmentas' } },
          { properties: { title: 'HistoricoPlanejamento' } },
          { properties: { title: 'DossiesAnuais' } }
        ]
      })
    }
  );
  const newId = created.spreadsheetId;
  await writeGradeToBaseSheet(newId, seedState, token);
  await writeCadastrosToBaseSheet(newId, seedState, token);
  await writeHistoricoAcervoToBaseSheet(newId, seedState, token);
  return newId;
}

function emptyMapaSemestre(): MapaSemestreData {
  return {
    identificacao: [],
    disciplinas: [],
    optativas: [],
    orientacao: [],
    pesquisa: [],
    extensao: [],
    licencas: [],
    sugestoes: [],
    validacoes: []
  };
}

function parseDiasSemanaList(raw: string): { dias: string[]; criterio: boolean } {
  const parts = String(raw || '')
    .split(/[;,]/)
    .map(s => s.trim())
    .filter(Boolean);
  const criterio = parts.some(p => /crit[eé]rio|comiss[aã]o/i.test(p));
  const dias = parts.filter(p => !/crit[eé]rio|comiss[aã]o/i.test(p));
  return { dias, criterio };
}

function normalizeTurno(raw: string): TurnoPreferencia {
  const s = String(raw || '').trim();
  if (/vesp/i.test(s)) return 'Vespertino';
  if (/not/i.test(s)) return 'Noturno';
  if (/amb/i.test(s)) return 'Ambas';
  if (s === '—') return '—';
  return '';
}

function pickField(row: Record<string, string | boolean>, candidates: string[]): string {
  for (const c of candidates) {
    if (row[c] !== undefined && row[c] !== '' && typeof row[c] === 'string') return row[c];
  }
  return '';
}

function canonicalizarDocenteNome(raw: string, docentes: DocenteUnificado[] = []): string {
  const clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!clean) return '';
  return encontrarDocenteCanonico(clean, docentes)?.nome || clean;
}

export async function loadAllFromGoogleSheets(
  token: string,
  ids: SheetIdsConfig,
  currentState: UnifiedPlatformState
): Promise<{ nextState: UnifiedPlatformState; report: SheetsSyncReport }> {
  const reportItems: SheetsSyncReport['items'] = [];
  let next: UnifiedPlatformState = {
    ...currentState,
    docentes: currentState.docentes.map(d => ({ ...d })),
    catalogoDisciplinas: currentState.catalogoDisciplinas.map(c => ({ ...c })),
    mapaPorSemestre: { ...currentState.mapaPorSemestre },
    gradesPorSemestre: { ...currentState.gradesPorSemestre },
    statusGrades: { ...currentState.statusGrades },
    alertasResolvidos: { ...currentState.alertasResolvidos }
  };

  // Helper to ensure docente exists canonically (Zero PII)
  const docMap = new Map<string, DocenteUnificado>();
  next.docentes.forEach(d => docMap.set(chaveNormalizada(d.nome), d));

  const upsertDocente = (
    rawName: string,
    opts?: Partial<Pick<DocenteUnificado, 'tipo' | 'ativo' | 'confirmado' | 'cargo' | 'chMax' | 'apelido' | 'nivel' | 'temEmailCadastrado'>>
  ) => {
    const canon = canonicalizarDocenteNome(rawName, currentState.docentes);
    const key = chaveNormalizada(canon);
    if (!key) return;
    const existing = docMap.get(key);
    if (existing) {
      if (opts?.tipo) existing.tipo = opts.tipo;
      if (opts?.ativo !== undefined) existing.ativo = opts.ativo;
      if (opts?.confirmado !== undefined) existing.confirmado = opts.confirmado;
      if (opts?.cargo !== undefined && opts.cargo) existing.cargo = opts.cargo;
      if (opts?.chMax !== undefined && opts.chMax) existing.chMax = opts.chMax;
      if (opts?.apelido) existing.apelido = opts.apelido;
      if (opts?.nivel) existing.nivel = opts.nivel;
      if (opts?.temEmailCadastrado) existing.temEmailCadastrado = true;
    } else {
      const novo: DocenteUnificado = {
        id: `doc-${key.toLowerCase().slice(0, 18)}`,
        nome: canon,
        apelido: opts?.apelido || getApelidoDocente(canon),
        nivel: opts?.nivel || '',
        tipo: opts?.tipo || 'Docente',
        ativo: opts?.ativo ?? true,
        confirmado: opts?.confirmado ?? true,
        cargo: opts?.cargo || '',
        chMax: opts?.chMax || '',
        temEmailCadastrado: Boolean(opts?.temEmailCadastrado)
      };
      docMap.set(key, novo);
    }
  };

  // Run all 5 spreadsheet reads concurrently via Promise.all for faster Sheets <-> App round-trips
  const defaultSalasByKey = new Map<string, SalaCadastro>(
    INITIAL_SALAS.map(s => [chaveNormalizada(s.nome), s])
  );

  const [mapaRaw, cadRaw, afastRaw, filaRaw, baseRaw] = await Promise.all([
    // 1. MAPA DE PRODUÇÃO DOCENTE (Projeto 1)
    (async () => {
      if (!ids.mapaId) return null;
      const meta = await getSpreadsheetMeta(ids.mapaId, token, true);
      const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
      const tabKeys = Object.keys(MAPA_TAB_ALIASES) as Array<keyof typeof MAPA_TAB_ALIASES>;
      const resolvedTabs: Record<string, string> = {};
      for (const k of tabKeys) {
        const match = resolveSheetTitle(titles, k);
        if (match) resolvedTabs[k] = match;
      }
      const uniqueTitles = Array.from(new Set(Object.values(resolvedTabs)));
      const valuesByTitle = await batchGetSheets(ids.mapaId, uniqueTitles, token);
      return { meta, resolvedTabs, valuesByTitle };
    })().catch(err => {
      if (err instanceof SheetsAuthError) throw err;
      return { error: err };
    }),

    // 2. CADASTRO DOCENTES
    (async () => {
      if (!ids.cadId) return null;
      const meta = await getSpreadsheetMeta(ids.cadId, token, true);
      const firstTitle =
        meta.sheets?.find(s => /cadastro/i.test(s.properties?.title || ''))?.properties?.title ||
        meta.sheets?.[0]?.properties?.title;
      if (!firstTitle) return { rows: [] as string[][] };
      const data = await batchGetSheets(ids.cadId, [firstTitle], token);
      return { rows: (data[firstTitle] || []).slice(1) };
    })().catch(err => {
      if (err instanceof SheetsAuthError) throw err;
      return { error: err };
    }),

    // 3. AFASTAMENTOS & LICENÇAS
    (async () => {
      if (!ids.afastId) return null;
      const meta = await getSpreadsheetMeta(ids.afastId, token, true);
      const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
      const valuesByTitle = await batchGetSheets(ids.afastId, titles, token);
      return { titles, valuesByTitle };
    })().catch(err => {
      if (err instanceof SheetsAuthError) throw err;
      return { error: err };
    }),

    // 4. FILA DE OPTATIVAS
    (async () => {
      if (!ids.filaId) return null;
      const meta = await getSpreadsheetMeta(ids.filaId, token, true);
      const targetTitle =
        meta.sheets?.find(s => /fila/i.test(s.properties?.title || ''))?.properties?.title ||
        meta.sheets?.[0]?.properties?.title;
      if (!targetTitle) return { rows: [] as string[][] };
      const data = await batchGetSheets(ids.filaId, [targetTitle], token);
      const matrix = data[targetTitle] || [];
      const hdrIdx = matrix.findIndex(r => /docente|professor/i.test(String(r[0] || '')));
      return { rows: matrix.slice(hdrIdx >= 0 ? hdrIdx + 1 : 0).filter(r => r.some(Boolean)) };
    })().catch(err => {
      if (err instanceof SheetsAuthError) throw err;
      return { error: err };
    }),

    // 5. BASE INTEGRADA DE PLANEJAMENTO
    (async () => {
      if (!ids.baseId) return null;
      const meta = await getSpreadsheetMeta(ids.baseId, token, true);
      const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
      const wanted = [
        'Aulas',
        'Semestres',
        'Disciplinas',
        'Salas',
        'RegrasCH',
        'Config',
        'DocentesCfg',
        'ProjecaoCoordenacao',
        'BancoEmentas',
        'HistoricoPlanejamento',
        'DossiesAnuais'
      ].filter(t => titles.some(x => normHeaderKey(x) === normHeaderKey(t)));
      const byTitle = await batchGetSheets(ids.baseId, wanted, token);
      return { meta, wanted, byTitle };
    })().catch(err => {
      if (err instanceof SheetsAuthError) throw err;
      return { error: err };
    })
  ]);

  // Process 1. MAPA
  if (mapaRaw && 'error' in mapaRaw) {
    reportItems.push({
      modulo: 'Mapa de Produção',
      ok: false,
      detalhe: (mapaRaw.error as Error)?.message || 'Erro ao ler planilha do Mapa.'
    });
  } else if (mapaRaw && 'valuesByTitle' in mapaRaw) {
    const { meta, resolvedTabs, valuesByTitle } = mapaRaw;
    const getRows = (k: keyof typeof MAPA_TAB_ALIASES) => {
      const title = resolvedTabs[k];
      return title ? mapRowsWithHeadersZeroPii(valuesByTitle[title] || []) : [];
    };

    const docRows = getRows('Docentes');
    for (const r of docRows) {
      const nome = pickField(r, ['docente', 'nome', 'nomedodocente', 'professor']);
      if (!nome) continue;
      const tipoRaw = pickField(r, ['tipo']);
      const ativoRaw = pickField(r, ['ativo']);
      const confRaw = pickField(r, ['confirmado']);
      upsertDocente(nome, {
        tipo: /subst/i.test(tipoRaw) ? 'Substituto' : 'Docente',
        ativo: ativoRaw ? !/^(nao|não|false|inativo|0)$/i.test(ativoRaw) : true,
        confirmado: confRaw ? !/^(nao|não|false|0)$/i.test(confRaw) : true,
        temEmailCadastrado: r.__temEmail
      });
    }

    const catRows = getRows('DisciplinasCatalogo');
    if (catRows.length > 0) {
      const byCod = new Map<string, DisciplinaCatalogo>();
      next.catalogoDisciplinas.forEach(c => byCod.set(toCodCompleto(c.codigo), c));
      for (const r of catRows) {
        const rawCod = pickField(r, ['codigo', 'cod']);
        const nome = pickField(r, ['nome', 'disciplina']);
        if (!rawCod || !nome) continue;
        const cod = toCodCompleto(rawCod);
        if (isDisciplinaOcultaTcc(cod)) continue;
        const tipoRaw = pickField(r, ['tipo']);
        const tipo: DisciplinaCatalogo['tipo'] = /opt/i.test(tipoRaw)
          ? 'Optativa'
          : /ev/i.test(tipoRaw)
          ? 'ev'
          : /ext/i.test(tipoRaw)
          ? 'ext'
          : 'Obrigatoria';
        byCod.set(cod, {
          codigo: cod,
          codCurto: toCodCurto(cod),
          nome,
          tipo,
          enfase: pickField(r, ['enfase']),
          fixa: byCod.get(cod)?.fixa
        });
      }
      next.catalogoDisciplinas = Array.from(byCod.values());
    }

    const semRows = getRows('Semestres');
    const foundSems = new Set<string>(next.semestresDisponiveis);
    for (const r of semRows) {
      const s = normSemestre(pickField(r, ['semestre', 'periodo']));
      if (s) foundSems.add(s);
    }

    const mapaPorSem: Record<string, MapaSemestreData> = {};
    const ensureSemMapa = (rawSem: string): MapaSemestreData | null => {
      const sem = normSemestre(rawSem);
      if (!sem) return null;
      foundSems.add(sem);
      if (!mapaPorSem[sem]) mapaPorSem[sem] = emptyMapaSemestre();
      return mapaPorSem[sem];
    };

    let totalMapaRows = 0;

    getRows('Identificacao').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo', 'periodoletivo', 'semestrereferencia']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'nomedodocente', 'professor', 'substitutonome']));
      if (!box || !doc) return;
      totalMapaRows++;
      const cargo = pickField(r, ['cargo']) || 'Não exercendo cargo';
      const licProxRaw = pickField(r, ['licencaproxsemestre', 'entraraemlicencanoproximosemestre']);
      const licencaProxSem: IdentificacaoRegistro['licencaProxSem'] = /^sim$/i.test(licProxRaw)
        ? 'Sim'
        : /^n[aã]o$/i.test(licProxRaw)
        ? 'Não'
        : '';
      upsertDocente(doc, {
        nivel: pickField(r, ['nivel']),
        cargo: cargo !== 'Não exercendo cargo' ? cargo : '',
        temEmailCadastrado: r.__temEmail
      });
      box.identificacao.push({
        id: pickField(r, ['id']) || `gs-id-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        nivel: pickField(r, ['nivel']),
        cargo,
        cargoOutro: pickField(r, ['cargooutro', 'cargoespecificacao']),
        cargoFuncao: pickField(r, ['cargofuncao']),
        licencaProxSem
      });
    });

    getRows('Disciplinas').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo', 'periodoletivo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      const rawCod = pickField(r, ['codigo', 'cod', 'coddisciplina']);
      const codFull = toCodCompleto(rawCod);
      if (isDisciplinaOcultaTcc(codFull)) return;
      const discNome = pickField(r, ['disciplina', 'nome']);
      const { dias, criterio } = parseDiasSemanaList(
        pickField(r, ['diaspreferenciais', 'diasdasemana', 'dias'])
      );
      const dispensaMotivo: DisciplinaEscolhaRegistro['dispensaMotivo'] =
        codFull === 'DISPENSADO'
          ? /licen[cç]a/i.test(discNome)
            ? 'licenca'
            : 'chefia'
          : '';
      box.disciplinas.push({
        id: pickField(r, ['id']) || `gs-disc-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        codDisciplina: codFull,
        disciplina: discNome,
        turno: normalizeTurno(pickField(r, ['turno'])),
        diasPreferenciais: dias,
        criterioComissao: criterio,
        dispensaMotivo
      });
    });

    getRows('Optativas').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      const confRaw = pickField(r, ['confirmado']);
      const { dias } = parseDiasSemanaList(pickField(r, ['diasdasemana', 'diaspreferenciais', 'dias']));
      box.optativas.push({
        id: pickField(r, ['id']) || `gs-opt-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        nucleo: pickField(r, ['nucleo', 'nucleodefundamentacao']),
        outro: pickField(r, ['outroespecificacao', 'outro']),
        disciplinaProposta: pickField(r, ['disciplinaproposta', 'disciplinaoptativa']),
        turno: pickField(r, ['turno']),
        diasSemana: dias,
        confirmado: /^sim$/i.test(confRaw) ? 'Sim' : 'Não'
      });
    });

    getRows('Orientacao').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      box.orientacao.push({
        id: pickField(r, ['id']) || `gs-ori-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        vagasProximoPeriodo: pickField(r, ['possibilidadesdeorientacao', 'vagasproximoperiodo', 'vagasnoproximoperiodo']),
        justificativa: pickField(r, ['justificativa']),
        orientandosAtuais: pickField(r, ['orientandosperiodocorrente', 'orientandosatuais', 'orientandosgraduacaoperiodocorrente', 'orientandos']),
        temas: pickField(r, ['temasdeinteresse', 'temas']),
        orientandosPosGraduacao: pickField(r, ['orientandosposgraduacaoperiodocorrente', 'orientandosposgraduacao'])
      });
    });

    getRows('Pesquisa').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      const tipoRaw = pickField(r, ['tipopesquisa', 'natureza']);
      box.pesquisa.push({
        id: pickField(r, ['id']) || `gs-pesq-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        tipoPesquisa: /isolad/i.test(tipoRaw) ? 'Projeto Isolado' : 'Grupo',
        nucleoGrupo: pickField(r, ['nucleogrupo', 'nucleodepesquisa', 'grupodepesquisa']),
        pesquisadores: pickField(r, ['pesquisadorases', 'pesquisadores', 'pesquisadoras']),
        docentesExternos: pickField(r, ['docentesexternos', 'externos']),
        linhasPesquisa: pickField(r, ['linhasdepesquisa', 'linhadepesquisa', 'linhas']),
        possuiBolsistas: pickField(r, ['possuibolsistas']),
        tipoBolsa: pickField(r, ['tipodebolsa', 'tipobolsa']),
        qtdBolsistas: pickField(r, ['qtdbolsistas', 'quantidadebolsistas']),
        nomesBolsistas: pickField(r, ['nomesbolsistas', 'bolsistascreditados']).slice(0, 100),
        possuiNaoBolsistas: pickField(r, ['possuinaobolsistas']),
        qtdNaoBolsistas: pickField(r, ['qtdnaobolsistas', 'quantidadenaobolsistas'])
      });
    });

    getRows('Extensao').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      const tipoRaw = pickField(r, ['tipo']);
      const tipo: ExtensaoRegistro['tipo'] = /curso/i.test(tipoRaw)
        ? 'Curso'
        : /prog/i.test(tipoRaw)
        ? 'Programa'
        : 'Projeto';
      box.extensao.push({
        id: pickField(r, ['id']) || `gs-ext-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        tipo,
        tituloAcao: pickField(r, ['titulo', 'titulodaacao', 'acaodeextensao', 'acao']),
        coordenacao: pickField(r, ['coordenacao', 'coordenadores', 'coordenacaoequipe']),
        periodoAcao: pickField(r, ['periododaacao', 'periodoacao']),
        docentesExternos: pickField(r, ['docentesexternos', 'externos']),
        possuiBolsistas: pickField(r, ['possuibolsistas']),
        tipoBolsa: pickField(r, ['tipodebolsa', 'tipobolsa'])
      });
    });

    getRows('Licencas').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      box.licencas.push({
        id: pickField(r, ['id']) || `gs-lic-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        modalidade: pickField(r, ['resposta', 'modalidade', 'modalidadedalicenca']),
        ano: pickField(r, ['ano']),
        especificacaoOutro: pickField(r, ['especificacaooutro', 'outro'])
      });
    });

    getRows('Sugestoes').forEach((r, idx) => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome', 'professor']));
      if (!box || !doc) return;
      totalMapaRows++;
      box.sugestoes.push({
        id: pickField(r, ['id']) || `gs-sug-${idx + 1}`,
        semestre: sem,
        timestamp: pickField(r, ['timestamp']) || 'Google Sheets',
        docente: doc,
        sugestao: pickField(r, ['sugestao', 'sugestoes'])
      });
    });

    getRows('Validacoes').forEach(r => {
      const sem = normSemestre(pickField(r, ['semestre', 'periodo']));
      const box = ensureSemMapa(sem);
      const doc = canonicalizarDocenteNome(pickField(r, ['docente', 'nome']));
      if (!box || !doc) return;
      box.validacoes.push({
        nome: doc,
        semestre: sem,
        dataValidacao: 'Validado em servidor',
        cargo: pickField(r, ['cargo']) || 'Validado manualmente',
        cargoOutro: pickField(r, ['cargooutro']),
        cargoFuncao: pickField(r, ['cargofuncao'])
      });
    });

    getRows('AlertasConferidos').forEach(r => {
      const ch = pickField(r, ['chave']);
      const acao = pickField(r, ['acao']);
      if (ch) {
        next.alertasResolvidos[ch] = /exclu/i.test(acao) ? 'excluido' : 'validado';
      }
    });

    for (const [semKey, semData] of Object.entries(mapaPorSem)) {
      next.mapaPorSemestre[semKey] = semData;
    }
    next.semestresDisponiveis = Array.from(foundSems).sort().reverse();
    if (next.semestresDisponiveis.length && !next.semestresDisponiveis.includes(next.semestreAtivo)) {
      next.semestreAtivo = next.semestresDisponiveis[0];
    }

    reportItems.push({
      modulo: `Mapa de Produção (${meta.properties?.title || 'Planilha'})`,
      ok: true,
      detalhe: `${totalMapaRows} registro(s) carregado(s) sem PII · ${docRows.length} docente(s).`
    });
  }

  // Process 2. CADASTRO DOCENTES
  if (cadRaw && 'error' in cadRaw) {
    reportItems.push({
      modulo: 'Cadastro Docentes',
      ok: false,
      detalhe: (cadRaw.error as Error)?.message || 'Não foi possível ler Cadastro Docentes.'
    });
  } else if (cadRaw && 'rows' in cadRaw) {
    let count = 0;
    for (const r of cadRaw.rows) {
      const nome = String(r[0] || '').trim();
      if (!nome) continue;
      const ativo = !r[2] || !/^(não|nao|false|inativo)/i.test(String(r[2]).trim());
      upsertDocente(nome, { ativo });
      count++;
    }
    reportItems.push({
      modulo: 'Cadastro Docentes',
      ok: true,
      detalhe: `${count} docente(s) equalizado(s) (SIAPE ignorado por segurança).`
    });
  }

  // Process 3. AFASTAMENTOS
  if (afastRaw && 'error' in afastRaw) {
    reportItems.push({
      modulo: 'Afastamentos & Licenças',
      ok: false,
      detalhe: (afastRaw.error as Error)?.message || 'Erro ao ler Afastamentos.'
    });
  } else if (afastRaw && 'titles' in afastRaw) {
    const parsedAfast: AfastamentoRow[] = [];
    let afIdx = 1;
    for (const tabTitle of afastRaw.titles) {
      const matrix = afastRaw.valuesByTitle[tabTitle] || [];
      if (matrix.length < 2) continue;
      const headers = matrix[0].map(normHeaderKey);
      const iProf = headers.findIndex(h => /prof|docente|nome/.test(h));
      const iIni = headers.findIndex(h => /inic/.test(h));
      const iFim = headers.findIndex(h => /fim|term/.test(h));
      const iPlen = headers.findIndex(h => /plen|ata/.test(h));
      const iMod = headers.findIndex(h => /mod|tipo|licen/.test(h));

      for (let rIdx = 1; rIdx < matrix.length; rIdx++) {
        const row = matrix[rIdx] || [];
        const prof = String(row[iProf >= 0 ? iProf : 0] || '').trim();
        if (!prof) continue;
        const anoMatch = tabTitle.match(/\b(20\d{2})\b/);
        parsedAfast.push({
          id: `gs-af-${afIdx++}`,
          ano: anoMatch ? anoMatch[1] : tabTitle,
          professor: prof,
          inicio: String(row[iIni >= 0 ? iIni : 1] || '').trim(),
          fim: String(row[iFim >= 0 ? iFim : 2] || '').trim(),
          plenaria: String(row[iPlen >= 0 ? iPlen : 3] || '').trim(),
          modalidade: String(row[iMod >= 0 ? iMod : 4] || '').trim(),
          origem: 'Planilha Afastamentos'
        });
      }
    }
    if (parsedAfast.length > 0) next.afastamentos = parsedAfast;
    reportItems.push({
      modulo: 'Afastamentos & Licenças',
      ok: true,
      detalhe: `${parsedAfast.length} registro(s) em ${afastRaw.titles.length} aba(s).`
    });
  }

  // Process 4. FILA DE OPTATIVAS
  if (filaRaw && 'error' in filaRaw) {
    reportItems.push({
      modulo: 'Fila de Optativas',
      ok: false,
      detalhe: (filaRaw.error as Error)?.message || 'Erro ao ler Fila de Optativas.'
    });
  } else if (filaRaw && 'rows' in filaRaw) {
    if (filaRaw.rows.length > 0) {
      const gradeAtiva = next.gradesPorSemestre[next.semestreAtivo] || [];
      const baseFila: FilaOptativaItem[] = filaRaw.rows.map((r, i) => ({
        id: `gs-fila-${i + 1}`,
        posicao: i + 1,
        docente: String(r[0] || '').trim(),
        prioridade: String(r[1] || '').trim(),
        observacoes: String(r[2] || '').trim()
      }));
      next.filaOptativas = computeFilaCrossCheck(
        baseFila,
        gradeAtiva,
        next.mapaPorSemestre[next.semestreAtivo],
        Array.from(docMap.values())
      );
    }
    reportItems.push({
      modulo: 'Fila de Optativas',
      ok: true,
      detalhe: `${filaRaw.rows.length} docente(s) carregado(s) da fila oficial.`
    });
  }

  // Process 5. BASE INTEGRADA
  if (!ids.baseId) {
    reportItems.push({
      modulo: 'Base Planejamento (Grade)',
      ok: true,
      detalhe: 'Nenhum BASE_ID configurado ainda (usando grade local; informe ou crie a Planilha Base na configuração).'
    });
  } else if (baseRaw && 'error' in baseRaw) {
    reportItems.push({
      modulo: 'Base Planejamento (Grade)',
      ok: false,
      detalhe: (baseRaw.error as Error)?.message || 'Erro ao ler Base Integrada.'
    });
  } else if (baseRaw && 'byTitle' in baseRaw) {
    const { meta, wanted, byTitle } = baseRaw;
    const getTab = (name: string): string[][] => {
      const found = wanted.find(w => normHeaderKey(w) === normHeaderKey(name));
      return found ? byTitle[found] || [] : [];
    };

    const aulas = getTab('Aulas').slice(1);
    if (aulas.length > 0) {
      const grades: Record<string, AlocacaoGrade[]> = {};
      let nextId = 1;
      for (const r of aulas) {
        const sem = normSemestre(r[0]);
        if (!sem) continue;
        if (!grades[sem]) grades[sem] = [];
        const vagasRaw = Number(r[9]);
        const modRaw = String(r[10] || '').trim();
        const moduloSala: AlocacaoGrade['moduloSala'] =
          modRaw === 'cadeiras_brancas' || modRaw === 'cadeiras_pretas' || modRaw === 'completo'
            ? modRaw
            : undefined;
        grades[sem].push({
          id: nextId++,
          cod: toCodCompleto(r[1]),
          turma: String(r[2] || ''),
          sala: String(r[3] || ''),
          dia: Math.min(5, Math.max(1, Number(r[4]) || 1)) as 1 | 2 | 3 | 4 | 5,
          hor: String(r[5] || '14-18'),
          prof: String(r[6] || ''),
          per: String(r[7] || ''),
          x: String(r[8] || ''),
          vagasEstimadas: Number.isFinite(vagasRaw) && vagasRaw > 0 ? vagasRaw : undefined,
          moduloSala,
          origem: 'manual'
        });
      }
      Object.entries(grades).forEach(([sKey, list]) => {
        next.gradesPorSemestre[sKey] = list;
        if (!next.semestresDisponiveis.includes(sKey)) {
          next.semestresDisponiveis.push(sKey);
        }
      });
    }

    const semRows = getTab('Semestres').slice(1);
    for (const r of semRows) {
      const s = normSemestre(r[0]);
      if (!s) continue;
      next.statusGrades[s] = /confirm/i.test(String(r[1] || '')) ? 'confirmado' : 'rascunho';
      if (!next.semestresDisponiveis.includes(s)) next.semestresDisponiveis.push(s);
    }

    const discRows = getTab('Disciplinas').slice(1);
    if (discRows.length > 0) {
      const byCod = new Map<string, DisciplinaCatalogo>();
      next.catalogoDisciplinas.forEach(c => byCod.set(toCodCompleto(c.codigo), c));
      for (const r of discRows) {
        if (!r[0] || !r[1]) continue;
        const cod = toCodCompleto(r[0]);
        if (isDisciplinaOcultaTcc(cod)) continue;
        const tipoRaw = String(r[2] || '');
        byCod.set(cod, {
          codigo: cod,
          codCurto: toCodCurto(cod),
          nome: String(r[1]),
          tipo: /opt/i.test(tipoRaw) ? 'Optativa' : /ev/i.test(tipoRaw) ? 'ev' : 'Obrigatoria'
        });
      }
      next.catalogoDisciplinas = Array.from(byCod.values());
    }

    const salasRows = getTab('Salas').slice(1);
    if (salasRows.length > 0) {
      const parsedSalas: SalaCadastro[] = salasRows
        .filter(r => r[0])
        .map(r => {
          const nome = String(r[0]).trim();
          const def = defaultSalasByKey.get(chaveNormalizada(nome));
          const capNum = Number(String(r[2] || '').replace(/[^\d]/g, ''));
          const semAcCol = String(r[4] || '').trim();
          const infraCol = String(r[3] || '').trim();
          const ventCol = String(r[5] || '').trim();
          const acCol = String(r[6] || '').trim();
          const dsCol = String(r[7] || '').trim();
          const somCol = String(r[8] || '').trim();
          const posCol = String(r[9] || '').trim();
          const semAc = semAcCol
            ? /^(sim|true|1|sem|n)$/i.test(semAcCol)
            : acCol
            ? /^(nao|não|false|0|n)$/i.test(acCol)
            : /sem\s*ar/i.test(infraCol) || Boolean(def?.semArCondicionado);
          return {
            nome,
            bloco: String(r[1] || def?.bloco || 'Bloco E — ESS'),
            capacidade: Number.isFinite(capNum) && capNum > 0 ? capNum : def?.capacidade,
            infraestrutura: infraCol || def?.infraestrutura,
            semArCondicionado: semAc,
            ventiladores: ventCol ? /^(sim|s|true|1)$/i.test(ventCol) : def?.ventiladores ?? true,
            arCondicionado: acCol ? /^(sim|s|true|1)$/i.test(acCol) : !semAc,
            datashow: dsCol || def?.datashow || 'N',
            caixaSom: somCol ? /^(sim|s|true|1)$/i.test(somCol) : def?.caixaSom ?? false,
            contingencialPos: posCol ? /^(sim|s|true|1)$/i.test(posCol) : Boolean(def?.contingencialPos),
            detalheMobiliario: def?.detalheMobiliario
          };
        });
      // Ensure newly added standard rooms (incl. 303, 310, 313, 315, 317, 319) remain available even when upgrading a legacy sheet
      const seenKeys = new Set(parsedSalas.map(s => chaveNormalizada(s.nome)));
      for (const def of INITIAL_SALAS) {
        if (!seenKeys.has(chaveNormalizada(def.nome))) {
          parsedSalas.push({ ...def });
        }
      }
      next.salas = parsedSalas;
    }

    const chRows = getTab('RegrasCH').slice(1);
    if (chRows.length > 0) {
      next.regrasCH = chRows
        .filter(r => r[0])
        .map(r => ({ cargo: String(r[0]), chMax: String(r[1] || '12') }));
    }

    const cfgRows = getTab('Config').slice(1);
    const chPad = cfgRows.find(r => normHeaderKey(r[0]) === 'chpadrao');
    if (chPad && chPad[1]) next.padraoCH = String(chPad[1]);
    const qtdOptRow = cfgRows.find(r => normHeaderKey(r[0]) === 'qtdoptativasplanejamento');
    if (qtdOptRow && qtdOptRow[1] && !Number.isNaN(Number(qtdOptRow[1]))) {
      next.qtdOptativasPlanejamento = Number(qtdOptRow[1]);
    }
    const optMapRow = cfgRows.find(r => normHeaderKey(r[0]) === 'optativasturmasporsemestre');
    if (optMapRow && optMapRow[1]) {
      try {
        const parsedMap = JSON.parse(String(optMapRow[1])) as Record<string, number>;
        if (parsedMap && typeof parsedMap === 'object') {
          next.optativasTurmasPorSemestre = parsedMap;
        }
      } catch {
        // ignore invalid json
      }
    }

    const docOvrRows = getTab('DocentesCfg').slice(1);
    for (const r of docOvrRows) {
      if (!r[0]) continue;
      upsertDocente(r[0], {
        apelido: r[1] || undefined,
        cargo: r[2] || undefined,
        chMax: r[3] || undefined,
        ativo: r[4] ? !/^(não|nao|false|inativo)/i.test(r[4]) : true
      });
    }

    // 5b. Projeção da Coordenação por semestre
    const projRows = getTab('ProjecaoCoordenacao').slice(1);
    if (projRows.length > 0) {
      const bySem: Record<string, ProjecaoDisciplinaCurso[]> = { ...next.projecaoCoordenacao };
      for (const sKey of Object.keys(bySem)) {
        if (projRows.some(r => normSemestre(r[0]) === sKey)) bySem[sKey] = [];
      }
      projRows.forEach((r, idx) => {
        const s = normSemestre(r[0]);
        if (!s || !r[2]) return;
        const cod = toCodCompleto(r[2]);
        if (isDisciplinaOcultaTcc(cod)) return;
        if (!bySem[s]) bySem[s] = [];
        bySem[s].push({
          id: `gs-proj-${idx + 1}`,
          semestre: s,
          periodoCurso: String(r[1] || ''),
          codigo: cod,
          codigoAlternativoPdf: r[3] ? toCodCompleto(r[3]) : undefined,
          disciplina: String(r[4] || ''),
          previsaoTotal: Number(r[5]) || 0,
          turmasVespPrevistas: Number(r[6]) || 0,
          turmasNotPrevistas: Number(r[7]) || 0,
          alunosPorTurmaVesp: r[8] ? String(r[8]) : undefined,
          alunosPorTurmaNot: r[9] ? String(r[9]) : undefined,
          excedentesNoturno: /^(sim|true|1)$/i.test(String(r[10] || '')),
          observacoes: r[11] ? String(r[11]) : undefined
        });
      });
      next.projecaoCoordenacao = bySem;
    }

    // 5c. Acervo de Ementas
    const emRows = getTab('BancoEmentas').slice(1);
    if (emRows.length > 0) {
      next.bancoEmentas = emRows
        .filter(r => r[0] && r[1])
        .map((r, idx) => {
          const tipoRaw = String(r[2] || '');
          const tipo: TipoDisciplina = /opt/i.test(tipoRaw) ? 'Optativa' : /ev/i.test(tipoRaw) ? 'ev' : 'Obrigatoria';
          return {
            id: `gs-em-${idx + 1}`,
            codigo: toCodCompleto(r[0]),
            disciplina: String(r[1]),
            tipo,
            semestreReferencia: normSemestre(r[3]) || next.semestreAtivo,
            docenteAutor: r[4] ? String(r[4]) : undefined,
            ementa: String(r[5] || ''),
            objetivos: r[6] ? String(r[6]) : undefined,
            bibliografia: r[7] ? String(r[7]) : undefined,
            atualizadoEm: String(r[8] || 'Google Sheets')
          } satisfies EmentaRegistro;
        });
    }

    // 5d. Histórico Plurianual de Semestres
    const histRows = getTab('HistoricoPlanejamento').slice(1);
    if (histRows.length > 0) {
      next.historicoSemestres = histRows
        .filter(r => r[0])
        .map(r => {
          const s = normSemestre(r[0]) || String(r[0]);
          let prefDias: HistoricoSemestreSnapshot['preferenciasDias'] = {
            Seg: 0,
            Ter: 0,
            Qua: 0,
            Qui: 0,
            Sex: 0,
            Comissão: 0
          };
          try {
            if (r[4]) prefDias = { ...prefDias, ...JSON.parse(String(r[4])) };
          } catch {
            // keep default zeroed day map
          }
          return {
            semestre: s,
            capturadoEm: String(r[1] || 'Google Sheets'),
            totalRespondentes: Number(r[2]) || 0,
            totalAlocacoes: Number(r[3]) || 0,
            preferenciasDias: prefDias,
            turnoPreferidoCounts: {
              vespertino: Number(r[5]) || 0,
              noturno: Number(r[6]) || 0,
              ambas: Number(r[7]) || 0
            },
            optativasConfirmadas: Number(r[8]) || 0,
            licencasPrevistas: Number(r[9]) || 0,
            observacoes: r[10] ? String(r[10]) : undefined
          };
        });
    }

    // 5e. Dossiês Anuais Docentes
    const dosRows = getTab('DossiesAnuais').slice(1);
    if (dosRows.length > 0) {
      next.dossiesAnuais = dosRows
        .filter(r => r[0] && r[1])
        .map((r, idx): DossieAnualRegistro => ({
          id: `gs-dos-${idx + 1}`,
          ano: String(r[0]),
          docente: canonicalizarDocenteNome(String(r[1])),
          apelido: String(r[2] || getApelidoDocente(String(r[1]))),
          nivel: String(r[3] || '—'),
          cargo: String(r[4] || 'Não exercendo cargo'),
          semestresPresentes: String(r[5] || '').split(/[;,]/).map(x => x.trim()).filter(Boolean),
          chAnualEstimada: Number(r[6]) || 0,
          turmasMinistradas: String(r[7] || '').split(' | ').map(x => x.trim()).filter(Boolean),
          orientacoesResumo: String(r[8] || ''),
          pesquisasResumo: String(r[9] || '').split(' | ').map(x => x.trim()).filter(Boolean),
          extensoesResumo: String(r[10] || '').split(' | ').map(x => x.trim()).filter(Boolean),
          bolsistasCreditados: String(r[11] || '').split(' | ').map(x => x.trim()).filter(Boolean),
          licencasAno: String(r[12] || '').split(' | ').map(x => x.trim()).filter(Boolean),
          observacoesComissao: r[13] ? String(r[13]) : undefined
        }));
    }

    reportItems.push({
      modulo: `Base Planejamento (${meta.properties?.title || 'Base Integrada'})`,
      ok: true,
      detalhe: `${aulas.length} alocação(ões) em Grade carregada(s).`
    });
  }

  next.docentes = Array.from(docMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  next.semestresDisponiveis = Array.from(new Set(next.semestresDisponiveis)).sort().reverse();

  // Recompute Fila statuses against updated active grade & Mapa requests
  const activeGrade = next.gradesPorSemestre[next.semestreAtivo] || [];
  next.filaOptativas = computeFilaCrossCheck(
    next.filaOptativas,
    activeGrade,
    next.mapaPorSemestre[next.semestreAtivo],
    next.docentes
  );

  // Sync drive links with configured IDs
  next.driveLinks = next.driveLinks.map(link => {
    if (link.id === 'drv-mapa' && ids.mapaId) {
      return { ...link, url: `https://docs.google.com/spreadsheets/d/${ids.mapaId}/edit` };
    }
    if (link.id === 'drv-fila' && ids.filaId) {
      return { ...link, url: `https://docs.google.com/spreadsheets/d/${ids.filaId}/edit` };
    }
    if (link.id === 'drv-afast' && ids.afastId) {
      return { ...link, url: `https://docs.google.com/spreadsheets/d/${ids.afastId}/edit` };
    }
    if (link.id === 'drv-cad' && ids.cadId) {
      return { ...link, url: `https://docs.google.com/spreadsheets/d/${ids.cadId}/edit` };
    }
    return link;
  });

  const syncAudit: AuditEntry = {
    id: `aud-gs-read-${Date.now()}`,
    timestamp: new Date().toLocaleTimeString('pt-BR'),
    usuario: 'google-sheets-sync',
    aba: 'Google Sheets (Leitura)',
    campo: `${reportItems.filter(i => i.ok).length}/${reportItems.length} fontes`,
    antigo: 'Snapshot anterior',
    novo: reportItems.map(i => `${i.modulo}: ${i.ok ? 'OK' : 'Falha'}`).join(' | '),
    operacao: 'sync_bridge'
  };
  next.auditoria = [syncAudit, ...next.auditoria].slice(0, 100);

  return {
    nextState: next,
    report: {
      timestamp: new Date().toLocaleTimeString('pt-BR'),
      items: reportItems
    }
  };
}

export async function writeGradeToBaseSheet(
  baseId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(baseId);
  if (!id) throw new Error('Informe ou crie a Planilha Base do Planejamento antes de gravar a Grade.');
  const meta = await getSpreadsheetMeta(id, token);
  await ensureSheetTabs(id, meta, ['Aulas', 'Semestres'], token);

  const aulaRows: string[][] = [AULAS_HEADERS];
  const semRows: string[][] = [['Semestre', 'Status']];

  const allSems = Object.keys(state.gradesPorSemestre).sort().reverse();
  for (const sem of allSems) {
    const list = state.gradesPorSemestre[sem] || [];
    for (const a of list) {
      aulaRows.push([
        sem,
        toCodCompleto(a.cod),
        a.turma || '',
        a.sala || '',
        String(a.dia || 1),
        a.hor || '',
        a.prof || '',
        a.per || '',
        a.x || '',
        a.vagasEstimadas ? String(a.vagasEstimadas) : '',
        a.moduloSala || ''
      ]);
    }
    semRows.push([sem, state.statusGrades[sem] || 'rascunho']);
  }

  await batchReplaceSheets(
    id,
    [
      { title: 'Aulas', rows: aulaRows },
      { title: 'Semestres', rows: semRows }
    ],
    token
  );
  return aulaRows.length - 1;
}

export async function writeCadastrosToBaseSheet(
  baseId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<void> {
  const id = extractSpreadsheetId(baseId);
  if (!id) throw new Error('Informe ou crie a Planilha Base do Planejamento antes de gravar Cadastros.');
  const meta = await getSpreadsheetMeta(id, token);

  const tabs = ['Disciplinas', 'Salas', 'RegrasCH', 'Config', 'DocentesCfg'];
  await ensureSheetTabs(id, meta, tabs, token);

  const discRows: string[][] = [
    ['Código', 'Nome', 'Tipo'],
    ...state.catalogoDisciplinas.map(c => [toCodCompleto(c.codigo), c.nome, c.tipo])
  ];
  const salaRows: string[][] = [
    ['Sala', 'Bloco', 'Capacidade', 'Infraestrutura', 'SemArCondicionado', 'Ventiladores', 'ArCondicionado', 'Datashow', 'CaixaSom', 'ContingencialPos'],
    ...state.salas.map((s: SalaCadastro) => [
      s.nome,
      s.bloco,
      s.capacidade !== undefined ? String(s.capacidade) : '',
      s.infraestrutura || '',
      s.semArCondicionado ? 'Sim' : 'Não',
      s.ventiladores === false ? 'N' : 'S',
      s.arCondicionado === false || s.semArCondicionado ? 'N' : 'S',
      s.datashow || 'N',
      s.caixaSom ? 'S' : 'N',
      s.contingencialPos ? 'Sim' : 'Não'
    ])
  ];
  const chRows: string[][] = [
    ['Cargo', 'CHMax'],
    ...state.regrasCH.map((r: RegraCH) => [r.cargo, r.chMax])
  ];
  const cfgRows: string[][] = [
    ['Chave', 'Valor'],
    ['chPadrao', state.padraoCH || '12'],
    ['qtdOptativasPlanejamento', String(state.qtdOptativasPlanejamento ?? 7)],
    ['optativasTurmasPorSemestre', JSON.stringify(state.optativasTurmasPorSemestre || {})]
  ];
  const docOvrRows: string[][] = [
    ['Docente', 'Apelido', 'Cargo', 'CHMax', 'Ativo'],
    ...state.docentes.map(d => [d.nome, d.apelido, d.cargo, d.chMax, d.ativo ? 'Sim' : 'Não'])
  ];

  await batchReplaceSheets(
    id,
    [
      { title: 'Disciplinas', rows: discRows },
      { title: 'Salas', rows: salaRows },
      { title: 'RegrasCH', rows: chRows },
      { title: 'Config', rows: cfgRows },
      { title: 'DocentesCfg', rows: docOvrRows }
    ],
    token
  );
}

export async function writeHistoricoAcervoToBaseSheet(
  baseId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(baseId);
  if (!id) throw new Error('Informe ou crie a Planilha Base do Planejamento antes de gravar Histórico, Dossiês, Ementas e Projeção.');
  const meta = await getSpreadsheetMeta(id, token);
  const tabs = ['ProjecaoCoordenacao', 'BancoEmentas', 'HistoricoPlanejamento', 'DossiesAnuais'];
  await ensureSheetTabs(id, meta, tabs, token);

  const projRows: string[][] = [
    ['Semestre', 'PeriodoCurso', 'Codigo', 'CodigoAltPdf', 'Disciplina', 'PrevisaoTotal', 'TurmasVesp', 'TurmasNot', 'AlunosVesp', 'AlunosNot', 'ExcedentesNoturno', 'Observacoes']
  ];
  for (const [semKey, list] of Object.entries(state.projecaoCoordenacao || {})) {
    for (const pr of list) {
      projRows.push([
        pr.semestre || semKey,
        pr.periodoCurso,
        toCodCompleto(pr.codigo),
        pr.codigoAlternativoPdf ? toCodCompleto(pr.codigoAlternativoPdf) : '',
        pr.disciplina,
        String(pr.previsaoTotal),
        String(pr.turmasVespPrevistas),
        String(pr.turmasNotPrevistas),
        pr.alunosPorTurmaVesp || '',
        pr.alunosPorTurmaNot || '',
        pr.excedentesNoturno ? 'Sim' : 'Não',
        pr.observacoes || ''
      ]);
    }
  }

  const emRows: string[][] = [
    ['Codigo', 'Disciplina', 'Tipo', 'SemestreRef', 'DocenteAutor', 'Ementa', 'Objetivos', 'Bibliografia', 'AtualizadoEm'],
    ...(state.bancoEmentas || []).map(em => [
      toCodCompleto(em.codigo),
      em.disciplina,
      em.tipo,
      em.semestreReferencia,
      em.docenteAutor || '',
      em.ementa,
      em.objetivos || '',
      em.bibliografia || '',
      em.atualizadoEm
    ])
  ];

  const histRows: string[][] = [
    ['Semestre', 'CapturadoEm', 'Respondentes', 'Alocacoes', 'PreferenciasDiasJson', 'Vesp', 'Not', 'Ambas', 'OptativasConfirmadas', 'LicencasPrevistas', 'Observacoes'],
    ...(state.historicoSemestres || []).map(h => [
      h.semestre,
      h.capturadoEm,
      String(h.totalRespondentes),
      String(h.totalAlocacoes),
      JSON.stringify(h.preferenciasDias || {}),
      String(h.turnoPreferidoCounts?.vespertino || 0),
      String(h.turnoPreferidoCounts?.noturno || 0),
      String(h.turnoPreferidoCounts?.ambas || 0),
      String(h.optativasConfirmadas || 0),
      String(h.licencasPrevistas || 0),
      h.observacoes || ''
    ])
  ];

  const dosRows: string[][] = [
    ['Ano', 'Docente', 'Apelido', 'Nivel', 'Cargo', 'Semestres', 'CHAnual', 'TurmasMinistradas', 'OrientacoesResumo', 'PesquisasResumo', 'ExtensoesResumo', 'BolsistasCreditados', 'LicencasAno', 'Observacoes'],
    ...(state.dossiesAnuais || []).map(d => [
      d.ano,
      d.docente,
      d.apelido,
      d.nivel,
      d.cargo,
      d.semestresPresentes.join('; '),
      String(d.chAnualEstimada),
      d.turmasMinistradas.join(' | '),
      d.orientacoesResumo,
      d.pesquisasResumo.join(' | '),
      d.extensoesResumo.join(' | '),
      d.bolsistasCreditados.join(' | '),
      d.licencasAno.join(' | '),
      d.observacoesComissao || ''
    ])
  ];

  await batchReplaceSheets(
    id,
    [
      { title: 'ProjecaoCoordenacao', rows: projRows },
      { title: 'BancoEmentas', rows: emRows },
      { title: 'HistoricoPlanejamento', rows: histRows },
      { title: 'DossiesAnuais', rows: dosRows }
    ],
    token
  );

  return (projRows.length - 1) + (emRows.length - 1) + (histRows.length - 1) + (dosRows.length - 1);
}

export async function writeFilaToSheet(
  filaId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(filaId);
  if (!id) throw new Error('ID da planilha Fila de Optativas inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const targetTitle =
    meta.sheets?.find(s => /fila/i.test(s.properties?.title || ''))?.properties?.title ||
    meta.sheets?.[0]?.properties?.title;
  if (!targetTitle) throw new Error('Aba da Fila de Optativas não encontrada.');

  const existing = await batchGetSheets(id, [targetTitle], token);
  const matrix = existing[targetTitle] || [];
  const hdrIdx = matrix.findIndex(r => /docente|professor/i.test(String(r[0] || '')));
  const prefixRows = hdrIdx >= 0 ? matrix.slice(0, hdrIdx + 1) : [['Docente', 'Prioridade', 'Observações']];

  const dataRows = state.filaOptativas.map(f => [
    f.docente,
    f.prioridade || '',
    f.observacoes || f.situacaoPrevisao || ''
  ]);
  await replaceSheetRows(id, targetTitle, [...prefixRows, ...dataRows], token);
  return dataRows.length;
}

export async function writeAfastamentosToSheet(
  afastId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(afastId);
  if (!id) throw new Error('ID da planilha Afastamentos inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const official = state.afastamentos.filter(a => a.origem !== 'Previsto no Mapa');
  const byAno = new Map<string, AfastamentoRow[]>();
  for (const row of official) {
    const tab = String(row.ano || new Date().getFullYear()).trim();
    if (!byAno.has(tab)) byAno.set(tab, []);
    byAno.get(tab)!.push(row);
  }
  let written = 0;
  for (const [tabName, rows] of byAno.entries()) {
    await ensureSheetTab(id, meta, tabName, token);
    const matrix: string[][] = [
      ['Professor', 'Início', 'Fim', 'Plenária', 'Modalidade'],
      ...rows.map(r => [r.professor, r.inicio, r.fim, r.plenaria, r.modalidade])
    ];
    await replaceSheetRows(id, tabName, matrix, token);
    written += rows.length;
  }
  return written;
}

/** Writes Validações manuais cleanly without erasing existing server-side SIAPE values. */
export async function writeMapaValidacoesToSheet(
  mapaId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(mapaId);
  if (!id) throw new Error('ID da planilha Mapa inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
  const tabTitle = resolveSheetTitle(titles, 'Validacoes') || 'Validações';
  await ensureSheetTab(id, meta, tabTitle, token);

  const existing = await batchGetSheets(id, [tabTitle], token);
  const matrix = existing[tabTitle] || [];
  const header =
    matrix[0]?.length >= 5
      ? matrix[0]
      : ['Semestre', 'SIAPE', 'Docente', 'DataValidação', 'Cargo', 'Cargo (Outro)', 'Cargo/Função'];

  // Preserve server-side SIAPE & DataValidação for matching rows where present
  const existingByKey = new Map<string, string[]>();
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i] || [];
    const key = `${normSemestre(r[0] || '')}|${chaveNormalizada(r[2] || '')}`;
    if (r[2]) existingByKey.set(key, r);
  }

  const outRows: string[][] = [header];
  for (const [sem, semData] of Object.entries(state.mapaPorSemestre)) {
    for (const v of semData.validacoes || []) {
      const key = `${normSemestre(sem)}|${chaveNormalizada(v.nome)}`;
      const prevRow = existingByKey.get(key);
      outRows.push([
        sem,
        prevRow?.[1] || '',
        v.nome,
        prevRow?.[3] || new Date().toLocaleString('pt-BR'),
        v.cargo || '',
        v.cargoOutro || '',
        v.cargoFuncao || ''
      ]);
    }
  }

  await replaceSheetRows(id, tabTitle, outRows, token);
  return outRows.length - 1;
}

export async function writeMapaAlertasToSheet(
  mapaId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(mapaId);
  if (!id) throw new Error('ID da planilha Mapa inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
  const tabTitle = resolveSheetTitle(titles, 'AlertasConferidos') || 'AlertasConferidos';
  await ensureSheetTab(id, meta, tabTitle, token);

  const entries = Object.entries(state.alertasResolvidos || {});
  const outRows: string[][] = [
    ['Semestre', 'Chave', 'Acao', 'DataValidação', 'Usuario'],
    ...entries.map(([chave, acao]) => [
      state.semestreAtivo,
      chave,
      acao,
      new Date().toLocaleString('pt-BR'),
      'Plataforma Unificada'
    ])
  ];
  await replaceSheetRows(id, tabTitle, outRows, token);
  return entries.length;
}

export async function writeMapaCatalogoToSheet(
  mapaId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(mapaId);
  if (!id) throw new Error('ID da planilha Mapa inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
  const tabTitle = resolveSheetTitle(titles, 'DisciplinasCatalogo') || 'DisciplinasCatalogo';
  await ensureSheetTab(id, meta, tabTitle, token);

  const customDiscs = state.catalogoDisciplinas.filter(d => !d.fixa);
  const outRows: string[][] = [
    ['Codigo', 'Nome', 'Tipo', 'Enfase', 'AdicionadoPor', 'DataInclusao'],
    ...customDiscs.map(d => [
      toCodCompleto(d.codigo),
      d.nome,
      d.tipo,
      d.enfase || '',
      'Plataforma Unificada',
      new Date().toLocaleDateString('pt-BR')
    ])
  ];
  await replaceSheetRows(id, tabTitle, outRows, token);
  return customDiscs.length;
}

/** Surgically updates Docentes status/type while preserving server-side SIAPE & Email columns. */
export async function writeMapaDocentesPreservingPii(
  mapaId: string,
  state: UnifiedPlatformState,
  token: string
): Promise<number> {
  const id = extractSpreadsheetId(mapaId);
  if (!id) throw new Error('ID da planilha Mapa inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
  const tabTitle = resolveSheetTitle(titles, 'Docentes') || 'Docentes';
  await ensureSheetTab(id, meta, tabTitle, token);

  const existing = await batchGetSheets(id, [tabTitle], token);
  const matrix = existing[tabTitle] || [];
  const header =
    matrix[0]?.length >= 5
      ? matrix[0]
      : ['Docente', 'SIAPE', 'Tipo', 'Confirmado', 'Ativo', 'Email'];

  const prevByKey = new Map<string, string[]>();
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i] || [];
    if (r[0]) prevByKey.set(chaveNormalizada(canonicalizarDocenteNome(r[0], state.docentes)), r);
  }

  const outRows: string[][] = [header];
  for (const d of state.docentes) {
    const prev = prevByKey.get(chaveNormalizada(d.nome));
    outRows.push([
      d.nome,
      prev?.[1] || '', // Preserve server-side SIAPE
      d.tipo,
      d.confirmado ? 'Sim' : 'Não',
      d.ativo ? 'Sim' : 'Não',
      prev?.[5] || ''  // Preserve server-side Email
    ]);
  }
  await replaceSheetRows(id, tabTitle, outRows, token);
  return state.docentes.length;
}

/** Appends a single submission from the Feeder Simulator to the real Mapa Google Sheet (preserving zero-PII rules). */
export async function appendFeederSubmissionToMapaSheet(
  mapaId: string,
  payload: FormFeederPayload,
  token: string
): Promise<void> {
  const id = extractSpreadsheetId(mapaId);
  if (!id) throw new Error('ID da planilha Mapa inválido.');
  const meta = await getSpreadsheetMeta(id, token);
  const titles = (meta.sheets || []).map(s => s.properties?.title || '').filter(Boolean);
  const ts = new Date().toLocaleString('pt-BR');
  const sem = normSemestre(payload.semestre);
  const docNome = canonicalizarDocenteNome(
    payload.identificacao.substNome || payload.identificacao.nome
  );
  const email = String(payload.identificacao.email || '').trim();
  const siape = String(payload.identificacao.substSiape || '').trim();
  const cress = String(payload.identificacao.cress || '').trim();

  const resolveOrFallback = (k: keyof typeof MAPA_TAB_ALIASES, fallback: string) =>
    resolveSheetTitle(titles, k) || fallback;

  // Identificacao
  const idTab = resolveOrFallback('Identificacao', 'Identificacao');
  await ensureSheetTab(id, meta, idTab, token);
  await appendSheetRows(
    id,
    idTab,
    [[
      ts,
      sem,
      email,
      docNome,
      siape,
      payload.identificacao.nivel || '',
      payload.identificacao.substNome || '',
      payload.identificacao.substSiape || '',
      cress,
      payload.identificacao.cargo || '',
      payload.identificacao.cargoOutro || '',
      payload.identificacao.cargoFuncao || '',
      payload.identificacao.licencaProxSem || ''
    ]],
    token
  );

  // Disciplinas
  const discTab = resolveOrFallback('Disciplinas', 'Disciplinas');
  await ensureSheetTab(id, meta, discTab, token);
  const discRows: string[][] = payload.disciplinasDispensado
    ? [[
        ts,
        sem,
        email,
        docNome,
        'DISPENSADO',
        payload.disciplinasDispensaMotivo === 'licenca'
          ? 'Dispensado por licença no próximo semestre'
          : 'Dispensado por cargo de chefia',
        '—'
      ]]
    : (payload.disciplinasGraduacao || []).map(d => [
        ts,
        sem,
        email,
        docNome,
        toCodCompleto(d.codigo),
        d.nome,
        d.turno || ''
      ]);
  if (discRows.length) await appendSheetRows(id, discTab, discRows, token);

  // Optativas
  if (payload.optativas?.nucleo) {
    const optTab = resolveOrFallback('Optativas', 'Optativas');
    await ensureSheetTab(id, meta, optTab, token);
    await appendSheetRows(
      id,
      optTab,
      [[
        ts,
        sem,
        email,
        docNome,
        payload.optativas.nucleo,
        payload.optativas.outro || '',
        payload.optativas.disciplina || '',
        payload.optativas.turno || '',
        payload.optativas.confirmado ? 'Sim' : 'Não'
      ]],
      token
    );
  }

  // Orientacao
  const oriTab = resolveOrFallback('Orientacao', 'Orientacao');
  await ensureSheetTab(id, meta, oriTab, token);
  await appendSheetRows(
    id,
    oriTab,
    [[
      ts,
      sem,
      email,
      docNome,
      payload.orientacao.possibilidades || '',
      payload.orientacao.justificativa || '',
      payload.orientacao.orientandosAtual || '',
      (payload.orientacao.temasInteresse || []).join('; '),
      payload.orientacao.orientandosPosAtual || ''
    ]],
    token
  );

  // Pesquisa
  if ((payload.pesquisa || []).length) {
    const pesqTab = resolveOrFallback('Pesquisa', 'Pesquisa');
    await ensureSheetTab(id, meta, pesqTab, token);
    await appendSheetRows(
      id,
      pesqTab,
      payload.pesquisa.map(p => [
        ts,
        sem,
        email,
        docNome,
        p.nucleo || '',
        p.pesquisadores || '',
        p.docentesExternos || '',
        p.linhas || '',
        p.possuiBolsistas || '',
        p.tipoBolsa || '',
        p.tipoPesquisa || 'Grupo',
        p.qtdBolsistas || '',
        (p.nomesBolsistas || '').slice(0, 100),
        p.possuiNaoBolsistas || '',
        p.qtdNaoBolsistas || ''
      ]),
      token
    );
  }

  // Extensao
  if ((payload.extensao || []).length) {
    const extTab = resolveOrFallback('Extensao', 'Extensao');
    await ensureSheetTab(id, meta, extTab, token);
    await appendSheetRows(
      id,
      extTab,
      payload.extensao.map(e => [
        ts,
        sem,
        email,
        docNome,
        e.tipo || 'Projeto',
        e.titulo || '',
        (e.coordenacao || []).join('; '),
        e.periodo || '',
        e.docentesExternos || '',
        e.possuiBolsistas || '',
        e.tipoBolsa || ''
      ]),
      token
    );
  }

  // Licencas
  if (payload.licenca?.resposta) {
    const licTab = resolveOrFallback('Licencas', 'Licencas');
    await ensureSheetTab(id, meta, licTab, token);
    await appendSheetRows(
      id,
      licTab,
      [[
        ts,
        sem,
        email,
        docNome,
        payload.licenca.resposta,
        String(payload.licenca.ano || ''),
        payload.licenca.outro || ''
      ]],
      token
    );
  }

  // Sugestoes
  if (payload.sugestoes?.trim()) {
    const sugTab = resolveOrFallback('Sugestoes', 'Sugestoes');
    await ensureSheetTab(id, meta, sugTab, token);
    await appendSheetRows(
      id,
      sugTab,
      [[ts, sem, email, docNome, payload.sugestoes.trim()]],
      token
    );
  }
}

export function describePendingWriteTargets(
  targets: SheetWriteTargetId[],
  state: UnifiedPlatformState,
  ids: SheetIdsConfig
): SheetSyncTargetInfo[] {
  const gradeTotal = Object.values(state.gradesPorSemestre).reduce((acc, arr) => acc + arr.length, 0);
  const validTotal = Object.values(state.mapaPorSemestre).reduce(
    (acc, m) => acc + (m.validacoes?.length || 0),
    0
  );
  const catalog: Record<SheetWriteTargetId, SheetSyncTargetInfo> = {
    grade_base: {
      id: 'grade_base',
      titulo: 'Grade Horária, Ensalamento e Semestres',
      planilha: ids.baseId ? 'Base Integrada do Planejamento' : 'Base Integrada (não configurada)',
      abas: 'Aulas, Semestres',
      itensAfetados: gradeTotal
    },
    cadastros_base: {
      id: 'cadastros_base',
      titulo: 'Salas (2025/2), Regras de CH, Disciplinas e DocentesCfg',
      planilha: ids.baseId ? 'Base Integrada do Planejamento' : 'Base Integrada (não configurada)',
      abas: 'Disciplinas, Salas, RegrasCH, Config, DocentesCfg',
      itensAfetados:
        state.salas.length + state.regrasCH.length + state.catalogoDisciplinas.length + state.docentes.length
    },
    historico_acervo: {
      id: 'historico_acervo',
      titulo: 'Histórico Plurianual, Dossiês Anuais, Ementas & Projeção',
      planilha: ids.baseId ? 'Base Integrada do Planejamento' : 'Base Integrada (não configurada)',
      abas: 'ProjecaoCoordenacao, BancoEmentas, HistoricoPlanejamento, DossiesAnuais',
      itensAfetados:
        Object.values(state.projecaoCoordenacao || {}).reduce((acc, a) => acc + a.length, 0) +
        (state.bancoEmentas || []).length +
        (state.historicoSemestres || []).length +
        (state.dossiesAnuais || []).length
    },
    fila: {
      id: 'fila',
      titulo: 'Fila de Optativas (Ordem ↑/↓ e Observações)',
      planilha: 'Planilha Fila de Optativas',
      abas: 'Fila de Interesse',
      itensAfetados: state.filaOptativas.length
    },
    afastamentos: {
      id: 'afastamentos',
      titulo: 'Afastamentos & Licenças Homologados',
      planilha: 'Planilha Afastamentos & Licenças',
      abas: 'Abas por Ano (2024–2027+)',
      itensAfetados: state.afastamentos.filter(a => a.origem !== 'Previsto no Mapa').length
    },
    mapa_validacoes: {
      id: 'mapa_validacoes',
      titulo: 'Validações Manuais e Cargo/Função (Mapa)',
      planilha: 'Planilha Mapa de Produção Docente',
      abas: 'Validações',
      itensAfetados: validTotal
    },
    mapa_alertas: {
      id: 'mapa_alertas',
      titulo: 'Alertas Conferidos / Arquivados',
      planilha: 'Planilha Mapa de Produção Docente',
      abas: 'AlertasConferidos',
      itensAfetados: Object.keys(state.alertasResolvidos).length
    },
    mapa_catalogo: {
      id: 'mapa_catalogo',
      titulo: 'Disciplinas Incluídas no Catálogo Oficial',
      planilha: 'Planilha Mapa de Produção Docente',
      abas: 'DisciplinasCatalogo',
      itensAfetados: state.catalogoDisciplinas.filter(c => !c.fixa).length
    },
    mapa_docentes: {
      id: 'mapa_docentes',
      titulo: 'Cadastro de Docentes (Confirmado / Ativo sem alterar SIAPE)',
      planilha: 'Planilha Mapa de Produção Docente',
      abas: 'Docentes',
      itensAfetados: state.docentes.length
    }
  };
  return targets.map(t => catalog[t]);
}

export async function executeConfirmedSheetsWrite(
  targets: SheetWriteTargetId[],
  ids: SheetIdsConfig,
  state: UnifiedPlatformState,
  token: string
): Promise<SheetsSyncReport> {
  const items: SheetsSyncReport['items'] = [];
  for (const t of targets) {
    try {
      if (t === 'grade_base') {
        const count = await writeGradeToBaseSheet(ids.baseId, state, token);
        items.push({ modulo: 'Grade & Semestres (Base)', ok: true, detalhe: `${count} células gravadas.` });
      } else if (t === 'cadastros_base') {
        await writeCadastrosToBaseSheet(ids.baseId, state, token);
        items.push({ modulo: 'Cadastros da Base', ok: true, detalhe: 'Salas 2025/2, Regras CH e DocentesCfg gravados.' });
      } else if (t === 'historico_acervo') {
        const count = await writeHistoricoAcervoToBaseSheet(ids.baseId, state, token);
        items.push({ modulo: 'Histórico, Dossiês & Ementas', ok: true, detalhe: `${count} registro(s) plurianuais gravado(s).` });
      } else if (t === 'fila') {
        const count = await writeFilaToSheet(ids.filaId, state, token);
        items.push({ modulo: 'Fila de Optativas', ok: true, detalhe: `${count} docente(s) gravado(s).` });
      } else if (t === 'afastamentos') {
        const count = await writeAfastamentosToSheet(ids.afastId, state, token);
        items.push({ modulo: 'Afastamentos & Licenças', ok: true, detalhe: `${count} registro(s) gravado(s).` });
      } else if (t === 'mapa_validacoes') {
        const count = await writeMapaValidacoesToSheet(ids.mapaId, state, token);
        items.push({ modulo: 'Validações do Mapa', ok: true, detalhe: `${count} validação(ões) gravada(s).` });
      } else if (t === 'mapa_alertas') {
        const count = await writeMapaAlertasToSheet(ids.mapaId, state, token);
        items.push({ modulo: 'Alertas Conferidos', ok: true, detalhe: `${count} alerta(s) registrado(s).` });
      } else if (t === 'mapa_catalogo') {
        const count = await writeMapaCatalogoToSheet(ids.mapaId, state, token);
        items.push({ modulo: 'Catálogo de Disciplinas', ok: true, detalhe: `${count} disciplina(s) salva(s).` });
      } else if (t === 'mapa_docentes') {
        const count = await writeMapaDocentesPreservingPii(ids.mapaId, state, token);
        items.push({ modulo: 'Docentes (Mapa)', ok: true, detalhe: `${count} docente(s) sincronizado(s) preservando SIAPE/E-mail.` });
      }
    } catch (err: any) {
      if (err instanceof SheetsAuthError) throw err;
      items.push({ modulo: t, ok: false, detalhe: err?.message || 'Erro ao gravar na planilha.' });
    }
  }
  return {
    timestamp: new Date().toLocaleTimeString('pt-BR'),
    items
  };
}
