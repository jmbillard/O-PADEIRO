/*

---------------------------------------------------------------
> O PADEIRO — painel
---------------------------------------------------------------

Fluxo: 1 buscar > 2 selecionar > 3 preencher (> 4 fila de render).
Toda a conversa com o After Effects passa por PAD_BRIDGE.call (bridge.js → host/api.jsx).

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)
	var callComAvisos = PAD_BRIDGE.callComAvisos;

	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/templates.md';

	/* =========================================================
	   Utilidades
	   ========================================================= */

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	function svgIcon(name, className) {
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');

		svg.setAttribute('viewBox', '0 0 24 24');
		if (className) svg.setAttribute('class', className);
		use.setAttribute('href', '#i-' + name);
		svg.appendChild(use);

		return svg;
	}

	var store = {
		get: function (key) {
			try {
				return localStorage.getItem('padeiro.' + key);
			} catch (err) {
				return null;
			}
		},
		set: function (key, value) {
			try {
				if (value == null) localStorage.removeItem('padeiro.' + key);
				else localStorage.setItem('padeiro.' + key, value);
			} catch (err) { }
		}
	};

	function nextFrame() {
		return new Promise(function (resolve) {
			requestAnimationFrame(function () {
				setTimeout(resolve, 0);
			});
		});
	}

	// Texto normalizado para comparação (maiúsculas, sem acentos).
	function searchText(str) {
		return String(str).trim().toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
	}

	function plural(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	// Caminho do sistema → URL de arquivo (para o preview).
	function fileUrl(path) {
		if (/^(data|file|https?):/.test(path)) return path;

		var s = path.replace(/\\/g, '/');
		var drive = /^[A-Za-z]:\//.test(s) ? s.slice(0, 2) : '';
		var rest = drive ? s.slice(2) : s;
		var encoded = rest.split('/').map(encodeURIComponent).join('/');

		if (s.indexOf('//') === 0) return 'file:' + encoded; // UNC → file://servidor/share/...
		if (drive) return 'file:///' + drive + encoded;

		return 'file://' + encoded;
	}

	/* =========================================================
	   Estado
	   ========================================================= */

	var state = {
		productions: [],
		production: 0,
		loading: false,
		loadId: 0,
		listStamp: 0,
		loadHint: '',
		tree: null, // árvore em memória { type, text, children | uri }
		clicked: '', // a uri do último template clicado
		treeStatus: 'loading', // loading | ok | missing | empty | error
		templatesPath: '',
		query: '',
		pedidoAtracao: '', // a atração do Preencher templates da janela PROMeiro: filtra a lista até alguém digitar na busca
		folderOverride: {}, // chave da pasta → aberta / fechada (escolha do designer)
		selected: null, // nó do template selecionado
		info: null, // retorno de templateInfo
		example: '', // texto de exemplo atual (para saber se o designer digitou algo)
		run: null, // execução em andamento
		editor: null, // editor de config aberto
		byUri: {} // uri → nó do template (fixados e recentes)
	};

	var app = $('app-shell');

	/* =========================================================
	   Largura da janela: larga desde o início (a busca no meio sem template;
	   com um template, as duas colunas)
	   ========================================================= */

	var EXPANDED_WIDTH = 1100;
	var OPEN_HEIGHT = 1160; // alta de cara: a lista e a folha inteiras sem rolar (nunca maior que a tela)

	// A janela abre larga e não muda mais de tamanho (mudar de tamanho estica a imagem da tela e pisca): só a
	// interface anima (forma.css): a busca desliza do meio para a esquerda e a folha entra pela direita
	function setExpanded(on) {
		if (on === app.classList.contains('is-expanded')) return;

		app.classList.toggle('is-expanded', on);
		setTimeout(syncCardThumb, 560); // depois da animação: a coluna da busca mudou de largura
	}

	/* =========================================================
	   Avisos
	   ========================================================= */

	// Todo erro mostrado tem um código #PAD_: os que chegam sem código são inesperados.
	function errorText(text) {
		text = String(text || '');

		return PAD_UTIL.errorText(text); // o texto primeiro, o código no fim (util.js)
	}

	function notify(kind, text) {
		if (kind === 'error') text = errorText(text);

		// com o template à vista, o aviso vai para baixo do preview (o mesmo lugar do aviso das fontes)
		if (state.selected && !$('view-input').hidden) return showStripNote(kind, text);

		var box = el('div', 'notice is-' + kind);
		var close = el('button', 'notice-close', '×');

		box.appendChild(el('div', 'notice-body', text));
		close.type = 'button';
		close.setAttribute('aria-label', 'Fechar aviso');
		close.addEventListener('click', function () {
			box.remove();
		});
		box.appendChild(close);

		$('notices').appendChild(box);

		return box;
	}

	function clearNotices() {
		$('notices').textContent = '';
	}

	// Mensagem na coluna da busca (vidro sobre o degradê).
	function pickerMessage(kind, text) {
		var box = $('messages');

		box.textContent = '';

		if (!text) return;

		if (kind === 'error') text = errorText(text);

		var msg = el('p', 'validation-message' + (kind === 'success' ? ' is-success' : ''), text);

		box.appendChild(msg);
	}

	/* =========================================================
	   Produções
	   ========================================================= */

	var CONFIG_PANEL_ID = 'com.jmbillard.opadeiro.productions'; // janela de configuração (produções, registro de uso, drives)

	// A produção é escolhida no rodapé deste painel: a escolha fica num arquivo compartilhado
	// (host: PADX.setProducao / selectedProducao), que o registro de uso e os outros painéis também leem.
	// A lista do painel: as da equipe (menos as com caminho deste computador; no modo local, nenhuma) e as
	// produções deste computador de cada um (configuração > templates, neste computador), com o bonequinho.
	function productionList(res) {
		var team = res.localMode ? [] : (res.productions || []).filter(function (p) {
			return !p.ignored;
		});
		var desteComputador = (res.localProductions || []).map(function (p) {
			return { name: p.name, templatesPath: p.path, path: p.path, desteComputador: true, icon: null };
		});

		return team.concat(desteComputador);
	}

	function renderProductionSelect() {
		var select = $('production');
		var current = state.productions[state.production];
		var groupDone = false;

		select.textContent = '';

		state.productions.forEach(function (prod) {
			var option = el('option', null, prod.name);

			option.value = prod.name;

			if (prod.desteComputador) {
				option.dataset.badge = 'person';
				if (!groupDone && state.productions[0] !== prod) option.dataset.group = 'deste computador';
				groupDone = true;
			}

			select.appendChild(option);
		});

		if (!state.productions.length) select.appendChild(el('option', null, 'sem produções'));

		select.disabled = !state.productions.length;
		if (current) select.value = current.name;
		PAD_DROPDOWN.refresh(select);

		var trigger = select._dropdownTrigger;

		if (trigger) trigger.title = (current ? 'templates de: ' + current.name + (current.desteComputador ? '\nsó deste computador: ' + current.path : '') + '\n\n' : '') + 'abra e digite para filtrar';
	}

	// Troca a produção mostrada (escolhida aqui ou em outro painel).
	async function switchProduction(index) {
		state.production = index;
		state.selected = null;
		state.info = null;
		state.run = null;
		setExpanded(false);
		clearNotices();
		pickerMessage();
		updateSearchPlaceholder();
		renderProductionSelect();
		await loadTree();
	}

	async function onProductionChange() {
		var select = $('production');
		var index = state.productions.findIndex(function (prod) {
			return prod.name === select.value;
		});

		if (index < 0 || index === state.production) return;

		// no meio de um preenchimento a troca espera: volta para a produção atual
		if (state.busy || runIsOpen() || state.editor) {
			renderProductionSelect();
			pickerMessage('error', 'termine (ou feche) o preenchimento antes de trocar de produção.');
			return;
		}

		try {
			await call('setProducao', { name: select.value });
		} catch (err) {
			pickerMessage('error', err.message);
		}

		await switchProduction(index);
	}
	async function loadProductions() {
		try {
			var res = await call('configuracaoDaEquipe', {});

			setListLimits(res);

			state.productions = productionList(res);
			state.listStamp = res.stamp;
			state.listError = res.shared ? '' : res.error;

			if (res.error) pickerMessage('error', res.error);
		} catch (err) {
			state.productions = [];
			pickerMessage('error', err.message);
		}

		var name = null;

		try {
			name = (await call('selectedProducao')).name;
		} catch (err) { }

		var found = state.productions.findIndex(function (prod) {
			return prod.name === name;
		});

		state.production = found >= 0 ? found : 0;
		updateSearchPlaceholder();
		renderProductionSelect();
		await loadTree();
	}

	function updateSearchPlaceholder() {
		var prod = state.productions[state.production];

		$('search').placeholder = prod ? 'buscar em ' + prod.name : 'buscar template';
	}

	// Acompanha a produção escolhida (no rodapé deste painel) e a conexão com o After Effects.
	// A lista mudou: atualiza o que o painel conhece. Só relê a pasta de templates se a produção atual mudou.
	// a pasta de templates que vale neste computador (a cópia deste computador, no modo local)
	function prodPath(prod) {
		return prod ? prod.path || prod.templatesPath : '';
	}

	async function refreshProductionList(selectedName) {
		var current = state.productions[state.production];

		try {
			var res = await call('configuracaoDaEquipe', {});

			setListLimits(res);

			state.listStamp = res.stamp;
			state.productions = productionList(res);
			state.listError = res.shared ? '' : res.error;
		} catch (err) {
			return;
		}

		var wanted = selectedName || (current && current.name);
		var index = state.productions.findIndex(function (prod) {
			return prod.name === wanted;
		});

		var same = current && index >= 0 && state.productions[index].name === current.name && prodPath(state.productions[index]) === prodPath(current);

		if (same) {
			state.production = index;
			renderProductionSelect();
			return;
		}

		await switchProduction(index >= 0 ? index : 0);
	}

	// o preenchimento desta janela continua aberto (a decisão do render também): o host não é recarregado no meio
	var JANELA = String(Date.now()) + Math.random().toString(36).slice(2, 8);

	async function signalRun() {
		if (runIsOpen()) await poll('fillSignal', { janela: JANELA }).catch(function () { });
	}

	async function watchProduction() {
		if (document.hidden || state.busy || runIsOpen() || state.loading || state.editor) return;

		var name;

		try {
			var selected = await poll('selectedProducao');

			name = selected.name;

			// a lista de produções foi editada (editor, script ou outra pessoa)
			if (selected.stamp && selected.stamp !== state.listStamp && state.treeStatus !== 'error') return refreshProductionList(name);
		} catch (err) {
			if (state.treeStatus !== 'error') {
				state.treeStatus = 'error';
				renderTree();
			}

			return;
		}

		if (state.treeStatus === 'error') return loadProductions();

		var current = state.productions[state.production];

		if (!name || (current && current.name === name)) return;

		var index = state.productions.findIndex(function (prod) {
			return prod.name === name;
		});

		if (index < 0) return;

		await switchProduction(index);
	}

	/* =========================================================
	   Árvore de templates
	   ========================================================= */

	// A lista aparece na hora a partir da cópia da última leitura (pasta temp deste computador) e a pasta é relida em
	// segundo plano: se algo mudou, a lista se atualiza sozinha. 'force' (botão atualizar) relê com o loader.
	async function loadTree(force) {
		var prod = state.productions[state.production];
		var loadId = ++state.loadId; // também sem produção: a leitura no ar era da que saiu

		state.loading = true;
		state.mountTried = false;
		state.loadHint = 'pastas de rede podem demorar um pouco';
		state.tree = null;
		state.byUri = {};
		state.templatesPath = prod ? prodPath(prod) : '';
		state.treeStatus = prod ? 'loading' : 'empty';
		renderTree();

		if (!prod) {
			state.loading = false;
			setRefreshing(false);
			return;
		}

		var cached = force ? null : await readTreeCache(prod);

		await loadLists();

		if (loadId !== state.loadId) return;

		if (cached) {
			showTree(cached.tree);
			state.loading = false;
			renderTree();
			setRefreshing(true);
		}

		try {
			var res = await readTemplateTree(
				prodPath(prod),
				function (folders, name) {
					if (cached || loadId !== state.loadId) return; // com a cópia na tela, a leitura é silenciosa

					state.loadHint = folders + (folders === 1 ? ' pasta lida' : ' pastas lidas') + ' · ' + name;
					renderTree();
				},
				function () {
					return loadId !== state.loadId;
				},
				// o volume não está montado: a lista de antes não abre nada; o loader avisa que está montando
				function (volume, step) {
					if (loadId !== state.loadId) return;

					state.tree = null;
					state.byUri = {};
					state.treeStatus = 'loading';
					state.loading = true;
					state.loadHint = step === 'waiting' ? 'montando o volume ' + volume + ': esperando a pasta aparecer…' : 'o volume ' + volume + ' não está montado: tentando montar…';
					state.mountTried = true;
					setRefreshing(false);
					renderTree();
				}
			);

			if (loadId !== state.loadId) return; // outra leitura começou

			state.templatesPath = res.path;

			if (!res.exists) {
				state.tree = null;
				state.byUri = {};
				state.treeStatus = 'missing';
			} else {
				var text = JSON.stringify(res.tree);

				call('saveTemplateTreeCache', { production: prod.name, text: JSON.stringify({ path: prodPath(prod), tree: res.tree }) }).catch(function () { });

				// com a cópia na tela, só redesenha se a pasta mudou
				if (cached && cached.text === text) {
					setRefreshing(false);
					return;
				}

				showTree(res.tree);
			}
		} catch (err) {
			if (loadId !== state.loadId) return; // leitura antiga cancelada

			// sem rede, a cópia continua valendo
			if (!cached) state.treeStatus = 'error';
			pickerMessage('error', err.message);
		}

		setRefreshing(false);
		state.loading = false;
		renderTree();
	}

	function showTree(tree) {
		state.tree = tree;
		state.byUri = {};
		annotateTrail(tree, []);
		state.treeStatus = countTemplates(tree) > 0 ? 'ok' : 'empty';
	}

	// { tree, text } da última leitura desta produção (se a pasta de templates for a mesma) ou null
	async function readTreeCache(prod) {
		try {
			var res = await call('templateTreeCache', { production: prod.name });

			if (!res.text) return null;

			var data = JSON.parse(res.text);

			if (!data || data.path !== prodPath(prod) || !data.tree) return null;

			return { tree: data.tree, text: JSON.stringify(data.tree) };
		} catch (err) {
			return null;
		}
	}

	// leitura em segundo plano: o ícone de atualizar gira
	function setRefreshing(on) {
		$('btn-refresh').classList.toggle('is-refreshing', on);
	}

	// Cada template guarda a trilha de pastas até ele (sem a pasta raiz).
	function annotateTrail(node, trail) {
		node.children.forEach(function (child) {
			if (child.type === 'node') {
				annotateTrail(child, trail.concat(child.text));
			} else {
				child.folderTrail = trail;
				state.byUri[child.uri] = child;
			}
		});
	}

	/* =========================================================
	   Fixados e recentes (por produção, só neste computador:
	   'O PADEIRO script/temp/template_lists.json', gravado pelo host)
	   ========================================================= */

	var MAX_RECENTS = 5; // quantos aparecem: o da configuração > templates, neste computador (0 esconde a seção)
	var KEEP_RECENTS = 30; // quantos ficam guardados: aumentar o limite já mostra os anteriores

	function productionName() {
		var prod = state.productions[state.production];

		return prod ? prod.name : '';
	}

	async function loadLists() {
		var name = productionName();

		state.lists = { favorites: [], recents: [], renderPresets: {} };

		if (!name) return;

		try {
			var res = await call('templateLists', { production: name });

			if (name === productionName()) state.lists = { favorites: res.favorites, recents: res.recents, renderPresets: res.renderPresets || {} };
		} catch (err) { }
	}

	function readList(kind) {
		return (state.lists && state.lists[kind]) || [];
	}

	function writeList(kind, list) {
		if (!state.lists) state.lists = { favorites: [], recents: [], renderPresets: {} };

		state.lists[kind] = list;
		saveLists();
	}

	function saveLists() {
		var name = productionName();

		if (!name) return;

		// só os presets dos templates que estão nos fixados ou nos recentes
		var kept = {};
		var presets = state.lists.renderPresets || {};

		state.lists.favorites.concat(state.lists.recents).forEach(function (uri) {
			if (presets[uri]) kept[uri] = presets[uri];
		});

		state.lists.renderPresets = kept;

		call('saveTemplateLists', { production: name, favorites: state.lists.favorites, recents: state.lists.recents, renderPresets: kept }).catch(function (err) {
			pickerMessage('error', 'não foi possível gravar fixados / recentes: ' + err.message);
		});
	}

	// Último preset de render usado em cada template (fixados e recentes).
	function templatePreset(uri) {
		return (state.lists && state.lists.renderPresets && state.lists.renderPresets[uri]) || '';
	}

	function rememberPreset(uri, preset) {
		if (!uri || !state.lists) return;

		state.lists.renderPresets = state.lists.renderPresets || {};
		state.lists.renderPresets[uri] = preset;
		saveLists();
	}

	function isFavorite(uri) {
		return readList('favorites').indexOf(uri) >= 0;
	}

	function toggleFavorite(node) {
		var list = readList('favorites');
		var at = list.indexOf(node.uri);

		if (at >= 0) list.splice(at, 1);
		else list.push(node.uri);

		writeList('favorites', list);
	}

	function pushRecent(node) {
		if (!node) return;

		var list = readList('recents').filter(function (uri) {
			return uri !== node.uri;
		});

		list.unshift(node.uri);
		writeList('recents', list.slice(0, KEEP_RECENTS));
	}

	// Só os templates que ainda existem na árvore lida.
	function listNodes(kind) {
		return readList(kind)
			.map(function (uri) {
				return state.byUri[uri];
			})
			.filter(Boolean);
	}

	// os novos: criados nos últimos dias (15, ou o da configuração > templates, neste computador; 0 esconde a
	// seção), do mais novo para o mais velho (os fixados e recentes não repetem)
	var NEW_DAYS = 15;

	// os limites da lista vêm com as produções (host: a seção listaDosTemplates)
	function setListLimits(res) {
		var l = (res && res.lists) || {};

		if (typeof l.recents === 'number') MAX_RECENTS = l.recents;
		if (typeof l.newDays === 'number') NEW_DAYS = l.newDays;
	}

	function newNodes(skip) {
		if (!NEW_DAYS) return [];

		var since = Date.now() - NEW_DAYS * 86400000;

		return Object.keys(state.byUri)
			.map(function (uri) {
				return state.byUri[uri];
			})
			.filter(function (node) {
				return node.created && node.created >= since && skip.indexOf(node) < 0;
			})
			.sort(function (a, b) {
				return b.created - a.created;
			});
	}

	// Pasta com uma única subpasta vira 'PASTA / SUBPASTA' (menos níveis na árvore).
	function optimizeTree(node) {
		if (node.type !== 'node') return;

		while (node.children.length === 1 && node.children[0].type === 'node') {
			node.text += ' / ' + node.children[0].text;
			node.children = node.children[0].children;
		}

		node.children.forEach(optimizeTree);
	}

	// Lê a árvore: a pasta de cima pelo host, as subpastas pelo Node. Pastas sem templates não entram.
	// sem a pasta (o volume da rede desmontado, ex: depois da VPN cair): onMount avisa e o host tenta montar o
	// share (como o acessorista faz ao abrir uma pasta); montou, a leitura segue
	var MOUNT_RETRIES = 23; // depois de montar: até ~45 s esperando o volume aparecer (digitar a senha da rede demora)
	var MOUNT_RETRY_MS = 2000;

	async function readTemplateTree(path, onProgress, isStale, onMount) {
		var first = await call('listDir', { path: path });

		if (!first.exists && onMount) {
			var volume = await call('mountInfo', { path: path }).catch(function () {
				return { mountable: false };
			});

			if (volume.mountable && !isStale()) {
				onMount(volume.volume, 'mounting');

				await call('mountPath', { path: path }).catch(function () {
					return { mounted: false };
				});

				// recém-montado, o volume pode levar uns segundos para aparecer (o macOS ainda lembra que a pasta "não
				// existia"): lê de novo algumas vezes antes de desistir, mesmo que o host diga que não montou
				for (var t = 0; t < MOUNT_RETRIES && !isStale(); t++) {
					first = await call('listDir', { path: path });
					if (first.exists) break;
					onMount(volume.volume, 'waiting');
					await new Promise(function (r) { setTimeout(r, MOUNT_RETRY_MS); });
				}
			}
		}

		if (!first.exists) return { exists: false, path: first.path, tree: null };

		var folders = 0;
		var root = { type: 'node', text: first.name, children: [] };
		// as subpastas pelo Node, várias ao mesmo tempo; o que ele não sabe repetir, pelo host (js/arvore-de-templates.js)
		var ler = await PAD_ARVORE_DE_TEMPLATES.leitor(first, function (uri) {
			return call('listDir', { uri: uri });
		}, isStale);

		async function fill(node, listing) {
			var children = await Promise.all(listing.entries.map(async function (entry) {
				if (entry.type === 'item') return { type: 'item', text: entry.name, uri: entry.uri, fsName: entry.fsName, created: entry.created || 0, atracao: entry.atracao || '' };

				var child = { type: 'node', text: entry.name, children: [] };

				await fill(child, await ler(entry));
				onProgress(++folders, entry.name);

				return child.children.length ? child : null;
			}));

			node.children = children.filter(Boolean);
		}

		await fill(root, first);
		root.children.forEach(optimizeTree);

		return { exists: true, path: first.path, tree: root };
	}

	function countTemplates(node) {
		if (node.type !== 'node') return 1;

		return node.children.reduce(function (sum, child) {
			return sum + countTemplates(child);
		}, 0);
	}

	// Cópia de 'node' só com os templates da atração (a do _config.json de cada um)
	function filterByAtracao(node, atracao) {
		var children = [];

		node.children.forEach(function (child) {
			if (child.type !== 'node') {
				if (child.atracao && searchText(child.atracao) === atracao) children.push(child);
				return;
			}

			var filtered = filterByAtracao(child, atracao);

			if (filtered.children.length > 0) children.push(filtered);
		});

		return { type: 'node', text: node.text, children: children };
	}

	// a linha do pedido da janela PROMeiro, em cima da lista: a atração e o que a lista mostra
	function pedidoLine(text, showsAll) {
		var line = el('p', 'picker-pedido', text);

		if (!showsAll) {
			var btn = el('button', 'picker-pedido-all', 'mostrar todos');

			btn.type = 'button';
			btn.addEventListener('click', function () {
				state.pedidoAtracao = '';
				renderTree();
			});
			line.appendChild(document.createTextNode(' · '));
			line.appendChild(btn);
		}

		return line;
	}

	// Cópia de 'node' só com o que casa com a busca. Pasta que casa entra inteira.
	function filterTree(node, query) {
		var children = [];

		node.children.forEach(function (child) {
			if (searchText(child.text).indexOf(query) >= 0) {
				children.push(child);
			} else if (child.type === 'node') {
				var filtered = filterTree(child, query);

				if (filtered.children.length > 0) children.push(filtered);
			}
		});

		return { type: 'node', text: node.text, children: children };
	}

	function firstTemplate(node) {
		for (var i = 0; i < node.children.length; i++) {
			var child = node.children[i];

			if (child.type !== 'node') return child;

			var found = firstTemplate(child);

			if (found) return found;
		}

		return null;
	}

	// Pastas começam recolhidas (fixados e recentes, abertos); a busca abre tudo.
	function isFolderOpen(key, depth) {
		if (state.query) return true;
		if (Object.prototype.hasOwnProperty.call(state.folderOverride, key)) return state.folderOverride[key];

		return key.indexOf('/:') === 0;
	}

	function buildNode(node, depth, parentKey, section) {
		var li = el('div');

		if (node.type === 'node') {
			var key = parentKey + '/' + node.text;
			var open = isFolderOpen(key, depth);
			var row = el('button', 'tree-row');
			var kids = el('div', 'tree-children');

			li.className = 'tree-folder' + (open ? ' is-open' : '');
			li.setAttribute('role', 'treeitem');
			li.setAttribute('aria-expanded', String(open));

			row.type = 'button';
			row.appendChild(svgIcon('chevron', 'tree-chevron'));
			row.appendChild(svgIcon('folder'));
			row.appendChild(el('span', 'tree-label', node.text));
			row.appendChild(el('span', 'tree-count', String(countTemplates(node))));
			row.addEventListener('click', function () {
				var now = !li.classList.contains('is-open');

				state.folderOverride[key] = now;
				li.classList.toggle('is-open', now);
				li.setAttribute('aria-expanded', String(now));
			});

			node.children.forEach(function (child) {
				kids.appendChild(buildNode(child, depth + 1, key, section));
			});

			li.appendChild(row);
			li.appendChild(kids);
		} else {
			var btn = el('button', 'tree-row');
			var ext = (node.text.match(/\.[a-z0-9]+$/i) || [''])[0].slice(1).toUpperCase();
			var fav = isFavorite(node.uri);
			var star = el('button', 'tree-star');

			li.className = 'tree-item' + (state.selected && state.selected.uri === node.uri ? ' is-selected' : '') + (fav ? ' is-favorite' : '');
			li.setAttribute('role', 'treeitem');
			li.setAttribute('aria-selected', String(li.classList.contains('is-selected')));
			li.dataset.uri = node.uri;
			li.dataset.section = section || '';

			btn.type = 'button';
			btn.title = (node.fsName || node.text) + (templatePreset(node.uri) ? '\nrender: ' + templatePreset(node.uri) : '');
			btn.appendChild(templateThumb(node));
			btn.appendChild(el('span', 'tree-label', node.text.replace(/\.[a-z0-9]+$/i, '')));

			// nos fixados e recentes, a pasta do template ajuda a diferenciar nomes iguais
			if (section && node.folderTrail && node.folderTrail.length) btn.appendChild(el('span', 'tree-trail', node.folderTrail.join(' / ')));

			btn.appendChild(el('span', 'tree-ext', ext));
			btn.addEventListener('click', function (e) {
				// o segundo do duplo clique só importa, sem alternar a seleção. se o primeiro foi cancelado (a lista mudou
				// sob o mouse, depoisDeDigitar.guard), este é o que vale
				if (e.detail > 1 && state.clicked === node.uri) return;
				state.clicked = node.uri;

				// Enter no template já selecionado vai para o campo de texto (não desmarca)
				if (e.detail === 0 && state.selected && state.selected.uri === node.uri) return focusInput();

				// clique ou Enter: o foco vai para o texto (o exemplo vem selecionado: é só digitar por cima)
				selectTemplate(node, { focusInput: true });
			});
			btn.addEventListener('dblclick', function () {
				importTemplate(node);
			});

			star.type = 'button';
			star.title = fav ? 'desafixar' : 'fixar no topo da lista';
			star.setAttribute('aria-label', star.title);
			star.setAttribute('aria-pressed', String(fav));
			star.appendChild(svgIcon('star'));
			star.addEventListener('click', function () {
				toggleFavorite(node);
				renderTree();

				// o foco volta para a estrela do mesmo template na árvore
				var again = $('tree').querySelector('.tree-item[data-section=""][data-uri="' + CSS.escape(node.uri) + '"] .tree-star');

				if (again) again.focus({ preventScroll: true });
			});

			li.appendChild(btn);
			li.appendChild(star);
		}

		return li;
	}

	// O cartão do template: a prévia (o '<template>_preview.png' que o criador grava, ao lado do .aep/.aet) ou, sem
	// ela, o ícone de arquivo. a imagem carrega só quando o cartão aparece na lista (loading lazy) e fica no cache do
	// painel: a lista continua abrindo na hora
	function templateThumb(node) {
		var box = el('span', 'tree-thumb');
		var path = String(node.fsName || node.uri || '');

		box.appendChild(svgIcon('file'));

		if (!path || !/\.ae[pt]x?$/i.test(path)) return box;

		var img = new Image();

		img.className = 'tree-thumb-img';
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.onload = function () {
			box.classList.add('has-image');
			if (box.parentNode) box.parentNode.classList.add('has-thumb'); // a linha: o canto acompanha a miniatura crescida
		};
		img.onerror = function () {
			img.remove(); // sem prévia: fica o ícone
		};
		img.src = PAD_UTIL.fileUrl(path.replace(/\.ae[pt]x?$/i, '') + '_preview.png');
		box.appendChild(img);

		return box;
	}

	// Loader temático (css/loader.css, desenho em util.js)
	function ovenLoader(title, hint, light) {
		return PAD_UTIL.ovenLoader(title, hint, light, light);
	}

	function treeState(title, text) {
		var box = el('div', 'picker-state');

		box.appendChild(el('strong', null, title));
		if (text) box.appendChild(el('span', null, text));

		return box;
	}

	// Grupo de atalhos no topo da árvore (fixados / recentes): abre e fecha como uma pasta.
	function buildSection(title, icon, nodes) {
		var key = '/:' + title;
		var open = isFolderOpen(key, 0);
		var li = el('div', 'tree-folder tree-section' + (open ? ' is-open' : ''));
		var row = el('button', 'tree-row');
		var kids = el('div', 'tree-children');

		li.setAttribute('role', 'treeitem');
		li.setAttribute('aria-expanded', String(open));

		row.type = 'button';
		row.appendChild(svgIcon('chevron', 'tree-chevron'));
		row.appendChild(svgIcon(icon));
		row.appendChild(el('span', 'tree-label', title));
		row.appendChild(el('span', 'tree-count', String(nodes.length)));
		row.addEventListener('click', function () {
			var now = !li.classList.contains('is-open');

			state.folderOverride[key] = now;
			li.classList.toggle('is-open', now);
			li.setAttribute('aria-expanded', String(now));
		});

		nodes.forEach(function (node) {
			kids.appendChild(buildNode(node, 1, key, title));
		});

		li.appendChild(row);
		li.appendChild(kids);

		return li;
	}

	function renderTree() {
		var list = $('tree');
		var total = $('picker-total');

		total.textContent = '';

		if (state.treeStatus !== 'loading') list.textContent = '';

		if (state.treeStatus === 'loading') {
			// o loader é reaproveitado entre as atualizações de progresso (recriar reiniciaria a animação)
			var loader = list.querySelector('.oven-loader');

			if (!loader) {
				list.textContent = '';
				loader = ovenLoader('assando a lista de templates…', state.loadHint);
				list.appendChild(loader);
			}

			loader.querySelector('.oven-title').textContent = 'assando a lista de templates…';
			loader.querySelector('.oven-hint').textContent = state.loadHint;
			return;
		}

		if (state.treeStatus === 'missing') {
			list.appendChild(treeState('pasta de templates não localizada', state.templatesPath + (state.mountTried ? ' · o volume não montou (a rede está conectada? a VPN?)' : '')));
			return;
		}

		if (state.treeStatus === 'error') {
			list.appendChild(treeState('não foi possível ler os templates', 'sem conexão com o After Effects — o painel tenta de novo sozinho'));
			return;
		}

		if (state.treeStatus === 'empty' || !state.tree) {
			list.appendChild(treeState('nenhum template encontrado', state.productions.length ? 'não há templates em ' + state.templatesPath + ' · crie um com O CONFEITEIRO ou confira a pasta de templates em O PRODUTOR' : state.listError ? 'a lista de produções compartilhada está inacessível: o painel tenta de novo sozinho' : 'a lista de produções está vazia'));
			return;
		}

		var query = searchText(state.query);
		var data = query ? filterTree(state.tree, query) : state.tree;

		// pelo Preencher templates da janela PROMeiro: os templates da atração; sem nenhum, a lista inteira (#65)
		if (!query && state.pedidoAtracao) {
			var daAtracao = filterByAtracao(state.tree, searchText(state.pedidoAtracao));

			if (countTemplates(daAtracao)) {
				data = daAtracao;
				list.appendChild(pedidoLine('templates de ' + state.pedidoAtracao, false));
			} else list.appendChild(pedidoLine('nenhum template de ' + state.pedidoAtracao + ': a lista mostra todos', true));
		}

		var found = countTemplates(data);

		if (found === 0) {
			list.appendChild(treeState('nada encontrado', 'nenhum template casa com “' + state.query.trim() + '”'));
			total.textContent = '0 de ' + plural(countTemplates(state.tree), 'template', 'templates');
			return;
		}

		if (!query) {
			var favorites = listNodes('favorites');
			var recents = listNodes('recents').filter(function (node) {
				return favorites.indexOf(node) < 0;
			}).slice(0, MAX_RECENTS); // guardados até 30; aparecem os do limite da configuração

			var fresh = newNodes(favorites.concat(recents));

			if (favorites.length) list.appendChild(buildSection('fixados', 'star', favorites));
			if (recents.length) list.appendChild(buildSection('recentes', 'clock', recents));
			if (fresh.length) list.appendChild(buildSection('novos', 'new', fresh));
		}

		data.children.forEach(function (child) {
			list.appendChild(buildNode(child, 0, ''));
		});

		total.textContent = query ? found + ' de ' + plural(countTemplates(state.tree), 'template', 'templates') : plural(found, 'template', 'templates');
		syncCardThumb();
	}

	// a miniatura da lista cresce (hover / escolhido) até o tamanho das dos cartões em destaque (fixados, recentes,
	// novos): a largura vem de um cartão na tela ou, sem nenhum, da mesma conta das três colunas
	var CARD_THUMB = 114; // a miniatura do cartão de 130 px (forma.css): 130 menos o respiro e a borda

	function syncCardThumb() {
		var list = $('tree');
		var card = list.querySelector('.tree-item:not([data-section=""]) .tree-thumb');
		var w = card ? card.getBoundingClientRect().width : 0;

		// janela larga: os cartões têm tamanho fixo (forma.css), a miniatura também, com ou sem cartão na tela
		if (!w && window.innerWidth > 900) w = CARD_THUMB;

		if (!w) {
			var children = list.querySelector('.tree-children');
			var inner = children ? children.clientWidth : list.clientWidth - 21; // 21 = recuo de uma pasta (14 + 6 + a linha)

			w = inner / 3 - 24; // cada cartão: um terço menos a margem (6) e o respiro da linha (18)
		}

		if (w > 40) list.style.setProperty('--card-thumb-w', Math.round(w) + 'px');
	}

	function updateFolderButton() {
		var btn = $('btn-open-templates');
		var title = state.selected ? 'Abrir a pasta do template selecionado' : 'Abrir pasta de templates';

		btn.title = title;
		btn.setAttribute('aria-label', title);
	}

	function markSelected() {
		updateFolderButton();

		var items = $('tree').querySelectorAll('.tree-item');

		Array.prototype.forEach.call(items, function (item) {
			var on = !!state.selected && item.dataset.uri === state.selected.uri;

			item.classList.toggle('is-selected', on);
			item.setAttribute('aria-selected', String(on));
		});
	}

	function setPickerLocked(locked) {
		$('picker').style.pointerEvents = locked ? 'none' : '';
		$('picker').style.opacity = locked ? '0.6' : '';
	}

	/* =========================================================
	   Vistas da coluna de trabalho
	   ========================================================= */

	function showView(name) {
		['readonly', 'input', 'config', 'run', 'loading'].forEach(function (view) {
			$('view-' + view).hidden = view !== name;
		});

		// o rodapé do preenchimento fica no lugar ao trocar de template (carregando: os botões desligados)
		$('input-footer').hidden = name !== 'input' && name !== 'loading';
		$('btn-import').disabled = name !== 'input';
		$('btn-output').disabled = name !== 'input';
		$('render-preset').disabled = name !== 'input';
		PAD_DROPDOWN.refresh($('render-preset'));
		if (name === 'loading') $('btn-fill').disabled = true;

		$('btn-edit-config').hidden = name === 'run' || name === 'loading';
		$('btn-edit-config').classList.toggle('is-active', name === 'config');
		$('btn-edit-config').setAttribute('aria-pressed', String(name === 'config'));
	}

	// Pasta do template relativa à pasta de templates da produção (ex.: 'PROGRAMAS / ENCONTRO').
	function relativeFolder() {
		var node = state.selected;

		if (node && node.folderTrail && node.folderTrail.length) return node.folderTrail.join(' / ');

		return state.tree ? state.tree.text : '';
	}

	function folderName() {
		var folder = state.info ? state.info.folder : '';

		return folder.split(/[\\/]/).filter(Boolean).pop() || '';
	}

	// O rótulo acima do título é a pasta do template (o 1º argumento, antes a etapa, não é mais usado).
	function setStage(eyebrow, title, message) {
		$('stage-eyebrow').textContent = folderName();
		if (title != null) $('queue-title').textContent = title;
		if (message != null) $('queue-message').textContent = message;
	}

	/* =========================================================
	   Seleção de template
	   ========================================================= */

	function runIsOpen() {
		return !!state.run && !state.run.finished;
	}

	function focusInput() {
		if ($('view-input').hidden) return;

		$('input').focus();
	}

	// Template selecionado na árvore (o primeiro, se aparecer em fixados / recentes também).
	function selectedRow() {
		if (!state.selected) return null;

		var items = $('tree').querySelectorAll('.tree-item.is-selected > .tree-row');

		return items.length ? items[items.length - 1] : null;
	}

	var LOADER_DELAY = 300; // ms: leitura mais rápida que isso não mostra o loader

	async function selectTemplate(node, opts) {
		if (runIsOpen()) {
			notify('warning', 'Finalize o preenchimento atual (fila de render) antes de trocar de template.');
			return;
		}

		if (!leaveEditor()) return;

		// clicar de novo no template selecionado desmarca (e o painel de trabalho some)
		if (state.selected && state.selected.uri === node.uri) return deselectTemplate();

		state.selected = node;
		state.info = null;
		state.run = null;
		markSelected();
		clearNotices();

		setExpanded(true);
		setStage('2 · preencher', node.text.replace(/\.[a-z0-9]+$/i, ''), '');

		// o loader só aparece se a leitura demorar (sem piscar a cada clique): até lá, o template anterior fica
		// apagado e é trocado direto pelo novo
		var queueSide = document.querySelector('.queue-side');

		clearTimeout(state.loadingTimer);
		queueSide.classList.add('is-switching');
		state.loadingTimer = setTimeout(function () {
			if (state.selected === node && !state.info) showView('loading');
		}, LOADER_DELAY);

		var info;

		// a resposta só entra se o template ainda é este: a de um que já não está escolhido trocaria o que o Preencher usa
		try {
			info = await call('templateInfo', { uri: node.uri });
		} catch (err) {
			if (state.selected === node) {
				state.info = null;
				clearTimeout(state.loadingTimer);
				queueSide.classList.remove('is-switching');
				showReadonly(err.message);
			}
			return;
		}

		if (!state.selected || state.selected.uri !== node.uri) return; // mudou de template enquanto lia

		state.info = info;
		clearTimeout(state.loadingTimer);
		queueSide.classList.remove('is-switching');
		showTemplate(state.info);
		checkFonts(node.uri);

		if (opts && opts.focusInput) focusInput();

		if (window.matchMedia('(max-width: 900px)').matches && queueSide.scrollIntoView) {
			queueSide.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	/* =========================================================
	   Editor de config
	   ========================================================= */

	// Fecha o editor para trocar de template / desmarcar. Retorna false (com aviso) se há alterações não salvas.
	function leaveEditor() {
		if (!state.editor) return true;

		if (state.editor.isDirty()) {
			notify('warning', 'Há alterações não salvas na config. Use “Salvar config” ou “Cancelar” antes de trocar de template.');
			return false;
		}

		closeEditor();

		return true;
	}

	function closeEditor() {
		if (!state.editor) return;

		state.editor.destroy();
		state.editor = null;
	}

	function openEditor() {
		if (!state.info || runIsOpen() || state.busy) return;

		if (state.editor) {
			if (state.editor.isDirty()) return notify('warning', 'Há alterações não salvas. Use “Salvar config” ou “Cancelar”.');

			closeEditor();
			showTemplate(state.info);

			return;
		}

		var info = state.info;

		clearNotices();

		state.editor = PAD_CONFIG_EDITOR.mount($('view-config'), {
			info: info,
			pickFolder: PAD_BRIDGE.pickFolder,
			normalizePath: async function (path) {
				return (await call('normalizePath', { path: path })).path;
			},
			onCancel: function () {
				closeEditor();
				showTemplate(state.info);
			},
			onSave: async function (config) {
				var res = await call('saveTemplateConfig', { uri: info.uri, config: config });

				state.info = await call('templateInfo', { uri: info.uri });
				closeEditor();
				showTemplate(state.info);
				clearNotices();

				// aviso no mesmo lugar do das fontes, com o caminho relativo à pasta de templates
				var file = String(res.path).split(/[\\/]/).pop();
				var where = relativeFolder();
				var text = 'Config salva: ' + (where ? where + ' / ' : '') + file;

				if ($('view-input').hidden) notify('success', text);
				else showStripNote('success', text);
			}
		});

		showView('config');
		$('view-config').scrollTop = 0;

		if (info.configError) notify('warning', 'O arquivo de config atual é inválido: o formulário começou com os valores padrão e salvar substitui o arquivo.');
	}

	function deselectTemplate() {
		clearTimeout(state.loadingTimer);
		document.querySelector('.queue-side').classList.remove('is-switching');

		closeEditor();
		state.selected = null;
		state.info = null;
		state.run = null;
		markSelected();
		clearNotices();
		setExpanded(false);
	}

	function showReadonly(message) {
		setStage('2 · preencher', null, relativeFolder());
		$('readonly-message').textContent = message;
		showView('readonly');
	}

	function showTemplate(info) {
		setStage('2 · preencher', info.name, relativeFolder());

		if (info.configError) return showReadonly(info.configError);
		if (!info.hasConfig) return showReadonly('Esse template ainda não tem config. Use o lápis ao lado do nome para criar uma, ou importe o template e edite manualmente.');
		if (!info.hasInputLayers) return showReadonly('Esse template não tem layers editáveis. Clique em “importar template” e edite manualmente.');

		var cfg = info.config;
		var textarea = $('input');
		var typed = textarea.value.trim() !== '' && textarea.value !== state.example;

		state.example = cfg.exemple;

		// o que o designer já digitou é mantido ao trocar de template 
		if (!typed) setInputValue(cfg.exemple);

		var tipList = $('tip');

		tipList.textContent = '';
		String(cfg.tip).split(/[\n\r]+/).forEach(function (line) {
			if (line.trim() !== '') tipList.appendChild(el('li', null, line.trim()));
		});
		setPreview(info);
		updateInputCount();
		showView('input');
		paintPresetSelect();
	}

	// Preview: vídeo (autoplay, em loop) quando existir; senão o png. Se o vídeo não carregar, cai para o png.
	function setPreview(info) {
		var img = $('preview');
		var video = $('preview-video');
		var card = $('preview-card');

		card.classList.remove('has-image', 'has-video', 'is-scrubbing');
		img.hidden = true;
		img.removeAttribute('src');
		video.hidden = true;
		video.pause();
		video.removeAttribute('src');
		video.load();

		function showImage() {
			if (!info.preview) return;

			img.onload = function () {
				img.hidden = false;
				card.classList.add('has-image');
			};
			img.onerror = function () {
				img.hidden = true;
				card.classList.remove('has-image');
			};
			img.src = fileUrl(info.preview);
		}

		if (!info.video) return showImage();

		video.onloadeddata = function () {
			video.hidden = false;
			card.classList.add('has-video');

			var playing = video.play();

			if (playing && playing.catch) playing.catch(function () { });
		};
		video.onerror = function () {
			video.hidden = true;
			card.classList.remove('has-video');
			showImage();
		};
		video.src = fileUrl(info.video);
	}

	// Passar o mouse sobre o vídeo pausa e navega pelos quadros (como o thumbnail do Premiere).
	function bindPreviewScrub() {
		var card = $('preview-card');
		var video = $('preview-video');
		var bar = $('preview-scrub').firstElementChild;
		var pending = null;

		function seek(e) {
			if (!card.classList.contains('has-video') || !isFinite(video.duration)) return;

			// o primeiro movimento sobre o vídeo pausa a reprodução e liga a navegação
			if (!card.classList.contains('is-scrubbing')) {
				video.pause();
				card.classList.add('is-scrubbing');
			}

			var rect = card.getBoundingClientRect();
			var ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));

			bar.style.width = ratio * 100 + '%';
			pending = ratio * video.duration;

			if (video.seeking) return;

			video.currentTime = pending;
			pending = null;
		}

		video.addEventListener('seeked', function () {
			if (pending == null) return;

			video.currentTime = pending;
			pending = null;
		});

		card.addEventListener('mousemove', seek);

		card.addEventListener('mouseleave', function () {
			if (!card.classList.contains('has-video')) return;

			pending = null;
			card.classList.remove('is-scrubbing');

			var playing = video.play();

			if (playing && playing.catch) playing.catch(function () { });
		});
	}

	function countInputs() {
		return PAD_CONFIG_DO_TEMPLATE.blocos($('input').value).length; // a mesma conta do host (fillBegin)
	}

	function updateInputCount() {
		var n = countInputs();

		$('input-count').textContent = n === 0 ? 'vazio' : plural(n, 'bloco', 'blocos');
		// o texto ainda é o exemplo do template (ninguém digitou): o botão avisa o que vai ser preenchido
		var sample = n && state.example && $('input').value === state.example;

		// sem a revisão da fila (o padrão), o mesmo botão preenche e já põe na fila de render
		$('btn-fill').textContent = sample ? 'Preencher o exemplo' : 'Preencher: ' + n;
		$('btn-fill').disabled = n === 0 || !state.info || !state.info.hasInputLayers;
	}

	/* =========================================================
	   O preset de render no rodapé: escolhido antes de preencher
	   ========================================================= */

	// a lista dos presets deste After fica guardada neste computador, no store do painel (como o último preset usado):
	// é só uma cópia do que o After tem, lida ao abrir sem chamar o host. o host (renderPresets) só é chamado sem
	// lista guardada, e o fillFinish a atualiza a cada preenchimento
	var PRESET_LIST_KEY = 'presetsDoAfter';

	function readPresetList() {
		try {
			var saved = JSON.parse(store.get(PRESET_LIST_KEY) || 'null');

			if (saved && Array.isArray(saved.renderTemplates) && saved.renderTemplates.length) return saved;
		} catch (err) { }

		return null;
	}

	function savePresetList(renderTemplates, preferredTemplate) {
		if (!renderTemplates || !renderTemplates.length) return;

		state.presetList = { renderTemplates: renderTemplates.slice(), preferredTemplate: preferredTemplate || '' };
		store.set(PRESET_LIST_KEY, JSON.stringify(state.presetList));
		paintPresetSelect();
	}

	async function loadPresetList() {
		state.presetList = readPresetList();
		if (state.presetList) return paintPresetSelect();

		try {
			var res = await call('renderPresets');

			savePresetList(res.renderTemplates, res.preferredTemplate);
		} catch (err) { }
	}

	// o preset lembrado, o primeiro que estiver na lista: o do template, o último usado ou o H.264 de 15 Mbps
	function rememberedPreset(list, preferred) {
		var candidates = [state.selected && templatePreset(state.selected.uri), store.get('outputTemplate'), preferred];

		for (var i = 0; i < candidates.length; i++) {
			if (candidates[i] && list.indexOf(candidates[i]) >= 0) return candidates[i];
		}

		return list[0] || '';
	}

	// o template define pelo menos uma pasta de output (sem nenhuma: preenche sem pôr na fila de render)
	function hasOutput(info) {
		var paths = (info && info.config && info.config.outputPath) || [];

		return paths.some(function (path) {
			return String(path).trim() !== '';
		});
	}

	function paintPresetSelect() {
		var select = $('render-preset');
		var list = state.presetList ? state.presetList.renderTemplates : [];

		select.textContent = '';
		list.forEach(function (name) {
			var option = el('option', null, name);

			option.value = name;
			select.appendChild(option);
		});
		select.value = rememberedPreset(list, state.presetList && state.presetList.preferredTemplate);
		PAD_DROPDOWN.refresh(select);
		updatePresetFooter();
	}

	// sem output (ou sem lista), o seletor recolhe (motion.js anima) e a dica do botão diz o motivo
	function updatePresetFooter() {
		var output = !state.info || hasOutput(state.info);

		$('fill-preset').hidden = !output || !$('render-preset').options.length;
		$('btn-fill').title = PAD_KEYS.modLabel + '+Enter' + (output ? '' : '\nesse template não define uma pasta de output: as versões ficam no projeto, sem fila de render');
	}

	function lineCount(label) {
		return Math.round(label.scrollHeight / parseFloat(getComputedStyle(label).lineHeight));
	}

	// o rótulo do seletor: o nome inteiro numa linha; senão o curto numa linha; senão o curto em duas; senão o curto em
	// duas sem o ícone (nunca três linhas, nunca cortado). o nome inteiro fica na dica e na lista aberta
	function fitPresetLabel(trigger, option) {
		var label = trigger.querySelector('.dropdown-label');

		trigger.classList.remove('is-no-icon');
		label.classList.remove('is-two-lines');
		if (!option) return;

		trigger.title = 'preset de render: ' + option.textContent + '\nabra e digite para filtrar';
		label.textContent = option.textContent;
		if (label.scrollWidth <= label.clientWidth) return;
		label.textContent = PAD_PRESET_DE_RENDER.shortName(option.textContent);
		if (label.scrollWidth <= label.clientWidth) return;
		label.classList.add('is-two-lines');
		if (lineCount(label) > 2) trigger.classList.add('is-no-icon');
	}

	function bindPresetSelect() {
		var select = $('render-preset');
		var box = $('fill-preset');
		var lastWidth = -1;

		PAD_DROPDOWN.enhance(select, 'renderTemplate', { fit: fitPresetLabel, popoverClass: 'preset-popover' });

		// a largura muda (a janela, ou o seletor aparecendo): o nome que cabe muda junto
		if (window.ResizeObserver) {
			new ResizeObserver(function () {
				if (box.clientWidth === lastWidth) return;
				lastWidth = box.clientWidth;
				PAD_DROPDOWN.refresh(select);
			}).observe(box);
		}
	}

	/* =========================================================
	   Fontes do template (pasta FONTS): aviso acima do input; "instalar" instala ali mesmo.
	   Preencher / importar com fontes faltando segue sem elas, sem a janela "Resolve Fonts".
	   ========================================================= */

	// Confere as fontes do template e atualiza o aviso. Retorna a checagem (ou null).
	async function checkFonts(uri) {
		var res = null;

		try {
			res = await call('templateFonts', { uri: uri });
		} catch (err) { }

		if (!state.selected || state.selected.uri !== uri) return res;

		state.fonts = res ? { uri: uri, missing: res.missing, total: res.total } : null;
		renderFontsWarning();

		return res;
	}

	function missingFonts() {
		return state.fonts && state.selected && state.fonts.uri === state.selected.uri ? state.fonts.missing : [];
	}

	// Abre / fecha o aviso deslizando: o que está embaixo acompanha a altura (e o espaço entre os itens).
	function slideStrip(box, open) {
		var gap = parseFloat(getComputedStyle(box.parentNode).rowGap) || 0;
		var closed = { height: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', marginBottom: -gap + 'px', opacity: 0 };

		if (box._slide) box._slide.cancel();

		if (open) box.hidden = false;

		var full = { height: box.offsetHeight + 'px', paddingTop: '', paddingBottom: '', borderTopWidth: '', borderBottomWidth: '', marginBottom: '0px', opacity: 1 };

		box.style.overflow = 'hidden';
		box._slide = box.animate(open ? [closed, full] : [full, closed], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
		box._slide.onfinish = function () {
			box._slide = null;
			box.style.overflow = '';
			if (!open) box.hidden = true;
		};
	}

	function stripButton(className, text, title, onClick) {
		var btn = el('button', className, text);

		btn.type = 'button';
		btn.title = title;
		btn.setAttribute('aria-label', title);
		btn.addEventListener('click', onClick);

		return btn;
	}

	// O aviso mostra as fontes faltando e, no mesmo lugar, o resultado da instalação.
	function renderFontsWarning() {
		var box = $('fonts-warning');
		var missing = missingFonts();
		var note = state.fontsNote && state.selected && state.fontsNote.uri === state.selected.uri ? state.fontsNote : null;
		var show = !!note || missing.length > 0;
		var wasShown = !box.hidden && !(box._slide && box._closing);

		box.textContent = '';
		box.className = 'fonts-warning' + (note ? ' is-' + note.kind : '') + (state.fontsInstalling ? ' is-installing' : '');

		if (state.fontsInstalling) {
			box.appendChild(el('strong', null, 'instalando fontes…'));
			box.appendChild(el('span', null, missing.join(' · ')));
		} else if (note) {
			box.appendChild(el('span', 'fonts-note', note.text));
			if (note.fonts && note.kind !== 'success' && missing.length) box.appendChild(stripButton('fonts-action', 'instalar', 'tentar instalar de novo', installFonts));
			box.appendChild(stripButton('fonts-close', '×', 'fechar aviso', closeFontsNote));
		} else if (missing.length) {
			box.appendChild(el('strong', null, plural(missing.length, 'fonte não instalada', 'fontes não instaladas')));
			box.appendChild(el('span', null, missing.join(' · ')));
			box.appendChild(stripButton('fonts-action', 'instalar', 'instalar: ' + missing.join(', '), installFonts));
		}

		if (show && !wasShown) {
			box._closing = false;
			slideStrip(box, true);
		} else if (!show && wasShown) {
			box._closing = true;
			slideStrip(box, false);
		} else if (!show) {
			box.hidden = true;
		}
	}

	function closeFontsNote() {
		clearTimeout(state.fontsNoteTimer);
		state.fontsNote = null;
		renderFontsWarning();
	}

	async function installFonts() {
		if (state.fontsInstalling || !state.selected) return;

		var uri = state.selected.uri;
		var note;

		clearTimeout(state.fontsNoteTimer);
		state.fontsNote = null;
		state.fontsInstalling = true;
		renderFontsWarning();

		try {
			var res = await callComAvisos('fontsInstall', { from: 'template', uri: uri });
			var missing = res.data.missing;

			// o After Effects pode levar uns segundos para enxergar as novas: confere de novo até aparecerem (até ~15 s)
			if (res.data.total) {
				await PAD_UTIL.syncFonts(call, 15, async function () {
					var again = await call('templateFonts', { uri: uri }).catch(function () {
						return null;
					});

					if (again) missing = again.missing;

					return !missing.length;
				});
			}

			if (state.selected && state.selected.uri === uri) state.fonts = { uri: uri, missing: missing, total: res.data.total };

			note = !missing.length
				? { kind: 'success', text: 'Fontes instaladas.' }
				: { kind: 'warning', text: (res.messages.length ? res.messages.join(' ') + ' ' : '') + 'Ainda não aparecem como instaladas: ' + missing.join(', ') };
		} catch (err) {
			note = { kind: 'error', text: err.message };
		}

		note.uri = uri;
		note.fonts = true;
		state.fontsNote = note;
		state.fontsInstalling = false;
		renderFontsWarning();

		// o aviso de sucesso fecha sozinho (os outros esperam o ×)
		if (note.kind === 'success') state.fontsNoteTimer = setTimeout(closeFontsNote, 7000);
	}

	// Mostra um aviso no lugar do aviso das fontes (acima do input), para o template selecionado.
	// Avisos seguidos do mesmo tipo se juntam (uma linha cada, sem repetir).
	function showStripNote(kind, text) {
		if (!state.selected) return;

		var open = state.fontsNote && state.fontsNote.uri === state.selected.uri && state.fontsNote.kind === kind ? state.fontsNote.text.split('\n') : [];

		if (open.indexOf(text) < 0) open.push(text);

		clearTimeout(state.fontsNoteTimer);
		state.fontsNote = { uri: state.selected.uri, kind: kind, text: open.join('\n') };
		renderFontsWarning();

		if (kind === 'success') state.fontsNoteTimer = setTimeout(closeFontsNote, 7000);
	}

	// Antes de importar o template selecionado: confere de novo (alguém pode ter instalado as fontes).
	// true = faltam fontes: importa sem a janela "Resolve Fonts" (as fontes faltando viram a padrão).
	async function fontsMissingNow(uri) {
		uri = uri || (state.selected && state.selected.uri);
		if (!uri) return false;

		var res = await checkFonts(uri);

		return !!(res && res.missing.length);
	}

	async function importTemplate(node, quiet) {
		if (runIsOpen()) return notify('warning', 'Finalize o preenchimento atual antes de importar outro template.');

		var target = node || state.selected;

		if (!target || state.importando === target.uri) return; // o clique duplo no botão importa uma vez

		state.importando = target.uri;
		try {
			await importar(target, quiet);
		} finally {
			state.importando = '';
		}
	}

	async function importar(target, quiet) {
		// pela lista (duplo clique) ou pelo botão: o template selecionado passa pela checagem das fontes
		if (quiet == null && state.selected && state.selected.uri === target.uri) {
			quiet = await fontsMissingNow();
		}

		try {
			var res = await call('importTemplate', { uri: target.uri, quiet: !!quiet });

			pushRecent(target);
			if (!state.query) renderTree();

			notify('success', 'Template importado e organizado: ' + res.name);
			pickerMessage('success', 'importado: ' + res.name);
		} catch (err) {
			notify('error', err.message);
			pickerMessage('error', err.message);
		}
	}

	/* =========================================================
	   Execução: preenchimento
	   ========================================================= */

	var STATUS_LABEL = { waiting: 'aguardando', processing: 'processando', success: 'pronto', error: 'erro' };

	// uma linha da fila: o cartão (li._card) dentro da linha, que ganha o puxador e a lixeira antes de criar a fila
	function buildItem(index, label) {
		var row = el('li', 'rq-row');
		var li = el('div', 'file-item is-new');
		var main = el('div', 'file-main');
		var heading = el('div', 'file-heading');
		var actions = el('div', 'file-actions');
		var badge = el('span', 'status-badge status-waiting');

		li.appendChild(el('div', 'file-type', String(index + 1).padStart(2, '0')));

		heading.appendChild(el('p', 'file-name', label));
		main.appendChild(heading);
		main.appendChild(el('p', 'file-metadata', 'aguardando'));
		main.appendChild(el('p', 'file-message'));
		li.appendChild(main);

		badge.textContent = STATUS_LABEL.waiting;
		actions.appendChild(badge);
		li.appendChild(actions);

		li.addEventListener('animationend', function () {
			li.classList.remove('is-new', 'just-completed');
		});

		row.appendChild(li);
		row._card = li;

		return row;
	}

	// o item pelo índice de quando foi criado (a ordem da fila pode mudar)
	function runItem(i) {
		return state.run.items.filter(function (item) {
			return item.index === i;
		})[0];
	}

	// o nome de cada output do template na fila: "output" ou, com mais de um, "output 1", "output 2"
	function outputLabel(i, count) {
		return count > 1 ? 'output ' + (i + 1) : 'output';
	}

	function setItem(i, status, info) {
		var item = runItem(i);
		var li = item.node;

		item.status = status;
		li.classList.remove('is-processing', 'is-success', 'is-error');
		if (status !== 'waiting') li.classList.add('is-' + status);

		var badge = li.querySelector('.status-badge');

		badge.className = 'status-badge status-' + status;
		badge.textContent = '';

		if (status === 'processing') badge.appendChild(el('span', 'processing-indicator'));
		badge.appendChild(document.createTextNode(STATUS_LABEL[status]));

		if (info && info.name) li.querySelector('.file-name').textContent = info.name;
		if (info && info.meta != null) li.querySelector('.file-metadata').textContent = info.meta;
		if (info && info.message != null) li.querySelector('.file-message').textContent = info.message;

		// os outputs: um por linha, com o ícone de pasta e o nome antes (#72)
		if (info && info.paths) {
			var message = li.querySelector('.file-message');

			message.textContent = '';
			info.paths.forEach(function (path, i, all) {
				message.appendChild(PAD_UTIL.pathLine(path, null, outputLabel(i, all.length)));
			});
		}

		if (status === 'success') {
			li.classList.remove('just-completed');
			void li.offsetWidth;
			li.classList.add('just-completed');
		}
	}

	function setProgress(done, total, label) {
		var pct = total === 0 ? 0 : Math.round((done / total) * 100);

		$('progress-bar').style.width = pct + '%';
		$('progress-percentage').textContent = pct + '%';
		if (label) $('progress-label').textContent = label;
	}

	function setBusy(busy) {
		state.busy = busy;
		app.classList.toggle('is-busy', busy);
		setPickerLocked(busy || runIsOpen());
	}

	// o texto do campo, pronto para o host
	function textoDasVersoes() {
		// a letra e o acento juntos num caractere só (É, não E + ´): texto colado de PDFs, nomes de arquivo do macOS
		// e alguns sistemas vem com o acento separado, que a fonte do template pode não ter (o After Effects desenha
		// esse pedaço na fonte padrão, a Myriad)
		return $('input').value.normalize ? $('input').value.normalize('NFC') : $('input').value;
	}

	async function startFill() {
		if (!state.info || !state.info.hasInputLayers || textoDasVersoes().trim() === '' || state.busy) return;

		if (state.fontsChecking) return;

		state.fontsChecking = true;

		var uri = state.info.uri;
		var quiet;

		try {
			quiet = await fontsMissingNow(uri);
		} finally {
			state.fontsChecking = false;
		}

		// outro template escolhido (ou nenhum) enquanto as fontes eram conferidas: o texto era para o de antes
		if (!state.info || state.info.uri !== uri || state.busy || state.editor) return;

		var text = textoDasVersoes(); // só agora: a pessoa pode ter mexido no texto durante a conferência

		if (text.trim() === '') return;

		clearNotices();
		setBusy(true);
		$('btn-fill').disabled = true;

		var begin;

		setStage('3 · preenchendo', null, 'importando o template…');

		try {
			begin = await call('fillBegin', { uri: state.info.uri, text: text, quiet: quiet, janela: JANELA });
			pushRecent(state.selected);
		} catch (err) {
			setBusy(false);
			setStage('2 · preencher', null, relativeFolder());
			updateInputCount();
			notify('error', err.message);
			return;
		}

		// vista de execução
		var list = $('file-list');

		list.textContent = '';
		// o preset do rodapé (escolhido antes de preencher) e se o template tem output (sem output: sem fila)
		state.run = { items: [], finished: false, total: begin.total, queued: false, renderTemplates: [], outputPath: [], preset: $('render-preset').value, output: hasOutput(state.info) };

		list.classList.remove('is-editing');
		$('queue-list-head').hidden = true;
		$('queue-note').hidden = true;

		begin.jobs.forEach(function (job, i) {
			var row = buildItem(i, job.label);
			var item = { node: row._card, row: row, status: 'waiting', index: i, hostIndex: -1, excluded: false };

			row._item = item;
			list.appendChild(row);
			state.run.items.push(item);
		});

		$('render-options').hidden = true;
		$('queue-footer').hidden = true;
		$('run-footer').hidden = true;
		showView('run');
		setStage('3 · preenchendo', state.info.name, begin.templateName);
		setProgress(0, begin.total, 'Criando as versões');

		var hostIndex = 0;

		for (var i = 0; i < state.run.items.length; i++) {
			setItem(i, 'processing', { meta: 'duplicando e preenchendo…' });
			await nextFrame();

			try {
				var res = await call('fillStep', { index: i });

				runItem(i).hostIndex = hostIndex++;
				setItem(i, 'success', { name: res.name, meta: 'versão criada no projeto', message: '' });
			} catch (err) {
				setItem(i, 'error', { meta: 'não foi possível preencher', message: err.message });
			}

			setProgress(i + 1, begin.total);
		}

		setProgress(begin.total, begin.total, 'Organizando o projeto');
		await nextFrame();

		var fin;

		try {
			fin = await call('fillFinish');
		} catch (err) {
			notify('error', err.message);
			fin = { count: hostIndex, renderTemplates: [], outputPath: [], warnings: [] };
		}

		fin.warnings.forEach(function (w) {
			notify('warning', w);
		});

		state.run.renderTemplates = fin.renderTemplates;
		state.run.preferredTemplate = fin.preferredTemplate || '';
		state.run.outputPath = fin.outputPath;
		savePresetList(fin.renderTemplates, fin.preferredTemplate); // a lista do rodapé fica em dia com o After
		setBusy(false);

		var ok = state.run.items.filter(function (item) {
			return item.status === 'success';
		}).length;

		if (ok > 0 && state.run.output && fin.renderTemplates.length > 0) {
			showRenderOptions();
		} else {
			await finishRun(ok === 0 ? 'Nenhum template foi preenchido.' : null);
		}
	}

	/* =========================================================
	   Execução: fila de render
	   ========================================================= */

	function showRenderOptions() {
		var list = state.run.renderTemplates;
		var chosen = state.run.preset;
		// o preset do rodapé sumiu da lista do After (ou não havia lista antes de preencher): o lembrado entre os que
		// o After tem agora, e a tela da fila aparece para conferir
		var missing = list.indexOf(chosen) < 0;

		if (missing) state.run.preset = rememberedPreset(list, state.run.preferredTemplate);

		var outputs = $('render-outputs');

		outputs.textContent = '';
		state.run.outputPath.forEach(function (path, i, all) {
			outputs.appendChild(PAD_UTIL.pathLine(path, 'li', outputLabel(i, all.length)));
		});

		setProgress(state.run.total, state.run.total, 'Preenchimento concluído');

		// sem a revisão (o padrão): a fila sai direto, com o preset do rodapé. a tela da fila (a ordem e o que fica de
		// fora) só aparece com 'Revisar a fila antes de criar' ligado (menu ⋯) ou com o preset fora da lista
		if (!reviewQueue() && !missing) {
			createQueue();
			return;
		}

		$('queue-preset').textContent = '· ' + PAD_PRESET_DE_RENDER.shortName(state.run.preset);
		$('queue-preset').title = state.run.preset;
		$('queue-preset-hint').textContent = missing && chosen ? '“' + chosen + '” não está mais nos presets do After: a fila vai com “' + state.run.preset + '”' : 'o preset de render vale para todas as versões';
		setStage('4 · render', null, 'confira a ordem e o que fica de fora');
		$('render-options').hidden = false;
		$('queue-footer').hidden = false;
		editQueue();
		setPickerLocked(true);
		$('btn-queue').focus();
	}

	// Antes de criar a fila: a ordem (o puxador, à esquerda) e o que fica de fora (a lixeira, à direita: sai só da
	// fila; a comp fica no projeto)
	function queueItems() {
		return Array.prototype.map.call($('file-list').children, function (row) {
			return row._item;
		}).filter(function (item) {
			return item && item.status === 'success' && !item.excluded;
		});
	}

	function editQueue() {
		var list = $('file-list');

		list.classList.add('is-editing');
		state.run.items.forEach(function (item) {
			if (item.row.querySelector('.drag-handle')) return;

			item.row.insertBefore(PAD_SORT.handle(), item.row.firstChild);
			item.row.appendChild(item.status === 'success' ? PAD_UTIL.trashButton('tirar da fila de render (a comp fica no projeto)', function () {
				excludeItem(item);
			}) : el('span', 'rq-del-space'));
		});

		PAD_SORT.enable(list, '.rq-row', function (from, to) {
			var rows = Array.prototype.slice.call(list.children);
			var row = rows.splice(from, 1)[0];

			rows.splice(to, 0, row);
			rows.forEach(function (r) {
				list.appendChild(r);
			});
			renumberQueue();
		});

		$('queue-list-head').hidden = false;
		renumberQueue();
	}

	function renumberQueue() {
		Array.prototype.forEach.call($('file-list').children, function (row, i) {
			row._card.querySelector('.file-type').textContent = String(i + 1).padStart(2, '0');
		});

		var n = queueItems().length;

		$('queue-count').textContent = n;
		$('btn-queue').textContent = n ? 'Criar fila de render: ' + n : 'Criar fila de render';
		$('btn-queue').disabled = !n;
	}

	// a linha sai da lista (e da fila); a nota embaixo devolve, no mesmo lugar (a última que saiu primeiro)
	function excludeItem(item) {
		var row = item.row;

		row.classList.add('is-gone');
		setTimeout(function () {
			item.excluded = true;
			item.before = row.nextSibling;
			(state.run.out = state.run.out || []).push(item);
			row.remove();
			row.classList.remove('is-gone');
			renumberQueue();
			showQueueNote();
		}, 200);
	}

	function showQueueNote() {
		var note = $('queue-note');
		var out = state.run.out || [];
		var last = out[out.length - 1];

		note.textContent = '';
		note.hidden = !last;
		if (!last) return;

		var undo = el('button', null, 'desfazer');

		undo.type = 'button';
		undo.addEventListener('click', function () {
			var item = out.pop();
			var list = $('file-list');

			item.excluded = false;
			list.insertBefore(item.row, item.before && item.before.parentNode === list ? item.before : null);
			renumberQueue();
			showQueueNote();
		});
		note.appendChild(document.createTextNode('“' + last.node.querySelector('.file-name').textContent + '” saiu da fila (a comp continua no projeto) · '));
		note.appendChild(undo);
	}

	// Voltar e desfazer (antes de criar a fila): tira do projeto o template importado e as comps criadas; o projeto
	// volta a como estava antes de preencher, e o painel volta para o input, com o texto (por isso sem confirmar:
	// é só preencher de novo)
	async function undoFill() {
		var btn = $('btn-undo-fill');

		btn.disabled = true;

		try {
			await call('fillUndo');
			$('file-list').classList.remove('is-editing');
			newRun();
		} catch (err) {
			notify('error', err.message);
		}

		btn.disabled = false;
	}

	async function createQueue() {
		var template = state.run.preset;

		if (!template) return;

		store.set('outputTemplate', template);
		if (state.selected) rememberPreset(state.selected.uri, template);
		$('render-options').hidden = true;
		$('queue-footer').hidden = true;
		$('file-list').classList.remove('is-editing');
		$('queue-list-head').hidden = true;
		$('queue-note').hidden = true;
		setBusy(true);
		setStage('4 · render', null, 'verificando o caminho de output…');

		// na ordem da lista, sem as que saíram da fila
		var targets = queueItems();

		try {
			var begin = await call('queueBegin', { outputTemplate: template });

			begin.warnings.forEach(function (w) {
				notify('warning', w);
			});
		} catch (err) {
			notify('error', err.message);
			setBusy(false);
			$('render-options').hidden = false;
			$('queue-footer').hidden = false;
			editQueue();
			return;
		}

		setProgress(0, targets.length, 'Criando fila de render');
		setStage('4 · render', null, 'criando fila de render…');

		for (var k = 0; k < targets.length; k++) {
			var item = targets[k];

			setItem(item.index, 'processing', { meta: 'adicionando à fila de render…' });
			await nextFrame();

			try {
				var res = await call('queueStep', { index: item.hostIndex });

				setItem(item.index, 'success', { meta: 'na fila de render', paths: res.outputs });
			} catch (err) {
				setItem(item.index, 'error', { meta: 'não entrou na fila de render', message: err.message });
			}

			setProgress(k + 1, targets.length);
		}

		state.run.queued = true;
		setBusy(false);

		// fila criada sem erros: o trabalho do painel acabou e ele fecha (com erros, fica aberto para mostrá-los)
		if (await finishRun(null)) setTimeout(PAD_BRIDGE.closePanel, 900);
	}

	async function finishRun(message) {
		var run = state.run;
		var ok = run.items.filter(function (item) {
			return item.status === 'success';
		}).length;
		var failed = run.items.length - ok;

		run.finished = true;
		$('render-options').hidden = true;
		$('queue-footer').hidden = true;
		$('file-list').classList.remove('is-editing');
		$('queue-list-head').hidden = true;
		$('queue-note').hidden = true;
		$('run-footer').hidden = false;
		setPickerLocked(false);
		renderTree(); // o template entra nos recentes

		var scriptOk = true;

		try {
			var res = await call('runEnd', {});

			if (res.script) notify('success', 'Script do template executado: ' + res.script);
		} catch (err) {
			scriptOk = false;
			notify('error', err.message);
		}

		var summary = message || plural(ok, 'versão criada', 'versões criadas') + (failed ? ' · ' + plural(failed, 'erro', 'erros') : '');

		setProgress(run.total, run.total, run.queued ? 'Fila de render criada' : 'Concluído');
		setStage('concluído', null, summary);

		// o botão que tinha o foco (Preencher) saiu da tela: o foco vai para o passo seguinte, e o Enter já leva a um novo preenchimento
		if (!document.activeElement || document.activeElement === document.body || !document.activeElement.getClientRects().length) $('btn-again').focus();

		return scriptOk && failed === 0; // sem erros: o painel pode fechar
	}

	function newRun() {
		state.run = null;
		clearNotices();
		setPickerLocked(false);
		showTemplate(state.info);
		updateInputCount();
	}

	async function openOutputs() {
		var info = state.info;
		var paths = (state.run && state.run.outputPath.length ? state.run.outputPath : info && info.config && info.config.outputPath) || [];

		if (!paths.length) return notify('warning', 'Esse template não define uma pasta de output.');

		try {
			var res = await call('openOutputs', { paths: paths, atracao: info && info.config && info.config.atracao ? info.config.atracao.name : '' });

			res.missing.forEach(function (path) {
				notify('error', '#PAD_019 - output não pode ser acessado: ' + path);
			});
		} catch (err) {
			notify('error', err.message);
		}
	}

	/* =========================================================
	   Menu e eventos
	   ========================================================= */

	// Com um template selecionado, abre a pasta dele; sem seleção, a pasta de templates da produção.
	async function openTemplatesFolder() {
		var path = state.selected && state.info ? state.info.folder : state.templatesPath;

		if (!path) return;

		try {
			await call('openFolder', { path: path });
		} catch (err) {
			pickerMessage('error', err.message);
		}
	}

	async function refreshTree() {
		pickerMessage();
		await loadTree(true);
	}

	// revisar a fila (a ordem e o que fica de fora; o preset é o do rodapé) antes de criar: desligado por padrão (neste
	// computador)
	function reviewQueue() {
		return store.get('reviewQueue') === '1';
	}

	function paintReviewItem() {
		var item = document.querySelector('#app-menu [data-action="review-queue"]');

		if (item) item.textContent = (reviewQueue() ? '✓ ' : '') + 'Revisar a fila antes de criar';
	}

	async function menuAction(action) {
		if (action === 'review-queue') {
			store.set('reviewQueue', reviewQueue() ? '0' : '1');
			paintReviewItem();
			updateInputCount();
			notify('success', reviewQueue() ? 'a fila aparece para revisar antes de ser criada.' : 'o Preencher já põe na fila, com o preset do rodapé.');
		}
		if (action === 'refresh') await refreshTree();
		if (action === 'open-templates') await openTemplatesFolder();
		if (action === 'docs') PAD_BRIDGE.openUrl(DOCS_URL);
		if (action === 'config') PAD_BRIDGE.openPanel(CONFIG_PANEL_ID);
		if (action === 'reload') location.reload();
	}

	/* =========================================================
	   Desfazer / refazer no texto do input. O histórico nativo do
	   navegador se perde quando o painel troca o texto por código
	   (exemplo do template, limpeza de linhas vazias), então o
	   painel guarda o seu: Cmd/Ctrl+Z desfaz, Cmd/Ctrl+Shift+Z ou
	   Ctrl+Y refaz. Digitação contínua vira um passo só.
	   ========================================================= */

	var INPUT_HISTORY_MAX = 200;
	var INPUT_BURST_MS = 700;
	var inputHistory = { undo: [], redo: [], last: null, burst: null };

	function inputSnapshot(input) {
		return { value: input.value, start: input.selectionStart, end: input.selectionEnd };
	}

	function pushUndo(snapshot) {
		var top = inputHistory.undo[inputHistory.undo.length - 1];

		if (top && top.value === snapshot.value) return;

		inputHistory.undo.push(snapshot);
		if (inputHistory.undo.length > INPUT_HISTORY_MAX) inputHistory.undo.shift();
		inputHistory.redo = [];
	}

	function endBurst() {
		clearTimeout(inputHistory.burst);
		inputHistory.burst = null;
	}

	// troca o texto por código sem perder o que havia antes (entra no histórico)
	function setInputValue(value) {
		var input = $('input');

		if (input.value === value) return;

		endBurst();
		if (input.value !== '') pushUndo(inputSnapshot(input));
		input.value = value;
		inputHistory.last = inputSnapshot(input);
	}

	function restoreInput(input, snapshot) {
		input.value = snapshot.value;
		input.setSelectionRange(snapshot.start, snapshot.end);
		inputHistory.last = snapshot;
		updateInputCount();
	}

	function bindInputHistory(input) {
		inputHistory.last = inputSnapshot(input);

		input.addEventListener('input', function (e) {
			var big = /^(insertFromPaste|insertFromDrop|deleteByCut|historyUndo|historyRedo)$/.test(e.inputType || '') || Math.abs(input.value.length - inputHistory.last.value.length) > 1;

			// o estado de antes entra no histórico no começo de cada sequência de digitação e a cada mudança grande
			if (big || !inputHistory.burst) pushUndo(inputHistory.last);

			// o que for digitado logo em seguida entra no mesmo passo (ex: digitar por cima de uma seleção)
			endBurst();
			inputHistory.burst = setTimeout(endBurst, INPUT_BURST_MS);

			inputHistory.last = inputSnapshot(input);
		});

		// a posição do cursor também volta ao desfazer
		['keyup', 'mouseup', 'select'].forEach(function (type) {
			input.addEventListener(type, function () {
				if (inputHistory.last && inputHistory.last.value === input.value) inputHistory.last = inputSnapshot(input);
			});
		});

		input.addEventListener('keydown', function (e) {
			if (!PAD_KEYS.isMod(e)) return;

			var key = e.key.toLowerCase();
			var redo = (key === 'z' && e.shiftKey) || (key === 'y' && !PAD_KEYS.mac);

			if (key !== 'z' && !redo) return;

			e.preventDefault();
			endBurst();

			var from = redo ? inputHistory.redo : inputHistory.undo;
			var to = redo ? inputHistory.undo : inputHistory.redo;

			if (!from.length) return;

			to.push(inputSnapshot(input));
			restoreInput(input, from.pop());
		});
	}

	// a busca: o campo, as setas pela lista e os atalhos
	function bindSearch() {
		var search = $('search');
		var filtrar = PAD_UTIL.depoisDeDigitar(renderTree);

		filtrar.guard($('tree'), search, function (node) {
			var item = node.closest('.tree-item');

			return item && $('tree').querySelector('.tree-item[data-section="' + item.dataset.section + '"][data-uri="' + CSS.escape(item.dataset.uri) + '"]>.tree-row');
		});

		search.addEventListener('input', function () {
			state.query = search.value;
			if (search.value) state.pedidoAtracao = '';
			$('search-clear').hidden = search.value === '';
			filtrar();
			if (!search.value) filtrar.now(); // limpou: a lista inteira volta na hora
		});

		search.addEventListener('keydown', function (e) {
			if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'Tab') filtrar.now();

			if (e.key === 'Escape' && search.value) {
				search.value = '';
				search.dispatchEvent(new Event('input'));
			}

			if (e.key === 'Enter' && state.tree) {
				var query = searchText(state.query);
				var first = firstTemplate(query ? filterTree(state.tree, query) : state.tree);

				if (first) selectTemplate(first, { focusInput: true });
			}
		});

		PAD_KEYS.listNav({
			root: $('tree'),
			items: '.tree-row',
			search: search,
			typeToSearch: true,
			// ← fecha a pasta (ou volta para a pasta do item); → abre a pasta (ou entra nela)
			onLeft: function (row) {
				var li = row.parentNode;

				if (li.classList.contains('tree-folder') && li.classList.contains('is-open')) {
					row.click();
					return true;
				}

				var parent = li.parentNode.closest('.tree-folder');

				if (parent) PAD_KEYS.focusItem(parent.firstElementChild);

				return !!parent;
			},
			onRight: function (row) {
				var li = row.parentNode;

				if (!li.classList.contains('tree-folder')) return false;
				if (!li.classList.contains('is-open')) row.click();
				else PAD_KEYS.focusItem(li.querySelector('.tree-children .tree-row'));

				return true;
			}
		});

		PAD_KEYS.shortcuts({
			find: function () {
				if (!runIsOpen()) PAD_KEYS.focusSearch(search);
			}
		});

		// a janela abre pronta para buscar: o foco na busca. e, com o foco em lugar nenhum (depois de um clique no
		// fundo, por exemplo), digitar leva a letra para a busca e ↓ vai para o primeiro item da lista
		setTimeout(function () {
			if (document.activeElement === document.body && !state.selected) search.focus();
		}, 60);
		document.addEventListener('keydown', function (e) {
			if (document.activeElement !== document.body || e.defaultPrevented || runIsOpen()) return;
			if (PAD_KEYS.isMod(e) || e.altKey) return;

			if (e.key === 'ArrowDown') {
				var first = Array.prototype.filter.call($('tree').querySelectorAll('.tree-row'), function (row) {
					return row.getClientRects().length;
				})[0];

				if (first) {
					e.preventDefault();
					PAD_KEYS.focusItem(first);
				}
			} else if (e.key.length === 1 && e.key !== ' ') {
				search.focus(); // o foco muda antes de a letra entrar: ela cai na busca
			}
		});

		$('search-clear').addEventListener('click', function () {
			search.value = '';
			search.dispatchEvent(new Event('input'));
			search.focus();
		});
	}

	// clicar fora de um template (fundo da lista ou da coluna) ou apertar Esc desmarca
	function bindDeselect() {
		var search = $('search');

		function deselectFromUi() {
			if (!state.selected || runIsOpen() || state.busy || !leaveEditor()) return;

			deselectTemplate();
		}

		document.querySelector('.upload-side').addEventListener('click', function (e) {
			if (e.target.closest('.tree-row, .tree-star, .picker-search, .picker-footer, .picker-state')) return;

			deselectFromUi();
		});

		document.addEventListener('keydown', function (e) {
			if (e.key !== 'Escape' || e.defaultPrevented) return; // o Esc do texto só volta para a lista

			var active = document.activeElement;

			if (active === search && search.value) return; // o Esc da busca só limpa o texto
			if (active && active.tagName === 'TEXTAREA') return;
			if (active && active.closest && active.closest('#view-config')) return;
			if ($('app-menu').hasAttribute('open')) return;

			deselectFromUi();
		});
	}

	// os botões da lista de templates: ler de novo, abrir a pasta e importar
	function bindTemplatesButtons() {
		$('btn-refresh').addEventListener('click', refreshTree);
		$('btn-open-templates').addEventListener('click', openTemplatesFolder);

		$('btn-import').addEventListener('click', function () {
			importTemplate();
		});
		$('btn-import-readonly').addEventListener('click', function () {
			importTemplate();
		});
	}

	// o texto das versões
	function bindInput() {
		var input = $('input');

		bindInputHistory(input);
		input.addEventListener('input', updateInputCount);
		input.addEventListener('focus', function () {
			if (input.value === state.example) input.select();
		});
		input.addEventListener('change', function () {
			var clean = input.value.replace(/[\n\r]{3,}/g, '\n\n');

			if (clean !== input.value) setInputValue(clean);
			updateInputCount();
		});
		input.addEventListener('keydown', function (e) {
			if (e.key === 'Enter' && PAD_KEYS.isMod(e)) startFill();

			// Esc no texto volta para o template na lista (outro Esc desmarca)
			if (e.key === 'Escape') {
				var row = selectedRow();

				if (row) {
					e.preventDefault();
					PAD_KEYS.focusItem(row);
				}
			}
		});
	}

	// preencher, o output e a fila de render
	function bindPreencher() {
		$('btn-edit-config').addEventListener('click', openEditor);
		$('btn-fill').addEventListener('click', function () {
			startFill();
		});

		$('btn-output').addEventListener('click', openOutputs);
		$('btn-output-run').addEventListener('click', openOutputs);
		$('btn-queue').addEventListener('click', createQueue);
		$('btn-queue').title = $('btn-fill').title = PAD_KEYS.modLabel + '+Enter'; // o atalho com o nome do sistema
		// o mesmo atalho do Preencher segue o fluxo: Ctrl/Cmd+Enter na etapa da fila cria a fila de render
		document.addEventListener('keydown', function (e) {
			if (e.key !== 'Enter' || !PAD_KEYS.isMod(e) || e.defaultPrevented) return;

			var btn = $('btn-queue');

			if (btn.getClientRects().length && !btn.disabled && !$('queue-footer').hidden) {
				e.preventDefault();
				createQueue();
			}
		});
		$('btn-undo-fill').addEventListener('click', undoFill);
		// concluir sem fila: sem erros, o painel também fecha
		$('btn-skip-queue').addEventListener('click', async function () {
			$('render-options').hidden = true;
			$('queue-footer').hidden = true;

			if (await finishRun(null)) setTimeout(PAD_BRIDGE.closePanel, 900);
		});
		$('btn-again').addEventListener('click', newRun);
	}

	// o menu ⋯
	function bindMenu() {
		var menu = $('app-menu');

		paintReviewItem();
		menu.addEventListener('click', function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');
			menuAction(btn.dataset.action);
		});

		document.addEventListener('click', function (e) {
			if (!menu.contains(e.target)) menu.removeAttribute('open');
		});

		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape') menu.removeAttribute('open');
		});
	}

	function bindEvents() {
		bindPreviewScrub();
		bindSearch();
		bindDeselect();
		bindTemplatesButtons();
		bindInput();
		bindPreencher();
		bindMenu();
	}

	/* =========================================================
	   O pedido da janela PROMeiro · produções (jmbillard/TEXTAO#149)
	   ========================================================= */

	// Preencher templates, na janela PROMeiro: ela pega a Produção e pede (pelo host, promeiro-pedido-templates.json)
	// os templates da atração: a lista mostra os que têm a atração no config (com um preenchimento em curso, nada muda)
	var PEDIDO_TTL = 60000; // o pedido mais velho que isso não vale ao abrir a janela
	var pedidoVisto = 0;

	async function watchPedido(initial) {
		if (document.hidden && !initial) return;

		var req;

		try {
			req = await PAD_BRIDGE.pedido('templates');
		} catch (err) {
			return;
		}

		if (!req.stamp || req.stamp <= pedidoVisto) return;
		pedidoVisto = req.stamp;
		if (initial && req.now - req.stamp > PEDIDO_TTL) return;

		var query = String((req.dados && (req.dados.atr || req.dados.claq)) || '').trim();
		var search = $('search');

		if (!query || runIsOpen()) return;

		// a atração não vai para a busca, que só olha o nome dos templates e das pastas (#65)
		state.pedidoAtracao = query;
		search.value = '';
		search.dispatchEvent(new Event('input'));
	}

	/* =========================================================
	   Início
	   ========================================================= */

	async function init() {
		// a janela abre larga (as duas colunas, sem mudar de tamanho depois) e alta (o tamanho do manifest só muda reinstalando)
		if (PAD_BRIDGE.inCep()) {
			var openH = Math.max(window.innerHeight, Math.min(OPEN_HEIGHT, (screen.availHeight || OPEN_HEIGHT) - 60));
			if (window.innerWidth < EXPANDED_WIDTH - 4 || window.innerHeight < openH - 4) PAD_BRIDGE.resizeWindow(Math.max(window.innerWidth, EXPANDED_WIDTH), openH);
		}

		bindEvents();
		bindPresetSelect();
		loadPresetList();
		// o ícone de cada produção (o da biblioteca de ícones, escolhido na configuração) dentro do seletor
		PAD_DROPDOWN.enhance($('production'), function (value) {
			var prod = state.productions.filter(function (p) {
				return p.name === value;
			})[0];

			if (!prod || !prod.icon) return '';

			// o ícone de antes (a imagem PNG da configuração antiga, gravada como texto): a imagem, como na configuração
			if (/^['"]/.test(prod.icon)) {
				var src = PAD_UTIL.decodeIcon(prod.icon);

				return src ? '<img class="dropdown-img" src="' + src + '" alt="">' : '';
			}

			return PAD_UTIL.iconMarkup(prod.icon);
		});
		$('production').addEventListener('change', onProductionChange);

		setTimeout(function () {
			document.body.classList.add('motion-ready');
		}, 0);

		try {
			await call('ping');
		} catch (err) {
			state.treeStatus = 'error';
			renderTree();
		}

		if (state.treeStatus !== 'error') await loadProductions();

		var production = PAD_UTIL.vigiar(watchProduction, 2000);

		PAD_UTIL.vigiar(signalRun, 60000);

		window.addEventListener('focus', function () {
			production();
		});

		// o pedido da janela PROMeiro · produções (Preencher templates): ao abrir, de tempos em tempos e ao voltar à frente
		var pedido = PAD_UTIL.vigiar(watchPedido, 1000);

		pedido(true);
		window.addEventListener('focus', function () {
			pedido();
		});
		window.addEventListener('resize', syncCardThumb); // a miniatura da lista acompanha a largura dos cartões
	}

	init();
})();
