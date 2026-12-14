// BUBA - proxy de resultados de futebol (Cloudflare Worker) para a API-Football.
// A chave da API fica guardada no Worker (secret API_FOOTBALL_KEY) e nunca chega ao navegador.
//
// Variáveis de ambiente:
//   API_FOOTBALL_KEY  (secret, obrigatória)  chave da API-Football
//   ALLOWED_ORIGIN    (texto)  endereço do seu site, ex.: https://memoriasdojoao.github.io (vários, separados por vírgula)
//   LEAGUES           (opcional) ids das ligas. Padrão: 71,72,73,475
//   HOT_SECONDS       (opcional) intervalo de atualização com jogo ao vivo ou prestes a começar. Padrão: 60
//   IDLE_SECONDS      (opcional) intervalo de atualização sem jogos em andamento. Padrão: 1800
//   DAYS_BACK / DAYS_FORWARD (opcional) janela de dias mostrada. Padrão: 3 e 3
//   SEASON            (opcional) temporada. Padrão: ano atual

const API = 'https://v3.football.api-sports.io';
const NOMES = { 71: 'Série A', 72: 'Série B', 73: 'Copa do Brasil', 475: 'Paulista' };
const AO_VIVO = new Set(['1H', '2H', 'ET', 'P', 'LIVE']);
const INTERVALO = new Set(['HT', 'BT']);
const ENCERRADO = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

const estado = new Map(); // id da liga -> { at, status, note, matches }
let emAndamento = null;

const config = env => ({
  ligas: String(env.LEAGUES || '71,72,73,475').split(',').map(s => +s.trim()).filter(Boolean),
  quente: (+env.HOT_SECONDS || 60) * 1000,
  ocioso: (+env.IDLE_SECONDS || 1800) * 1000,
  antes: env.DAYS_BACK === undefined ? 3 : +env.DAYS_BACK,
  depois: env.DAYS_FORWARD === undefined ? 3 : +env.DAYS_FORWARD,
  temporada: env.SEASON || String(new Date().getUTCFullYear()),
});

const tipo = s => AO_VIVO.has(s) ? 'live' : INTERVALO.has(s) ? 'ht' : ENCERRADO.has(s) ? 'ft'
  : (s === 'NS' || s === 'TBD') ? 'ns' : s === 'PST' ? 'pst' : s === 'CANC' ? 'canc' : 'other';

function jogo(f) {
  const s = f.fixture.status || {};
  return {
    id: f.fixture.id,
    ts: f.fixture.timestamp,
    league: { id: f.league.id, name: NOMES[f.league.id] || f.league.name },
    home: { name: f.teams.home.name, logo: f.teams.home.logo },
    away: { name: f.teams.away.name, logo: f.teams.away.logo },
    goals: { home: f.goals.home, away: f.goals.away },
    status: { kind: tipo(s.short), short: s.short, elapsed: s.elapsed, extra: s.extra || null },
  };
}

// Um jogo "esquenta" a liga: ao vivo, ou prestes a começar, ou começou há pouco e ainda sem desfecho.
const esquenta = (m, agora) => m.status.kind === 'live' || m.status.kind === 'ht'
  || (m.status.kind === 'ns' && agora > m.ts * 1000 - 15 * 60e3 && agora < m.ts * 1000 + 4 * 3600e3);

const ymd = ms => new Date(ms).toISOString().slice(0, 10);

async function buscar(id, env, cfg, agora) {
  const url = `${API}/fixtures?league=${id}&season=${cfg.temporada}&from=${ymd(agora - cfg.antes * 864e5)}&to=${ymd(agora + cfg.depois * 864e5)}&timezone=America/Sao_Paulo`;
  const r = await fetch(url, { headers: { 'x-apisports-key': env.API_FOOTBALL_KEY } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const erros = Array.isArray(j.errors) ? j.errors : Object.values(j.errors || {});
  if (erros.length) return { status: 'error', note: String(erros[0]), matches: [] };
  const matches = (j.response || []).map(jogo);
  return { status: matches.length ? 'ok' : 'empty', note: '', matches };
}

const precisa = (id, agora, cfg) => {
  const L = estado.get(id);
  if (!L) return true;
  return agora - L.at > (L.matches.some(m => esquenta(m, agora)) ? cfg.quente : cfg.ocioso);
};

async function atualizar(ids, env, cfg) {
  await Promise.all(ids.map(async id => {
    const antes = estado.get(id), agora = Date.now();
    try {
      let r = await buscar(id, env, cfg, agora);
      if (r.status === 'error' && antes && antes.matches.length) r = { status: 'stale', note: r.note, matches: antes.matches };
      estado.set(id, { at: agora, ...r });
    } catch (e) {
      estado.set(id, { at: agora, status: antes && antes.matches.length ? 'stale' : 'error', note: 'Falha ao consultar a API.', matches: antes ? antes.matches : [] });
    }
  }));
}

function montar(cfg) {
  const ligas = cfg.ligas.map(id => ({ id, name: NOMES[id] || String(id), ...(estado.get(id) || { status: 'error', note: '', matches: [] }) }));
  const quando = Math.max(0, ...ligas.map(l => l.at || 0));
  return {
    updatedAt: quando ? new Date(quando).toISOString() : null,
    stale: ligas.some(l => l.status === 'stale'),
    leagues: ligas.map(l => ({ id: l.id, name: l.name, status: l.status, note: l.note })),
    matches: ligas.flatMap(l => l.matches),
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
    const cfg = config(env), agora = Date.now();
    const pendentes = cfg.ligas.filter(id => precisa(id, agora, cfg));
    if (pendentes.length) {
      emAndamento = emAndamento || atualizar(pendentes, env, cfg).finally(() => { emAndamento = null; });
      await emAndamento;
    }
    return enviar(montar(cfg), 200, { ...c.h, 'Cache-Control': 'public, max-age=30' });
  },
};
