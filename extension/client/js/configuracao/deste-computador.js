/*

---------------------------------------------------------------
> a configuração: deste computador (aba DESTE COMPUTADOR)
---------------------------------------------------------------

A sigla, as pastas padrão, os presets de render, o índice local e o modo local; salva sozinho (autosave).
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var call = C.call;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var toast = C.toast;
	var prefsForSave = C.prefsForSave;
	var desteComputadorForSave = C.desteComputadorForSave;
	var updateDirty = C.updateDirty;
	var load = C.load;

	function setDesteComputador(m) {
		var ms = m.search || {};

		state.desteComputador = {
			sigla: m.sigla || '',
			projects: m.projects || '',
			outputs: m.outputs || '',
			render: { 'final': (m.render && m.render['final']) || '', preview: (m.render && m.render.preview) || '' },
			productions: (m.productions || []).map(function (p) {
				return { name: p.name || '', path: p.path || '' };
			}),
			registroDeUsoLigado: m.registroDeUsoLigado !== false,
			localMode: !!m.localMode,
			fontsUpload: m.fontsUpload !== false,
			fontsCheck: m.fontsCheck !== false,
			lists: { recents: m.lists && typeof m.lists.recents === 'number' ? m.lists.recents : 5, newDays: m.lists && typeof m.lists.newDays === 'number' ? m.lists.newDays : 15 },
			search: { mode: ms.mode === 'local' ? 'local' : 'webhook', folders: (ms.folders || []).slice(), foldersOnly: ms.foldersOnly !== false, daily: ms.daily !== false }
		};
		state.localIndexFile = m.localIndex || '';
		state.offline = !!m.offline;
		state.siglaDoLogin = m.siglaDoLogin || '';
		state.desteComputadorSnapshot = JSON.stringify(desteComputadorForSave());
		renderDesteComputador();
	}

	// a lista de templates neste computador: [campo, chave, máximo, padrão]
	var LIST_KEYS = [['deste-computador-recents', 'recents', 30, 5], ['deste-computador-new-days', 'newDays', 90, 15]];

	function renderDesteComputador() {
		var m = state.desteComputador;

		[['deste-computador-designer', 'sigla'], ['deste-computador-projects', 'projects'], ['deste-computador-outputs', 'outputs']].forEach(function (pair) {
			if (document.activeElement !== $(pair[0])) $(pair[0]).value = m[pair[1]];
		});
		LIST_KEYS.forEach(function (k) {
			if (document.activeElement !== $(k[0])) $(k[0]).value = m.lists[k[1]];
		});
		renderPresets();
		$('deste-computador-designer').placeholder = state.siglaDoLogin;
		$('deste-computador-projects').placeholder = '~/Desktop';
		$('deste-computador-local').checked = m.localMode;
		$('deste-computador-registro-de-uso').checked = m.registroDeUsoLigado;
		$('deste-computador-fonts').checked = m.fontsUpload !== false;
		$('deste-computador-fonts-check').checked = m.fontsCheck !== false;
		$('deste-computador-offline').hidden = !state.offline;
		renderDesteComputadorTemplates();
		renderDesteComputadorIndex();
	}

	// busca de caminhos neste computador: webhook ou índice local (as pastas, as opções e o "indexar agora")
	function renderDesteComputadorIndex() {
		var ms = state.desteComputador.search;
		var list = $('deste-computador-index-list');

		Array.prototype.forEach.call(document.querySelectorAll('input[name="deste-computador-search-mode"]'), function (radio) {
			radio.checked = radio.value === ms.mode;
		});
		$('deste-computador-index').hidden = ms.mode !== 'local';
		$('deste-computador-index-folders-only').checked = ms.foldersOnly;
		$('deste-computador-index-daily').checked = ms.daily;
		list.textContent = '';

		ms.folders.forEach(function (folder, i) {
			var row = C.pathField(folder, '/Volumes/SHARE/pasta ou \\\\servidor\\share\\pasta', 'pasta para indexar ' + (i + 1), function (v) {
				ms.folders[i] = v;
			}, function (picked) {
				ms.folders[i] = picked;
				updateDirty();
			}, function () {
				ms.folders.splice(i, 1);
				renderDesteComputadorIndex();
				updateDirty();
			});

			row.classList.add('index-row');
			list.appendChild(row);
		});

		renderIndexStatus();
	}

	function renderIndexStatus(progress) {
		var box = $('deste-computador-index-status');
		var L = window.PAD_LOCAL_INDEX;

		box.textContent = '';

		if (progress != null) {
			box.appendChild(el('b', null, 'indexando… '));
			box.appendChild(document.createTextNode(progress.toLocaleString('pt-BR') + ' itens lidos'));
			return;
		}

		var info = L && state.localIndexFile ? L.info(state.localIndexFile) : { exists: false };

		if (!info.exists) {
			box.appendChild(document.createTextNode(state.desteComputador.search.folders.length ? 'ainda não indexado: clique em indexar agora (ou abra a busca).' : 'escolha as pastas para indexar.'));
			return;
		}

		var kb = info.bytes / 1024;

		box.appendChild(el('b', null, 'última indexação: '));
		box.appendChild(document.createTextNode(PAD_UTIL.when ? PAD_UTIL.when(info.generated) : new Date(info.generated).toLocaleString('pt-BR')));
		box.appendChild(document.createTextNode(' · ' + (info.count || 0).toLocaleString('pt-BR') + ' itens · ' + (kb > 1024 ? (kb / 1024).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(kb)) + ' KB') + ' neste computador'));
	}

	async function indexNow() {
		var L = window.PAD_LOCAL_INDEX;
		var btn = $('btn-index-now');
		var folders = state.desteComputador.search.folders.map(function (f) {
			return f.trim();
		}).filter(Boolean);

		if (!L || !L.available()) {
			toast('error', 'o índice local precisa da configuração aberta no After Effects.');
			return;
		}

		if (!folders.length) {
			toast('error', 'escolha pelo menos uma pasta para indexar.');
			return;
		}

		btn.disabled = true;
		renderIndexStatus(0);

		try {
			var res = await L.build(state.localIndexFile, folders, {
				foldersOnly: state.desteComputador.search.foldersOnly,
				onProgress: function (count) {
					renderIndexStatus(count);
				}
			});

			var unsaved = JSON.stringify(desteComputadorForSave()) !== state.desteComputadorSnapshot;

			if (res.error) toast('error', 'não foi possível indexar: ' + res.error); // a pasta que não estava lá fica como antes
			else toast('success', res.count.toLocaleString('pt-BR') + ' itens indexados.' + (unsaved ? ' clique no disquete para a busca usar o índice local.' : ' a busca já usa o índice novo.'));
		} catch (err) {
			toast('error', 'não foi possível indexar: ' + err.message);
		} finally {
			btn.disabled = false;
			renderIndexStatus();
		}
	}

	// produções deste computador (só daqui, independentes das da equipe): pontinhos, ícone com o bonequinho,
	// nome e pasta. aparecem no seletor do painel de templates depois das da equipe.
	function renderDesteComputadorTemplates() {
		var list = $('deste-computador-templates');

		if (!list) return;

		list.textContent = '';

		state.desteComputador.productions.forEach(function (row, i) {
			var box = el('div', 'drive-row computador-prod-row');
			var badge = el('span', 'computador-prod-icon');
			var name = el('input', 'cfg-input');

			box.appendChild(PAD_SORT.handle());
			badge.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14v13H5z" /><path d="M5 9.5h14M9 9.5v9" /></svg>';
			badge.title = 'produção só deste computador';
			box.appendChild(badge);

			name.type = 'text';
			name.value = row.name;
			name.placeholder = 'nome (ex: MEUS TEMPLATES)';
			name.spellcheck = false;
			name.setAttribute('aria-label', 'nome da produção deste computador ' + (i + 1));
			name.addEventListener('input', function () {
				row.name = name.value;
				updateDirty();
			});
			box.appendChild(name);

			var path = C.pathField(row.path, 'a pasta de templates neste computador', 'pasta da produção ' + (row.name || i + 1), function (v) {
				row.path = v;
			}, function (picked) {
				row.path = picked;
				if (!row.name.trim()) {
					row.name = picked.replace(/[\\/]+$/, '').split(/[\\/]/).pop().toUpperCase();
					renderDesteComputadorTemplates();
				}
				updateDirty();
			}, function () {
				state.desteComputador.productions.splice(i, 1);
				renderDesteComputadorTemplates();
				updateDirty();
			});

			// é deste computador: vale mesmo sem a rede (os campos não dependem da configuração da equipe)
			Array.prototype.forEach.call(path.querySelectorAll('input, button'), function (n) {
				n.disabled = false;
			});
			box.appendChild(path);
			list.appendChild(box);
		});
	}

	async function loadDesteComputador() {
		var lido = state.desteComputadorSnapshot !== ''; // na primeira leitura a tela ainda não tem nada
		var antes = lido && JSON.stringify(desteComputadorForSave());

		try {
			var prefs = await call('prefsDesteComputador');

			// digitado enquanto o host respondia: fica o da tela, que salva sozinho
			if (!lido || JSON.stringify(desteComputadorForSave()) === antes) setDesteComputador(prefs);
		} catch (err) { }

		updateDirty();
	}

	// os presets de render (aba TIPOS DE PROJETO, deste computador): os templates de output deste After, lidos na primeira
	// vez que a aba aparece (ler mexe na fila de render do projeto aberto, por um instante)
	var RENDER_KEYS = [['deste-computador-render-final', 'final'], ['deste-computador-render-preview', 'preview']];

	function renderPresets() {
		RENDER_KEYS.forEach(function (k) {
			var select = $(k[0]);
			var chosen = state.desteComputador.render[k[1]];
			var list = (state.renderTemplates || []).slice();

			// o escolhido que não está (mais) na lista deste After continua à vista
			if (chosen && list.indexOf(chosen) < 0) list.unshift(chosen);

			select.textContent = '';
			[''].concat(list).forEach(function (name) {
				var option = el('option', null, name || (state.renderTemplates ? 'o padrão do After' : 'lendo os presets do After…'));

				option.value = name;
				select.appendChild(option);
			});
			select.value = chosen;
			select.disabled = !state.renderTemplates;
			// a mesma lista com ícones do preset da fila de render, no painel de templates
			PAD_DROPDOWN.enhance(select, 'renderTemplate');
		});
	}

	async function loadRenderPresets() {
		if (state.renderTemplates || state.renderLoading) return;

		state.renderLoading = true;

		try {
			state.renderTemplates = (await call('renderPresets')).renderTemplates || [];
		} catch (err) {
			state.renderTemplates = [];
		}

		state.renderLoading = false;
		renderPresets();
	}

	function bindDesteComputador() {
		RENDER_KEYS.forEach(function (k) {
			$(k[0]).addEventListener('change', function () {
				state.desteComputador.render[k[1]] = this.value;
				updateDirty();
			});
		});

		[['deste-computador-designer', 'sigla'], ['deste-computador-projects', 'projects'], ['deste-computador-outputs', 'outputs']].forEach(function (pair) {
			$(pair[0]).addEventListener('input', function () {
				if (pair[1] === 'sigla') this.value = this.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9._-]/g, '');
				state.desteComputador[pair[1]] = this.value;
				updateDirty();
			});
		});

		// só números, dentro do limite; vazio fica com o padrão (ao sair do campo, o número aparece)
		LIST_KEYS.forEach(function (k) {
			$(k[0]).addEventListener('input', function () {
				var n = parseInt(this.value, 10);

				state.desteComputador.lists[k[1]] = isNaN(n) ? k[3] : Math.max(0, Math.min(k[2], n));
				updateDirty();
			});
			$(k[0]).addEventListener('blur', function () {
				this.value = state.desteComputador.lists[k[1]];
			});
		});

		$('deste-computador-local').addEventListener('change', function () {
			state.desteComputador.localMode = this.checked;
			updateDirty();
		});

		$('deste-computador-registro-de-uso').addEventListener('change', function () {
			state.desteComputador.registroDeUsoLigado = this.checked;
			updateDirty();
		});

		$('deste-computador-fonts').addEventListener('change', function () {
			state.desteComputador.fontsUpload = this.checked;
			updateDirty();
		});
		$('deste-computador-fonts-check').addEventListener('change', function () {
			state.desteComputador.fontsCheck = this.checked;
			updateDirty();
		});

		$('btn-new-computador-prod').addEventListener('click', function () {
			state.desteComputador.productions.push({ name: '', path: '' });
			renderDesteComputadorTemplates();
			updateDirty();
			$('deste-computador-templates').lastChild.querySelector('input').focus();
		});

		PAD_SORT.enable($('deste-computador-templates'), '.computador-prod-row', function (from, to) {
			var moved = state.desteComputador.productions.splice(from, 1)[0];

			state.desteComputador.productions.splice(to, 0, moved);
			renderDesteComputadorTemplates();
			updateDirty();
		});

		$('deste-computador-search-mode').addEventListener('change', function (e) {
			if (e.target.name !== 'deste-computador-search-mode') return;

			state.desteComputador.search.mode = e.target.value;
			renderDesteComputadorIndex();
			updateDirty();
		});
		[['deste-computador-index-folders-only', 'foldersOnly'], ['deste-computador-index-daily', 'daily']].forEach(function (k) {
			$(k[0]).addEventListener('change', function () {
				state.desteComputador.search[k[1]] = this.checked;
				updateDirty();
			});
		});
		$('btn-new-index-folder').addEventListener('click', function () {
			state.desteComputador.search.folders.push('');
			renderDesteComputadorIndex();
			updateDirty();
			$('deste-computador-index-list').lastChild.querySelector('input').focus();
		});
		$('btn-index-now').addEventListener('click', indexNow);

		[['deste-computador-projects-pick', 'projects', 'Pasta dos projetos neste computador'], ['deste-computador-outputs-pick', 'outputs', 'Output local (pasta deste computador)']].forEach(function (k) {
			$(k[0]).addEventListener('click', async function () {
				var picked = PAD_BRIDGE.pickFolder(k[2], state.desteComputador[k[1]]);

				if (!picked) return;

				try {
					picked = (await call('canonicalPath', { path: picked })).path || picked;
				} catch (err) { }

				state.desteComputador[k[1]] = picked;
				renderDesteComputador();
				updateDirty();
			});
		});
	}

	async function loadLinksDesteComputador() {
		loadDesteComputador();

		var antes = JSON.stringify(C.linksDesteComputadorForSave());
		var links = [];

		try {
			links = (await call('linksDesteComputador')).links.map(function (l) {
				return { name: l.name || '', url: l.url || '', icon: l.icon || '' };
			});
		} catch (err) { }

		// digitado enquanto o host respondia: fica o da tela, que salva sozinho
		if (JSON.stringify(C.linksDesteComputadorForSave()) === antes) {
			state.linksDesteComputador = links;
			state.linksDesteComputadorSnapshot = JSON.stringify(C.linksDesteComputadorForSave());
			C.manterFoco(C.renderLinks);
		}
		updateDirty();
	}

	// grava os links pessoais (à parte da lista da rede). Lança o erro do host.
	// grava o que é deste computador (os links e as preferências daqui). Lança o erro do host.
	async function saveDesteComputador() {
		var saved = false;

		if (JSON.stringify(C.linksDesteComputadorForSave()) !== state.linksDesteComputadorSnapshot) {
			var links = C.linksDesteComputadorForSave();
			var res = await call('saveLinksDesteComputador', { links: links });

			state.linksDesteComputadorSnapshot = JSON.stringify(links);

			// como ficou gravado, só se nada mudou durante o salvar e ninguém está digitando na aba
			if (JSON.stringify(C.linksDesteComputadorForSave()) === state.linksDesteComputadorSnapshot && JSON.stringify(res.links) !== state.linksDesteComputadorSnapshot && !C.digitandoEm('links')) {
				state.linksDesteComputador = res.links.map(function (l) {
					return { name: l.name, url: l.url, icon: l.icon || '' };
				});
				state.linksDesteComputadorSnapshot = JSON.stringify(C.linksDesteComputadorForSave());
				C.manterFoco(C.renderLinks);
			}
			saved = true;
		}

		var prefs = prefsForSave();

		if (JSON.stringify(prefs) !== state.prefsSnapshot) {
			await call('savePrefsPersonalizadas', prefs);
			state.prefsSnapshot = JSON.stringify(prefs);
			saved = true;
		}

		var desteComputador = desteComputadorForSave();

		if (state.desteComputadorSnapshot !== '' && JSON.stringify(desteComputador) !== state.desteComputadorSnapshot) {
			var wasLocal = JSON.parse(state.desteComputadorSnapshot).localMode;

			var enviado = JSON.stringify(desteComputador);
			var gravado = await call('savePrefsDesteComputador', desteComputador);
			var campo = document.activeElement;

			// digitado durante o salvar, ou digitando agora: a tela fica, e o que mudou depois salva em seguida
			if (JSON.stringify(desteComputadorForSave()) !== enviado || (campo && campo.closest('.cfg-pane') && C.digitandoEm(state.tab))) {
				state.desteComputadorSnapshot = enviado;
				state.localIndexFile = gravado.localIndex || '';
				state.offline = !!gravado.offline;
			} else {
				C.manterFoco(function () {
					setDesteComputador(gravado);
				});
			}
			saved = true;

			// o modo local troca de onde vem a configuração da equipe (rede ou a cópia deste computador)
			if (wasLocal !== state.desteComputador.localMode) setTimeout(load, 0);
		}

		C.renderScope();

		return saved;
	}

	Object.assign(C, {
		renderDesteComputador: renderDesteComputador,
		loadRenderPresets: loadRenderPresets,
		loadLinksDesteComputador: loadLinksDesteComputador,
		saveDesteComputador: saveDesteComputador
	});
	C.registrarAba({
		bind: bindDesteComputador
	});
})();
