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
  view: 'overview', tab: 'kanban', filter: 'todas', overviewQuery: '', overviewSort: 'nome', modal: null, mfaQr: null, mfaSecret: '', busy: false,
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}
function cookieValue(name) {
  const entry = document.cookie.split('; ').find(item => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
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
      <p class="auth-safe">◇ Sessão assinada por 8 horas · Cookie HTTP-only · SameSite Strict · credenciais protegidas</p></div></section></main>`;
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
function renderVersions() {
  return `<div class="toolbar"><div><h2>Versões do projeto</h2><p>Planeje lançamentos e acompanhe cada entrega.</p></div><button class="btn btn-primary" data-action="new-version">＋ Nova versão</button></div><section class="version-list">${state.versions.length ? state.versions.map(v => {
    const label = versionStatuses[v.status] || v.status;
    const cls = v.status === 'concluida' ? 'badge-green' : v.status === 'em_desenvolvimento' ? 'badge-purple' : 'badge-gray';
    const date = v.data_lancamento ? new Date(`${v.data_lancamento}T12:00:00`).toLocaleDateString('pt-BR') : 'Sem data de lançamento';
    return `<article class="version-row"><div class="version-icon version-color"${versionStyle(v.id)}>⑂</div><div class="version-name"><strong class="version-name-tag"${versionStyle(v.id)}>${esc(v.tag_versao)}</strong><small>${esc(date)}</small></div><span class="badge ${cls}">${esc(label)}</span><div class="version-progress"><div><span>Progresso</span><strong>${esc(v.progresso)}%</strong></div>${progressHtml(v.progresso)}</div><button class="icon-btn" data-action="edit-version" data-id="${esc(v.id)}" aria-label="Editar versão">✎</button><button class="btn btn-secondary" data-action="version-tasks" data-id="${esc(v.id)}">Ver tarefas →</button></article>`;
  }).join('') : '<div class="empty-column" style="padding:60px">Nenhuma versão cadastrada. Crie a primeira para organizar os lançamentos.</div>'}</section>`;
}
function normalizarBusca(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}
function projetosVisiveis() {
  const query = normalizarBusca(state.overviewQuery.trim());
  const matched = state.projects.filter(p => normalizarBusca(`${p.nome} ${p.descricao || ''}`).includes(query));
  return matched.sort((a, b) => {
    if (state.overviewSort === 'progresso') return Number(b.progresso) - Number(a.progresso) || a.nome.localeCompare(b.nome, 'pt-BR');
    if (state.overviewSort === 'recentes') return new Date(b.criado_em) - new Date(a.criado_em);
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}
function renderOverviewCards() {
  const projects = projetosVisiveis();
  if (!projects.length) return `<div class="overview-empty"><span class="big-icon">◇</span><strong>${state.projects.length ? 'Nenhum projeto encontrado' : 'Seu espaço de trabalho está pronto'}</strong><p>${state.projects.length ? 'Experimente outro termo de pesquisa.' : 'Comece criando um projeto para acompanhar suas entregas.'}</p>${state.projects.length ? '' : '<button class="btn btn-primary" data-action="new-project">＋ Criar primeiro projeto</button>'}</div>`;
  return projects.map((p, i) => {
    const pct = Math.max(0, Math.min(100, Number(p.progresso) || 0));
    const tarefas = Number(p.total_tarefas) || 0;
    const concluidas = Number(p.concluidas) || 0;
    const versoes = Number(p.total_versoes) || 0;
    return `<button type="button" class="overview-card" data-action="select-project" data-id="${esc(p.id)}" style="--project-hue:${[159,223,277,37,190,326][state.projects.findIndex(x => x.id === p.id) % 6]}" aria-label="Abrir projeto ${esc(p.nome)}, ${pct.toFixed(1).replace('.', ',')} por cento concluído">
      <div class="overview-card-top"><span class="overview-avatar" aria-hidden="true">▦</span><span class="overview-open" aria-hidden="true">Abrir projeto ↗</span></div>
      <strong class="overview-card-title">${esc(p.nome)}</strong><span class="overview-card-desc">${esc(p.descricao || 'Projeto sem descrição cadastrada.')}</span>
      <div class="overview-card-progress"><span>Progresso geral</span><strong>${pct.toFixed(1).replace('.', ',')}%</strong></div>
      ${progressHtml(pct)}
      <div class="overview-card-stats"><span><b>${tarefas}</b> tarefas</span><span><b>${concluidas}</b> concluídas</span><span><b>${versoes}</b> versões</span></div>
    </button>`;
  }).join('');
}
function renderOverview() {
  const qtd = state.projects.length;
  const progresso = qtd ? state.projects.reduce((acc,p)=>acc + Number(p.progresso || 0),0)/qtd : 0;
  const tarefas = state.projects.reduce((acc,p)=>acc + Number(p.total_tarefas || 0),0);
  const concluidas = state.projects.reduce((acc,p)=>acc + Number(p.concluidas || 0),0);
  return `<header class="page-title overview-header"><div><div class="overline">Visão geral · Workspace</div><h1>Todos os projetos</h1><p>Acompanhe o andamento de cada projeto e acesse rapidamente suas entregas.</p></div><div class="title-actions"><button class="btn btn-primary" data-action="new-project">＋ Novo projeto</button></div></header>
    <section class="metrics overview-metrics" aria-label="Indicadores de todos os projetos">
      ${metric('PROJETOS', String(qtd), 'Projetos no seu workspace', '▦')}
      ${metric('PROGRESSO MÉDIO', `${progresso.toFixed(1)}%`, 'Média dos projetos', '◈', true)}
      ${metric('TOTAL DE TAREFAS', String(tarefas), 'Demandas de todos os projetos', '▤')}
      ${metric('CONCLUÍDAS', String(concluidas), 'Entregas registradas', '✓')}
    </section>
    <section class="overview-section" aria-label="Lista de projetos">
      <div class="overview-toolbar"><div><h2>Seus projetos <span class="count" id="overview-count">${qtd}</span></h2><p>Selecione um projeto para visualizar seu quadro e suas versões.</p></div><div class="overview-controls"><label class="overview-search-wrap"><span class="sr-only">Buscar projetos</span><input id="overview-search" class="overview-search" type="search" value="${esc(state.overviewQuery)}" placeholder="Buscar projeto..." autocomplete="off" aria-label="Buscar projetos"></label><label><span class="sr-only">Ordenar projetos</span><select id="overview-sort" class="filter" aria-label="Ordenar projetos"><option value="nome" ${state.overviewSort === 'nome' ? 'selected' : ''}>Nome (A–Z)</option><option value="progresso" ${state.overviewSort === 'progresso' ? 'selected' : ''}>Maior progresso</option><option value="recentes" ${state.overviewSort === 'recentes' ? 'selected' : ''}>Mais recentes</option></select></label></div></div>
      <div class="overview-grid" id="overview-grid">${renderOverviewCards()}</div>
    </section><p class="foot-note">◇ A fazer 10% • Em andamento 40% • Em revisão 75% • Concluído 100%. Progresso calculado automaticamente pela API.</p>`;
}
function atualizarBuscaOverview() {
  const grid = root.querySelector('#overview-grid');
  if (grid) grid.innerHTML = renderOverviewCards();
  const count = root.querySelector('#overview-count');
  if (count) count.textContent = String(projetosVisiveis().length);
}
function renderDashboard() {
  const project = selectedProject();
  const overview = state.view === 'overview' || !project;
  const opts = state.projects.map((p,i) => `<button class="project-option ${!overview && state.projectId === p.id ? 'selected' : ''}" data-action="select-project" data-id="${esc(p.id)}"><span class="project-dot" style="background:${['#74e7c4','#8ea8ff','#dfa9ef','#e9c07a'][i%4]}"></span><span>${esc(p.nome)}</span><small>${Math.round(p.progresso)}%</small></button>`).join('');
  const mobileOpts = state.projects.map(p => `<button class="btn ${!overview && state.projectId === p.id ? 'btn-primary' : 'btn-secondary'}" data-action="select-project" data-id="${esc(p.id)}">${esc(p.nome)}</button>`).join('');
  let content = renderOverview();
  if (!overview) {
    const done = state.tasks.filter(t => t.status === 'concluido').length;
    content = `<header class="page-title"><div><div class="overline">Painel do projeto</div><h1>${esc(project.nome)}</h1><p>${esc(project.descricao || 'Organize as entregas e acompanhe o progresso em tempo real.')}</p></div><div class="title-actions"><button class="btn btn-secondary" data-action="show-overview">← Projetos</button><button class="btn btn-secondary" data-action="edit-project">⚙ Editar projeto</button><button class="btn btn-primary" data-action="new-task">＋ Nova tarefa</button></div></header>
      <section class="metrics" aria-label="Indicadores do projeto">
        ${metric('PROGRESSO GERAL', `${Math.round(project.progresso)}%`, 'Média ponderada de todas as tarefas', '◈', true)}
        ${metric('TOTAL DE TAREFAS', String(state.tasks.length), 'Demandas cadastradas', '▤')}
        ${metric('CONCLUÍDAS', String(done), 'Entregas finalizadas', '✓')}
        ${metric('VERSÕES', String(state.versions.length), 'Marcos de lançamento', '⑂')}
      </section>
      <nav class="tabs" aria-label="Visualização do projeto"><button class="tab ${state.tab === 'kanban' ? 'active' : ''}" data-action="show-kanban">▦ Quadro Kanban</button><button class="tab ${state.tab === 'versoes' ? 'active' : ''}" data-action="show-versions">⑂ Versões</button></nav>
      ${state.tab === 'kanban' ? renderBoard() : renderVersions()}
      <p class="foot-note">◇ A fazer 10% • Em andamento 40% • Em revisão 75% • Concluído 100%. Progresso calculado automaticamente pela API.</p>`;
  }
  root.innerHTML = `<div class="shell"><aside class="sidebar"><div class="brand">${brand}</div><div class="sidebar-label">ESPAÇO DE TRABALHO</div><button class="side-link ${overview ? 'selected' : ''}" data-action="show-overview"><span class="side-icon">▦</span> Visão geral</button><div class="sidebar-title sidebar-label"><span>MEUS PROJETOS</span><button class="icon-btn" data-action="new-project" aria-label="Criar projeto">＋</button></div><div class="sidebar-project-list">${opts || '<p class="muted small" style="padding:0 12px">Crie o primeiro projeto.</p>'}</div><div class="sidebar-bottom"><button class="side-link" data-action="open-mfa">◇ Segurança <span class="badge ${state.user.mfa_ativado ? 'badge-green' : 'badge-gray'}" style="margin-left:auto">${state.user.mfa_ativado ? 'Ativo' : '2FA'}</span></button><div class="sidebar-user"><span class="avatar">${esc(state.user.nome.slice(0,1).toUpperCase())}</span><div class="user-identity"><strong>${esc(state.user.nome)}</strong><small>${esc(state.user.email)}</small></div><button class="icon-btn" data-action="logout" title="Sair" aria-label="Sair da conta">⇥</button></div></div></aside>
    <main class="main"><div class="topbar"><div class="breadcrumb">Workspace &nbsp;/&nbsp; <strong>${overview ? 'Visão geral' : esc(project.nome)}</strong></div><div class="top-right">◇ Ambiente seguro <span class="avatar">${esc(state.user.nome.slice(0,1).toUpperCase())}</span></div></div><nav class="mobile-projects" aria-label="Selecionar projeto"><button class="btn ${overview ? 'btn-primary' : 'btn-secondary'}" data-action="show-overview">▦ Visão geral</button>${mobileOpts}<button class="btn btn-secondary" data-action="new-project">＋</button><button class="btn btn-secondary" data-action="open-mfa">◇</button><button class="btn btn-secondary" data-action="logout">Sair</button></nav><div class="content">${content}</div></main></div>
    ${state.modal ? renderModal() : ''}`;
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
}
window.addEventListener('resize', () => {
  salvarPosicoesRolagem();
  ajustarRolagemKanban();
});

async function loadProject() {
  if (!state.projectId) { state.versions=[]; state.tasks=[]; return; }
  const id = state.projectId;
  const [project,versions,tasks] = await Promise.all([
    request(`/api/v1/projetos/${id}`), request(`/api/v1/versoes?projeto_id=${id}`), request(`/api/v1/tarefas?projeto_id=${id}`),
  ]);
  if (state.projectId !== id) return;
  state.versions=versions; state.tasks=tasks;
  state.projects=state.projects.map(p=>p.id===id ? project : p);
}
async function loadWorkspace() {
  state.projects = await request('/api/v1/projetos');
  if (!state.projects.some(p => p.id === state.projectId)) state.projectId=state.projects[0]?.id || '';
  if (state.view === 'project') await loadProject();
  else { state.versions = []; state.tasks = []; }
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
function openModal(type, item=null, status='a_fazer', order=100000) {
  state.modal = { type, item, status, order }; state.mfaQr=null; state.mfaSecret=''; render();
}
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
  if (backdrop && event.target === backdrop) { state.modal=null; render(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (['login','cadastro'].includes(action)) { state.authMode=action; render(); return; }
  if (action === 'close-modal') { state.modal=null; render(); return; }
  if (action === 'new-project') return openModal('project');
  if (action === 'edit-project') return openModal('project',selectedProject());
  if (action === 'new-version') return openModal('version');
  if (action === 'edit-version') return openModal('version',state.versions.find(v=>v.id===button.dataset.id));
  if (action === 'new-task') return openModal('task',null,button.dataset.status || 'a_fazer');
  if (action === 'edit-task') return openModal('task',state.tasks.find(t=>t.id===button.dataset.id));
  if (action === 'open-mfa') return openModal('mfa');
  if (action === 'show-overview') { state.view='overview'; state.modal=null; render(); return; }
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
