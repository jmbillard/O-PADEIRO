/*

---------------------------------------------------------------
> COLETAR — as mídias do projeto e o estado de cada uma
---------------------------------------------------------------

O clique direito no coletar (barra). Uma linha por arquivo do projeto: a miniatura (imagem, o primeiro quadro
do vídeo ou da sequência; áudio e dados com o ícone do tipo), o nome, o tipo e os layers e, à direita, o
estado: ✓ na pasta do projeto · ↑ nas pastas de projetos · ↑ amarela fora delas · ✕ faltando · – fora da árvore
do coletar. clicar mostra o item no painel Project. Coletar copia para a estrutura do projeto (a seta sobe
enquanto copia); o triângulo resolve os arquivos faltando que estão
num volume não montado ou com outro sufixo (VFX-1 …): cata o caminho certo e religa.

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)
	var callComAvisos = PAD_BRIDGE.callComAvisos;
	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/README.md#coletar';
	var STATES = {
		ok: ['✓', 'na pasta do projeto'],
		net: ['↑', 'nas pastas de projetos, fora da pasta deste projeto: o coletar copia'],
		local: ['↑', 'fora das pastas de projetos (configuração > tipos de projeto): o coletar copia'],
		missing: ['!', 'o arquivo não existe'],
		skip: ['–', 'tipo fora da árvore do coletar (configuração > coletar)']
	};
	var KINDS = { videos: 'vídeo', imagens: 'imagem', sequencias: 'sequência', audio: 'áudio', dados: 'dados' };
	var ORDER = { missing: 0, local: 1, net: 2, skip: 3, ok: 4 };
	var IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
	var VIDEO_EXT = /\.(mp4|m4v|webm|mov)$/i;
	var FILE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>';
	var KIND_SVG = {
		videos: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M7.5 5v14M16.5 5v14" /></svg>',
		sequencias: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="13" height="11" rx="1.5" /><path d="M4 15V5.5A1.5 1.5 0 0 1 5.5 4H16" /></svg>',
		imagens: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m4.5 17.5 5-5 3.5 3.5 2.5-2.5 4 4" /></svg>',
		audio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></svg>',
		dados: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></svg>'
	};

	// finds: o resultado da última busca dos arquivos faltando ({ id: { to, how, more } } e os não achados), até
	// religar ou eles deixarem de faltar
	// filter: as situações que aparecem na lista (e que o Coletar e a busca dos faltando levam em conta). a janela
	// abre mostrando só o que precisa de atenção; o que já está no lugar fica escondido
	var goTip = ''; // a dica do atalho no botão principal (PAD_KEYS.primary)
	var state = { data: null, busy: false, key: '', rows: {}, finds: null, mig: null, filter: { missing: true, local: true, net: true, ok: false }, leituraFalhou: false, turn: 0, shown: 0 }; // turn: a última leitura pedida; shown: a que está na tela
	// o sinal de cada estado; o do arquivo que falta é o triângulo de atenção (um X pareceria "excluir")
	var WARN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.6a2 2 0 0 1 3.4 0l7.1 12.3a2 2 0 0 1-1.7 3H4.9a2 2 0 0 1-1.7-3z" /><path d="M12 9.5v4.2M12 16.9v.1" /></svg>';

	function mark(sign) {
		var node = el('i', null, sign === '!' ? '' : sign);

		if (sign === '!') node.innerHTML = WARN_SVG;

		return node;
	}

	var FILTERS = [['missing', 'nofile', '!', 'faltando', 'o arquivo não existe'], ['local', 'install', '↑', 'neste computador', 'fora da pasta do projeto, num disco deste computador (a Área de Trabalho, um disco externo)'], ['net', 'up', '↑', 'na rede', 'na rede (um servidor, uma letra ou um volume da rede), fora da pasta deste projeto'], ['ok', 'ok', '✓', 'no lugar', 'na pasta do projeto (ou de um tipo que não é coletado)']];

	// a situação do arquivo para o filtro: os de tipo fora da árvore (não coletados) contam como no lugar
	function group(it) {
		return it.state === 'skip' ? 'ok' : it.state;
	}

	function shown(it) {
		return !!state.filter[group(it)];
	}

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	var status = PAD_UTIL.statusLine('fw-status', { title: false });
	var segundo = PAD_UTIL.segundoClique(); // o segundo clique da migração (e do desfazer dela)

	function plural(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	function pending() {
		// só os que aparecem: o filtro vale para o Coletar
		return (state.data ? state.data.items : []).filter(function (it) {
			return (it.state === 'local' || it.state === 'net') && shown(it);
		});
	}

	// os faltando que a busca achou (e ainda estão faltando)
	function found() {
		if (!state.finds || !state.data) return [];

		return state.data.items.filter(function (it) {
			return it.state === 'missing' && state.finds.to[it.id] && shown(it);
		});
	}

	// inteira: confere cada arquivo no disco (abrir, foco, depois de uma ação). o relógio manda a chave da última leitura, e
	// o host só lê de novo se algo mudou ou se ela venceu
	async function load(inteira) {
		if (state.mig) return; // a migração está na tela: a lista espera

		var turn = ++state.turn;

		try {
			var data = await poll('coletarList', !inteira && state.data ? { chave: state.data.chave } : {}, inteira);

			if (turn < state.shown) return; // a resposta atrasada de uma leitura anterior à que está na tela

			state.leituraFalhou = false;
			if (state.erroDaLeitura && $('fw-status').textContent === state.erroDaLeitura) status(''); // a leitura voltou: o erro dela sai do rodapé
			state.erroDaLeitura = '';
			if (data.igual) return;
			state.shown = turn;
			state.data = data;
			render();
		} catch (err) {
			if (turn < state.shown) return;
			status(err.message, 'error');
			state.erroDaLeitura = $('fw-status').textContent;
			if (!state.data) {
				state.leituraFalhou = true; // sem nenhuma leitura, a lista vazia não afirma "o projeto não tem arquivos"
				render();
			}

			return;
		}

		// uma migração desta pasta parou no meio (a janela fechou, o After travou, a rede caiu): avisa aqui, onde a
		// pessoa chega, e diz onde desfazer
		try {
			var mig = await poll('migrateState');

			if (mig && mig.interrupted && !state.mig) status('uma migração desta pasta parou no meio: abra ⋯ > Migrar a pasta… para desfazer e voltar o que foi movido.', '');
		} catch (err) { }
	}

	// o resumo no topo: quantos arquivos em cada situação; cada etiqueta liga e desliga a situação na lista. a etiqueta
	// mostra o sinal e o número; o nome da situação só aparece na ligada (nas outras, fica na dica e no aria-label).
	// as etiquetas são montadas uma vez e depois só atualizadas: o nome entra e sai pelo 'hidden', e o motion.js anima
	// a largura
	function renderFilter(count) {
		var box = $('cw-filter');

		box.hidden = !(state.data && state.data.items.length);

		FILTERS.forEach(function (f) {
			var n = count[f[0]] || 0;
			var on = !!state.filter[f[0]];
			var chip = box.querySelector('.cw-chip[data-filter="' + f[0] + '"]');

			if (!chip) {
				var dot = el('span', 'fw-state is-' + f[1]);

				chip = el('button', 'cw-chip');
				chip.type = 'button';
				chip.setAttribute('data-filter', f[0]);
				dot.appendChild(mark(f[2]));
				chip.appendChild(dot);
				chip.appendChild(el('b'));
				chip.appendChild(el('span', 'cw-chip-label', f[3]));
				chip.addEventListener('click', function () {
					state.filter[f[0]] = !state.filter[f[0]];
					render();
				});
				box.appendChild(chip);
			}

			chip.classList.toggle('is-off', !on);
			chip.disabled = !n;
			chip.setAttribute('aria-pressed', on ? 'true' : 'false');
			chip.setAttribute('aria-label', n + ' ' + f[3]);
			chip.title = n + ' ' + f[3] + ': ' + f[4] + (n ? '\n(clique: ' + (on ? 'esconde' : 'mostra') + ' na lista; o Coletar só copia o que aparece)' : '');
			chip.querySelector('b').textContent = String(n);
			chip.querySelector('.cw-chip-label').hidden = !on;
		});
	}

	function render() {
		var data = state.data || { items: [] };
		var items = data.items.slice().sort(function (a, b) {
			return ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name);
		});
		var count = {};
		var key = JSON.stringify(state.filter) + JSON.stringify(items.map(function (it) {
			return it.id + ':' + it.state + (state.finds && it.state === 'missing' ? ':' + (state.finds.to[it.id] ? state.finds.to[it.id].to : '?') : '');
		}));

		items.forEach(function (it) {
			count[group(it)] = (count[group(it)] || 0) + 1;
		});

		var visible = items.filter(shown);

		$('fw-file').innerHTML = FILE_SVG;
		$('fw-file').appendChild(el('span', null, state.data ? (data.project || 'projeto sem nome') + ' · ' + plural(items.length, 'arquivo', 'arquivos') : state.leituraFalhou ? 'projeto sem leitura' : 'lendo o projeto…'));
		$('fw-empty').hidden = !!visible.length;

		// sem nada na lista: ainda não leu, o projeto não tem arquivos, está tudo certo, ou o filtro escondeu tudo
		// o texto só muda com a lista mesmo vazia: com arquivos à mostra, a linha está saindo (a animação) e não pisca outro
		if (!visible.length) {
			if (!state.data) $('fw-empty').textContent = state.leituraFalhou ? 'não deu para ler o projeto · tenta de novo em 4\u00a0s' : 'lendo os arquivos do projeto…';
			else if (!items.length) $('fw-empty').textContent = 'o projeto não tem arquivos (só comps, sólidos ou textos).';
			else if (!count.missing && !count.local && !count.net) $('fw-empty').textContent = 'tudo no lugar: nada faltando nem fora da pasta do projeto.';
			else $('fw-empty').textContent = 'nada para mostrar: ligue uma das situações em cima.';
		}

		renderFilter(count);

		var n = pending().length;
		var hits = found().length;
		var missing = visible.filter(function (it) {
			return it.state === 'missing';
		}).length;

		// com arquivos achados pela busca, o botão principal religa; sem, coleta (só o que aparece)
		$('cw-go').disabled = (!n && !hits) || state.busy;
		$('cw-go').textContent = hits ? 'Religar: ' + hits : n ? 'Coletar: ' + n : 'Coletar';
		$('cw-religar').disabled = !missing || state.busy;

		if (key === state.key) return; // nada mudou: as miniaturas não recarregam

		// a chave zerada: o coletar e a busca mexeram nas linhas da tela (o sinal girando), que são refeitas
		if (!state.key) state.rows = {};
		state.key = key;

		var list = $('fw-list');
		var all = (count.local || 0) + (count.net || 0);
		var sections = [
			['missing', 'FALTANDO', hits ? 'achados: o Religar aponta para eles' : 'o triângulo procura nas pastas'],
			['coletar', 'PARA COLETAR', n < all ? 'só os que aparecem são copiados' : 'o Coletar copia para a pasta do projeto'],
			['ok', 'NA PASTA DO PROJETO', '']
		];

		var rowsNow = {}; // a linha que não mudou é a mesma (ligar um filtro não lê as miniaturas de novo)

		list.textContent = '';
		sections.forEach(function (s) {
			var rows = visible.filter(function (it) {
				var g = group(it);

				return s[0] === 'coletar' ? g === 'local' || g === 'net' : g === s[0];
			});

			if (!rows.length) return;

			var head = el('p', 'cw-sec');

			head.appendChild(document.createTextNode(s[1] + ' · ' + rows.length + (s[0] === 'coletar' && rows.length < all ? ' de ' + all : '')));
			if (s[2]) head.appendChild(el('small', null, s[2]));
			list.appendChild(head);
			rows.forEach(function (it) {
				var key = JSON.stringify([it, state.finds && it.state === 'missing' ? state.finds.to[it.id] || '?' : '', data.dests ? data.dests[it.kind] : '']);
				var known = state.rows[it.id];

				if (!known || known.key !== key) known = { key: key, node: row(it) };
				rowsNow[it.id] = known;
				list.appendChild(known.node);
			});
		});
		// os que o filtro escondeu continuam guardados; os que saíram do projeto, não
		items.forEach(function (it) {
			if (!rowsNow[it.id] && state.rows[it.id]) rowsNow[it.id] = state.rows[it.id];
		});
		state.rows = rowsNow;
	}

	// a miniatura: a imagem, o primeiro quadro do vídeo (ou da sequência) ou o ícone do tipo
	function thumb(it) {
		var box = el('span', 'cw-thumb is-' + it.kind);
		var url = PAD_UTIL.fileUrl ? PAD_UTIL.fileUrl(it.file) : 'file://' + it.file;

		box.innerHTML = KIND_SVG[it.kind] || KIND_SVG.videos;

		if (it.state === 'missing') return box;

		if (IMAGE_EXT.test(it.file)) {
			var img = new Image();

			img.onload = function () {
				box.textContent = '';
				box.appendChild(img);
			};
			img.src = url;
		} else if (VIDEO_EXT.test(it.file) && it.kind === 'videos') {
			var video = document.createElement('video');

			video.muted = true;
			video.preload = 'metadata';
			video.addEventListener('loadeddata', function () {
				box.textContent = '';
				box.appendChild(video);
			});
			video.src = url + '#t=0.1';
		}

		return box;
	}

	// o fim do caminho de uma pasta (…/as duas últimas)
	function tail(path) {
		return '…/' + String(path).replace(/\\/g, '/').replace(/\/[^\/]*$/, '').split('/').slice(-2).join('/');
	}

	// a linha: a miniatura, o nome, o tipo (o ícone na cor do tipo) com as comps, e de onde → para onde
	function row(it) {
		var box = el('div', 'fw-row cw-row');
		var head = el('button', 'fw-head');
		var text = el('span', 'fw-text');
		var st = STATES[it.state] || STATES.net;
		var hit = it.state === 'missing' && state.finds ? state.finds.to[it.id] : null;
		var searched = it.state === 'missing' && state.finds && !hit;
		var dot = el('span', 'fw-state is-' + (hit ? 'found' : it.state === 'local' ? 'install' : it.state === 'net' ? 'up' : it.state === 'missing' ? 'nofile' : it.state === 'skip' ? 'skip' : 'ok'));
		var name = el('b', 'cw-name', it.name);
		var kind = el('span', 'cw-kind');
		var where = el('span', 'cw-where');
		var dest = state.data && state.data.dests ? state.data.dests[it.kind] : '';

		// achado pela busca: a linha mostra onde (o Religar leva para lá); procurado e não achado: avisa
		if (hit) st = ['→', 'achado em ' + hit.to + (hit.more ? '\n(há mais ' + plural(hit.more, 'arquivo', 'arquivos') + ' com esse nome: este é o do caminho mais parecido)' : '') + '\nReligar aponta o item para ele'];
		if (searched) st = [st[0], 'o arquivo não existe e a busca não achou outro com esse nome nas pastas do projeto, do output e da fila de render'];

		box.setAttribute('data-type', it.kind); // a cor do tipo (styles.css)
		box.dataset.state = it.state;
		head.type = 'button';
		head.title = it.file + '\n' + st[1] + '\n(clique: mostra no painel Project)';
		head.appendChild(thumb(it));

		if (!it.layers) {
			box.classList.add('is-unused');
			name.appendChild(el('span', 'cw-tag', 'sem uso'));
		}
		text.appendChild(name);

		kind.innerHTML = KIND_SVG[it.kind] || KIND_SVG.videos;
		kind.appendChild(el('b', null, KINDS[it.kind] || it.kind));
		if (it.layers) kind.appendChild(document.createTextNode('· ' + plural(it.layers, 'comp', 'comps')));
		text.appendChild(kind);

		// de onde → para onde: o que vai ser coletado mostra a pasta da estrutura que o recebe
		if (hit) {
			where.appendChild(el('span', null, it.file ? 'era ' + tail(it.file) : 'sem caminho'));
			where.appendChild(el('i', null, '→'));
			where.appendChild(el('b', null, tail(hit.to)));
		} else if (it.state === 'missing') where.appendChild(el('span', null, it.file ? 'era ' + tail(it.file) : 'sem caminho guardado no projeto'));
		else if ((it.state === 'local' || it.state === 'net') && dest) {
			where.appendChild(el('span', null, tail(it.file)));
			where.appendChild(el('i', null, '→'));
			where.appendChild(el('b', null, dest));
		} else where.appendChild(el('span', null, tail(it.file) + (it.state === 'skip' ? ' · tipo não coletado' : '')));
		text.appendChild(where);

		head.appendChild(text);
		dot.appendChild(mark(st[0]));
		dot.dataset.id = it.id;
		dot.title = st[1];
		head.appendChild(dot);
		head.addEventListener('click', function () {
			call('coletarReveal', { id: it.id }).catch(function () { });
		});
		box.appendChild(head);

		return box;
	}

	// coletar: as setas dos que vão ser copiados sobem enquanto o After Effects copia
	async function coletar(path) {
		if (state.busy) return;

		state.busy = true;
		render();

		var moving = Array.prototype.filter.call(document.querySelectorAll('.fw-state.is-up, .fw-state.is-install'), function () {
			return true;
		});

		moving.forEach(function (dot) {
			dot.classList.add('is-moving');
		});
		status('coletando…');

		try {
			// só os que aparecem na lista (o filtro)
			var res = await PAD_BRIDGE.coletarEmPassos({ path: path, ids: pending().map(function (it) {
				return it.id;
			}) }, function () { });
			var d = res.data || {};
			var parts = [];

			if (d.files) parts.push(plural(d.files, 'arquivo copiado', 'arquivos copiados'));
			if (d.sequences) parts.push(plural(d.sequences, 'sequência', 'sequências') + ' (' + d.frames + ' quadros)');
			if (d.fonts) parts.push('fontes coletadas');

			var done = (parts.join(' · ') || 'nada novo para copiar') + (d.folder ? ' em ' + d.folder : '') + (d.saved ? ' · projeto salvo.' : '.');
			// os avisos do fim do coletar (arquivos ausentes, itens não copiados, fontes sem arquivo): em amarelo, antes
			// do que foi feito (a linha corta no fim); a lista inteira fica na dica
			var warnings = (d.warnings || []).map(PAD_UTIL.errorText);

			if (res.messages && res.messages.length) status(res.messages.join(' · '), 'error');
			else if (warnings.length) {
				status(warnings.concat(done).join(' · '), 'warn');
				$('fw-status').title = warnings.concat(done).join('\n');
			} else status(done, '');
		} catch (err) {
			status(err.message, 'error');
		}

		moving.forEach(function (dot) {
			dot.classList.remove('is-moving');
		});
		state.busy = false;
		state.key = '';
		await load(true);
	}

	// resolver arquivos faltando, em dois passos: o triângulo procura (no volume certo, montando o share se
	// precisar, e pelo nome nas pastas do projeto e na pasta antiga que ainda existe) e mostra onde achou cada um;
	// o botão principal vira Religar e aponta os itens para os achados
	async function findMissing() {
		if (state.busy) return;

		var voltarFoco = PAD_UTIL.guardarFoco($('cw-go')); // o botão fica desligado enquanto procura

		state.busy = true;
		render();

		var button = $('cw-religar');
		var searching = Array.prototype.slice.call(document.querySelectorAll('.fw-state.is-nofile, .fw-state.is-found'));

		button.classList.add('is-working');
		searching.forEach(function (dot) {
			dot.classList.add('is-searching');
		});
		status('procurando os arquivos faltando…');

		try {
			// só os faltando que aparecem na lista
			var res = await call('coletarReligarFind', { ids: state.data.items.filter(function (it) {
				return it.state === 'missing' && shown(it);
			}).map(function (it) {
				return it.id;
			}) });
			var to = {};

			(res.found || []).forEach(function (f) {
				to[f.id] = f;
			});
			state.finds = { to: to, busca: res.busca };

			var parts = [];

			if (res.found && res.found.length) parts.push(plural(res.found.length, 'achado', 'achados'));
			if (res.still && res.still.length) parts.push(plural(res.still.length, 'não achado', 'não achados'));
			if (res.partial) parts.push('a busca parou antes do fim (pastas grandes)');
			status((parts.join(' · ') || 'nada para religar') + '.', '');
			if (res.still && res.still.length) {
				$('fw-status').title = res.still.map(function (s) {
					return s.name;
				}).join('\n');
			}
		} catch (err) {
			status(err.message, 'error');
		}

		button.classList.remove('is-working');
		searching.forEach(function (dot) {
			dot.classList.remove('is-searching');
		});
		state.busy = false;
		state.key = '';
		await load(true);
		voltarFoco();
	}

	async function religar() {
		var hits = found();

		if (state.busy || !hits.length) return;

		var voltarFoco = PAD_UTIL.guardarFoco($('cw-go'));

		state.busy = true;
		render();
		status('religando…');

		try {
			var to = {};

			hits.forEach(function (it) {
				to[it.id] = state.finds.to[it.id].to;
			});

			var res = await call('coletarReligar', { busca: state.finds.busca, ids: hits.map(function (it) {
				return it.id;
			}), to: to });
			var parts = [];

			if (res.religados) parts.push(plural(res.religados, 'arquivo religado', 'arquivos religados') + ' · ' + PAD_UTIL.undoKey + ' desfaz');
			if (res.still && res.still.length) parts.push(plural(res.still.length, 'ainda faltando', 'ainda faltando'));
			status((parts.join(' · ') || 'nada para religar') + '.', '');
			if (res.still && res.still.length) $('fw-status').title = res.still.join('\n');
		} catch (err) {
			status(err.message, 'error');
		}

		state.finds = null;
		state.busy = false;
		state.key = '';
		await load(true);
		voltarFoco();
	}

	/* =========================================================
	   Migração: a pasta do projeto vai para a estrutura da configuração (host/migrate.jsx). a pasta de hoje à
	   esquerda, a estrutura nova à direita e uma faixa por tipo de arquivo ligando o que vai para onde: a seta
	   na chegada, a largura pela quantidade e o degradê da cor do tipo (styles.css), do claro ao forte
	   ========================================================= */

	var TYPE_NAMES = { projeto: 'projeto', videos: 'vídeos', imagens: 'imagens', sequencias: 'sequências', audio: 'áudio', dados: 'dados', fontes: 'fontes', saidas: 'saídas', externos: 'arquivos externos' };
	// no plural, para contar ('2 projetos', '240 quadros de sequência')
	var TYPE_MANY = { projeto: 'projetos', videos: 'vídeos', imagens: 'imagens', sequencias: 'quadros de sequência', audio: 'áudios', dados: 'dados', fontes: 'fontes', saidas: 'saídas', externos: 'arquivos externos' };
	var TYPE_SINGLE = { projeto: 'projeto', videos: 'vídeo', imagens: 'imagem', sequencias: 'quadro de sequência', audio: 'áudio', dados: 'dado', fontes: 'fonte', saidas: 'saída', externos: 'arquivo externo' };
	var TYPE_ORDER = ['projeto', 'videos', 'imagens', 'sequencias', 'audio', 'dados', 'fontes', 'saidas', 'externos'];
	var FOLDER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 18V7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" /></svg>';
	var NS = 'http://www.w3.org/2000/svg';
	var LIST_SIZE = [460, 620]; // a janela da lista (o manifest) e a da migração, mais larga para os dois lados
	var MIG_SIZE = [780, 740]; // a altura cabe a pasta, os avisos, as chaves e o desenho

	// as duas cores de um tipo (o tom claro e a cor), lidas do css
	function typeColors(type) {
		var probe = el('i');

		probe.setAttribute('data-type', type);
		probe.hidden = true;
		document.body.appendChild(probe);

		var cs = getComputedStyle(probe);
		var colors = [cs.getPropertyValue('--type-soft').trim() || '#9aa3b5', cs.getPropertyValue('--type').trim() || '#6b7488'];

		probe.remove();

		return colors;
	}

	function svgNode(tag, attrs, parent) {
		var node = document.createElementNS(NS, tag);

		Object.keys(attrs).forEach(function (k) {
			node.setAttribute(k, attrs[k]);
		});
		if (parent) parent.appendChild(node);

		return node;
	}

	function migItem(id, name, count, opts) {
		var node = el('div', 'mg-item' + (opts.sub ? ' is-sub' : '') + (opts.empty ? ' is-empty' : '') + (opts.loose ? ' is-loose' : ''));

		node.dataset.key = id;
		if (opts.type) node.setAttribute('data-type', opts.type);
		if (opts.title) node.title = opts.title;
		if (!opts.loose) node.insertAdjacentHTML('beforeend', FOLDER_SVG);
		node.appendChild(el('span', null, name));
		if (count) node.appendChild(el('b', opts.type ? 'is-type' : null, String(count)));

		return node;
	}

	// as faixas: saem empilhadas no meio da altura da pasta antiga e chegam empilhadas na pasta nova
	function drawWires() {
		var box = $('mg');
		var plan = state.mig ? state.mig.plan : state.reading ? READING : null;
		var old = box.querySelector('.mg-wires');

		if (old) old.remove();
		if (!plan || !plan.links.length) return;

		// as faixas ficam por trás das pastas (o css): cada uma começa no centro da ponta redonda da pasta de hoje e
		// sai de trás dela, então o começo da faixa é o próprio arco da pasta
		var svg = svgNode('svg', { 'class': 'mg-wires', 'aria-hidden': 'true' });

		box.insertBefore(svg, box.firstChild);

		var area = box.getBoundingClientRect();
		var defs = svgNode('defs', {}, svg);
		var colors = {};
		var width = function (n) {
			return Math.max(2.5, Math.min(14, Math.sqrt(n) * 2.2));
		};
		var find = function (side, key) {
			return Array.prototype.filter.call(box.querySelectorAll('.mg-col.is-' + side + ' .mg-item'), function (n) {
				return n.dataset.key === key;
			})[0];
		};
		var sumOut = {};
		var sumIn = {};
		var offOut = {};
		var offIn = {};
		var first = box.querySelector('.mg-col.is-old .mg-item');
		var firstNew = box.querySelector('.mg-col.is-new .mg-item');

		if (!first || !firstNew) return;

		var x0 = first.getBoundingClientRect().right - area.left;
		var x9 = firstNew.getBoundingClientRect().left - area.left + 22;

		plan.links.forEach(function (l) {
			sumOut[l.from] = (sumOut[l.from] || 0) + width(l.count) + 2;
			sumIn[l.to] = (sumIn[l.to] || 0) + width(l.count) + 2;

			if (!colors[l.type]) {
				colors[l.type] = typeColors(l.type);

				var grad = svgNode('linearGradient', { id: 'mg-grad-' + l.type, gradientUnits: 'userSpaceOnUse', x1: x0, x2: x9, y1: 0, y2: 0 }, defs);

				svgNode('stop', { offset: 0, 'stop-color': colors[l.type][0] }, grad);
				svgNode('stop', { offset: 1, 'stop-color': colors[l.type][1] }, grad);
			}
		});

		// as quantidades ficam numa camada por cima de todas as faixas (uma faixa grossa não esconde o número da
		// vizinha) e cada uma num ponto diferente da sua faixa: as de uma mesma pasta, escalonadas ao longo do caminho
		var labels = [];
		var nOut = {};
		var iOut = {};

		plan.links.forEach(function (l) {
			nOut[l.from] = (nOut[l.from] || 0) + 1;
		});

		plan.links.forEach(function (l) {
			var a = find('old', l.from);
			var z = find('new', l.to);

			if (!a || !z) return;

			var ra = a.getBoundingClientRect();
			var rz = z.getBoundingClientRect();
			var w = width(l.count);
			var y1 = ra.top - area.top + ra.height / 2 - (sumOut[l.from] - 2) / 2 + (offOut[l.from] || 0) + w / 2;
			var y2 = rz.top - area.top + rz.height / 2 - (sumIn[l.to] - 2) / 2 + (offIn[l.to] || 0) + w / 2;
			var x1 = ra.right - area.left - ra.height / 2;
			var x2 = rz.left - area.left - 12;
			var mid = (x1 + x2) / 2;
			var head = Math.max(4.5, w / 2 + 2.5);
			var g = svgNode('g', { 'class': 'mg-wire' }, svg);

			g.dataset.i = plan.links.indexOf(l);

			offOut[l.from] = (offOut[l.from] || 0) + w + 2;
			offIn[l.to] = (offIn[l.to] || 0) + w + 2;
			g.dataset.from = l.from;
			g.dataset.to = l.to;
			var curve = 'M' + x1 + ' ' + y1 + 'C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;

			svgNode('path', { 'class': 'mg-band', d: curve, 'stroke-width': w, stroke: 'url(#mg-grad-' + l.type + ')' }, g);
			// as esperas (o css mostra cada uma no seu momento): a faixa que enche enquanto os arquivos são movidos e a
			// luz que percorre a faixa enquanto o plano é refeito
			svgNode('path', { 'class': 'mg-fill', d: curve, 'stroke-width': w, stroke: 'url(#mg-grad-' + l.type + ')', pathLength: 100, 'stroke-dasharray': '0 100' }, g);
			svgNode('path', { 'class': 'mg-lit', d: curve, 'stroke-width': w, pathLength: 100, style: 'animation-delay:-' + (plan.links.indexOf(l) * 0.17) + 's' }, g);
			g.firstChild.style.animationDelay = '-' + (plan.links.indexOf(l) * 0.09) + 's';
			svgNode('path', { 'class': 'mg-head', d: 'M' + (x2 - 1) + ' ' + (y2 - head) + 'L' + (x2 + 8) + ' ' + y2 + 'L' + (x2 - 1) + ' ' + (y2 + head) + 'Z', fill: colors[l.type][1] }, g);
			// o ponto da quantidade na curva: de 30% a 70% do caminho, conforme a posição da faixa na pasta
			var i = iOut[l.from] || 0;
			var t = nOut[l.from] > 1 ? 0.3 + 0.4 * i / (nOut[l.from] - 1) : 0.5;
			var u = 1 - t;

			iOut[l.from] = i + 1;
			labels.push({
				x: u * u * u * x1 + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * x2,
				y: u * u * u * y1 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y2,
				link: l
			});
		});

		labels.forEach(function (lb) {
			var text = svgNode('text', { 'class': 'mg-count', x: lb.x, y: lb.y + 3.5, 'text-anchor': 'middle', fill: colors[lb.link.type][1] }, svg);

			var names = lb.link.names || [];

			text.dataset.from = lb.link.from;
			text.dataset.to = lb.link.to;
			text.dataset.i = plan.links.indexOf(lb.link);
			text.textContent = lb.link.count;

			// o mouse no número: a faixa dele acende sozinha e a dica lista os arquivos (até 15 nomes)
			if (names.length) text.setAttribute('data-tip', names.join('\n') + (lb.link.count > names.length ? '\n… e mais ' + (lb.link.count - names.length) : ''));
			text.addEventListener('mouseenter', function () {
				box.classList.add('is-focus');
				Array.prototype.forEach.call(box.querySelectorAll('.mg-wire, .mg-count'), function (w) {
					w.classList.toggle('is-on', w.dataset.i === text.dataset.i);
				});
				Array.prototype.forEach.call(box.querySelectorAll('.mg-item'), function (n) {
					var old = n.closest('.mg-col').classList.contains('is-old');

					n.classList.toggle('is-on', n.dataset.key === (old ? lb.link.from : lb.link.to));
				});
			});
			text.addEventListener('mouseleave', function () {
				box.classList.remove('is-focus');
			});
		});
	}

	// a espera da migração, nas próprias faixas: 'reading' (lendo a pasta: esqueleto e traços correndo), 'replanning'
	// (refazendo o plano: uma luz percorre cada faixa), 'moving' (cada faixa enche conforme os arquivos dela são
	// movidos) ou '' (nenhuma)
	function migWait(mode) {
		['reading', 'replanning', 'moving'].forEach(function (m) {
			$('mg').classList.toggle('is-' + m, m === mode);
		});
	}

	// movendo: os arquivos vão na ordem das faixas, então as primeiras 'done' unidades enchem uma faixa de cada vez
	function migProgress(done) {
		var links = state.mig.plan.links;

		Array.prototype.forEach.call($('mg').querySelectorAll('.mg-wire'), function (g) {
			var count = links[Number(g.dataset.i)].count;
			var part = Math.min(count, done);

			done -= part;
			g.querySelector('.mg-fill').setAttribute('stroke-dasharray', (100 * part / count) + ' 100');
			g.classList.toggle('is-done', part === count);
		});
	}

	// lendo a pasta: o esqueleto do desenho (as pastas sem nome e faixas sem cor), até o plano chegar
	var READING = { links: [['s0', 'd0'], ['s1', 'd2'], ['s1', 'd3'], ['s1', 'd1'], ['s2', 'd5'], ['s2', 'd3'], ['s3', 'd4'], ['s4', 'd5']].map(function (l) {
		return { from: l[0], to: l[1], type: '', count: 3 };
	}) };

	function renderReading() {
		var box = $('mg');
		var grid = el('div', 'mg-grid');

		box.textContent = '';
		[['is-old', 'HOJE', 's', 5], ['is-new', 'ESTRUTURA NOVA', 'd', 6]].forEach(function (c, side) {
			var col = el('div', 'mg-col ' + c[0]);

			col.appendChild(el('p', 'mg-title', c[1]));
			for (var i = 0; i < c[3]; i++) {
				var item = migItem(c[2] + i, '', 0, {});

				item.classList.add('is-skel');
				item.lastChild.style.width = (70 + ((i + side * 2) * 37) % 70) + 'px';
				item.lastChild.style.animationDelay = (i * 0.12) + 's';
				col.appendChild(item);
			}
			grid.appendChild(col);
			if (!side) grid.appendChild(el('div', 'mg-gap'));
		});
		box.appendChild(grid);
		migWait('reading');
		drawWires();
	}

	// o mouse numa pasta acende só as faixas dela (e as pastas do outro lado)
	function migFocus(item) {
		var box = $('mg');
		var side = item.closest('.mg-col').classList.contains('is-old') ? 'from' : 'to';
		var other = side === 'from' ? 'to' : 'from';
		var on = {};

		box.classList.add('is-focus');
		Array.prototype.forEach.call(box.querySelectorAll('.mg-wire, .mg-count'), function (w) {
			var hit = w.dataset[side] === item.dataset.key;

			w.classList.toggle('is-on', hit);
			if (hit) on[w.dataset[other]] = true;
		});
		Array.prototype.forEach.call(box.querySelectorAll('.mg-item'), function (n) {
			var mine = n.closest('.mg-col').classList.contains(side === 'from' ? 'is-old' : 'is-new');

			n.classList.toggle('is-on', n === item || (!mine && !!on[n.dataset.key]));
		});
	}

	function renderMigration() {
		var plan = state.mig.plan;
		var box = $('mg');
		var oldCol = el('div', 'mg-col is-old');
		var newCol = el('div', 'mg-col is-new');
		var legend = el('div', 'mg-legend');
		var grid = el('div', 'mg-grid');
		var seen = {};
		var parts = [];

		box.textContent = '';
		migWait('');
		oldCol.appendChild(el('p', 'mg-title', 'HOJE'));
		newCol.appendChild(el('p', 'mg-title', 'ESTRUTURA NOVA'));

		// as pastas de hoje; no fim, os arquivos soltos na raiz e os usados que estão fora da pasta do projeto ('..'),
		// que a migração copia (os originais ficam onde estão)
		plan.sources.forEach(function (s) {
			var out = s.name === '..';

			oldCol.appendChild(migItem(s.name, out ? 'fora da pasta · copiados' : s.name || 'soltos na raiz', s.count, { loose: out || !s.name, title: out ? 'arquivos usados pelo projeto que estão fora da pasta dele (outra pasta da rede, este computador): a migração copia para a pasta do tipo e aponta o projeto para a cópia. os originais ficam onde estão.' : '' }));
		});
		// sem nada fora do lugar (já migrada, ou já arrumada): o lado de hoje diz isso
		if (!plan.sources.length) oldCol.appendChild(migItem('', plan.undo ? 'tudo na estrutura nova' : 'nada fora do lugar', 0, { loose: true, empty: true }));

		plan.dests.forEach(function (d) {
			var name = d.path.split('/').pop();
			// a pasta que só tem subpastas recebendo arquivos não fica apagada
			var busy = d.count || plan.dests.some(function (o) {
				return o.count && o.path.indexOf(d.path + '/') === 0;
			});

			newCol.appendChild(migItem(d.path, name, d.count, { sub: d.depth > 0, empty: !busy, type: d.count ? d.type : '', title: d.extra ? d.path + '\nnão está na árvore de configuração > coletar: a migração cria esta pasta' : d.path }));
		});
		plan.links.forEach(function (l) {
			seen[l.type] = true;
		});
		TYPE_ORDER.forEach(function (t) {
			if (!seen[t]) return;

			var chip = el('span');
			var mark = el('i');

			mark.setAttribute('data-type', t);
			chip.appendChild(mark);
			chip.appendChild(document.createTextNode(TYPE_NAMES[t] || t));
			legend.appendChild(chip);
		});

		// a pasta, por extenso: a migração arruma a pasta INTEIRA, então o caminho dela fica à vista o tempo todo
		var where = el('p', 'mg-root');

		where.appendChild(el('span', null, plan.interrupted ? 'migração interrompida em' : plan.undo ? 'pasta migrada' : 'pasta que será arrumada'));
		where.appendChild(el('b', null, '\u200E' + plan.root + '\u200E')); // as marcas LTR seguram as barras (o texto corta pelo começo)
		where.title = plan.root;
		box.appendChild(where);

		// o que precisa ser lido antes de migrar fica aqui em cima, por extenso (não numa nota do rodapé)
		var warn = function (kind, text) {
			var note = el('p', 'mg-warn is-' + kind);

			note.appendChild(el('i', 'mg-warn-mark', kind === 'block' ? '×' : '!'));
			note.appendChild(el('span', null, text));
			box.appendChild(note);
		};

		if (plan.blocked) warn('block', 'esta pasta não pode ser migrada: ' + plan.blocked + '.');
		if (plan.interrupted) warn('block', 'uma migração desta pasta parou no meio: ' + plural(plan.interruptedCount, 'arquivo já tinha sido movido', 'arquivos já tinham sido movidos') + '. desfaça para levar tudo de volta ao lugar de antes; depois dá para migrar de novo.');
		if (plan.loose && !plan.blocked && !plan.undo) warn('warn', 'o projeto não está numa pasta de projetos (01_PROJETOS): a migração vai arrumar a pasta inteira onde ele está salvo. confira o caminho acima.');
		if (plan.others && !plan.undo && !plan.blocked && !state.mig.all) warn('warn', (plan.others === 1 ? 'o outro projeto desta pasta vai' : 'os outros ' + plan.others + ' projetos desta pasta vão') + ' para a pasta nova sem religar: quem abrir vai encontrar os arquivos faltando, e o que só ' + (plan.others === 1 ? 'ele usa' : 'eles usam') + ' vai para os arquivos externos. ligue a chave abaixo para religar também.');

		// os que não cabem no lugar novo (o limite do Windows): 'arquivo (motivo)'
		var longos = (!plan.undo && !plan.blocked && plan.longos) || [];

		if (longos.length) warn('warn', plural(longos.length, 'arquivo fica onde está', 'arquivos ficam onde estão') + ': ' + longos[0] + (longos.length > 1 ? ' e mais ' + (longos.length - 1) : '') + '.');

		// com outros projetos na pasta: religar todos (o After abre cada um) ou só o aberto (o padrão)
		if (plan.others && !plan.undo) {
			var all = el('label', 'cfg-switch mg-all');
			var input = el('input');

			input.type = 'checkbox';
			input.id = 'mg-all';
			input.checked = !!state.mig.all;
			input.disabled = state.busy;
			input.addEventListener('change', function () {
				setAllProjects(input.checked);
			});
			all.title = 'ligado: o After Effects abre cada projeto da pasta para ler o que ele usa e, depois de mover, abre de novo para religar e salvar (o original de cada um fica guardado nos arquivos externos). demora mais.\ndesligado: só o projeto aberto é religado; os outros vão para a pasta dos projetos sem religar.';
			all.appendChild(input);
			all.appendChild(el('span', 'cfg-switch-track'));
			all.appendChild(el('span', 'cfg-switch-label', 'religar também ' + (plan.others === 1 ? 'o outro projeto' : 'os outros ' + plan.others + ' projetos') + ' da pasta'));
			box.appendChild(all);
		}

		// as pastas grandes de arquivos sem uso (banco de presets, stock footage…): ficam como estão, a não ser que a
		// chave de cada uma seja desligada
		(plan.undo ? [] : plan.bulk || []).forEach(function (bk) {
			var keep = el('label', 'cfg-switch mg-all');
			var check = el('input');

			check.type = 'checkbox';
			check.checked = bk.keep;
			check.disabled = state.busy;
			check.addEventListener('change', function () {
				setBulk(bk.path, !check.checked);
			});
			keep.title = 'pasta grande de arquivos que o projeto não usa (um banco de presets, stock footage…).\nligado: fica como está, onde está.\ndesligado: vai inteira para a pasta dos arquivos externos, como o resto.' + (bk.deep ? '\ntem pastas além de 3 níveis, que só são lidas se ela for movida.' : '');
			keep.appendChild(check);
			keep.appendChild(el('span', 'cfg-switch-track'));
			keep.appendChild(el('span', 'cfg-switch-label', 'manter como está: ' + bk.path + ' · ' + (bk.count ? bk.count + (bk.deep && bk.keep ? '+' : '') + ' arquivos sem uso' : 'pasta com muitos níveis')));
			box.appendChild(keep);
		});

		grid.appendChild(oldCol);
		grid.appendChild(el('div', 'mg-gap'));
		grid.appendChild(newCol);
		box.appendChild(grid);
		if (legend.childNodes.length) box.appendChild(legend);

		// a dica de cada pasta: para onde vai (ou de onde vem) cada parte, com os primeiros nomes dos arquivos
		Array.prototype.forEach.call(box.querySelectorAll('.mg-item'), function (item) {
			var old = item.closest('.mg-col').classList.contains('is-old');
			var lines = plan.links.filter(function (l) {
				return (old ? l.from : l.to) === item.dataset.key;
			}).map(function (l) {
				var other = old ? l.to : l.from === '..' ? 'fora da pasta' : l.from || 'soltos na raiz';
				return (old ? '→ ' : '← ') + other + ' · ' + plural(l.count, TYPE_SINGLE[l.type] || 'arquivo', TYPE_MANY[l.type] || 'arquivos');
			});

			if (lines.length) item.title = (item.title ? item.title + '\n' : '') + lines.join('\n');
		});

		Array.prototype.forEach.call(box.querySelectorAll('.mg-item'), function (item) {
			item.addEventListener('mouseenter', function () {
				migFocus(item);
			});
			item.addEventListener('mouseleave', function () {
				box.classList.remove('is-focus');
			});
		});

		parts.push(plan.name);
		if (state.mig.done) parts.push(plural(plan.total, 'arquivo migrado', 'arquivos migrados'));
		else parts.push(plan.total ? plural(plan.total, 'arquivo para mover', 'arquivos para mover') : longos.length ? 'nenhum arquivo cabe no lugar novo' : 'nada para mover');
		if (plan.stay && !state.mig.done) parts.push(plan.stay + ' já no lugar');
		if (plan.kept && !state.mig.done) parts.push(plural(plan.kept, 'fica como está', 'ficam como estão'));
		$('fw-file').innerHTML = FILE_SVG;
		$('fw-file').appendChild(el('span', null, parts.join(' · ')));

		drawWires();
		migFooter();
	}

	// o rodapé da migração: o voltar, o que vale saber antes e o botão (Migrar, ou Desfazer depois de migrada)
	function migFooter() {
		var plan = state.mig.plan;
		var go = $('cw-go');
		var notes = [];

		var held = state.mig.holdUntil && Date.now() < state.mig.holdUntil; // logo depois de migrar: o clique de reflexo não desfaz

		go.classList.toggle('button-primary', !plan.undo);
		go.setAttribute('data-no-shortcut', ''); // migrar e desfazer mexem nos arquivos da rede: só no clique, nunca no atalho
		go.title = '';
		go.disabled = state.busy || held || (!plan.undo && (!plan.total || plan.partial || !!plan.blocked));
		go.textContent = plan.undo ? 'Desfazer a migração' : plan.total ? 'Migrar: ' + plan.total : 'Migrar';
		go.classList.toggle('is-confirm', !!state.confirm);

		// esperando o segundo clique: o botão diz o que vai fazer e a linha explica
		if (state.confirm) {
			go.textContent = state.confirm.label;
			status(state.confirm.text, '');
			return;
		}

		if (state.mig.note) return; // o resultado da última ação fica na tela
		if (plan.undo && !plan.total) {
			status('esta pasta já foi migrada: o registro na raiz dela desfaz.', '');
			return;
		}

		if (plan.partial) notes.push('a pasta é grande demais para ler de uma vez: nada pode ser movido');
		else if (plan.interrupted) notes.push('desfazer leva de volta o que já foi movido');
		else if (plan.undo) notes.push('esta pasta já foi migrada');
		else if (plan.total) notes.push('nada foi movido ainda');
		if (plan.conflicts) notes.push(plural(plan.conflicts, 'nome repetido ganha', 'nomes repetidos ganham') + ' _2');
		if (plan.others && plan.all) notes.push(plural(plan.others, 'outro projeto é religado', 'outros projetos são religados') + ' (o After abre cada um)');
		if (state.mig.unread && state.mig.unread.length) notes.push(plural(state.mig.unread.length, 'projeto não abriu', 'projetos não abriram') + ' (vão sem religar)');
		if (plan.outside) notes.push(plural(plan.outside, 'arquivo de fora da pasta é copiado', 'arquivos de fora da pasta são copiados'));
		status(notes.join(' · ') + (notes.length ? '.' : ''), '');
		$('fw-status').title = notes.join('\n');
	}

	async function openMigration() {
		if (state.busy) return;

		// a janela já abre no desenho, com o esqueleto: ler a pasta pode demorar (pasta grande, rede lenta)
		state.busy = true;
		state.reading = true;
		state.finds = null;
		$('fw-list').hidden = true;
		$('fw-empty').hidden = true;
		$('cw-filter').hidden = true;
		$('cw-religar').hidden = true;
		$('mg-back').hidden = false;
		$('mg').hidden = false;
		$('cw-go').disabled = true;
		$('cw-go').textContent = 'Migrar';
		document.body.classList.add('is-migrating');
		PAD_BRIDGE.resizeWindow(MIG_SIZE[0], MIG_SIZE[1]);
		renderReading();
		status('lendo a pasta do projeto…');

		try {
			var plan = await call('migratePlan');

			state.mig = { plan: plan, note: '', done: false, all: false, unread: [], move: [] };
			state.reading = false;
			state.busy = false;
			renderMigration();
		} catch (err) {
			state.reading = false;
			state.busy = false;
			await closeMigration();
			status(err.message, 'error');
		}
	}

	function closeMigration() {
		if (state.busy) return;

		state.mig = null;
		state.key = '';
		clearTimeout(state.confirmTimer);
		state.confirm = null;
		$('cw-go').classList.remove('is-confirm');
		$('cw-go').removeAttribute('data-no-shortcut');
		$('cw-go').title = goTip;
		$('mg').hidden = true;
		$('mg').textContent = '';
		$('mg-back').hidden = true;
		$('fw-list').hidden = false;
		$('cw-religar').hidden = false;
		$('cw-go').classList.add('button-primary');
		document.body.classList.remove('is-migrating');
		migWait('');
		PAD_BRIDGE.resizeWindow(LIST_SIZE[0], LIST_SIZE[1]);
		status('');

		return load(true);
	}

	// todos os projetos: o After abre cada outro projeto da pasta para ler o que ele usa (o plano passa a contar
	// como usado o que qualquer um usa); desligando, volta o plano só do projeto aberto
	async function setAllProjects(on) {
		if (state.busy) return;

		state.busy = true;
		state.mig.note = '';
		migWait('replanning');
		migFooter();

		try {
			if (on) {
				var begin = await call('migrateReadBegin');
				var step = { done: 0, total: begin.total };

				try {
					while (step.done < step.total) {
						status('lendo os projetos da pasta: ' + (step.done + 1) + '/' + step.total + '…');
						step = await call('migrateReadStep');
					}
				} finally {
					state.mig.unread = (await call('migrateReadEnd')).failed || [];
				}
			} else state.mig.unread = [];

			state.mig.all = on;
			state.mig.plan = await call('migratePlan', { all: on, move: state.mig.move });
		} catch (err) {
			state.mig.all = false;
			state.busy = false;
			renderMigration();
			status(err.message, 'error');
			return;
		}

		state.busy = false;
		renderMigration();
	}

	// uma pasta grande: mover também (ou voltar a manter como está); o plano é refeito
	async function setBulk(path, move) {
		if (state.busy) return;

		state.busy = true;
		state.mig.note = '';
		migWait('replanning');
		state.mig.move = state.mig.move.filter(function (p) {
			return p !== path;
		}).concat(move ? [path] : []);
		status('lendo a pasta do projeto…');

		try {
			state.mig.plan = await call('migratePlan', { all: !!state.mig.all, move: state.mig.move });
		} catch (err) {
			state.busy = false;
			renderMigration();
			status(err.message, 'error');
			return;
		}

		state.busy = false;
		renderMigration();
	}

	// migra em lotes (o After Effects fica livre entre um e outro) e conta no rodapé
	async function migrate() {
		if (state.busy) return;

		state.busy = true;
		state.mig.note = '';
		migFooter();

		var warnings = []; // os avisos do host (ex.: o registro para desfazer não pôde ser gravado)

		try {
			var begin = await call('migrateBegin', { all: !!state.mig.all, move: state.mig.move });
			var step = { done: 0, total: begin.total, failed: 0 };

			migWait('moving');
			while (step.done < step.total) {
				status('movendo ' + step.done + '/' + step.total + '…');
				step = await call('migrateStep', { count: 8 });
				migProgress(step.done);
			}

			status('religando e salvando o projeto…');

			var end = await callComAvisos('migrateEnd');
			var res = end.data;

			warnings = end.messages;

			var parts = [plural(res.moved + (res.project ? 1 : 0), 'arquivo migrado', 'arquivos migrados')];

			if (res.religados) parts.push(plural(res.religados, 'item religado', 'itens religados'));
			if (res.naoReligados && res.naoReligados.length) parts.push(naoReligados(res.naoReligados));
			if (res.queue) parts.push(plural(res.queue, 'output da fila apontado', 'outputs da fila apontados') + ' para a pasta nova');
			if (res.folders) parts.push(plural(res.folders, 'pasta vazia apagada', 'pastas vazias apagadas'));
			if (res.failed && res.failed.length) parts.push(plural(res.failed.length, 'não pôde ser movido', 'não puderam ser movidos'));

			// todos os projetos: cada um dos outros é aberto, religado, salvo e fechado; no fim, volta o de antes
			if (res.others) {
				var others = { done: 0, total: res.others };
				var after;

				try {
					while (others.done < others.total) {
						status('religando os projetos da pasta: ' + (others.done + 1) + '/' + others.total + '…');
						others = await call('migrateOthersStep');
					}
				} finally {
					end = await callComAvisos('migrateOthersEnd');
					after = end.data;
					warnings = warnings.concat(end.messages);
				}

				if (after.projects) parts.push(plural(after.projects, 'outro projeto religado', 'outros projetos religados'));
				if (after.failed && after.failed.length) {
					parts.push(plural(after.failed.length, 'projeto não abriu', 'projetos não abriram') + ' (movido sem religar)');
					res.failed = (res.failed || []).concat(after.failed);
				}
				if (after.naoReligados && after.naoReligados.length) {
					parts.push(naoReligados(after.naoReligados) + ' nos outros projetos');
					res.naoReligados = (res.naoReligados || []).concat(after.naoReligados);
				}
				if (after.folders && !res.folders) parts.push(plural(after.folders, 'pasta vazia apagada', 'pastas vazias apagadas'));
			}

			// o aviso na frente: a linha corta no fim
			parts = warnings.map(migWarning).concat(parts);

			// o desenho do que foi feito fica na tela (o plano de antes), agora com o desfazer
			state.mig.plan.undo = true;
			state.mig.done = true;
			state.mig.note = parts.join(' · ') + '.';
			state.busy = false;
			// o botão vira Desfazer no mesmo lugar: por 2 s ele não responde (um clique de reflexo não desfaz)
			state.mig.holdUntil = Date.now() + 2000;
			setTimeout(function () {
				if (state.mig && !state.busy) migFooter();
			}, 2050);
			renderMigration();
			migResult(res, parts, warnings.length);
		} catch (err) {
			state.busy = false;
			migWait('');
			migFooter();
			status([err.message].concat(warnings.map(migWarning)).join(' · '), 'error');
		}
	}

	function migWarning(w) {
		return PAD_UTIL.errorText(w).replace(/\.$/, '');
	}

	function naoReligados(list) {
		return plural(list.length, 'item não religado', 'itens não religados');
	}

	// o resultado de migrar ou desfazer na linha de status: em vermelho se algo não foi ou não religou, com os nomes na
	// dica; em laranja se só há avisos do host
	function migResult(res, parts, warned) {
		var problems = (res.failed || []).concat(res.naoReligados || []);

		var kind = warned ? 'warn' : 'success';

		status(state.mig.note, problems.length ? 'error' : kind);
		$('fw-status').title = parts.concat(problems).join('\n');
	}

	async function undoMigration() {
		if (state.busy) return;

		state.busy = true;
		state.mig.note = '';
		migFooter();
		status('desfazendo a migração…');

		try {
			var feito = await callComAvisos('migrateUndo');
			var res = feito.data;
			var warnings = feito.messages; // ex.: os projetos que o registro não conhece
			var parts = [plural(res.restored, 'arquivo de volta', 'arquivos de volta') + ' ao lugar de antes'];

			if (res.religados) parts.push(plural(res.religados, 'item religado', 'itens religados'));
			if (res.failed && res.failed.length) parts.push(plural(res.failed.length, 'não pôde voltar', 'não puderam voltar'));
			if (res.naoReligados && res.naoReligados.length) parts.push(naoReligados(res.naoReligados));
			// as cópias dos arquivos de fora mudadas depois da migração (ou sem a data no registro): ficam no disco
			if (res.mantidos && res.mantidos.length) parts.push(plural(res.mantidos.length, 'cópia ficou na pasta', 'cópias ficaram na pasta') + ' (editada, em uso ou sem o original: ' + res.mantidos.slice(0, 5).join(', ') + (res.mantidos.length > 5 ? '…' : '') + ')');
			if (res.newer && res.newer.length) parts.push(plural(res.newer.length, 'projeto salvo depois da migração ficou como está', 'projetos salvos depois da migração ficaram como estão') + ' (' + res.newer.join(', ') + '; o original de antes continua guardado nos arquivos externos)');

			// o aviso na frente: a linha corta no fim
			parts = warnings.map(migWarning).concat(parts);
			state.mig.plan = await call('migratePlan');
			state.mig.done = false;
			state.mig.note = parts.join(' · ') + '.';
			state.busy = false;
			renderMigration();
			migResult(res, parts, warnings.length);
		} catch (err) {
			state.busy = false;
			migWait('');
			migFooter();
			status(err.message, 'error');
		}
	}

	function init() {
		$('cw-religar').addEventListener('click', findMissing);
		PAD_KEYS.primary($('cw-go')); // Cmd/Ctrl+Enter faz o botão principal
		goTip = $('cw-go').title; // a dica do atalho: na migração o botão não responde a ele, e ela sai
		$('cw-go').addEventListener('click', function (e) {
			if (state.mig) {
				if (state.busy || (state.mig.holdUntil && Date.now() < state.mig.holdUntil)) return;

				var plan = state.mig.plan;

				// migrar e desfazer movem os arquivos na rede: o primeiro clique só pergunta, o segundo (em até 6 s) faz
				if (!state.confirm) {
					segundo.armar();
					state.confirm = plan.undo
						? { label: 'Confirmar: desfazer', text: 'tudo o que a migração moveu volta para o lugar de antes. clique de novo para confirmar.' }
						: { label: 'Confirmar: mover ' + plan.total, text: plural(plan.total, 'arquivo será movido', 'arquivos serão movidos') + ' na pasta acima, agora. clique de novo para confirmar.' };
					state.confirmTimer = setTimeout(function () {
						state.confirm = null;
						if (state.mig && !state.busy) migFooter();
					}, 6000);
					migFooter();
					return;
				}

				if (!segundo.vale(e)) return; // o segundo do clique duplo, ou o reflexo logo depois do primeiro: não confirma

				clearTimeout(state.confirmTimer);
				state.confirm = null;

				if (plan.undo) undoMigration();
				else migrate();
			} else if (found().length) religar();
			else coletar('');
		});
		$('mg-back').addEventListener('click', closeMigration);
		window.addEventListener('resize', function () {
			if (state.mig || state.reading) drawWires();
		});

		var menu = $('app-menu');

		menu.addEventListener('click', async function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			try {
				if (btn.dataset.action === 'docs') PAD_BRIDGE.openUrl(DOCS_URL);
				if (btn.dataset.action === 'reload') location.reload();
				if (btn.dataset.action === 'migrate') {
					if (!state.data || !state.data.root) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');
					await openMigration();
				}
				if (btn.dataset.action === 'folder') {
					if (!state.data || !state.data.root) throw new Error('#PAD_095 - o projeto ainda não foi salvo.');
					await call('openFolder', { path: state.data.root });
				}
			} catch (err) {
				status(err.message, 'error');
			}
		});

		var watch = PAD_UTIL.vigiar(function (force) {
			if (force === true || (!document.hidden && !state.busy)) return load(force === true);
		}, 4000);

		window.addEventListener('focus', function () {
			watch(true);
		});
		render(); // antes da primeira leitura: "lendo…", não a janela em branco
		watch(true);
	}

	init();
})();
