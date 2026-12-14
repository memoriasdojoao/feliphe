// BUBA - proxy de resultados de futebol (Cloudflare Worker) para a API-Football.
// A chave da API fica guardada no Worker (secret API_FOOTBALL_KEY) e nunca chega ao navegador.
//
// Mostra só a semana atual (segunda a domingo) das competições acompanhadas:
// Brasileirão Série A, Paulista, Carioca, Copa do Brasil, Libertadores e Sul-Americana.
// Nas competições continentais só entram jogos com time brasileiro.
//
// Variáveis de ambiente:
//   API_FOOTBALL_KEY  (secret, obrigatória)  chave da API-Football
//   ALLOWED_ORIGIN    (texto)  endereço do seu site, ex.: https://memoriasdojoao.github.io (vários, separados por vírgula)
//   LEAGUES           (opcional) ids fixos das ligas. Padrão: 71,73,11,13 (Série A, Copa do Brasil, Sul-Americana, Libertadores)
//   HOT_SECONDS       (opcional) intervalo de atualização com jogo ao vivo ou prestes a começar. Padrão: 60
//   IDLE_SECONDS      (opcional) intervalo de atualização sem jogos em andamento. Padrão: 7200
//   SEASON            (opcional) temporada. Padrão: ano atual

const API = 'https://v3.football.api-sports.io';
const NOMES = { 71: 'Série A', 73: 'Copa do Brasil', 11: 'Sul-Americana', 13: 'Libertadores', 475: 'Paulista' };
const CONTINENTAIS = new Set([11, 13]);
const AO_VIVO = new Set(['1H', '2H', 'ET', 'P', 'LIVE']);
const INTERVALO = new Set(['HT', 'BT']);
const ENCERRADO = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

const estado = new Map(); // id da liga -> { at, semana, status, note, matches }
const nomes = new Map(Object.entries(NOMES).map(([id, nome]) => [+id, nome]));
const timesBrasil = new Set(); // ids de times vistos em competições nacionais
let descoberta = null; // { at, ok, ligas: [{ id, name }] }
let emAndamento = null;

const config = env => ({
  ligas: String(env.LEAGUES || '71,73,11,13').split(',').map(s => +s.trim()).filter(Boolean),
  quente: (env.HOT_SECONDS === undefined ? 60 : +env.HOT_SECONDS) * 1000,
  ocioso: (env.IDLE_SECONDS === undefined ? 7200 : +env.IDLE_SECONDS) * 1000,
  temporada: env.SEASON || String(new Date(Date.now() - 3 * 3600e3).getUTCFullYear()),
});

// Semana atual (segunda a domingo) no fuso de São Paulo, em milissegundos UTC.
function semana(agora) {
  const sp = new Date(agora - 3 * 3600e3);
  const inicio = Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() - (sp.getUTCDay() + 6) % 7);
  return { de: inicio, ate: inicio + 7 * 864e5 - 1 };
}

const ymd = ms => new Date(ms).toISOString().slice(0, 10);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Estaduais que interessam: Paulista e Carioca da série principal, sem copas nem divisões de acesso.
function estadual(nome) {
  const n = norm(nome);
  if (/\bcopa\b|\bsupercopa\b|\brecopa\b|\btaca\b/.test(n)) return false;
  if (/\ba2\b|\ba3\b|\bserie b\b|\bsegunda\b|\bterceira\b/.test(n)) return false;
  return /\bpaulista\b/.test(n) || /\bcarioca\b/.test(n);
}

const tipo = s => AO_VIVO.has(s) ? 'live' : INTERVALO.has(s) ? 'ht' : ENCERRADO.has(s) ? 'ft'
  : (s === 'NS' || s === 'TBD') ? 'ns' : s === 'PST' ? 'pst' : s === 'CANC' ? 'canc' : 'other';

function jogo(f) {
  const s = f.fixture.status || {};
  return {
    id: f.fixture.id,
    ts: f.fixture.timestamp,
    league: { id: f.league.id, name: nomes.get(f.league.id) || f.league.name },
    home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo },
    away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo },
    goals: { home: f.goals.home, away: f.goals.away },
    status: { kind: tipo(s.short), short: s.short, elapsed: s.elapsed, extra: s.extra || null },
  };
}

// Um jogo "esquenta" a liga: ao vivo, ou prestes a começar, ou começou há pouco e ainda sem desfecho.
const esquenta = (m, agora) => m.status.kind === 'live' || m.status.kind === 'ht'
  || (m.status.kind === 'ns' && agora > m.ts * 1000 - 15 * 60e3 && agora < m.ts * 1000 + 4 * 3600e3);

// Descobre uma vez por dia os ids de Paulista e Carioca na temporada atual.
async function descobrir(env, cfg, agora) {
  if (descoberta && agora - descoberta.at < (descoberta.ok ? 864e5 : 36e5)) return descoberta.ligas;
  let ligas = [], ok = false;
  try {
    const r = await fetch(`${API}/leagues?country=Brazil&season=${cfg.temporada}`, { headers: { 'x-apisports-key': env.API_FOOTBALL_KEY } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const erros = Array.isArray(j.errors) ? j.errors : Object.values(j.errors || {});
    if (erros.length) throw new Error(String(erros[0]));
    ligas = (j.response || []).map(x => x.league).filter(l => l && estadual(l.name)).map(l => ({ id: l.id, name: l.name }));
    ligas.forEach(l => nomes.set(l.id, l.name));
    ok = ligas.length > 0;
  } catch (e) {
    ligas = [];
  }
  descoberta = { at: agora, ok, ligas };
  return ligas;
}

async function buscar(id, env, cfg, agora, janela) {
  const url = `${API}/fixtures?league=${id}&season=${cfg.temporada}&from=${ymd(janela.de)}&to=${ymd(janela.ate)}&timezone=America/Sao_Paulo`;
  const r = await fetch(url, { headers: { 'x-apisports-key': env.API_FOOTBALL_KEY } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const erros = Array.isArray(j.errors) ? j.errors : Object.values(j.errors || {});
  if (erros.length) return { status: 'error', note: String(erros[0]), matches: [] };
  const matches = (j.response || []).map(jogo);
  if (!CONTINENTAIS.has(id)) matches.forEach(m => { timesBrasil.add(m.home.id); timesBrasil.add(m.away.id); });
  return { status: matches.length ? 'ok' : 'empty', note: '', matches };
}

const precisa = (id, agora, cfg, janela) => {
  const L = estado.get(id);
  if (!L || L.semana !== janela.de) return true;
  return agora - L.at > (L.matches.some(m => esquenta(m, agora)) ? cfg.quente : cfg.ocioso);
};

async function atualizar(ids, env, cfg, janela) {
  await Promise.all(ids.map(async id => {
    const antes = estado.get(id), agora = Date.now();
    try {
      let r = await buscar(id, env, cfg, agora, janela);
      if (r.status === 'error' && antes && antes.matches.length) r = { status: 'stale', note: r.note, matches: antes.matches };
      estado.set(id, { at: agora, semana: janela.de, ...r });
    } catch (e) {
      estado.set(id, { at: agora, semana: janela.de, status: antes && antes.matches.length ? 'stale' : 'error', note: 'Falha ao consultar a API' + (e && e.message ? ' (' + e.message + ')' : '') + '.', matches: antes ? antes.matches : [] });
    }
  }));
}

function montar(ids, janela) {
  const ligas = ids.map(id => ({ id, name: nomes.get(id) || String(id), ...(estado.get(id) || { status: 'error', note: '', matches: [] }) }));
  const quando = Math.max(0, ...ligas.map(l => l.at || 0));
  const matches = ligas.flatMap(l => l.matches)
    .filter(m => m.ts * 1000 >= janela.de && m.ts * 1000 < janela.de + 7 * 864e5)
    .filter(m => !CONTINENTAIS.has(m.league.id) || timesBrasil.has(m.home.id) || timesBrasil.has(m.away.id));
  return {
    updatedAt: quando ? new Date(quando).toISOString() : null,
    stale: ligas.some(l => l.status === 'stale'),
    leagues: ligas.map(l => ({ id: l.id, name: l.name, status: l.status, note: l.note })),
    matches,
  };
}

function cabecalhos(req, env) {
  const o = req.headers.get('Origin') || '';
  const lista = String(env.ALLOWED_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !o || !lista.length || lista.includes(o);
  return { ok, h: { 'Access-Control-Allow-Origin': lista.length ? (lista.includes(o) ? o : lista[0]) : '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Vary': 'Origin' } };
}

const enviar = (obj, status, h) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...h } });

export default {
  async fetch(req, env) {
    const c = cabecalhos(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c.h });
    if (!c.ok) return enviar({ error: 'Origem não permitida.' }, 403, c.h);
    if (req.method !== 'GET') return enviar({ error: 'Método não permitido.' }, 405, c.h);
    if (!env.API_FOOTBALL_KEY) return enviar({ error: 'A chave da API não está configurada no Worker.' }, 500, c.h);
    const cfg = config(env), agora = Date.now(), janela = semana(agora);
    const estaduais = await descobrir(env, cfg, agora);
    const extras = estaduais.length ? estaduais.map(l => l.id) : descoberta.ok ? [] : [475];
    const ids = [...new Set([...cfg.ligas, ...extras])];
    const pendentes = ids.filter(id => precisa(id, agora, cfg, janela));
    if (pendentes.length) {
      emAndamento = emAndamento || atualizar(pendentes, env, cfg, janela).finally(() => { emAndamento = null; });
      await emAndamento;
    }
    return enviar(montar(ids, janela), 200, { ...c.h, 'Cache-Control': 'public, max-age=30' });
  },
};
