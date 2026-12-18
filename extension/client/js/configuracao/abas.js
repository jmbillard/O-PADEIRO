/*

---------------------------------------------------------------
> a configuração: as abas
---------------------------------------------------------------

O pedido de aba (2 cliques numa ferramenta da barra), a faixa de onde a aba é salva (da equipe ou deste computador),
os ícones das abas, a troca de aba e a aba de um erro de validação.
O arquivo não registra aba: o productions.js chama a troca de aba e a faixa (C.showTab, C.renderScope).

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var call = C.call;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var toast = C.toast;
	var updateDirty = C.updateDirty;

	/* =========================================================
	   Pedido de aba (2 cliques numa ferramenta da barra)
	   ========================================================= */

	var CONFIG_TAB_TTL = 15000; // pedido mais velho que isso não vale ao abrir
	var TAB_NAMES = ['prods', 'tipos-de-projeto', 'coletar', 'rename', 'organize', 'search', 'fonts', 'links', 'network', 'telemetry', 'appearance', 'tools', 'deste-computador'];
	// os nomes antigos (pedidos pela barra ou por um erro) → a aba de agora e a seção dela
	var TAB_ALIASES = { logs: ['telemetry', ''], drives: ['network', 'drives-section'], mylinks: ['links', 'mylinks-section'], project: ['tipos-de-projeto', ''], 'prods-computador': ['prods', 'prods-computador'], localprods: ['prods', 'prods-computador'] };
	var MINE_TABS = ['appearance', 'tools', 'deste-computador']; // deste computador; as outras, da equipe (rede)
	var SPLIT_TABS = ['prods', 'tipos-de-projeto', 'search', 'fonts', 'links', 'telemetry']; // da equipe, com a parte 'deste computador' embaixo

	async function watchRequestedTab(initial) {
		if (document.hidden && !initial) return;

		try {
			var req = await call('requestedConfigTab');

			if (!req.stamp || req.stamp <= (state.lastTabStamp || 0)) return;

			state.lastTabStamp = req.stamp;

			if (initial && req.now - req.stamp > CONFIG_TAB_TTL) return;
			if (TAB_NAMES.indexOf(req.tab) >= 0 || TAB_ALIASES[req.tab]) showTab(req.tab);
		} catch (err) { }
	}

	/* =========================================================
	   Abas
	   ========================================================= */

	/* ---------- onde a aba é salva (a faixa no topo da folha) ---------- */

	var SCOPE_GLOBE = PAD_UTIL.iconMarkup('globo');
	var SCOPE_PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5" /></svg>';

	// a pessoa personalizou (difere do da equipe)?
	function isPersonalized(tab) {

		return tab === 'appearance' ? state.custom.appearance : tab === 'tools' ? state.custom.bar : false;
	}

	function scopeButton(text, onClick) {
		var btn = el('button', 'scope-action', text);

		btn.type = 'button';
		btn.addEventListener('click', onClick);

		return btn;
	}

	function renderScope() {
		var box = $('scope-note');
		var tab = state.tab;

		if (!box) return;

		var mine = MINE_TABS.indexOf(tab) >= 0;
		var team = !mine || (state.editTeam && tab !== 'deste-computador');
		var text = el('span', 'scope-text');

		box.textContent = '';
		box.className = 'scope-note ' + (team ? 'is-team' : 'is-mine') + (mine && team ? ' is-editing-team' : '');
		box.insertAdjacentHTML('afterbegin', team ? SCOPE_GLOBE : SCOPE_PERSON);

		var split = SPLIT_TABS.indexOf(tab) >= 0 ? ' · embaixo, <b>deste computador</b>' : '';

		if (!mine && (state.desteComputador.localMode || state.fromCopy)) {
			text.innerHTML = '<b>da equipe</b> · modo local' + (state.desteComputador.localMode ? '' : ' (sem a rede)') + ': a cópia guardada neste computador, só para ler' + split;
		} else if (!mine) {
			text.innerHTML = '<b>da equipe</b> · salvo na rede, vale para todo mundo' + split;
		} else if (team) {
			text.innerHTML = '<b>da equipe</b> · salvo na rede, vale para quem não personalizou';
		} else if (tab === 'deste-computador') {
			text.innerHTML = '<b>deste computador</b> · salvo aqui, não muda nada para os outros' + (tab === 'deste-computador' && (state.desteComputador.localMode || state.offline) ? ' · <b>modo local</b>' : '');
		} else {
			text.innerHTML = '<b>deste computador</b> · salvo aqui · ' + (isPersonalized(tab) ? 'personalizado' : 'usando o da equipe');
		}

		box.appendChild(text);

		// alterações não salvas: o aviso fica aqui no topo, à direita (o disquete também ganha o ponto)
		if ($('btn-save') && $('btn-save').classList.contains('is-dirty')) box.appendChild(el('span', 'prods-dirty', 'alterações não salvas'));

		if (mine && team) {
			box.appendChild(scopeButton('voltar às deste computador', function () {
				setEditTeam(false);
			}));
		} else if (mine && tab !== 'deste-computador' && isPersonalized(tab)) {
			box.appendChild(scopeButton('voltar ao da equipe', function () {
				if (tab === 'appearance') state.custom.appearance = false;
				if (tab === 'tools') state.custom.bar = false;
				C.activatePrefs();
				updateDirty();
			}));
		}
	}

	// "editar a aparência e o layout da equipe" (menu ⋯): aparência e layout passam a editar o da rede
	function setEditTeam(on) {
		state.editTeam = on;
		$('menu-team').textContent = on ? 'Voltar aos deste computador' : 'Editar a aparência e o layout da equipe';
		C.activatePrefs();
		if (on && MINE_TABS.indexOf(state.tab) < 0) showTab('appearance');
		if (on) toast(null, 'editando a aparência e o layout da equipe: vale para quem não personalizou.');
	}

	// Ícone de cada aba: o da ferramenta da barra, quando há uma (js/icons.js, com as animações de css/icons.css);
	// as outras têm desenho próprio, com a animação em productions.css (.ti-*).
	var TAB_TOOL_ICONS = { prods: 'templates', rename: 'rename', organize: 'organize', coletar: 'coletar', search: 'search', 'tipos-de-projeto': 'project', fonts: 'fonts' };

	var TAB_ICONS = {
		'deste-computador': '<g class="ti-user"><circle class="ti-head" cx="12" cy="8.5" r="3.5" /><path class="ti-body" d="M5 19.5c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5" /></g>',
		network: '<g class="ti-server"><g class="ti-rack ti-k1"><rect x="4" y="4.5" width="16" height="6" rx="1.5" /><path class="ti-led" d="M7.5 7.5h.01" /></g><g class="ti-rack ti-k2"><rect x="4" y="13.5" width="16" height="6" rx="1.5" /><path class="ti-led" d="M7.5 16.5h.01" /></g></g>',
		links: '<g class="ti-link"><path class="ti-link-a" d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path class="ti-link-b" d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></g>',
		logs: '<g class="ti-log"><rect x="4.5" y="3.5" width="15" height="17" rx="2.5" /><path class="ti-line" d="M8 8.5h8" /><path class="ti-line" d="M8 12h8" /><path class="ti-line" d="M8 15.5h5" /></g>',
		telemetry: '<g class="ti-pulse"><path d="M3 12h4l2.5-6 5 12 2.5-6H21" /></g>',
		appearance: '<g class="ti-theme"><circle cx="12" cy="12" r="8" /><path class="ti-half" d="M12 4a8 8 0 0 1 0 16z" /></g>',
		tools: '<g class="ti-list"><g class="ti-row ti-r1"><path d="M9 6h11" /><path d="M4 5.5h.01M4 6.5h.01M5 5.5h.01M5 6.5h.01" /></g><g class="ti-row ti-r2"><path d="M9 12h11" /><path d="M4.5 11v2" /></g><g class="ti-row ti-r3"><path d="M9 18h11" /><path d="M4.5 17v2" /></g></g>'
	};

	function decorateTabs() {
		Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (tab) {
			var key = tab.getAttribute('data-tab');
			var icon = TAB_TOOL_ICONS[key] ? PAD_ICONS.has(TAB_TOOL_ICONS[key]) : TAB_ICONS[key];

			if (!icon || tab.querySelector('svg')) return;

			var node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
			var label = el('span', 'tab-label', tab.textContent.trim());

			node.setAttribute('viewBox', '0 0 24 24');
			node.setAttribute('aria-hidden', 'true');
			node.innerHTML = icon;
			if (TAB_TOOL_ICONS[key]) node = PAD_ICONS.svg(TAB_TOOL_ICONS[key]); // o da biblioteca (svg ou Lottie)
			tab.textContent = '';
			tab.appendChild(node);
			tab.appendChild(label);
		});
	}

	function showTab(name) {
		var alias = TAB_ALIASES[name];

		if (alias) {
			name = alias[0];
			if (alias[1]) {
				setTimeout(function () {
					var section = $(alias[1]);

					if (section && section.scrollIntoView) section.scrollIntoView({ block: 'start', behavior: 'smooth' });
				}, 60);
			}
		}

		state.tab = name;
		renderScope();
		if (name === 'tipos-de-projeto') C.loadRenderPresets();

		Array.prototype.forEach.call($('tabs').querySelectorAll('.tab'), function (tab) {
			var on = tab.getAttribute('data-tab') === name;

			tab.setAttribute('aria-selected', on ? 'true' : 'false');

			// janela estreita: a aba escolhida (pela barra, por exemplo) aparece na fila que rola
			if (on && tab.scrollIntoView) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		});
		TAB_NAMES.forEach(function (key) {
			$('pane-' + key).hidden = key !== name;
		});
		// os caminhos da aba mostram o fim (a parte que muda): montados com a aba escondida, ficavam no começo
		requestAnimationFrame(function () {
			C.pathsToEnd($('pane-' + name));
		});
	}

	// a aba de cada seção da configuração (regras/configuracao.js)
	var TAB_DA_SECAO = {
		producoes: 'prods',
		producoesDesteComputador: 'prods-computador',
		tiposDeProjeto: 'tipos-de-projeto',
		coletar: 'coletar',
		regraDoRenomear: 'rename',
		organizar: 'organize',
		buscaDeCaminhos: 'search',
		promeiro: 'search',
		links: 'links',
		linksDesteComputador: 'mylinks',
		mapaDeDrives: 'drives',
		servidorPorPasta: 'drives',
		registroDeUso: 'telemetry',
		webhookDoProjeto: 'telemetry',
		projetosRecentes: 'telemetry',
		webhooksDoProjetista: 'telemetry',
		aparencia: 'appearance',
		aparenciaDesteComputador: 'appearance'
	};

	// erro do host numa seção: abre a aba dela (onde: 'equipe' ou 'computador', o lado que estava gravando)
	function showErrorTab(message, onde) {
		var tab = TAB_DA_SECAO[window.PAD_CONFIGURACAO.secaoDoErro(message, onde)];

		if (tab) showTab(tab);
	}

	// a seção pela regra (regras/configuracao.js), a mesma limpeza do host: a mensagem (#PAD_…) ou null; o campo, quando
	// vem, fica marcado
	function validarSecao(nome, valor, input) {
		var message = null;

		try {
			window.PAD_CONFIGURACAO.limpar(nome, valor);
		} catch (err) {
			message = err.message;
		}

		if (input) $(input).classList.toggle('has-error', !!message);

		return message;
	}

	Object.assign(C, {
		watchRequestedTab: watchRequestedTab,
		renderScope: renderScope,
		setEditTeam: setEditTeam,
		decorateTabs: decorateTabs,
		showTab: showTab,
		showErrorTab: showErrorTab,
		validarSecao: validarSecao
	});
})();
