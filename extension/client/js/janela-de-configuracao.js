/*

---------------------------------------------------------------
> a janela de configuração (O PRODUTOR)
---------------------------------------------------------------

Edita o 'O_PADEIRO_GLOBAL_config.json' compartilhado pela equipe (as produções: nome do menu, ícone de 24 x 24 px,
opcional, e pasta de templates; e as outras seções) e a configuração deste computador. A página continua a
productions.html: cada computador instalado abre a página por esse nome.
Salvar manda só as seções que mudaram e junta com o que outra pessoa salvou depois da leitura (js/configuracao/juntar.js).

Este arquivo é o centro da janela: o estado, as utilidades, ler, salvar e começar. Cada aba fica num arquivo de
js/configuracao/, carregado depois deste, e se registra em C.registrarAba (as seções da equipe que edita: como lê e
como grava; e o bind). O que um arquivo usa de outro passa pelo C (window.PAD_JANELA_DE_CONFIGURACAO).

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO = {}; // o que as abas (js/configuracao/) usam daqui e umas das outras
	var call = PAD_BRIDGE.call;

	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/producoes.md';
	var ICON_SIZE = 24; // ícone da produção: 24 x 24 px

	var state = {
		rows: [], // { id, name, icon, path, exists: null | true | false, error }
		nextId: 1,
		stamp: 0,
		saving: false,
		registroDeUso: { mode: 'webhook', webhook: '' }, // onde cada preenchimento é registrado
		drives: { drives: [], shares: [], defaultServer: '' }, // mapa de drives da rede (aba REDE)
		rename: { formatos: [], fixed: [], removeSpecial: true, textCase: 'upperCase', separator: ' - ' }, // aba RENOMEAR; termos editados como texto
		organize: { folders: [], renderComments: '', editComments: '', autoComment: '', dataExtensions: '', commentSubfolders: true, fileTags: '' }, // aba ORGANIZAR (folders: { name, parent, contents })
		search: { url: '', caminhosFixos: [] }, // aba BUSCAR: o webhook da busca e os caminhos fixos [{ name, path }]
		links: [], // aba LINKS: [{ name, url, icon }] (icon vazio = favicon do site)
		tiposDeProjeto: { tipos: [] }, // aba TIPOS DE PROJETO: os tipos da atração nova [{ name, path e output (com tokens), icon, categoria }]
		webhookDoProjeto: { url: '' }, // aba TELEMETRIA: o webhook do projeto (o registro dos projetos recentes e o cadastro da atração nova; vazio: nada é enviado)
		projetosRecentes: { ligado: true, leitura: '' }, // aba TELEMETRIA: ligar/desligar os projetos recentes e o endereço da leitura
		promeiro: { url: '' }, // aba BUSCAR: o endereço do PROMeiro (a seção 'promeiro'; vazio: nada fala com ele)
		coletar: { folders: [] }, // aba COLETAR (folders: { name, parent, contents })
		bar: { items: [], hidden: [] }, // aba LAYOUT: a ordem da barra ('divider' entre os grupos) e as escondidas
		appearance: null, // aba APARÊNCIA: o tema (a janela mostra a prévia enquanto edita)
		savedAppearance: null,
		// aparência e layout: os da equipe (rede) e os deste computador; state.appearance
		// e state.bar apontam para o que está sendo editado (o deste computador ou, em "editar a aparência e o layout da equipe", o da equipe)
		team: { appearance: null, bar: null },
		mine: { appearance: null, bar: null },
		editTeam: false,
		custom: { appearance: false, bar: false }, // a pessoa personalizou (senão, segue o da equipe)
		prefsSnapshot: '',
		linksDesteComputador: [], // aba LINKS: os deste computador (gravados à parte, fora do arquivo da rede)
		linksDesteComputadorSnapshot: '[]',
		desteComputador: { sigla: '', projects: '', outputs: '', render: { 'final': '', preview: '' }, productions: [], registroDeUsoLigado: true, localMode: false, fontsUpload: true, fontsCheck: true, search: { mode: 'webhook', folders: [], foldersOnly: true, daily: true } }, // aba DESTE COMPUTADOR
		fonts: { bank: '', copyToBank: true, copyToProject: true }, // aba FONTES (o banco de fontes da equipe)
		desteComputadorSnapshot: '',
		siglaDoLogin: '',
		tab: 'prods'
	};

	var REGISTRO_DE_USO_HINTS = {
		csvEquipe: 'cada preenchimento vira uma nova linha no “O_PADEIRO_log.csv” da equipe (um arquivo só, na mesma pasta da lista de produções).',
		webhook: 'cada preenchimento é enviado para este endereço (data, produção, template, quantidade, usuário, máquina, a atração do template, os dados do projeto: quadro, o que é, pasta, output, e a versão do Padeiro).',
		csv: 'cada preenchimento vira uma nova linha no “O_PADEIRO_log.csv” da produção (um arquivo só, na pasta de templates dela).',
		off: 'nada é registrado.'
	};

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

	// paths: os traços do desenho, ou o nome de um ícone da biblioteca (icons/)
	function svg(paths) {
		if (typeof paths === 'string') {
			var box = el('div');

			box.innerHTML = PAD_UTIL.iconMarkup(paths);

			return box.firstElementChild;
		}

		var node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

		node.setAttribute('viewBox', '0 0 24 24');

		paths.forEach(function (d) {
			var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

			path.setAttribute('d', d);
			node.appendChild(path);
		});

		return node;
	}

	var ICONS = {
		add: ['M12 5.5v13M5.5 12h13'],
		remove: ['M6 6l12 12M18 6 6 18'],
		folder: ['M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z']
	};

	function miniButton(icon, title, onClick) {
		var btn = el('button', 'mini-button');

		btn.type = 'button';
		btn.title = title;
		btn.setAttribute('aria-label', title);
		btn.appendChild(svg(ICONS[icon]));
		btn.addEventListener('click', onClick);

		return btn;
	}

	// A lixeira de uma linha (excluir a linha inteira): fica fora do campo, à direita da linha, para não parecer
	// que só apaga o texto. a lista montada de novo (já sem a linha) não repete a animação de entrada das linhas.
	var DEL_ROWS = '.prod-row, .drive-row, .link-row, .rename-row, .index-row';
	var REMOVE_OPTS = { exclusive: true, skipEnter: true };

	function rowDelete(title, onClick) {
		var btn = PAD_UTIL.trashButton(title, function () {
			PAD_UTIL.removeRow(btn.closest(DEL_ROWS), onClick, REMOVE_OPTS);
		});

		return btn;
	}

	// os campos criam a lixeira junto (a ordem dos argumentos não muda); quando a linha entra na página, ela vai
	// para o fim da linha, fora do campo
	function liftDeletes(root) {
		if (!root.querySelectorAll) return;

		Array.prototype.forEach.call(root.querySelectorAll('.row-del'), function (btn) {
			var row = btn.closest(DEL_ROWS);

			if (!row || btn.parentElement === row) return;

			row.classList.add('has-del');
			row.appendChild(btn);
		});
	}

	function toast(kind, text, ms) {
		PAD_UTIL.toast($('toast'), 'toast', kind, text, ms);
	}

	/* =========================================================
	   Ícones (PNG 24 x 24 guardado como literal de string binária,
	   o formato da lista compartilhada)
	   ========================================================= */

	function bytesToLiteral(bytes) {
		var out = "'";

		for (var i = 0; i < bytes.length; i++) {
			var b = bytes[i];
			var hex = (b < 16 ? '0' : '') + b.toString(16).toUpperCase();

			if (b === 39) out += "\\'";
			else if (b === 92) out += '\\\\';
			else if (b === 10) out += '\\n';
			else if (b === 13) out += '\\r';
			else if (b === 9) out += '\\t';
			else if (b < 32) out += '\\x' + hex;
			else if (b < 127) out += String.fromCharCode(b);
			else out += '\\u00' + hex;
		}

		return out + "'";
	}

	function canvasToLiteral(canvas) {
		var base64 = canvas.toDataURL('image/png').split(',')[1];
		var raw = atob(base64);
		var bytes = new Uint8Array(raw.length);

		for (var i = 0; i < raw.length; i++) {
			bytes[i] = raw.charCodeAt(i);
		}

		return bytesToLiteral(bytes);
	}

	// Ícone padrão: o pão do logo, só o contorno, esmaecido (aparece bem na barra clara e na escura).
	function defaultIcon() {
		var canvas = document.createElement('canvas');
		var scale = 0.62; // o pão do logo ocupa 34 x 24 de 48 x 32

		canvas.width = canvas.height = ICON_SIZE;

		var ctx = canvas.getContext('2d');

		ctx.setTransform(scale, 0, 0, scale, 12 - 24 * scale, 12 - 17 * scale);
		ctx.strokeStyle = 'rgba(138,148,166,0.8)';
		ctx.lineWidth = 1.5 / scale;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.stroke(new Path2D('M7 24C7 12.6 14.6 5 24 5s17 7.6 17 19v3a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z'));
		ctx.stroke(new Path2D('M7.6 23.2h32.8'));
		ctx.stroke(new Path2D('m18.2 10.8 1.4 4.2M23.4 9.4l1.3 4.6M28.6 10.8l1.4 4.2'));

		return canvasToLiteral(canvas);
	}

	// Imagem escolhida pelo designer → PNG 24 x 24 (recorte central, sem distorcer).
	// 'logo': a imagem inteira, sem cortar, dentro de 96 x 72 px (a logo da barra), com fundo transparente
	function imageFileToIcon(path, logo) {
		return new Promise(function (resolve, reject) {
			var base64 = PAD_BRIDGE.readFileBase64(path);

			if (!base64) return reject(new Error('não foi possível ler a imagem.'));

			var mime = /\.jpe?g$/i.test(path) ? 'image/jpeg' : 'image/png';
			var img = new Image();

			img.onload = function () {
				var canvas = document.createElement('canvas');
				var side = Math.min(img.width, img.height);

				if (logo) {
					var scale = Math.min(96 / img.width, 72 / img.height, 1);

					canvas.width = Math.max(1, Math.round(img.width * scale));
					canvas.height = Math.max(1, Math.round(img.height * scale));
					canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
					return resolve(canvasToLiteral(canvas));
				}

				canvas.width = canvas.height = ICON_SIZE;
				canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, ICON_SIZE, ICON_SIZE);
				resolve(canvasToLiteral(canvas));
			};
			img.onerror = function () {
				reject(new Error('a imagem não pôde ser aberta.'));
			};
			img.src = 'data:' + mime + ';base64,' + base64;
		});
	}

	/* ---------- o registro das abas ---------- */

	// as seções da configuração da equipe, na ordem da leitura (a chave é a da resposta do host e da gravação)
	var SECOES_DA_EQUIPE = ['registroDeUso', 'drives', 'rename', 'organize', 'search', 'links', 'tiposDeProjeto', 'webhookDoProjeto', 'projetosRecentes', 'promeiro', 'coletar', 'bar', 'appearance', 'fonts'];
	var secoes = {};
	var binds = [];

	// cada arquivo de js/configuracao/ registra a aba dele: as seções da equipe que ela edita ({ chave: { set, forSave } }:
	// como lê a resposta do host e como grava) e o bind, que liga os campos ao abrir a janela
	function registrarAba(aba) {
		Object.assign(secoes, aba.secoes || {});
		if (aba.bind) binds.push(aba.bind);
	}

	// os campos da configuração da equipe na janela: a lista de produções (sem aba registrada) e as seções
	var CAMPOS = ['productions'].concat(SECOES_DA_EQUIPE);

	function valorDoCampo(campo) {
		return campo === 'productions' ? C.listForSave() : secoes[campo].forSave();
	}

	// mostra o valor no lugar do que está na tela
	function porNoCampo(campo, valor) {
		if (campo !== 'productions') return secoes[campo].set(valor);

		state.rows = valor.map(C.newRow);
		C.render();
		C.checkFolders(state.rows);
	}

	// os links pessoais têm o próprio estado salvo (não dependem da lista da rede)
	// as preferências deste computador: null = igual às da equipe (a pessoa não personalizou)
	function prefsForSave() {
		var m = state.mine;
		var t = state.team;

		return {
			appearance: state.custom.appearance && m.appearance ? Object.assign({}, m.appearance) : null,
			bar: state.custom.bar && m.bar ? C.barForSave(m.bar) : null
		};
	}

	// uma mudança feita nas deste computador (não nas da equipe) personaliza a aparência / a barra
	function markCustom() {
		var m = state.mine;
		var t = state.team;

		if (state.editTeam || !m.appearance) return;
		if (JSON.stringify(m.appearance) !== JSON.stringify(t.appearance)) state.custom.appearance = true;
		if (JSON.stringify(C.barForSave(m.bar)) !== JSON.stringify(C.barForSave(t.bar))) state.custom.bar = true;
	}

	function desteComputadorForSave() {
		var m = state.desteComputador;

		var productions = m.productions.map(function (p) {
			return { name: p.name.trim(), path: p.path.trim() };
		}).filter(function (p) {
			return p.name || p.path;
		});

		var search = {
			mode: m.search.mode,
			folders: m.search.folders.map(function (f) {
				return f.trim();
			}).filter(Boolean),
			foldersOnly: m.search.foldersOnly,
			daily: m.search.daily
		};

		return { sigla: m.sigla.trim().toUpperCase(), projects: m.projects.trim(), outputs: m.outputs.trim(), render: { 'final': m.render['final'], preview: m.render.preview }, productions: productions, registroDeUsoLigado: !!m.registroDeUsoLigado, localMode: !!m.localMode, search: search, fontsUpload: m.fontsUpload !== false, fontsCheck: m.fontsCheck !== false, lists: { recents: m.lists.recents, newDays: m.lists.newDays } };
	}

	function desteComputadorDirty() {
		return JSON.stringify(C.linksDesteComputadorForSave()) !== state.linksDesteComputadorSnapshot || JSON.stringify(prefsForSave()) !== state.prefsSnapshot || (state.desteComputadorSnapshot !== '' && JSON.stringify(desteComputadorForSave()) !== state.desteComputadorSnapshot);
	}

	// o que é deste computador (designer, presets, links, aparência e layout deste computador) salva sozinho, um
	// instante depois da última mudança, separado da equipe: um erro numa aba da equipe não segura o ajuste pessoal.
	// um erro aqui (um campo ainda pela metade) fica calado: o ponto no disquete continua e o Salvar diz o que é
	var AUTOSAVE_MS = 900;

	function autosaveDesteComputador() {
		clearTimeout(state.autosaveTimer);
		state.autosaveTimer = setTimeout(async function () {
			if (state.saving || !desteComputadorDirty()) return;

			state.autosaving = true;

			try {
				await C.saveDesteComputador();
			} catch (err) { }

			state.autosaving = false;
			updateDirty();
		}, AUTOSAVE_MS);
	}

	function updateDirty() {
		markCustom();

		if (desteComputadorDirty() && !state.autosaving) autosaveDesteComputador();

		var dirty = C.camposMudados().length > 0 || desteComputadorDirty();

		C.guardarLogo();

		$('btn-save').classList.toggle('is-dirty', dirty); // o disquete ganha um ponto com alterações não salvas
		C.renderScope();

		return dirty;
	}

	/* =========================================================
	   Carregar / salvar
	   ========================================================= */

	// descartar (true): a pessoa mandou recarregar por cima do que não salvou. sem ele, o que está por salvar vira rascunho
	async function load(descartar) {
		// ler no meio de um salvar misturaria a resposta dele com a leitura: espera ele acabar
		if (state.saving) {
			return setTimeout(function () {
				load(descartar);
			}, 200);
		}

		state.loading = true;

		try {
			await lerConfiguracao(descartar === true);
		} finally {
			state.loading = false;
		}
	}

	async function lerConfiguracao(descartar) {
		var foto = descartar && state.base ? C.fotoDaTela() : null;
		var prefs = foto ? JSON.stringify(prefsForSave()) : state.prefsSnapshot;

		C.loadLinksDesteComputador(); // os pessoais não dependem da rede
		$('list').classList.remove('is-settled'); // ao ler a lista, as linhas entram animadas de novo

		try {
			var res = await call('configuracaoDaEquipe', {});

			C.manterFoco(function () {
				C.sairDoCampo();
				mostrarConfiguracao(res, foto, prefs);
			});
		} catch (err) {
			C.soltarRascunho();
			state.rows = [];
			C.guardarBases(null);
			C.setAvailable(false);
			C.showFileInfo({ configPath: '', shared: false });
			C.showUnavailable(err.message);
			return;
		}

		if (!res.shared) return;

		C.manterFoco(C.render);
		updateDirty();
		C.checkFolders(state.rows);
	}

	// a resposta do host na janela. foto: a tela no clique de recarregar (descartar); o que foi digitado enquanto ele
	// respondia fica na tela, com a base de antes. sem a rede, recarregar não descarta: o que não foi salvo fica no rascunho
	function mostrarConfiguracao(res, foto, prefs) {
		var leu = res.shared && !res.error && (!res.fromCopy || res.localForced);
		var digitados = foto && leu ? C.mudadosDesde(foto) : [];
		var ficou = false;

		if (foto && leu) C.descartarDaJanela();
		else ficou = C.soltarRascunho();

		C.showFileInfo(res);

		if (!res.shared) {
			state.rows = [];
			C.guardarBases(null);
			C.setAvailable(false);
			updateDirty();
			C.showUnavailable(res.error || '');
			return;
		}

		C.setAvailable(true);
		SECOES_DA_EQUIPE.forEach(function (chave) {
			if (digitados.indexOf(chave) < 0) secoes[chave].set(res[chave]);
		});
		// a aparência e o layout deste computador, mudados e não salvos (no descartar: mudados durante a leitura), ficam
		if (!prefs || JSON.stringify(prefsForSave()) === prefs) C.setPersonalizadas(res.personalizadas);
		else C.activatePrefs();
		state.stamp = res.stamp;
		if (digitados.indexOf('productions') < 0) state.rows = res.productions.map(C.newRow);
		C.guardarBases(res, digitados);
		C.abrirRascunho(res);
		state.fromCopy = !!res.fromCopy;
		C.renderDesteComputador();

		var rascunho = ficou ? ' o rascunho ficou neste computador.' : '';

		if (res.error) toast('error', res.error + rascunho);
		else if (res.fromCopy && !res.localForced) toast('error', 'sem a rede: o padeiro entrou no modo local (a configuração da equipe é a cópia deste computador, só para ler).' + rascunho);
	}

	// a lista de produções pela regra; cada linha com problema fica marcada: ela sozinha (nome e pasta) ou depois da
	// primeira com o mesmo nome (nome repetido)
	function validarProducoes() {
		var list = C.listForSave();
		var message = C.validarSecao('producoes', list);
		var changed = false;

		state.rows.forEach(function (row, i) {
			var key = list[i].name.toUpperCase();
			var antes = list.slice(0, i).filter(function (r) {
				return key !== '' && r.name.toUpperCase() === key;
			});

			var error = !!C.validarSecao('producoes', antes.slice(0, 1).concat([list[i]]));

			changed = changed || error !== row.error;
			row.error = error;
		});

		if (changed) C.manterFoco(C.render);

		return message ? [message] : [];
	}

	// porCima: a pessoa confirmou gravar as seções em conflito por cima da rede (o clique e o atalho não passam true)
	async function save(porCima) {
		if (state.saving || state.loading) return;

		// só os links pessoais mudaram (ou a lista da rede está inacessível): grava só eles, no computador
		if (!state.available || !C.camposMudados().length) {
			if (!desteComputadorDirty()) {
				if (!state.available) return;

				return toast(null, 'nada a salvar.');
			} else {
				try {
					await C.saveDesteComputador();
					updateDirty();
					toast('success', 'salvo: deste computador.');
				} catch (err) {
					C.showErrorTab(err.message, 'computador');
					toast('error', err.message);
				}

				return;
			}
		}

		var problems = validarProducoes();

		if (problems.length) return toast('error', problems[0]);

		var registroProblem = C.validarSecao('registroDeUso', secoes.registroDeUso.forSave(), 'registro-de-uso-webhook');

		if (registroProblem) {
			C.showTab('telemetry');
			$('registro-de-uso-webhook').focus();
			return toast('error', registroProblem);
		}

		var webhookProblem = C.validateWebhookDoProjeto();

		if (webhookProblem) {
			C.showTab('telemetry');
			$(webhookProblem.input).focus();
			return toast('error', webhookProblem.message);
		}

		var promeiroProblem = C.validarSecao('promeiro', secoes.promeiro.forSave(), 'search-promeiro');

		if (promeiroProblem) {
			C.showTab('search');
			$('search-promeiro').focus();
			return toast('error', promeiroProblem);
		}

		var partes = C.camposParaSalvar(porCima === true);

		// só há seções em conflito: gravar por cima do que está na rede pede a confirmação
		if (!Object.keys(partes.secoes).length) {
			C.mostrarAbaDe(partes.faltam);
			return confirmar('gravar por cima ' + C.versaoDoConflito(), 'Confirmar: gravar ' + C.nomesDasAbas(partes.faltam) + ' por cima do que está na rede. salve de novo para confirmar, ou recarregue para ficar com a da rede.', function () {
				save(true);
			});
		}

		state.saving = true;
		$('btn-save').disabled = true;
		$('btn-save').classList.add('is-busy');

		try {
			var res = await call('saveConfiguracaoDaEquipe', { secoes: partes.secoes, base: partes.base });

			state.stamp = res.stamp;
			C.aplicarSalvo(res, partes.enviados);
			C.guardarRascunho(); // o que foi salvo sai do rascunho na hora
			updateDirty();

			var mine = false;

			try {
				mine = await C.saveDesteComputador();
			} catch (err) {
				C.showErrorTab(err.message, 'computador');
				toast('error', err.message);
				return;
			}

			updateDirty();

			var faltam = Object.keys(state.conflitos);
			var naRede = res.gravadas.length > 0;

			// só um espaço a mais, ou a outra pessoa já tinha salvado o mesmo
			if (!faltam.length && !naRede && !mine) return toast(null, 'nada a salvar: a configuração já está assim na rede.');
			if (!faltam.length && !naRede) return toast('success', 'salvo: deste computador.');
			if (!faltam.length) return toast('success', 'salvo: da equipe (na rede)' + (mine ? ' e deste computador' : '') + '. os painéis atualizam sozinhos.');

			// o que foi para a rede, e as abas em que as duas pessoas mudaram a mesma coisa
			var salvas = [C.nomesDasAbas(res.gravadas), mine ? 'deste computador' : ''].filter(Boolean).join(' e ');
			var nomes = C.nomesDasAbas(faltam);

			toast(salvas ? 'success' : null, (salvas ? 'salvo: ' + salvas + '. ' : '') + nomes + (/ e /.test(nomes) ? ' mudaram na rede e não foram salvas.' : ' mudou na rede e não foi salva.'));
		} catch (err) {
			// a gravação falhou (a rede, a pasta): o que a pessoa mudou continua na janela e, se coube, no rascunho
			var naoGravou = /^#PAD_(055|065|143|185)\b/.test(err.message);

			C.showErrorTab(err.message, 'equipe');
			toast('error', err.message + (naoGravou && C.guardarRascunho() ? ' o rascunho ficou neste computador.' : ''));
		} finally {
			state.saving = false;
			$('btn-save').disabled = false;
			$('btn-save').classList.remove('is-busy');
			updateDirty();
		}
	}

	// O que descarta algo pede um segundo clique (sem o confirm() nativo, pouco confiável no CEP). acao: o que está sendo
	// confirmado: o segundo clique de uma não confirma outra; nem o de um clique duplo
	var CONFIRMA_MS = 3500;
	var CLIQUE_DUPLO_MS = 350;
	var confirmando = { acao: '', em: 0 };

	function confirmar(acao, texto, fn) {
		var passou = Date.now() - confirmando.em;

		if (confirmando.acao === acao && passou < CONFIRMA_MS) {
			// a pausa recomeça: uma série de cliques (ou de Ctrl+S) seguidos nunca confirma
			if (passou < CLIQUE_DUPLO_MS) {
				confirmando.em = Date.now();
				return;
			}

			confirmando = { acao: '', em: 0 };
			return fn();
		}

		confirmando = { acao: acao, em: Date.now() };
		toast(null, texto);
	}

	function confirmDiscard(action) {
		if (!updateDirty()) return action();

		confirmar('recarregar', 'há alterações não salvas: clique de novo para descartar.', action);
	}

	// carregar a lista de produções de um arquivo (no formato do arquivo da equipe): só a lista, salva no disquete
	async function carregarLista() {
		var file = PAD_BRIDGE.pickFile('Carregar a lista de produções de um arquivo', ['json']);

		if (!file) return;

		try {
			var res = await call('readProducoesFile', { path: file });

			state.rows = res.productions.map(C.newRow);
			C.render();
			updateDirty();
			C.checkFolders(state.rows);
			toast('success', 'lista carregada do arquivo: ' + state.rows.length + ' produções. clique no disquete para salvar.');
		} catch (err) {
			toast('error', err.message);
		}
	}

	// salvar uma cópia da lista de produções num arquivo (no formato do arquivo da equipe)
	async function salvarCopia() {
		var problems = validarProducoes();

		if (problems.length) return toast('error', problems[0]);

		var file = PAD_BRIDGE.pickSaveFile('Salvar uma cópia da lista de produções', 'O_PADEIRO_GLOBAL_config.json', ['json']);

		if (!file) return;

		try {
			await call('writeProducoesFile', { path: file, productions: C.listForSave() });
			toast('success', 'cópia da lista salva: ' + file);
		} catch (err) {
			toast('error', err.message);
		}
	}

	// a configuração da equipe inteira, como está na rede, num arquivo no mesmo formato. o que não foi salvo não sai
	async function exportar() {
		var d = new Date();
		var two = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var file = PAD_BRIDGE.pickSaveFile('Exportar a configuração da equipe', 'O_PADEIRO_config_' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json', ['json']);

		if (!file) return;

		try {
			var res = await call('exportarConfiguracaoDaEquipe', { path: file });
			var text = 'configuração da equipe exportada: ' + String(res.path).replace(/^.*[\\\/]/, '') + '.';

			if (C.camposMudados().length) text += ' as alterações não salvas ficaram de fora.';
			if (res.tirados.length) text += ' saiu sem o que não serve: ' + res.tirados.join('; ') + '.';
			if (res.fora.length) text += ' ficou de fora o que o padeiro não conhece: ' + res.fora.join(', ') + '.';

			toast('success', text + ' leva os endereços dos webhooks: guarde só na rede da equipe.', res.tirados.length ? 20000 : 9000);
		} catch (err) {
			toast('error', err.message);
		}
	}

	function clearFilter() {
		$('filter').value = '';
		$('filter-clear').hidden = true;
		C.applyFilter();
	}

	function addRow() {
		clearFilter();

		var row = C.newRow({ name: '', icon: state.newIcon, templatesPath: '' });

		state.rows.push(row);
		C.render();
		updateDirty();
		row.nodes.name.focus();
		row.nodes.box.scrollIntoView({ block: 'nearest' });
	}

	/* =========================================================
	   Início
	   ========================================================= */

	function init() {
		state.newIcon = defaultIcon();

		// a lixeira das linhas sai do campo assim que a linha entra na página (ver liftDeletes)
		new MutationObserver(function (records) {
			records.forEach(function (r) {
				Array.prototype.forEach.call(r.addedNodes, function (n) {
					if (n.nodeType === 1) liftDeletes(n.parentElement || n);
				});
			});
		}).observe(document.body, { childList: true, subtree: true });

		// a janela não tem mais layout compacto (manifest: 940 × 880, o tamanho padrão; mínimo 940 × 700): quem já
		// tinha a janela menor ganha o tamanho padrão uma vez
		try {
			// pad.productions.size940: a chave antiga
			if (PAD_BRIDGE.inCep() && !localStorage.getItem('pad.configuracao.size940') && !localStorage.getItem('pad.productions.size940')) {
				localStorage.setItem('pad.configuracao.size940', '1');
				if (window.innerWidth < 940 || window.innerHeight < 880) PAD_BRIDGE.resizeWindow(Math.max(window.innerWidth, 940), Math.max(window.innerHeight, 880));
			}
		} catch (err) { }
		binds.forEach(function (bind) {
			bind();
		});

		C.decorateTabs();

		$('tabs').addEventListener('click', function (e) {
			var tab = e.target.closest('.tab');

			if (tab) C.showTab(tab.getAttribute('data-tab'));
		});

		// ↑ ↓ (e ← →, na fila estreita) andam pelas abas
		$('tabs').addEventListener('keydown', function (e) {
			var step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
			var tabs = Array.prototype.slice.call($('tabs').querySelectorAll('.tab'));
			var at = tabs.indexOf(document.activeElement);

			if (!step || at < 0) return;

			var next = tabs[(at + step + tabs.length) % tabs.length];

			e.preventDefault();
			C.showTab(next.getAttribute('data-tab'));
			next.focus();
		});
		C.showTab('prods');

		// a barra pode ter pedido uma aba (2 cliques numa ferramenta): ao abrir e enquanto a janela está aberta
		PAD_UTIL.vigiar(C.watchRequestedTab, 1000)(true);

		state.newBtn = $('btn-new'); // a lista é redesenhada: o botão é guardado e reposto no fim dela
		state.newBtn.addEventListener('click', addRow);
		$('btn-save').addEventListener('click', save);
		$('btn-carregar').addEventListener('click', function () {
			if (C.camposMudados().indexOf('productions') < 0) return carregarLista();

			confirmar('carregar', 'a lista tem alterações não salvas: clique de novo para trocar por outra.', carregarLista);
		});
		$('btn-salvar-copia').addEventListener('click', salvarCopia);
		PAD_UTIL.bindMenu($('app-menu'), DOCS_URL);
		$('menu-team').addEventListener('click', function () {
			C.setEditTeam(!state.editTeam);
		});

		$('menu-exportar').addEventListener('click', exportar);

		$('btn-reload').addEventListener('click', function () {
			confirmDiscard(function () {
				load(true);
			});
		});

		var filter = $('filter');

		filter.addEventListener('input', function () {
			$('filter-clear').hidden = filter.value === '';
			C.applyFilter();
		});
		filter.addEventListener('keydown', function (e) {
			if (e.key === 'Escape' && filter.value) {
				e.preventDefault();
				clearFilter();
			}

			// ↓ no filtro vai para o nome da primeira produção visível
			if (e.key === 'ArrowDown') {
				var first = $('list').querySelector('.prod-row:not([hidden]) input');

				if (first) {
					e.preventDefault();
					first.focus();
				}
			}
		});
		$('filter-clear').addEventListener('click', function () {
			clearFilter();
			filter.focus();
		});

		$('list').addEventListener('keydown', C.moveBetweenRows);

		// arrastar pelo puxador muda a ordem da lista (a ordem do menu na barra)
		PAD_SORT.enable($('list'), '.prod-row', function (from, to) {
			var moved = state.rows.splice(from, 1)[0];

			state.rows.splice(to, 0, moved);
			$('list').classList.add('is-settled'); // sem a animação de entrada ao redesenhar
			C.render();
			updateDirty();
		});

		$('btn-save').title = 'Salvar (' + PAD_KEYS.modLabel + '+S)';
		PAD_KEYS.shortcuts({
			save: save,
			find: function () {
				PAD_KEYS.focusSearch(filter);
			},
			escape: function () {
				if (!filter.value) return false;

				clearFilter();

				return true;
			}
		});

		// a rede voltou? ao voltar para o painel, tenta ler a lista compartilhada de novo
		window.addEventListener('focus', function () {
			if (state.available === false) load();
		});

		load();
	}


	Object.assign(C, {
		registrarAba: registrarAba,
		CAMPOS: CAMPOS,
		confirmar: confirmar,
		valorDoCampo: valorDoCampo,
		porNoCampo: porNoCampo,
		$: $,
		call: call,
		state: state,
		REGISTRO_DE_USO_HINTS: REGISTRO_DE_USO_HINTS,
		el: el,
		svg: svg,
		ICONS: ICONS,
		miniButton: miniButton,
		REMOVE_OPTS: REMOVE_OPTS,
		rowDelete: rowDelete,
		toast: toast,
		imageFileToIcon: imageFileToIcon,
		prefsForSave: prefsForSave,
		desteComputadorForSave: desteComputadorForSave,
		updateDirty: updateDirty,
		load: load
	});

	document.addEventListener('DOMContentLoaded', init); // as abas (js/configuracao/) carregam depois deste arquivo
})();
