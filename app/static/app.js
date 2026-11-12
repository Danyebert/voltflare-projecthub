/* ProjectHub — frontend sem framework JS, servido pelo mesmo FastAPI. */
'use strict';

const root = document.getElementById('app');
const columns = [
  { id: 'a_fazer', name: 'A fazer', color: '#79a8fa' },
  { id: 'em_andamento', name: 'Em andamento', color: '#b39cff' },
  { id: 'em_revisao', name: 'Em revisão', color: '#f2c16e' },
  { id: 'concluido', name: 'Concluído', color: '#6de2b6' },
];
const versionStatuses = { planejada: 'Planejada', em_desenvolvimento: 'Em desenvolvimento', concluida: 'Concluída' };
const taskTypes = {
  criacao_tela: { label: 'Criação de tela', hue: 199 },
  nova_funcionalidade: { label: 'Nova funcionalidade', hue: 162 },
  bug: { label: 'Bug', hue: 5 },
  correcao: { label: 'Correção', hue: 37 },
  melhoria: { label: 'Melhoria', hue: 268 },
  refatoracao: { label: 'Refatoração', hue: 225 },
  integracao: { label: 'Integração', hue: 178 },
  teste: { label: 'Teste', hue: 326 },
  documentacao: { label: 'Documentação', hue: 81 },
  outros: { label: 'Outros', hue: 215 },
};
// A ordem mais antiga primeiro mantém a cor de uma versão ao criar novas versões.
const versionHues = [265, 171, 38, 338, 212, 94, 18, 190, 310, 237, 145, 8];
const state = {
  user: null, authMode: 'login', projects: [], projectId: '', versions: [], tasks: [],
  view: 'overview', tab: 'kanban', filter: 'todas', overviewQuery: '', overviewSort: 'nome', onlyFavorites: false, releaseSelectedId: '', checklist: [], modal: null, mfaQr: null, mfaSecret: '', busy: false,
};


const THEME_KEY = 'projecthub_tema';
const THEME_MODES = new Set(['light', 'dark', 'system']);
const colorScheme = window.matchMedia?.('(prefers-color-scheme: dark)');
function themeChoice() {
  try { const saved = localStorage.getItem(THEME_KEY); return THEME_MODES.has(saved) ? saved : 'system'; }
  catch { return 'system'; }
}
function applyTheme(choice = themeChoice()) {
  const chosen = THEME_MODES.has(choice) ? choice : 'system';
  const actual = chosen === 'system' ? (colorScheme?.matches ? 'dark' : 'light') : chosen;
  document.documentElement.dataset.theme = actual;
  document.documentElement.dataset.themeChoice = chosen;
  const tag = document.querySelector('meta[name="theme-color"]');
  if (tag) tag.content = actual === 'dark' ? '#101e21' : '#f2f6f5';
  document.querySelectorAll('[data-theme-select]').forEach(el => {el.value = chosen;});
}
function changeTheme(choice) {
  if (!THEME_MODES.has(choice)) return;
  try {localStorage.setItem(THEME_KEY, choice);} catch {}
  applyTheme(choice);
}
colorScheme?.addEventListener?.('change', () => {
  if (themeChoice() === 'system') applyTheme('system');
});
function themeSelect() {
  return `<label class="theme-control"><span>Aparência</span><select data-theme-select aria-label="Aparência do sistema"><option value="light">☀ Claro</option><option value="dark">☾ Escuro</option><option value="system">▣ Sistema</option></select></label>`;
}
applyTheme();

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}
function cookieValue(name) {
  try {
    const entry = document.cookie.split('; ').find(item => item.startsWith(`${name}=`));
    return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
  } catch { return ''; }
}
async function request(path, method = 'GET', data) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    const csrf = cookieValue('gp_csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }
  const response = await fetch(path, {
    method, headers, credentials: 'same-origin', cache: 'no-store',
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const json = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const detail = json && json.detail;
    const message = typeof detail === 'string' ? detail : Array.isArray(detail)
      ? detail.map(item => item.msg || 'Dados inválidos').join('; ') : 'Não foi possível realizar esta operação.';
    const error = new Error(message); error.status = response.status; throw error;
  }
  return json;
}
function notify(message, success = false) {
  document.querySelector('.toast')?.remove();
  const node = document.createElement('div');
  node.className = `toast${success ? ' success' : ''}`;
  node.textContent = message;
  node.setAttribute('role', success ? 'status' : 'alert');
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 5200);
}
const brand = '<span class="brand-symbol" aria-hidden="true">◈</span><span>project<b>hub</b></span>';
const authHead = {
  login: ['Bem-vindo de volta', 'Acesse seu espaço de trabalho para continuar.'],
  cadastro: ['Crie sua conta', 'Organize projetos, versões e tarefas em um lugar só.'],
  mfa: ['Verificação em duas etapas', 'Abra o Google Authenticator e informe o código de seis dígitos.'],
};
function renderAuth() {
  const [heading, subheading] = authHead[state.authMode];
  let fields = '';
  if (state.authMode === 'cadastro') fields += '<label>Nome completo<input class="field" name="nome" autocomplete="name" required minlength="2" maxlength="150" placeholder="Seu nome"></label>';
  if (state.authMode !== 'mfa') fields += '<label>E-mail<input class="field" name="email" type="email" autocomplete="email" required placeholder="voce@exemplo.com"></label><label>Senha<input class="field" type="password" name="senha" autocomplete="current-password" required placeholder="••••••••••••"></label>';
  if (state.authMode === 'cadastro') fields += '<p class="form-note">Mínimo de 10 caracteres, com maiúscula, minúscula, número e símbolo.</p>';
  if (state.authMode === 'mfa') fields = '<label>Código temporário<input class="field login-code" name="codigo" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required placeholder="000000"></label>';
  const action = state.authMode === 'cadastro' ? 'Criar minha conta' : state.authMode === 'mfa' ? 'Validar código' : 'Entrar na plataforma';
  root.innerHTML = `<main class="auth-layout">
    <section class="auth-showcase"><div class="brand">${brand}</div><div class="showcase-main">
      <div class="overline">◆ Seu espaço de organização</div><h1>Ideias ganham forma.<br><em>Projetos ganham vida.</em></h1>
      <p>Centralize suas demandas, visualize cada etapa e acompanhe seus próximos lançamentos em um só lugar.</p>
      <div class="preview"><div class="preview-top"><span class="preview-icon">✦</span>Projeto Aurora<span class="badge badge-green">Em progresso</span></div>
      <div class="preview-stat"><span>Progresso da versão 1.4</span><b>72%</b></div><div class="track" style="--progress:72%"><span></span></div>
      <div style="margin-top:20px"><div class="preview-row">● Planejamento da interface <span>✓ Concluído</span></div><div class="preview-row">● Implementação da API <span>Em andamento</span></div><div class="preview-row">● Testes e revisão <span>Em revisão</span></div></div></div>
    </div><p class="preview-foot">◇ Sua conta protegida com autenticação em dois fatores</p></section>
    <section class="auth-area"><div class="auth-box"><div class="brand">${brand}</div><div class="auth-kicker">♢</div>
      <h2>${heading}</h2><p>${subheading}</p><form class="form" id="form-auth">${fields}<button class="btn btn-primary btn-block" type="submit">${action} →</button></form>
      <div class="auth-bottom">${state.authMode === 'login' ? 'Ainda não tem uma conta? <button class="text-button" data-action="cadastro">Cadastre-se</button>' : 'Voltar ao login? <button class="text-button" data-action="login">Fazer login</button>'}</div>
      ${themeSelect()}<p class="auth-safe">◇ Sessão assinada por 8 horas · Cookie HTTP-only · SameSite Strict · credenciais protegidas</p></div></section></main>`;
}
function selectedProject() { return state.projects.find(p => p.id === state.projectId); }
function selectedVersion() { return state.versions.find(v => v.id === state.filter); }
function versionStyle(versionId) {
  if (!versionId) return '';
  const oldestFirst = [...state.versions].reverse();
  const index = oldestFirst.findIndex(v => v.id === versionId);
  return index < 0 ? '' : ` style="--version-hue:${versionHues[index % versionHues.length]}"`;
}
function filteredTasks() {
  if (state.filter === 'todas') return state.tasks;
  if (state.filter === 'sem') return state.tasks.filter(t => !t.versao_id);
  return state.tasks.filter(t => t.versao_id === state.filter);
}
function progressHtml(value) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return `<div class="track" style="--progress:${clamped}%"><span></span></div>`;
}
function metric(title, value, foot, icon, featured = false) {
  return `<div class="metric${featured ? ' primary' : ''}"><div class="metric-head">${esc(title)}<span class="metric-icon">${icon}</span></div><div class="metric-number">${value}</div>${featured ? progressHtml(Number(value.replace('%', ''))) : ''}<div class="metric-foot">${esc(foot)}</div></div>`;
}
function renderBoard() {
  const tasks = filteredTasks();
  const version = selectedVersion();
  const pct = version ? version.progresso : selectedProject()?.progresso ?? 0;
  const counts = `<div class="summary"><span><b>${tasks.length}</b> tarefas no quadro</span><span><b>${tasks.filter(t => t.status === 'concluido').length}</b> concluídas</span><span>${version ? 'Progresso da versão' : 'Progresso do projeto'}: <b>${esc(pct)}%</b></span></div>`;
  const filter = `<select class="filter" id="filtro-versao" aria-label="Filtrar tarefas por versão"><option value="todas" ${state.filter === 'todas' ? 'selected' : ''}>Todas as versões</option><option value="sem" ${state.filter === 'sem' ? 'selected' : ''}>Sem versão</option>${state.versions.map(v => `<option value="${esc(v.id)}" ${state.filter === v.id ? 'selected' : ''}>${esc(v.tag_versao)}</option>`).join('')}</select>`;
  const body = columns.map(col => {
    const items = tasks.filter(t => t.status === col.id).sort((a,b) => a.ordem - b.ordem);
    const cards = items.map((t,i) => {
      const tag = state.versions.find(v => v.id === t.versao_id)?.tag_versao ?? 'Sem versão';
      const type = taskTypes[t.tipo_tarefa] || taskTypes.outros;
      return `<article class="task" draggable="true" data-card-id="${esc(t.id)}" data-order="${i}">
        <div class="task-header"><span class="drag-handle" title="Arraste para mover a tarefa" aria-hidden="true">⠿ <span>Arrastar</span></span><button class="task-edit" type="button" data-action="edit-task" data-id="${esc(t.id)}" aria-label="Editar tarefa ${esc(t.titulo)}">✎ Editar</button></div>
        <button class="task-title" data-action="edit-task" data-id="${esc(t.id)}">${esc(t.titulo)}</button>
        <div class="task-type-row"><span class="task-kind" style="--type-hue:${type.hue}">${esc(type.label)}</span></div>
        ${t.descricao ? `<p class="task-desc">${esc(t.descricao)}</p>` : ''}
        ${t.observacao ? `<p class="task-note"><strong>Obs.</strong> ${esc(t.observacao)}</p>` : ''}
        ${t.status === 'concluido' && t.resultado_entrega ? `<div class="task-delivery"><strong>✓ O que foi feito</strong><p>${esc(t.resultado_entrega)}</p></div>` : ''}
        <div class="task-foot"><span class="tag ${t.versao_id ? 'version-tag' : 'version-none'}"${versionStyle(t.versao_id)}>${esc(tag)}</span><select data-move-task="${esc(t.id)}" aria-label="Mover ${esc(t.titulo)} para outra coluna" title="Mudar coluna">${columns.map(c => `<option value="${c.id}" ${c.id === t.status ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
      </article>`;
    }).join('');
    const restantes = Math.max(0, items.length - 3);
    return `<section class="column" data-drop-status="${col.id}"><div class="column-head"><span class="status-dot" style="--dot:${col.color}"></span>${col.name}<span class="count">${items.length}</span><button class="icon-btn" data-action="new-task" data-status="${col.id}" aria-label="Nova tarefa">＋</button></div><div class="cards" data-cards-scroll="${col.id}" data-scroll-key="${esc(`${state.projectId}|${state.filter}|${col.id}`)}" role="region" tabindex="0" aria-label="Tarefas de ${col.name}; utilize a rolagem para acessar as demais"><div class="drop-guide" aria-hidden="true">↓ Solte aqui para mover para ${col.name}</div>${cards || '<div class="empty-column">Solte uma tarefa aqui<br>ou crie uma nova.</div>'}</div><div class="column-footer">${restantes ? `<span class="scroll-count">↕ Role para ver mais ${restantes} ${restantes === 1 ? 'tarefa' : 'tarefas'}</span>` : ''}<button class="add-card" data-action="new-task" data-status="${col.id}">＋ Adicionar tarefa</button></div></section>`;
  }).join('');
  return `<div class="toolbar"><div><h2>Suas demandas</h2><p>Arraste os cards ou altere a coluna pelo seletor da tarefa.</p></div>${filter}</div>${counts}<div class="board-scroll"><div class="board">${body}</div></div>`;
}

function formatDateBR(value) {
  if (!value) return 'Sem data definida';
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR');
}
function releaseText(versionId) {
  const finished = state.tasks.filter(t => t.versao_id === versionId && t.status === 'concluido');
  const described = finished.filter(t => t.resultado_entrega?.trim());
  if (!described.length) return 'Nenhuma entrega documentada nesta versão. Ao concluir uma tarefa, registre "O que foi feito" para preencher o resumo.';
  return described.map(t => `• ${t.titulo}: ${t.resultado_entrega.trim()}`).join('\n');
}
function releaseSelected() {
  return state.versions.find(v => v.id === state.releaseSelectedId) || state.versions[0];
}
function renderVersions() {
  const selected = releaseSelected();
  const roadmap = state.versions.map(v => {
    const name = versionStatuses[v.status] || v.status;
    const active = selected?.id === v.id;
    return `<button class="release-roadmap-item ${active?'active':''}" type="button" data-action="select-release" data-id="${esc(v.id)}" aria-pressed="${active}">
       <span class="release-dot version-color"${versionStyle(v.id)}>⑂</span><span class="release-roadmap-main"><strong>${esc(v.tag_versao)}</strong><small>${esc(name)} · ${esc(formatDateBR(v.data_lancamento))}</small>${progressHtml(v.progresso)}</span><b>${pctAsText(v.progresso)}</b></button>`;
  }).join('');
  const checklist = selected ? state.checklist.filter(i=>i.versao_id === selected.id) : [];
  const total = state.tasks.filter(t=>t.versao_id===selected?.id).length;
  const done = state.tasks.filter(t=>t.versao_id===selected?.id && t.status==='concluido').length;
  const completed = checklist.filter(i=>i.concluido).length;
  const detail = selected ? `<div class="release-detail-head"><div><span class="overline">LANÇAMENTO</span><h3>${esc(selected.tag_versao)}</h3><p>${esc(versionStatuses[selected.status]||selected.status)} · ${esc(formatDateBR(selected.data_lancamento))}</p></div><button class="btn btn-secondary" data-action="edit-version" data-id="${esc(selected.id)}">✎ Editar</button></div>
  <div class="release-summary-metrics"><div><strong>${pctAsText(selected.progresso)}</strong><small>Progresso</small></div><div><strong>${done}/${total}</strong><small>Tarefas concluídas</small></div><div><strong>${completed}/${checklist.length}</strong><small>Checklist</small></div></div>
  <h4>Checklist de lançamento</h4>
  <div class="release-checklist">${checklist.length?checklist.map(item=>`<div class="release-check-item"><label><input type="checkbox" data-checklist-toggle="${esc(item.id)}" ${item.concluido?'checked':''}><span>${esc(item.texto)}</span></label><button class="icon-btn" data-action="delete-checklist" data-id="${esc(item.id)}" aria-label="Excluir ${esc(item.texto)}" title="Excluir">✕</button></div>`).join(''):'<p class="muted small">Nenhum item cadastrado nesta versão.</p>'}</div>
  <form id="form-checklist" class="release-add-check" aria-label="Adicionar item de checklist"><input type="hidden" name="versao_id" value="${esc(selected.id)}"><input class="field" name="texto" maxlength="180" required placeholder="Ex.: Validar testes de produção" aria-label="Novo item do checklist"><button class="btn btn-primary" type="submit">＋ Adicionar</button></form>
  <h4>Resumo das entregas</h4><p class="release-summary-help">Gerado a partir das tarefas concluídas com o campo “O que foi feito”.</p><pre class="release-notes">${esc(releaseText(selected.id))}</pre>
  <div class="release-actions"><button class="btn btn-secondary" data-action="copy-release" data-id="${esc(selected.id)}">Copiar resumo</button><button class="btn btn-primary" data-action="version-tasks" data-id="${esc(selected.id)}">Ver tarefas ↗</button></div>` : '<div class="overview-empty"><strong>Nenhuma versão criada</strong><p>Crie a primeira versão para planejar suas entregas.</p></div>';
  return `<div class="toolbar"><div><h2>Planejamento de versões</h2><p>Roadmap, progresso, checklist e entregas documentadas.</p></div><button class="btn btn-primary" data-action="new-version">＋ Nova versão</button></div>
    <div class="release-layout"><section class="release-roadmap" aria-label="Versões do projeto"><h3>Roadmap</h3>${roadmap||'<p class="small muted">Nenhuma versão cadastrada.</p>'}</section><section class="release-detail" aria-label="Detalhes da versão">${detail}</section></div>`;
}
function normalizarBusca(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}
function projetosVisiveis() {
  const query = normalizarBusca(state.overviewQuery.trim());
  const matched = state.projects.filter(p => (!state.onlyFavorites || p.favorito) && normalizarBusca(`${p.nome} ${p.descricao || ''}`).includes(query));
  return matched.sort((a, b) => {
    if (Boolean(a.favorito) !== Boolean(b.favorito)) return a.favorito ? -1 : 1;
    if (state.overviewSort === 'progresso') return Number(b.progresso) - Number(a.progresso) || a.nome.localeCompare(b.nome, 'pt-BR');
    if (state.overviewSort === 'recentes') return new Date(b.criado_em) - new Date(a.criado_em);
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}
function pctAsText(value) { return `${Math.max(0,Math.min(100,Number(value)||0)).toFixed(1).replace('.',',')}%`; }
function dateLabel() { return new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long'}).format(new Date()); }
function greeting() { const h=new Date().getHours(); return h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'; }
function projectColor(index) { return ['#1b9e7e','#8276e5','#4a8ce8','#e7a65c','#b47ac6','#3bafaa'][index%6]; }

function renderOverviewCards() {
  const projects=projetosVisiveis();
  if(!projects.length) return `<div class="overview-empty"><span aria-hidden="true">◇</span><strong>${state.projects.length?'Nenhum projeto encontrado':'Seu espaço está pronto'}</strong><p>${state.projects.length?'Revise a busca ou desative o filtro de favoritos.':'Crie seu primeiro projeto para começar.'}</p>${state.projects.length?'':'<button class="btn btn-primary" data-action="new-project">＋ Criar projeto</button>'}</div>`;
  return projects.map(p => {
    const i=state.projects.findIndex(x=>x.id===p.id);
    return `<article class="overview-card flow-project-card" style="--project-color:${projectColor(i)}">
      <div class="project-card-top"><span class="project-card-mark" aria-hidden="true">▱</span><div class="project-card-top-actions"><span class="flow-pill">${Number(p.total_versoes)||0} ${(Number(p.total_versoes)||0)===1?'versão':'versões'}</span><button type="button" class="project-favorite ${p.favorito?'is-favorite':''}" data-action="toggle-favorite" data-id="${esc(p.id)}" aria-pressed="${p.favorito?'true':'false'}" title="${p.favorito?'Desfavoritar':'Favoritar'}" aria-label="${p.favorito?'Remover dos favoritos:':'Favoritar:'} ${esc(p.nome)}">${p.favorito?'★':'☆'}</button></div></div>
      <h3 class="overview-card-title">${esc(p.nome)}</h3>
      <p class="overview-card-desc">${esc(p.descricao || 'Sem descrição cadastrada.')}</p>
      <div class="project-card-stat"><span>Progresso</span><strong>${pctAsText(p.progresso)}</strong></div>
      ${progressHtml(p.progresso)}
      <div class="project-card-bottom">${Number(p.total_tarefas)||0} tarefas · ${Number(p.concluidas)||0} concluídas <button type="button" class="project-open" data-action="select-project" data-id="${esc(p.id)}" aria-label="Abrir ${esc(p.nome)}">Abrir projeto ↗</button></div>
    </article>`;
  }).join('');
}
function renderOverviewProjects() {
  return `<div class="flow-section-header"><div><h2>Seus projetos <span class="count" id="overview-count">${projetosVisiveis().length}</span></h2><p>Organize tudo em um único lugar.</p></div>
    <div class="overview-controls"><label class="overview-search-wrap"><span class="sr-only">Buscar projetos</span><input id="overview-search" class="overview-search" type="search" value="${esc(state.overviewQuery)}" placeholder="Buscar projetos..." autocomplete="off" aria-label="Buscar projetos"></label><label><span class="sr-only">Ordenar projetos</span><select id="overview-sort" class="filter" aria-label="Ordenar projetos"><option value="nome" ${state.overviewSort==='nome'?'selected':''}>Nome (A–Z)</option><option value="progresso" ${state.overviewSort==='progresso'?'selected':''}>Maior progresso</option><option value="recentes" ${state.overviewSort==='recentes'?'selected':''}>Mais recentes</option></select></label><label class="favorite-filter"><input id="overview-only-favorites" type="checkbox" ${state.onlyFavorites?'checked':''}> ★ Favoritos</label></div></div>
    <div class="overview-grid" id="overview-grid">${renderOverviewCards()}</div>`;
}
function renderNextTasks() {
  const project=selectedProject();
  const tasks=[...state.tasks].filter(t=>t.status!=='concluido').sort((a,b)=>{
    const ranks={em_revisao:0,em_andamento:1,a_fazer:2};return (ranks[a.status]??3)-(ranks[b.status]??3)||(a.ordem||0)-(b.ordem||0);
  }).slice(0,4);
  const list=project && tasks.length ? tasks.map(t=>`<button type="button" class="flow-next-task" data-action="edit-task" data-id="${esc(t.id)}"><span class="flow-check" aria-hidden="true">◯</span><span class="flow-next-copy"><strong>${esc(t.titulo)}</strong><small>${esc(columns.find(c=>c.id===t.status)?.name||'Tarefa')} · ${esc(taskTypes[t.tipo_tarefa]?.label||'Outros')}</small></span><span aria-hidden="true">›</span></button>`).join('') : `<p class="flow-empty-focus">${state.projects.length?'Sem tarefas em aberto neste projeto.':'Crie um projeto para começar suas tarefas.'}</p>`;
  return `<aside class="flow-focus-card"><div class="flow-focus-heading"><div><h2>Próximas demandas</h2><p>${project?`Projeto: ${esc(project.nome)}`:'Seu fluxo de trabalho'}</p></div><span class="flow-pill">Em foco</span></div>
    <div class="flow-next-list">${list}</div>
    <div class="flow-shortcuts"><button class="flow-shortcut" data-action="new-project"><span aria-hidden="true">＋</span> Projeto</button><button class="flow-shortcut" data-action="quick-task"><span aria-hidden="true">▤</span> Tarefa</button><button class="flow-shortcut" data-action="quick-versions"><span aria-hidden="true">▦</span> Versões</button></div>
    <p class="flow-focus-note">As demandas são do projeto selecionado. Não representam prazos ou prioridades definidos.</p>
  </aside>`;
}
function renderOverview() {
  const qtd=state.projects.length;
  const progresso=qtd?state.projects.reduce((acc,p)=>acc+Number(p.progresso||0),0)/qtd:0;
  const tarefas=state.projects.reduce((acc,p)=>acc+Number(p.total_tarefas||0),0);
  const concluidas=state.projects.reduce((acc,p)=>acc+Number(p.concluidas||0),0);
  return `<div class="flow-overview">
    <section class="flow-hero-row"><div class="flow-hero"><div class="flow-hero-bg" aria-hidden="true">◇</div><div class="flow-eyebrow">${esc(dateLabel())}</div><h1>${greeting()}! Seus projetos estão em movimento.</h1><p>Visualize as entregas, cuide das próximas demandas e acompanhe tudo em uma experiência mais simples.</p><button class="btn flow-hero-action" data-action="quick-task">＋ Criar uma tarefa</button></div>
    <div class="flow-progress-card"><div class="flow-progress-head"><h2>Progresso geral</h2><span aria-hidden="true">↗</span></div><p>Média dos seus projetos</p><strong>${pctAsText(progresso)}</strong>${progressHtml(progresso)}<small>Progresso calculado pela API</small></div></section>
    <section class="flow-stat-row" aria-label="Indicadores do workspace"><div class="flow-stat"><span class="flow-stat-icon" aria-hidden="true">▱</span><span><strong>${qtd}</strong><small>Projetos</small></span></div><div class="flow-stat"><span class="flow-stat-icon lilac" aria-hidden="true">▤</span><span><strong>${tarefas}</strong><small>Tarefas no workspace</small></span></div><div class="flow-stat"><span class="flow-stat-icon orange" aria-hidden="true">✓</span><span><strong>${concluidas}</strong><small>Entregas concluídas</small></span></div></section>
    <section class="flow-work-grid" aria-label="Projetos e próximas demandas"><div class="flow-projects-panel">${renderOverviewProjects()}</div>${renderNextTasks()}</section>
    <p class="foot-note">Progresso por etapa: A fazer 10% · Em andamento 40% · Em revisão 75% · Concluído 100%.</p></div>`;
}
function atualizarBuscaOverview() {
  const grid=root.querySelector('#overview-grid');
  if(grid) grid.innerHTML=renderOverviewCards();
  const count=root.querySelector('#overview-count');
  if(count) count.textContent=String(projetosVisiveis().length);
}
function renderProjectsPage() {
  return `<header class="flow-page-heading"><div><span class="overline">MEUS PROJETOS</span><h1>Tudo que você está construindo</h1><p>Encontre e acompanhe cada projeto do seu workspace.</p></div><button class="btn btn-primary" data-action="new-project">＋ Novo projeto</button></header><section class="flow-projects-page">${renderOverviewProjects()}</section>`;
}
function renderTasksPage() {
  const project=selectedProject();
  const options=state.projects.map(p=>`<option value="${esc(p.id)}" ${p.id===state.projectId?'selected':''}>${esc(p.nome)}</option>`).join('');
  const sorted=[...state.tasks].sort((a,b)=>columns.findIndex(c=>c.id===a.status)-columns.findIndex(c=>c.id===b.status)||(a.ordem||0)-(b.ordem||0));
  const tasks=sorted.map(t=>{
    const type=taskTypes[t.tipo_tarefa]||taskTypes.outros;
    const status=columns.find(c=>c.id===t.status);
    return `<article class="flow-list-task"><div><span class="flow-list-task-status" style="--dot:${status?.color||'#1c9a7e'}">${esc(status?.name||'A fazer')}</span><h3>${esc(t.titulo)}</h3><p>${esc(t.descricao||'Sem descrição')}</p><span class="task-kind" style="--type-hue:${type.hue}">${esc(type.label)}</span></div><button type="button" class="btn btn-secondary" data-action="edit-task" data-id="${esc(t.id)}">Editar</button></article>`;
  }).join('');
  return `<header class="flow-page-heading"><div><span class="overline">TAREFAS DO PROJETO</span><h1>Suas demandas</h1><p>Consulte e edite as tarefas por projeto, com todos os status.</p></div><button class="btn btn-primary" data-action="quick-task">＋ Nova tarefa</button></header>
    <div class="flow-task-filter"><label>Projeto <select class="filter" id="workspace-project-switch">${options}</select></label><button class="btn btn-secondary" data-action="show-kanban">Ver quadro Kanban →</button></div>
    <section class="flow-task-list" aria-label="Tarefas do projeto">${project?(tasks||'<div class="overview-empty"><strong>Nenhuma tarefa neste projeto</strong><p>Crie uma para começar.</p></div>'):'<div class="overview-empty"><strong>Nenhum projeto criado</strong><p>Crie um projeto para adicionar tarefas.</p></div>'}</section>`;
}
function renderAccountPage() {
  return `<header class="flow-page-heading"><div><span class="overline">MINHA CONTA</span><h1>Seu espaço pessoal</h1><p>Informações da conta e acesso às configurações de segurança.</p></div></header>
    <section class="flow-account-card"><div class="flow-account-identity"><span class="avatar">${esc(state.user.nome.slice(0,1).toUpperCase())}</span><div><h2>${esc(state.user.nome)}</h2><p>${esc(state.user.email)}</p></div></div><div class="flow-account-security"><span aria-hidden="true">◇</span><div><strong>Autenticação de dois fatores</strong><p>${state.user.mfa_ativado?'Google Authenticator ativado.':'Ainda não ativado. Recomendamos ativar para proteger sua conta.'}</p></div><span class="badge ${state.user.mfa_ativado?'badge-green':'badge-gray'}">${state.user.mfa_ativado?'Ativo':'Pendente'}</span></div><div class="flow-account-theme"><strong>Aparência do aplicativo</strong>${themeSelect()}<p>Claro, escuro ou a preferência do sistema operacional.</p></div><p class="flow-account-note">Sessão de navegador assinada por 8 horas · Cookie HttpOnly · SameSite Strict</p><div class="flow-account-actions"><button class="btn btn-primary" data-action="open-mfa">◇ Configurar segurança</button><button class="btn btn-secondary" data-action="logout">Sair da conta</button></div></section>`;
}
function renderDashboard() {
  const project=selectedProject();
  const view=state.view;
  const overview=view==='overview';
  const projectView=view==='project';
  const tasksView=view==='tasks';
  let content=renderOverview();
  if(view==='projects') content=renderProjectsPage();
  if(view==='tasks') content=renderTasksPage();
  if(view==='account') content=renderAccountPage();
  if(projectView) {
    if (!project) {content=renderProjectsPage();}
    else {
      const done=state.tasks.filter(t=>t.status==='concluido').length;
      content=`<div class="flow-project-detail"><header class="flow-project-header"><div><span class="overline">WORKSPACE / PROJETO</span><h1>${esc(project.nome)}</h1><p>${esc(project.descricao||'Organize as entregas e acompanhe o progresso.')}</p></div><div class="flow-detail-actions"><button class="btn btn-secondary" data-action="show-projects">← Projetos</button><button class="btn btn-secondary" data-action="edit-project">⚙ Editar</button><button class="btn btn-primary" data-action="new-task">＋ Nova tarefa</button></div></header>
        <section class="flow-detail-summary" aria-label="Indicadores deste projeto"><div class="flow-detail-progress"><span>Progresso do projeto</span><strong>${pctAsText(project.progresso)}</strong>${progressHtml(project.progresso)}</div><div><strong>${state.tasks.length}</strong><small>Tarefas</small></div><div><strong>${done}</strong><small>Concluídas</small></div><div><strong>${state.versions.length}</strong><small>Versões</small></div></section>
        <nav class="tabs" aria-label="Visualização do projeto"><button class="tab ${state.tab==='kanban'?'active':''}" data-action="show-kanban" ${state.tab==='kanban'?'aria-current="page"':''}>▦ Quadro Kanban</button><button class="tab ${state.tab==='versoes'?'active':''}" data-action="show-versions" ${state.tab==='versoes'?'aria-current="page"':''}>⑂ Versões</button></nav>
        ${state.tab==='kanban'?renderBoard():renderVersions()}
        <p class="foot-note">A fazer 10% · Em andamento 40% · Em revisão 75% · Concluído 100%. Progresso calculado pela API.</p></div>`;
    }
  }
  const nav=(action,label,icon,active)=>`<button type="button" class="flow-nav-item ${active?'selected':''}" data-action="${action}" ${active?'aria-current="page"':''}><span class="flow-nav-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`;
  const mobileNav=(action,label,icon,active)=>`<button type="button" class="flow-mobile-item ${active?'selected':''}" data-action="${action}" ${active?'aria-current="page"':''}><span class="flow-mobile-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`;
  root.innerHTML=`<div class="flow-shell"><aside class="flow-sidebar" aria-label="Menu principal"><div class="brand">${brand}</div><span class="flow-sidebar-caption">MENU PRINCIPAL</span>
    <nav class="flow-side-nav" aria-label="Navegação principal">${nav('show-overview','Início','⌂',overview)}${nav('show-projects','Projetos','▱',view==='projects'||projectView)}${nav('show-tasks','Minhas tarefas','▤',tasksView)}${nav('show-account','Minha conta','♙',view==='account')}</nav>
    <div class="flow-sidebar-footer"><div class="flow-tip"><strong>✧ Seu trabalho, mais leve</strong><p>Organize suas entregas e acompanhe seu progresso no seu ritmo.</p></div><button class="flow-sidebar-profile" data-action="show-account"><span class="avatar">${esc(state.user.nome.slice(0,1).toUpperCase())}</span><span><strong>${esc(state.user.nome)}</strong><small>${esc(state.user.email)}</small></span></button></div></aside>
    <div class="flow-main-wrap"><header class="flow-topbar"><div class="flow-top-brand"><span class="flow-top-logo" aria-hidden="true">◇</span><strong>project <b>hub</b></strong><span class="flow-top-workspace">Workspace</span></div><div class="flow-top-right">${themeSelect()}<span class="flow-top-secure">◇ Ambiente seguro</span><button class="flow-top-avatar" data-action="show-account" aria-label="Minha conta">${esc(state.user.nome.slice(0,1).toUpperCase())}</button></div></header>
    <main id="conteudo" class="flow-content">${content}</main></div></div>
    <nav class="flow-bottom-nav" aria-label="Navegação mobile">${mobileNav('show-overview','Início','⌂',overview)}${mobileNav('show-projects','Projetos','▱',view==='projects'||projectView)}${mobileNav('show-tasks','Tarefas','▤',tasksView)}${mobileNav('show-account','Conta','♙',view==='account')}</nav>
    ${state.modal?renderModal():''}`;
}
function modalShell(title, subtitle, body) {
  return `<div class="overlay" data-backdrop="1"><section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="icon-btn" data-action="close-modal" aria-label="Fechar">✕</button></div><div class="modal-body">${body}</div></section></div>`;
}
function renderModal() {
  const { type, item, status } = state.modal;
  if (type === 'project') return modalShell(item ? 'Editar projeto' : 'Novo projeto', 'Informações principais do seu projeto.', `<form class="form" id="form-project"><label>Nome do projeto<input class="field" name="nome" value="${esc(item?.nome || '')}" required maxlength="150" placeholder="Ex.: Portal do Cliente"></label><label>Descrição<textarea class="field" name="descricao" placeholder="Objetivo do projeto...">${esc(item?.descricao || '')}</textarea></label><div class="modal-actions">${item ? '<button type="button" class="btn btn-danger" data-action="delete-project">Excluir</button>' : ''}<button class="btn btn-primary" type="submit">Salvar projeto →</button></div></form>`);
  if (type === 'version') return modalShell(item ? 'Editar versão' : 'Nova versão', 'Planeje o próximo lançamento.', `<form class="form" id="form-version"><label>Tag da versão<input class="field" name="tag_versao" value="${esc(item?.tag_versao || '')}" required maxlength="50" placeholder="Ex.: v1.0.0"></label><label>Situação<select class="field" name="status">${Object.entries(versionStatuses).map(([key,label]) => `<option value="${key}" ${item?.status === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label>Data de lançamento (opcional)<input class="field" type="date" name="data_lancamento" value="${esc(item?.data_lancamento || '')}"></label><div class="modal-actions">${item ? '<button type="button" class="btn btn-danger" data-action="delete-version">Excluir</button>' : ''}<button class="btn btn-primary" type="submit">Salvar versão →</button></div></form>`);
  if (type === 'task') {
    const statusAtual = item?.status || status;
    return modalShell(item ? 'Editar tarefa' : 'Nova tarefa', 'Detalhes, etapa e versão vinculada.', `<form class="form" id="form-task">
      <label>Título da tarefa<input class="field" name="titulo" value="${esc(item?.titulo || '')}" required maxlength="200" placeholder="O que precisa ser feito?"></label>
      <label>Tipo de tarefa<select class="field" name="tipo_tarefa" required><option value="" disabled ${item?.tipo_tarefa ? '' : 'selected'}>Selecione o tipo da demanda...</option>${Object.entries(taskTypes).map(([key, type]) => `<option value="${key}" ${item?.tipo_tarefa === key ? 'selected' : ''}>${esc(type.label)}</option>`).join('')}</select></label>
      <label>Descrição<textarea class="field" name="descricao" maxlength="20000" placeholder="Critérios de aceite, detalhes...">${esc(item?.descricao || '')}</textarea></label>
      <label>Observação (opcional)<textarea class="field" name="observacao" maxlength="20000" placeholder="Anotações adicionais sobre esta tarefa...">${esc(item?.observacao || '')}</textarea></label>
      <div class="form-row"><label>Coluna<select class="field" name="status">${columns.map(c => `<option value="${c.id}" ${statusAtual === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label><label>Versão<select class="field" name="versao_id"><option value="">Sem versão</option>${state.versions.map(v => `<option value="${esc(v.id)}" ${(item?.versao_id || (!item && !['todas','sem'].includes(state.filter) ? state.filter : '')) === v.id ? 'selected' : ''}>${esc(v.tag_versao)}</option>`).join('')}</select></label></div>
      <label class="completion-field" ${statusAtual === 'concluido' ? '' : 'hidden'}>✓ O que foi feito (opcional)<textarea class="field" name="resultado_entrega" maxlength="20000" placeholder="Descreva o que foi entregue, corrigido ou implementado...">${esc(item?.resultado_entrega || '')}</textarea><span class="field-hint">Este relato aparecerá no card quando a tarefa estiver concluída.</span></label>
      <div class="modal-actions">${item ? '<button type="button" class="btn btn-danger" data-action="delete-task">Excluir</button>' : ''}<button class="btn btn-primary" type="submit">Salvar tarefa →</button></div></form>`);
  }
  if (type === 'completion') return modalShell('Concluir tarefa', 'Registre o que foi realizado para consultar depois no card.', `<form class="form" id="form-completion">
    <p class="completion-task-name">${esc(item.titulo)}</p>
    <label>O que foi feito? (opcional)<textarea class="field" name="resultado_entrega" maxlength="20000" rows="5" placeholder="Ex.: Corrigido o layout mobile, ajustados os formulários e realizados os testes...">${esc(item.resultado_entrega || '')}</textarea></label>
    <p class="form-note">O texto ficará em destaque no card concluído. Você poderá editá-lo depois.</p>
    <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">Cancelar</button><button class="btn btn-primary" type="submit">✓ Concluir tarefa</button></div>
  </form>`);
  if (type === 'mfa') {
    if (state.user.mfa_ativado) return modalShell('Autenticação em duas etapas', 'Proteção de acesso.', '<div class="mfa-intro">✓ O Google Authenticator está ativado na sua conta. Cada novo login solicitará um código temporário.</div>');
    if (!state.mfaQr) return modalShell('Ativar Google Authenticator', 'Uma camada adicional de segurança.', '<div class="mfa-intro">Escaneie um QR Code no aplicativo Google Authenticator e confirme um código de seis dígitos para ativar o segundo fator.</div><button class="btn btn-primary btn-block" data-action="generate-mfa">Gerar QR Code →</button>');
    const src = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(state.mfaQr) ? state.mfaQr : '';
    return modalShell('Configurar Google Authenticator', 'Escaneie e confirme o código.', `<p class="small muted">1. Abra o Google Authenticator e escaneie a imagem:</p><img class="qr" src="${src}" width="216" height="216" alt="QR Code para configurar Google Authenticator"><p class="secret">Ou insira manualmente no aplicativo:<strong>${esc(state.mfaSecret)}</strong></p><form class="form" id="form-enable-mfa" style="margin-top:20px"><label>2. Digite o código de seis dígitos<input class="field login-code" name="codigo" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button class="btn btn-primary btn-block" type="submit">Confirmar e ativar 2FA</button></form><p class="small muted" style="margin-top:18px">Guarde seu acesso ao autenticador. Nesta versão, não há fluxo automático de recuperação do 2FA.</p>`);
  }
  return '';
}
// Preserva a posição de cada coluna mesmo após edição ou atualização de tarefas.
const posicoesRolagem = new Map();
function salvarPosicoesRolagem() {
  root.querySelectorAll('[data-cards-scroll]').forEach(lista => {
    posicoesRolagem.set(lista.dataset.scrollKey, lista.scrollTop);
  });
}
function ajustarRolagemKanban() {
  root.querySelectorAll('[data-cards-scroll]').forEach(lista => {
    const cards = [...lista.querySelectorAll(':scope > .task')];
    lista.style.removeProperty('max-height');
    // A barra aparece apenas quando há uma quarta tarefa na coluna.
    lista.classList.toggle('has-scroll', cards.length > 3);
    if (cards.length <= 3) return;
    const estilos = window.getComputedStyle(lista);
    const gap = parseFloat(estilos.rowGap) || 0;
    const padding = (parseFloat(estilos.paddingTop) || 0) + (parseFloat(estilos.paddingBottom) || 0);
    const tresCards = cards.slice(0, 3).reduce((soma, card) => soma + card.getBoundingClientRect().height, 0);
    // A altura acompanha o conteúdo real, mas não cresce indefinidamente.
    lista.style.maxHeight = `${Math.ceil(Math.min(tresCards + 2 * gap + padding, 720))}px`;
    lista.classList.add('has-scroll');
    lista.scrollTop = posicoesRolagem.get(lista.dataset.scrollKey) || 0;
  });
}
function render() {
  salvarPosicoesRolagem();
  if (state.user) { renderDashboard(); ajustarRolagemKanban(); }
  else renderAuth();
  applyTheme();
}
window.addEventListener('resize', () => {
  salvarPosicoesRolagem();
  ajustarRolagemKanban();
});

async function loadProject() {
  if (!state.projectId) { state.versions=[]; state.tasks=[]; state.checklist=[]; return; }
  const id = state.projectId;
  const [project,versions,tasks,checklist] = await Promise.all([
    request(`/api/v1/projetos/${id}`), request(`/api/v1/versoes?projeto_id=${id}`), request(`/api/v1/tarefas?projeto_id=${id}`), request(`/api/v1/checklists-versoes?projeto_id=${id}`),
  ]);
  if (state.projectId !== id) return;
  state.versions=versions; state.tasks=tasks; state.checklist=checklist;
  state.projects=state.projects.map(p=>p.id===id ? project : p);
}
async function loadWorkspace() {
  state.projects = await request('/api/v1/projetos');
  if (!state.projects.some(p => p.id === state.projectId)) state.projectId=state.projects[0]?.id || '';
  if (state.projectId && state.view !== 'account' && state.view !== 'projects') await loadProject();
  else { state.versions = []; state.tasks = []; state.checklist=[]; }
  render();
}
async function bootstrap() {
  try { state.user = await request('/sessao/me'); await loadWorkspace(); }
  catch (err) { if (err.status !== 401) notify(err.message); state.user=null; render(); }
}

async function execute(action) {
  if (state.busy) return;
  state.busy=true;
  try { await action(); }
  catch (error) {
    notify(error.message || 'Não foi possível concluir.');
    if (error.status === 401) { state.user=null; state.modal=null; render(); }
  } finally { state.busy=false; }
}
let focusBeforeModal = null;
function closeModal() {
  state.modal = null; render();
  if (focusBeforeModal?.isConnected) focusBeforeModal.focus();
  focusBeforeModal = null;
}
function openModal(type, item=null, status='a_fazer', order=100000) {
  focusBeforeModal = document.activeElement;
  state.modal = { type, item, status, order }; state.mfaQr=null; state.mfaSecret=''; render();
  root.querySelector('.modal input:not([type=hidden]),.modal select,.modal textarea,.modal button')?.focus();
}
root.addEventListener('keydown', event=>{
  if (!state.modal) return;
  if (event.key === 'Escape') {event.preventDefault();closeModal();return;}
  if (event.key !== 'Tab') return;
  const modal = root.querySelector('.modal');
  const nodes = [...(modal?.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')||[])].filter(el=>el.getClientRects().length);
  if (!nodes.length) return;
  if (event.shiftKey && document.activeElement === nodes[0]) {event.preventDefault();nodes.at(-1).focus();}
  else if (!event.shiftKey && document.activeElement === nodes.at(-1)) {event.preventDefault();nodes[0].focus();}
});
async function mutation(path, method, data) {
  await request(path,method,data); state.modal=null;
  await loadWorkspace(); notify('Alterações salvas com sucesso.',true);
}
async function moveTask(id, status, order) {
  const task = state.tasks.find(t => t.id === id);
  if (task && task.status !== 'concluido' && status === 'concluido') {
    openModal('completion', task, status, order);
    return;
  }
  await execute(async () => {
    await request(`/api/v1/tarefas/${id}/mover`,'PATCH',{status,ordem:order});
    await loadWorkspace();
    notify(`Tarefa movida para ${columns.find(c => c.id === status)?.name || 'outra coluna'}.`, true);
  });
}

root.addEventListener('click', event => {
  const backdrop = event.target.closest('[data-backdrop]');
  if (backdrop && event.target === backdrop) { closeModal(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (['login','cadastro'].includes(action)) { state.authMode=action; render(); return; }
  if (action === 'close-modal') { closeModal(); return; }

if (action === 'toggle-favorite') return execute(async()=>{
  const p=state.projects.find(x=>x.id===button.dataset.id);
  if(!p) return;
  await request(`/api/v1/projetos/${p.id}`, 'PATCH', {favorito: !p.favorito});
  await loadWorkspace(); notify(p.favorito?'Favorito removido.':'Projeto adicionado aos favoritos.', true);
});
if (action === 'select-release') {state.releaseSelectedId=button.dataset.id;render();return;}
if (action === 'copy-release') {
  const v=state.versions.find(x=>x.id===button.dataset.id);
  if (!v) return;
  const text=`${v.tag_versao} — ${versionStatuses[v.status]||v.status}\n${releaseText(v.id)}`;
  return execute(async()=>{if(!navigator.clipboard?.writeText) throw new Error('Seu navegador não permite copiar aqui.');await navigator.clipboard.writeText(text);notify('Resumo copiado.',true);});
}
if (action === 'delete-checklist') {
  const item=state.checklist.find(x=>x.id===button.dataset.id);
  if (!item || !window.confirm('Excluir este item de checklist?')) return;
  return execute(async()=>{await request(`/api/v1/checklists-versoes/${item.id}`,'DELETE');await loadProject();render();notify('Item removido.',true);});
}
  if (action === 'new-project') return openModal('project');
  if (action === 'edit-project') return openModal('project',selectedProject());
  if (action === 'new-version') return openModal('version');
  if (action === 'edit-version') return openModal('version',state.versions.find(v=>v.id===button.dataset.id));
  if (action === 'new-task') return openModal('task',null,button.dataset.status || 'a_fazer');
  if (action === 'edit-task') return openModal('task',state.tasks.find(t=>t.id===button.dataset.id));
  if (action === 'open-mfa') return openModal('mfa');
  if (action === 'show-overview') { state.view='overview'; state.modal=null; execute(async()=>{await loadWorkspace();}); return; }
  if (action === 'show-projects') { state.view='projects'; state.modal=null; render(); return; }
  if (action === 'show-tasks') { state.view='tasks'; state.modal=null; execute(async()=>{await loadWorkspace();}); return; }
  if (action === 'show-account') { state.view='account'; state.modal=null; render(); return; }
  if (action === 'quick-task') { if (!state.projectId) return openModal('project'); state.view='project';state.tab='kanban';return execute(async()=>{await loadProject();openModal('task');}); }
  if (action === 'quick-versions') { if (!state.projectId) return openModal('project'); state.view='project';state.tab='versoes';return execute(async()=>{await loadProject();render();}); }
  if (action === 'show-kanban') { state.view='project';state.tab='kanban';render();return; }
  if (action === 'show-versions') { state.view='project';state.tab='versoes';render();return; }
  if (action === 'select-project') {
    state.projectId=button.dataset.id;state.view='project';state.filter='todas';state.tab='kanban';
    execute(async()=>{await loadProject();render();});return;
  }
  if (action === 'version-tasks') {state.view='project';state.filter=button.dataset.id;state.tab='kanban';render();return;}
  if (action === 'logout') return execute(async()=>{await request('/sessao/sair','POST');state.user=null;state.modal=null;state.authMode='login';render();});
  if (action === 'generate-mfa') return execute(async()=>{
    const data=await request('/api/v1/auth/mfa/gerar','POST');
    state.mfaQr=data.qr_code_data_uri;state.mfaSecret=data.segredo_base32;render();
  });
  const deletes={ 'delete-project':['projetos',selectedProject()?.id,'Excluir o projeto e todas as suas tarefas permanentemente?'],
    'delete-version':['versoes',state.modal?.item?.id,'Excluir a versão? As tarefas serão desvinculadas, mas preservadas.'],
    'delete-task':['tarefas',state.modal?.item?.id,'Excluir esta tarefa permanentemente?'] };
  if (deletes[action]) {
    const [kind,id,question]=deletes[action];
    if (!id || !window.confirm(question)) return;
    return execute(async()=>{
      await request(`/api/v1/${kind}/${id}`,'DELETE');
      if (kind==='projetos') { state.projectId=''; state.view='overview'; }
      if (kind==='versoes' && state.filter===id) state.filter='todas';
      state.modal=null;await loadWorkspace();notify('Registro removido.',true);
    });
  }
});
root.addEventListener('input', event => {
  if (event.target.id === 'overview-search') { state.overviewQuery=event.target.value; atualizarBuscaOverview(); }
});
root.addEventListener('change', event => {
  const element=event.target;

if (element.matches('[data-theme-select]')) {changeTheme(element.value);return;}
if (element.id === 'overview-only-favorites') {state.onlyFavorites=element.checked;atualizarBuscaOverview();return;}
if (element.matches('[data-checklist-toggle]')) {
  const id=element.dataset.checklistToggle;
  return execute(async()=>{
    await request(`/api/v1/checklists-versoes/${id}`,'PATCH',{concluido:element.checked});
    await loadProject(); render();notify('Checklist atualizado.',true);
  });
}
  if (element.id === 'workspace-project-switch') {state.projectId=element.value;state.filter='todas';execute(async()=>{await loadProject();render();});return;}
  if (element.id === 'filtro-versao') {state.filter=element.value;render();return;}
  if (element.id === 'overview-sort') { state.overviewSort=element.value; atualizarBuscaOverview(); return; }
  if (element.matches('#form-task select[name="status"]')) {
    const field = element.form.querySelector('.completion-field');
    if (field) field.hidden = element.value !== 'concluido';
    return;
  }
  if (element.matches('[data-move-task]')) moveTask(element.dataset.moveTask,element.value,100000);
});
root.addEventListener('submit', event => {
  if (!event.target.matches('form')) return;
  event.preventDefault();
  const form=event.target;
  const values=Object.fromEntries(new FormData(form).entries());
  execute(async()=>{
    if (form.id==='form-auth') {
      if (state.authMode==='cadastro') {
        await request('/api/v1/auth/cadastro','POST',values);
        state.authMode='login';render();notify('Conta criada. Faça seu primeiro login.',true);return;
      }
      const path=state.authMode==='mfa'?'/sessao/validar':'/sessao/entrar';
      const result=await request(path,'POST',values);
      if (result.mfa_necessario) {state.authMode='mfa';render();return;}
      state.user=await request('/sessao/me');await loadWorkspace();return;
    }

if (form.id==='form-checklist') {
  await request('/api/v1/checklists-versoes','POST',{versao_id:values.versao_id,texto:values.texto});
  await loadProject();render();notify('Item adicionado ao checklist.',true);return;
}
    if (form.id==='form-project') {
      const item=state.modal?.item;
      return mutation(item?`/api/v1/projetos/${item.id}`:'/api/v1/projetos',item?'PATCH':'POST',{
        nome:values.nome,descricao:values.descricao||null,
      });
    }
    if (form.id==='form-version') {
      const item=state.modal?.item;
      return mutation(item?`/api/v1/versoes/${item.id}`:'/api/v1/versoes',item?'PATCH':'POST',{
        ...(item?{}:{projeto_id:state.projectId}),tag_versao:values.tag_versao,
        status:values.status,data_lancamento:values.data_lancamento||null,
      });
    }
    if (form.id==='form-task') {
      const item=state.modal?.item;
      return mutation(item?`/api/v1/tarefas/${item.id}`:'/api/v1/tarefas',item?'PATCH':'POST',{
        ...(item?{}:{projeto_id:state.projectId}),titulo:values.titulo,tipo_tarefa:values.tipo_tarefa,descricao:values.descricao||null,
        observacao:values.observacao.trim()||null,
        ...(values.status === 'concluido' ? {resultado_entrega:values.resultado_entrega.trim()||null} : {}),
        status:values.status,versao_id:values.versao_id||null,
      });
    }
    if (form.id==='form-completion') {
      const {item, status, order} = state.modal;
      await request(`/api/v1/tarefas/${item.id}/mover`, 'PATCH', {
        status, ordem:order, resultado_entrega:values.resultado_entrega.trim()||null,
      });
      state.modal=null;
      await loadWorkspace();
      notify('Tarefa concluída e resultado registrado.',true);
      return;
    }
    if (form.id==='form-enable-mfa') {
      state.user=await request('/api/v1/auth/mfa/ativar','POST',{codigo:values.codigo});
      state.modal=null;state.mfaQr=null;render();notify('Google Authenticator ativado!',true);
    }
  });
});
let draggingTaskId = null;
function clearDragState() {
  document.body.classList.remove('kanban-dragging');
  root.querySelectorAll('.is-dragging,.is-drop-target').forEach(node => {
    node.classList.remove('is-dragging', 'is-drop-target');
  });
  draggingTaskId = null;
}
root.addEventListener('dragstart',event=>{
  const card=event.target.closest('[data-card-id]');
  if (!card || !event.dataTransfer) return;
  draggingTaskId = card.dataset.cardId;
  event.dataTransfer.setData('text/plain', draggingTaskId);
  event.dataTransfer.effectAllowed = 'move';
  // O navegador precisa capturar a imagem do card antes de aplicarmos a transparência.
  requestAnimationFrame(() => {
    if (draggingTaskId === card.dataset.cardId) {
      card.classList.add('is-dragging');
      document.body.classList.add('kanban-dragging');
    }
  });
});
root.addEventListener('dragover',event=>{
  if (!draggingTaskId) return;
  const column=event.target.closest('[data-drop-status]');
  root.querySelectorAll('.is-drop-target').forEach(node => {
    if (node !== column) node.classList.remove('is-drop-target');
  });
  if (!column) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  column.classList.add('is-drop-target');
  // Rolagem assistida ao arrastar um card para a borda superior/inferior.
  const lista = column.querySelector('.cards.has-scroll');
  if (lista) {
    const area = lista.getBoundingClientRect();
    if (event.clientY >= area.top && event.clientY <= area.bottom) {
      if (event.clientY < area.top + 35) lista.scrollTop -= 15;
      else if (event.clientY > area.bottom - 35) lista.scrollTop += 15;
    }
  }
});
root.addEventListener('drop',event=>{
  const column=event.target.closest('[data-drop-status]');
  if (!column || !event.dataTransfer || !draggingTaskId) return;
  event.preventDefault();
  const id=event.dataTransfer.getData('text/plain');
  const card=event.target.closest('[data-card-id]');
  const order=card && card.dataset.cardId !== id ? Number(card.dataset.order) : 100000;
  clearDragState();
  if (id && state.tasks.some(t => t.id === id)) moveTask(id,column.dataset.dropStatus,order);
});
root.addEventListener('dragend',clearDragState);
bootstrap();
