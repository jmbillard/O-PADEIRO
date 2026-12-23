/*

---------------------------------------------------------------
> O ARQUIVISTA — renomear os arquivos e as pastas de um diretório
---------------------------------------------------------------

A mesma regra do renomear das comps (configuração > renomear: o formato, o prefixo do formato, a caixa, o separador,
os especiais e os nomes fixos), nos nomes dos arquivos e das pastas de uma pasta. O host (files.jsx) lê a pasta e
sugere o nome de cada item; aqui a pessoa confere, edita o novo nome que quiser, desliga o que não deve mudar e
renomeia.

  - o prefixo do formato vem do próprio nome do item, arquivo ou pasta (_CRT_HOJE → CRT - HOJE), nunca da pasta de cima;
  - nome repetido na mesma pasta ganha o primeiro sufixo livre (_2, _3…: regras/nomes-repetidos.js) e o aviso na linha, e é
    renomeado; vazio ou com caractere inválido fica de fora (o alerta na linha diz o motivo); o resto renomeia, em
    lotes, com a barra de progresso;
  - o arquivo usado no projeto aberto é religado depois de renomeado; a pasta com um arquivo usado dentro também
    mostra o elo (renomeá-la religa os de dentro) e entra na contagem "em uso";
  - uma sequência de imagens é uma linha só (os números dos quadros ficam);
  - a última renomeação pode ser desfeita (o botão redondo do rodapé), mesmo depois de fechar a janela; o que não
    voltar fica guardado e o botão continua, para tentar de novo;
  - o religar no projeto aberto acontece uma vez, no fim dos lotes: um passo só do Ctrl+Z do After;
  - o botão principal vira Parar enquanto renomeia: o lote em andamento termina (nenhum arquivo fica renomeado e sem
    religar), o que já foi é religado e a tela diz quantos foram e quantos faltam; Renomear: N continua e o botão
    redondo desfaz as duas partes. o Parar ignora o clique do primeiro instante (o clique duplo no Confirmar);
  - depois de parar ou falhar, a lista guarda as escolhas: o desligado continua desligado, o nome editado continua, e o que
    já foi renomeado não entra de novo. quantos faltam é sempre o número do botão;
  - o que não deu para religar (a rede caiu, a janela fechou, outro projeto foi aberto) fica anotado no host e é
    religado quando a pasta volta a ser lida: a tela diz quantos ficaram, nunca "religado" do que não foi.

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/README.md#arquivos';
	var PREF_OPTS = 'pad.files.opts';
	var NAMES = window.PAD_NOMES_REPETIDOS;

	var ICON = {
		folder: PAD_UTIL.iconMarkup('pasta', 'fl-kind is-folder'),
		file: '<svg class="fl-kind" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>',
		seq: '<svg class="fl-kind" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="13" height="13" rx="2" /><path d="M4 16V6a2 2 0 0 1 2-2h10" /></svg>'
	};
	// a situação em ícone: o lápis (muda), o visto (já no padrão), o alerta (não pode), o aviso (ganhou _2: muda,
	// mas confira), o elo (muda, com ou sem _2, e é usado no projeto aberto) e o traço (desligado)
	var STATE_ICON = {
		chg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>',
		same: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>',
		bad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>',
		dup: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.5v.01" /></svg>',
		use: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>',
		off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>'
	};

	// items: os do host, cada um com id, on (ligado) e custom (o nome editado, ou null). others: os nomes do disco que
	// não estão na lista, por pasta (contam para o sufixo _2). kept: o que a pessoa mexeu em cada item (o nome editado
	// e a chave), pelo caminho relativo: sobrevive a ligar e desligar as subpastas na mesma pasta
	// renomeando: a renomeação em lotes está andando (o botão é o Parar); parando: o Parar foi clicado e o lote termina; andamento:
	// quantos itens já voltaram do After e o total. meio: a última renomeação parou, falhou ou deixou itens: reler a mesma
	// pasta guarda as escolhas. leitura: o número da última leitura pedida (a resposta de uma anterior não vale)
	var state = { path: '', name: '', items: [], others: {}, kept: {}, filter: 'all', step: 0, busy: false, renomeando: false, parando: false, andamento: { done: 0, total: 0 }, undo: null, truncated: false, loaded: false, meio: false, leitura: 0 };
	var segundo = PAD_UTIL.segundoClique(); // o segundo clique do Renomear, e o Parar que aparece no lugar dele

	// os cliques no Parar que continuam depois que ele voltou a ser o Renomear: a sequência acaba com uma pausa
	var sequencia = PAD_UTIL.segundoClique(1500);

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	function pref(key, value) {
		try {
			if (value === undefined) return localStorage.getItem(key);
			localStorage.setItem(key, value);
		} catch (err) { }

		return null;
	}

	var status = PAD_UTIL.statusLine('fw-status', { title: true });

	function plural(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	function fold(text) {
		return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
	}

	/* ---------- o nome de cada item ---------- */

	function suggest(it) {
		return $('fl-o-prefix').checked ? it.prefixed : it.plain;
	}

	function target(it) {
		return it.custom != null ? it.custom : suggest(it);
	}

	// o resto do nome, que não muda: os quadros da sequência e a extensão (regras/nomes-repetidos.js)
	var tail = NAMES.tail;

	function enabled(it) {
		if (!it.on) return false;
		if (it.kind === 'folder') return $('fl-o-folders').checked;

		return $('fl-o-files').checked;
	}

	// o nome final e a situação de cada item (regras/nomes-repetidos.js): id → { state, name, suffix }. o repetido na mesma pasta
	// ganha o primeiro sufixo livre (_2, _3…), contando os desligados (com o nome de hoje) e os nomes do disco
	function finals() {
		return NAMES.resolve(state.items.map(function (it) {
			return { id: it.id, dir: it.dir, name: it.name, kind: it.kind, ext: it.ext, sep: it.sep, pad: it.pad, want: enabled(it) ? target(it) : null };
		}), state.others);
	}

	// ganhou _2 também muda de nome (vai na renomeação)
	function renames(st) {
		return st === 'chg' || st === 'dup';
	}

	// o aviso de quem ganhou _2
	function dupNote(fin) {
		return 'ganhou ' + fin.suffix + ': o nome ficaria repetido nesta pasta. confira antes de renomear';
	}

	function reason(it, fin) {
		var st = fin.state;
		var used = '';

		if (it.use) used = it.kind === 'folder' ? ' · tem arquivo usado no projeto aberto: os de dentro são religados depois de renomear' : ' · usado no projeto aberto: é religado depois de renomeado';

		if (st === 'bad') {
			if (!target(it).trim()) return 'sem nome';

			return 'caractere que não vale em nome de arquivo ( \\ / : * ? " < > | )';
		}
		if (st === 'dup') return dupNote(fin) + used;
		if (st === 'chg') return 'muda de nome' + used;
		if (st === 'same') return 'já está no padrão';

		return 'desligado: fica como está';
	}

	/* ---------- a tabela ---------- */

	// a contagem de cada situação e os itens que aparecem na lista (o filtro da situação e o filtro pelo nome)
	function tally(fin) {
		var q = fold($('fl-q').value);
		var count = { all: 0, chg: 0, same: 0, bad: 0, off: 0, dup: 0 };
		var used = 0;
		var list = [];

		state.items.forEach(function (it) {
			var st = fin[it.id].state;
			var shown = renames(st) ? 'chg' : st; // o filtro: ganhou _2 está entre os que mudam

			count.all++;
			count[shown]++;
			if (st === 'dup') count.dup++;
			if (renames(st) && it.use) used++;
			if (state.filter !== 'all' && state.filter !== shown) return;
			if (q && fold(it.name + ' ' + target(it)).indexOf(q) < 0) return;
			list.push(it);
		});

		return { count: count, used: used, list: list };
	}

	function render(keepFocus) {
		var fin = finals();
		var t = tally(fin);
		var box = $('fl-rows');
		var focused = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
		var focusedId = focused != null ? document.activeElement.id : '';
		var caret = focused != null ? document.activeElement.selectionStart : 0;
		// a rolagem do texto dentro do campo refeito: sem ela, o navegador rola o texto até o cursor e o deixa colado
		// na borda (sem a margem), escondendo o começo do nome
		var scroll = focused != null ? document.activeElement.scrollLeft : 0;
		var lastDir = null;

		box.textContent = '';
		t.list.forEach(function (it) {
			if (it.dir !== lastDir) {
				var group = el('div', 'fl-group');

				lastDir = it.dir;
				group.innerHTML = ICON.folder;
				group.appendChild(el('span', null, it.dir ? state.name + ' / ' + it.dir.split('/').join(' / ') : state.name));
				box.appendChild(group);
			}
			box.appendChild(makeRow(it, fin[it.id]));
		});

		if (!box.children.length) box.appendChild(el('p', 'fl-empty', emptyText(t.count)));

		totals(t.count, t.used);

		if (focused != null) {
			var again = (focusedId && $(focusedId)) || $('fl-new-' + focused); // a caixa ou o campo (a seta de voltar some: o campo)

			if (again) {
				again.focus();
				try {
					again.setSelectionRange(caret, caret);
				} catch (err) { }
				again.scrollLeft = scroll;
			}
		}

		return t.count;
	}

	// digitou no novo nome: as linhas são atualizadas no lugar, com o mesmo campo, e o navegador cuida do cursor e
	// da rolagem do texto (refazer o campo a cada tecla deixava o cursor colado na borda e o começo do nome
	// escondido). só refaz a lista se o que aparece nela mudou (o filtro esconde ou mostra uma linha)
	function typed() {
		var fin = finals();
		var t = tally(fin);
		var shown = $('fl-rows').querySelectorAll('.fl-row');
		var same = shown.length === t.list.length;

		for (var i = 0; same && i < shown.length; i++) same = shown[i].dataset.id === String(t.list[i].id);
		if (!same) return render(true);

		t.list.forEach(function (it, n) {
			// só a linha cujo resultado mudou (a digitada e as que ganharam ou perderam o sufixo por causa dela)
			if (shown[n].dataset.result !== result(it, fin[it.id])) update(shown[n], makeRow(it, fin[it.id]));
		});
		totals(t.count, t.used);
	}

	// a linha na tela fica com a situação, o sufixo, os avisos e a seta da linha nova, mas com o mesmo campo
	function update(row, fresh) {
		var wrap = row.querySelector('.fl-new-wrap');
		var input = wrap.querySelector('.fl-new');
		var freshWrap = fresh.querySelector('.fl-new-wrap');

		row.className = fresh.className;
		row.dataset.result = fresh.dataset.result;
		while (input.nextSibling) wrap.removeChild(input.nextSibling);
		while (freshWrap.firstChild) {
			if (freshWrap.firstChild.classList.contains('fl-new')) freshWrap.removeChild(freshWrap.firstChild);
			else wrap.appendChild(freshWrap.firstChild);
		}
		row.replaceChild(fresh.querySelector(':scope > .fl-st'), row.querySelector(':scope > .fl-st'));
	}

	// uma linha da tabela: a chave, o tipo, o nome de hoje, o novo nome (o campo), o resto do nome e a situação
	// o que a linha mostra além do nome digitado (typed): igual, ela fica como está
	function result(it, f) {
		return JSON.stringify([f.state, f.suffix || '', it.custom != null, !!it.use, reason(it, f), f.state === 'dup' ? dupNote(f) : '', state.busy]);
	}

	function makeRow(it, f) {
		var st = f.state;
		var row = el('div', 'fl-row is-' + st + (it.custom != null ? ' is-edited' : ''));
		var cb = el('input', 'fl-cb');
		var cur = el('span', 'fl-cur');
		var wrap = el('span', 'fl-new-wrap');
		var input = el('input', 'fl-new');
		// o elo: o item em uso que muda de nome (também o que ganhou _2: o aviso vai ao lado do sufixo). assim os elos
		// visíveis batem com a contagem "em uso" do rodapé
		var icon = renames(st) && it.use ? 'use' : st;
		var mark = el('span', 'fl-st is-' + icon);
		var why = reason(it, f);
		var end = el('span', 'fl-ext', tail(it));

		row.dataset.id = it.id;
		row.dataset.result = result(it, f);
		cb.type = 'checkbox';
		cb.checked = it.on;
		cb.disabled = state.busy;
		cb.id = 'fl-on-' + it.id;
		cb.dataset.id = it.id;
		cb.setAttribute('aria-label', 'renomear ' + it.name);
		cb.addEventListener('change', function () {
			it.on = this.checked;
			state.step = 0;
			render(true);
		});

		cur.appendChild(el('span', null, it.name));
		cur.appendChild(el('i', null, tail(it)));
		cur.title = it.name + tail(it) + (it.kind === 'seq' ? ' · sequência de ' + plural(it.count, 'imagem', 'imagens') : '');

		input.type = 'text';
		input.value = target(it);
		input.id = 'fl-new-' + it.id;
		input.dataset.id = it.id;
		input.spellcheck = false;
		input.autocomplete = 'off';
		input.disabled = st === 'off' || state.busy;
		input.setAttribute('aria-label', 'novo nome de ' + it.name);
		input.addEventListener('input', function () {
			it.custom = this.value === suggest(it) ? null : this.value;
			state.step = 0;
			typed();
		});
		wrap.appendChild(input);
		// o sufixo que o nome ganhou vem antes dos quadros e da extensão, em destaque
		if (f.suffix) end.insertBefore(el('b', 'fl-suffix', f.suffix), end.firstChild);
		wrap.appendChild(end);
		// ganhou _2 e está em uso: o elo fica na situação e o aviso, logo depois do sufixo
		if (st === 'dup' && icon === 'use') {
			var warn = el('span', 'fl-st is-dup');

			warn.innerHTML = STATE_ICON.dup;
			warn.title = dupNote(f);
			warn.setAttribute('aria-label', warn.title);
			wrap.appendChild(warn);
		}

		// o nome editado à mão: a seta volta para a sugestão
		if (it.custom != null && !state.busy) {
			var reset = el('button', 'fl-reset');

			reset.type = 'button';
			reset.dataset.id = it.id;
			reset.title = 'voltar para a sugestão';
			reset.setAttribute('aria-label', 'voltar para a sugestão de ' + it.name);
			reset.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4.5 9.5 9 5" /><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" /></svg>';
			reset.addEventListener('click', function () {
				it.custom = null;
				state.step = 0;
				render(true);
			});
			wrap.appendChild(reset);
		}

		mark.innerHTML = STATE_ICON[icon];
		mark.title = why;
		mark.setAttribute('aria-label', why);

		row.appendChild(cb);
		row.insertAdjacentHTML('beforeend', ICON[it.kind] || ICON.file);
		row.appendChild(cur);
		row.appendChild(el('span', 'fl-arrow', '→'));
		row.appendChild(wrap);
		row.appendChild(mark);

		return row;
	}

	// as contagens dos filtros, a chave de todos e o rodapé
	function totals(count, used) {
		['all', 'chg', 'same', 'bad', 'off'].forEach(function (k) {
			$('fl-n-' + k).textContent = count[k];
		});
		Array.prototype.forEach.call(document.querySelectorAll('.fl-chip'), function (chip) {
			chip.classList.toggle('is-on', chip.dataset.filter === state.filter);
		});

		var all = $('fl-all');

		all.checked = state.items.length > 0 && state.items.every(function (it) {
			return it.on;
		});
		all.indeterminate = !all.checked && state.items.some(function (it) {
			return it.on;
		});
		all.disabled = state.busy || !state.items.length;

		footer(count, used);
	}

	function emptyText(count) {
		if (!state.loaded) return 'lendo a pasta…';
		if (!state.path) return 'escolha a pasta em cima: a pastinha do campo, ou cole o caminho e Enter.';
		if (!count.all) return 'nada para renomear nesta pasta (os projetos e os arquivos de sistema ficam de fora).';

		return 'nada nesta situação.';
	}

	// o rodapé: o aviso do que vai acontecer e o botão (o segundo clique confirma)
	function footer(count, used) {
		var go = $('fl-go');

		$('fl-back').hidden = state.busy || state.step !== 1; // renomeando, voltar não cancela nada: some
		$('fl-undo').disabled = state.busy || !state.undo;
		$('fl-undo').title = state.undo ? 'desfazer a última renomeação: ' + plural(state.undo.count, 'item', 'itens') + ' em ' + state.undo.folder : 'desfazer a última renomeação (nada para desfazer)';
		go.classList.toggle('is-confirm', state.step === 1 && !state.renomeando);
		go.classList.toggle('button-primary', !state.renomeando);
		go.classList.toggle('button-secondary', state.renomeando);

		if (state.renomeando) return botaoOcupado();
		if (state.busy) return void (go.disabled = true); // desfazendo, ou relendo a pasta depois

		// os com problema não travam: renomeia o que dá, eles ficam como estão (e continuam na lista para resolver depois)
		var left = count.bad ? ' · ' + plural(count.bad, 'com problema fica como está', 'com problema ficam como estão') : '';

		go.textContent = state.step === 1 ? 'Confirmar: renomear ' + count.chg : count.all ? 'Renomear: ' + count.chg : 'Renomear';
		go.disabled = !count.chg;
		if (!state.note) status(count.all ? plural(count.chg, 'muda', 'mudam') + (count.dup ? ' (' + count.dup + ' com sufixo: confira)' : '') + ' · ' + count.same + ' no padrão' + left + (count.off ? ' · ' + plural(count.off, 'desligado', 'desligados') : '') + (used ? ' · ' + used + ' em uso (religados depois)' : '') + (state.truncated ? ' · a pasta tem mais itens do que a lista mostra' : '') : '');
	}

	// o botão principal enquanto renomeia: Parar; depois do clique, Parando… (desligado) até o lote terminar
	function botaoOcupado() {
		var go = $('fl-go');

		go.textContent = state.parando ? 'Parando…' : 'Parar';
		go.disabled = state.parando;
		status((state.parando ? 'terminando este lote… ' : 'renomeando… ') + state.andamento.done + ' de ' + plural(state.andamento.total, 'item', 'itens'));
	}

	// o progresso: uma barra fina entre a tabela e o rodapé, a contagem na linha de status e o Parar no botão
	function progress(done, total) {
		var bar = $('fl-progress');

		bar.hidden = total == null;
		if (total == null) return;
		state.andamento = { done: done, total: total };
		bar.firstChild.style.width = (total ? Math.round(done / total * 100) : 0) + '%';
		botaoOcupado();
	}

	// renomeando, a janela trava no que já está na tela: a pasta, as chaves, os filtros, o desfazer e as linhas. os
	// campos saem do Tab (desligar de vez apagaria o contorno de 50% que o CSS já dá) e perdem o foco
	function travar(on) {
		$('files').classList.toggle('is-busy', on);
		Array.prototype.forEach.call(document.querySelectorAll('#fl-path, #fl-pick, .fl-opts input, .fl-chip, #fl-q'), function (c) {
			if (on) {
				c.tabIndex = -1;
				if (c === document.activeElement) c.blur();
			} else {
				c.removeAttribute('tabindex');
			}
		});
		// o menu também: recarregar o painel no meio largaria os lotes que faltam e o religar
		Array.prototype.forEach.call(document.querySelectorAll('#app-menu button[data-action]'), function (b) {
			b.disabled = on;
		});
	}

	// o Parar: o lote em andamento termina (a janela só olha entre um lote e outro) e a renomeação para. só a pausa conta:
	// quem clica várias vezes seguidas quer parar
	function parar() {
		if (!state.renomeando || state.parando || !segundo.vale()) return;

		state.parando = true;
		botaoOcupado();
	}

	/* ---------- ler, renomear, desfazer ---------- */

	// o caminho relativo de um item (a pasta, o nome, a extensão e o tipo): o mesmo item depois de reler
	function keyOf(it) {
		return [it.dir, it.name, it.ext || '', it.kind].join('\n');
	}

	// guarda o que a pessoa mexeu nos itens da lista (o nome editado e a chave desligada)
	function keep() {
		state.items.forEach(function (it) {
			if (it.custom != null || !it.on) state.kept[keyOf(it)] = { custom: it.custom, on: it.on };
			else delete state.kept[keyOf(it)];
		});
	}

	// keepEdits: reler a mesma pasta por causa das subpastas, ou depois de parar ou falhar: os itens que continuam na lista
	// ficam com o nome editado e a chave (e os novos chegam com a sugestão); se a pasta não responder, a lista fica como
	// está. sem keepEdits (outra pasta, depois de renomear ou desfazer tudo), tudo volta para a sugestão
	// → a resposta do host, ou null se a leitura falhou
	async function load(path, keepEdits) {
		var leitura = ++state.leitura;
		var before = state.items;

		if (path !== state.path) state.meio = false;
		if (state.meio) keepEdits = true;
		if (keepEdits) keep();
		else state.kept = {};
		state.note = '';
		state.step = 0;
		state.loaded = false;
		state.items = [];
		render();

		var res = null;
		var kind = '';

		try {
			res = await call('filesList', { path: path, sub: $('fl-o-sub').checked });
			if (leitura !== state.leitura) return null; // outra leitura já foi pedida

			state.path = res.path;
			state.name = res.name;
			state.truncated = !!res.truncated;
			state.others = res.others || {};
			state.undo = res.undo || null;
			state.items = (res.items || []).map(function (it, i) {
				var was = state.kept[keyOf(it)];

				it.id = i;
				it.on = was ? was.on : true;
				it.custom = was && was.custom !== suggest(it) ? was.custom : null;

				return it;
			});
			$('fl-path').value = res.path;
			$('fl-path').scrollLeft = $('fl-path').scrollWidth; // o fim do caminho (a pasta) à vista

			// o que a renomeação de antes tinha deixado por religar
			if (res.religados) state.note = plural(res.religados, 'item religado', 'itens religados') + ' no projeto, da renomeação de antes';
			if (res.aviso) {
				state.note += (state.note ? ' · ' : '') + PAD_UTIL.errorText(res.aviso);
				kind = 'error';
			}
		} catch (err) {
			if (leitura !== state.leitura) return null;
			if (keepEdits) state.items = before;
			state.note = err.message;
			kind = 'error';
		}

		state.loaded = true;
		render();
		if (state.note) status(state.note, kind);

		return res;
	}

	var BATCH = 10; // itens por chamada ao After

	// os itens que o host renomeou (ids) ficam na lista como estão no disco: com o nome novo e sem nada a mudar, mesmo que a
	// regra sugira outro (o nome editado). a pasta renomeada leva os de dentro
	function aplicar(ids, list) {
		var feito = {};
		var byId = {};

		ids.forEach(function (id) {
			feito[id] = true;
		});
		state.items.forEach(function (it) {
			byId[it.id] = it;
		});
		list.forEach(function (r) {
			var it = byId[r.id];

			if (!it || !feito[r.id]) return;

			var was = (it.dir ? it.dir + '/' : '') + it.name;

			delete state.kept[keyOf(it)];
			it.name = r.to;
			it.custom = r.to;
			if (it.kind !== 'folder') return;

			var now = (it.dir ? it.dir + '/' : '') + it.name;

			state.items.forEach(function (x) {
				if (x.dir === was || x.dir.indexOf(was + '/') === 0) x.dir = now + x.dir.slice(was.length);
			});
		});
	}

	// o foco depois da ação: numa linha, volta para o mesmo arquivo (a lista é refeita, e a posição dele pode mudar); fora
	// dela, para o botão de onde saiu
	function guardarFoco() {
		var a = document.activeElement;
		var campo = /^(fl-new-|fl-on-)(\d+)$/.exec((a && a.id) || '');
		var it = campo && state.items.filter(function (x) {
			return x.id === Number(campo[2]);
		})[0];
		var botoes = [$('fl-go'), $('fl-undo')];

		if (!it) return PAD_UTIL.guardarFoco(botoes);

		return function () {
			var now = document.activeElement;

			if (now && now !== document.body && !now.disabled) return; // a pessoa já levou o foco para outro lugar

			var key = keyOf(it); // com o nome novo (aplicar)
			var again = state.items.filter(function (x) {
				return keyOf(x) === key;
			})[0];

			[again && $(campo[1] + again.id)].concat(botoes).some(function (node) {
				if (!node || node.disabled) return false;
				node.focus();

				return true;
			});
		};
	}

	// o erro no meio: { texto: o que a pessoa lê, resto: as outras linhas (os avisos que vieram junto), codigo }
	function partirErro(message) {
		var m = /^([\s\S]*) · (PAD_[A-Z0-9_]+)$/.exec(PAD_UTIL.errorText(message));
		var linhas = (m ? m[1] : String(message)).split(/\s*\n\s*/);

		return { texto: linhas[0].replace(/[\s.]+$/, ''), resto: linhas.slice(1).join(' · '), codigo: m ? m[2] : 'PAD_099' };
	}

	// os avisos da ação, com o que a leitura da pasta, logo depois dela, disse do religar: se ela religou, o aviso de antes não vale
	function avisosDepois(warnings, lida) {
		return warnings.filter(function (w) {
			return !lida || !/^#PAD_19[01]\b/.test(w);
		}).concat(lida && lida.aviso ? [lida.aviso] : []);
	}

	async function rename() {
		var fin = finals();
		var list = state.items.filter(function (it) {
			return renames(fin[it.id].state);
		}).map(function (it) {
			return { id: it.id, dir: it.dir, name: it.name, ext: it.ext, kind: it.kind, sep: it.sep || '', pad: it.pad || 0, to: fin[it.id].name };
		});

		if (!list.length) return;

		// a mesma ordem do host (arquivos antes das pastas, as pastas de dentro para fora), para os lotes não
		// quebrarem o caminho uns dos outros
		var depth = function (it) {
			return it.dir ? it.dir.split('/').length : 0;
		};

		list.sort(function (x, y) {
			var fx = x.kind === 'folder' ? 1 : 0;
			var fy = y.kind === 'folder' ? 1 : 0;

			return fx !== fy ? fx - fy : depth(y) - depth(x);
		});

		var voltarFoco = guardarFoco();

		state.busy = true;
		state.renomeando = true;
		state.parando = false;
		segundo.armar(); // o Parar logo depois do Confirmar não vale (o clique duplo)
		state.andamento = { done: 0, total: list.length };
		travar(true);
		render(); // as linhas travadas, o Parar no lugar do botão e a seta de voltar fora
		progress(0, list.length);

		var note = '';
		var kind = '';
		var count = 0;
		var tentados = 0; // os itens dos lotes que voltaram do After (inteiros: o lote em andamento sempre termina)
		var feitos = [];
		var falha = null;
		var errors = [];
		var warnings = [];

		// em lotes: cada um volta do After e a barra anda (o registro do desfazer junta todos, pela vez). só junta ao
		// registro depois de um lote que gravou nele: se os primeiros não renomearam nada, o registro ainda é o de antes
		// (outra renomeação), e juntar nele faria o desfazer voltar aquela também
		var vez = 'j' + Date.now() + '-' + Math.floor(Math.random() * 100000);
		var wrote = false;
		var ops = [];

		try {
			for (var at = 0; at < list.length && !state.parando; at += BATCH) {
				var res = await call('filesRename', { path: state.path, items: list.slice(at, at + BATCH), vez: vez, restam: Math.max(0, list.length - at - BATCH), append: wrote, religar: false });

				// sem o registro gravado, o guardado é de outra renomeação: o lote seguinte também não junta nele
				if (res.count > 0) {
					wrote = res.registrado !== false;
					state.undo = res.undo || null;
				}
				warnings = warnings.concat(res.warnings || []);
				count += res.count || 0;
				ops = ops.concat(res.ops || []);
				feitos = feitos.concat(res.feitos || []);
				errors = errors.concat(res.errors || []);
				tentados = Math.min(at + BATCH, list.length);
				progress(tentados, list.length);
			}
		} catch (err) {
			falha = err;
		}

		var parado = state.parando && !falha && tentados < list.length;
		var rel = {};

		// o religar de todos os lotes de uma vez, no fim, também quando parou ou falhou no meio: o que foi renomeado
		// no disco volta ao projeto. um passo só do Ctrl+Z (O ARQUIVISTA: religar). depois de uma falha, também sem trocas
		// recebidas: a resposta do lote pode ter se perdido, e o registro sabe o que ele fez
		if (ops.length || falha) {
			try {
				rel = await call('filesReligar', { vez: vez, ops: ops });
				warnings = warnings.concat(rel.warnings || []);
			} catch (err) {
				if (!falha) warnings.push(err.message);
			}
		}
		if (rel.renomeados) {
			feitos = feitos.concat(rel.renomeados);
			count = Math.max(count, rel.renomeados.length);
		}

		progress(0, null);
		state.renomeando = false;
		state.parando = false;
		state.meio = !!falha || parado || errors.length > 0;
		if (state.meio) aplicar(feitos, list);

		var lida = await load(state.path); // a janela continua travada até a lista voltar

		sequencia.armar();
		state.busy = false;
		travar(false);

		var religados = (rel.religados || 0) + ((lida && lida.religados) || 0);
		var avisos = avisosDepois(warnings, lida);
		var faltam = faltamTexto(render().chg); // o mesmo número do botão
		var codigo = '';

		if (falha) {
			// o texto do erro primeiro, depois quantos foram e quantos faltam, e o código no fim ("a rede caiu: 40 renomeados, faltam 60 · PAD_058")
			var partes = partirErro(falha.message);

			codigo = ' · ' + partes.codigo;
			note = partes.texto + ': ' + plural(count, 'renomeado', 'renomeados') + ', ' + faltam + (partes.resto ? ' · ' + partes.resto : '');
			kind = 'error';
		} else if (parado) {
			note = 'parado: ' + plural(count, 'renomeado', 'renomeados') + (religados ? ' · ' + plural(religados, 'religado', 'religados') : '') + ' · ' + faltam;
		} else {
			note = plural(count, 'renomeado', 'renomeados') + (religados ? ' · ' + plural(religados, 'religado', 'religados') + ' no projeto' : '');
		}
		if (errors.length) {
			note += ' · ' + plural(errors.length, 'não mudou', 'não mudaram') + ': ' + errors[0].name + ' (' + errors[0].error + ')';
			kind = 'error';
		}
		if (avisos.length) {
			note += ' · ' + PAD_UTIL.errorText(avisos[0]);
			kind = 'error';
		}
		note += codigo;
		note = comCodigo(note, errors);

		state.note = note;
		status(note, kind);
		voltarFoco();
	}

	// itens que não mudaram, sem outro erro com código: o deles (sem ele, a linha de status diria que o erro é inesperado)
	function comCodigo(note, errors) {
		return errors.length && !/· PAD_\d+$/.test(note) ? note + ' · PAD_192' : note;
	}

	function faltamTexto(n) {
		if (!n) return 'não falta nenhum';

		return n === 1 ? 'falta 1' : 'faltam ' + n;
	}

	// A data de criação de um item (AAAA-MM-DD HH:MM), lida pelo Node do painel na hora de exportar (sem passar pelo
	// After). a sequência vale pelo primeiro quadro. '' quando não dá para ler (no navegador, ou o sistema não guarda)
	function createdAt(fs, path, it) {
		if (!fs) return '';

		var real = path;

		if (it.kind === 'seq') {
			var first = /\[(\d+)-\d+\]/.exec(it.frames || '');

			real = path.replace(/\[\d+-\d+\](?=\.[^.\\\/]*$|$)/, first ? first[1] : '');
		}

		try {
			var st = fs.statSync(real);
			var d = st.birthtimeMs > 0 ? st.birthtime : st.mtime; // sem a data de criação, a da última alteração
			var two = function (n) {
				return (n < 10 ? '0' : '') + n;
			};

			return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
		} catch (err) {
			return '';
		}
	}

	// A lista da pasta num .csv: o nome de cada item, o caminho dele e a data de criação (como estão agora, todos os
	// da lista, sem os filtros). separado por ';' e com o BOM do UTF-8: o Excel em português abre direto, com os
	// acentos certos
	function exportCsv() {
		if (!state.path || !state.items.length) return status('escolha uma pasta com itens para exportar a lista.', 'error');

		var sep = state.path.indexOf('\\') >= 0 ? '\\' : '/';
		var cell = function (text) {
			return '"' + String(text).replace(/"/g, '""') + '"';
		};
		var rows = ['nome;caminho;criado em'];
		var fs = PAD_NODE.fs;

		state.items.forEach(function (it) {
			var name = it.name + tail(it);
			var path = state.path.replace(/[\\\/]+$/, '') + (it.dir ? sep + it.dir.split('/').join(sep) : '') + sep + name;

			rows.push(cell(name) + ';' + cell(path) + ';' + cell(createdAt(fs, path, it)));
		});

		var text = '\ufeff' + rows.join('\r\n') + '\r\n';
		var file = PAD_BRIDGE.pickSaveFile('Salvar a lista da pasta', (state.name || 'lista') + '.csv', ['csv']);

		if (!PAD_BRIDGE.inCep()) return status('lista com ' + plural(rows.length - 1, 'item', 'itens') + ' (no navegador não grava o arquivo)');
		if (!file) return;
		if (!/\.csv$/i.test(file)) file += '.csv';
		if (!PAD_BRIDGE.writeTextFile(file, text)) return status('#PAD_117 - não foi possível gravar ' + file, 'error');

		state.note = 'lista salva: ' + file.replace(/^.*[\\\/]/, '') + ' (' + plural(rows.length - 1, 'item', 'itens') + ')';
		status(state.note);
	}

	async function undo() {
		if (state.busy || !state.undo) return;

		var voltarFoco = guardarFoco();

		state.busy = true;
		state.step = 0;
		travar(true); // como o renomear: nada muda na janela enquanto os nomes voltam
		render();
		status('desfazendo…');

		var note = '';
		var kind = '';
		var res = {};
		var falha = '';

		try {
			res = await call('filesUndo', { folder: state.undo.folder }); // a que o botão oferece
			state.undo = res.undo || null;
		} catch (err) {
			falha = err.message;
			kind = 'error';
		}

		var lida = state.path ? await load(state.path) : null; // a janela que acabou de abrir ainda não tem pasta

		state.busy = false;
		travar(false);
		render();

		if (falha) {
			note = falha;
		} else {
			var religados = (res.religados || 0) + ((lida && lida.religados) || 0);
			var avisos = avisosDepois(res.warnings || [], lida);

			note = plural(res.count, 'item voltou', 'itens voltaram') + ' ao nome de antes' + (religados ? ' · ' + plural(religados, 'religado', 'religados') + ' no projeto' : '');
			// o que não voltou fica guardado: o botão continua, para tentar de novo
			if (res.errors && res.errors.length) {
				note += ' · ' + plural(res.errors.length, 'ficou faltando', 'ficaram faltando') + ' (' + res.errors[0].name + ': ' + res.errors[0].error + '): resolva e desfaça de novo';
				kind = 'error';
			}
			if (avisos.length) {
				note += ' · ' + PAD_UTIL.errorText(avisos[0]);
				kind = 'error';
			}
			note = comCodigo(note, res.errors || []);
		}

		state.note = note;
		status(note, kind);
		voltarFoco();
	}

	/* ---------- início ---------- */

	function saveOpts() {
		pref(PREF_OPTS, JSON.stringify({ files: $('fl-o-files').checked, folders: $('fl-o-folders').checked, sub: $('fl-o-sub').checked, prefix: $('fl-o-prefix').checked }));
	}

	function bind() {
		// as chaves lembradas (neste computador); as subpastas começam desligadas
		try {
			var saved = JSON.parse(pref(PREF_OPTS) || 'null');

			if (saved) {
				$('fl-o-files').checked = saved.files !== false;
				$('fl-o-folders').checked = saved.folders !== false;
				$('fl-o-sub').checked = saved.sub === true;
				$('fl-o-prefix').checked = saved.prefix !== false;
			}
		} catch (err) { }

		['fl-o-files', 'fl-o-folders', 'fl-o-prefix'].forEach(function (id) {
			$(id).addEventListener('change', function () {
				state.step = 0;
				state.note = '';
				saveOpts();
				render();
			});
		});
		// as subpastas mudam a lista: a pasta é lida de novo, mantendo o que a pessoa editou
		$('fl-o-sub').addEventListener('change', function () {
			saveOpts();
			if (state.path) load(state.path, true);
		});

		Array.prototype.forEach.call(document.querySelectorAll('.fl-chip'), function (chip) {
			chip.addEventListener('click', function () {
				state.filter = chip.dataset.filter;
				render();
			});
		});
		var filtrar = PAD_UTIL.depoisDeDigitar(function () {
			render(true);
		});

		filtrar.guard($('fl-rows'), $('fl-q'), function (node) {
			return node.id ? $(node.id) : null;
		});

		$('fl-q').addEventListener('input', filtrar);
		$('fl-q').addEventListener('keydown', function (e) {
			if (e.key === 'Enter' || e.key === 'Tab') filtrar.now();
		});
		$('fl-all').addEventListener('change', function () {
			var on = this.checked;

			state.items.forEach(function (it) {
				it.on = on;
			});
			state.step = 0;
			render();
		});

		$('fl-pick').addEventListener('click', function () {
			if (state.busy) return;

			var picked = PAD_BRIDGE.pickFolder('A pasta com os arquivos para renomear', state.path || $('fl-path').value);

			if (picked) load(picked);
		});
		// arrastar uma pasta do Finder / Explorer para a janela: ela vira a pasta (um arquivo solto traz a pasta dele)
		var root = $('files');

		window.addEventListener('dragover', function (e) {
			e.preventDefault(); // sem isto o painel abriria o arquivo no lugar da janela
			if (e.dataTransfer) e.dataTransfer.dropEffect = state.busy ? 'none' : 'copy';
			root.classList.toggle('is-drop', !state.busy);
		});
		window.addEventListener('dragleave', function (e) {
			if (!e.relatedTarget) root.classList.remove('is-drop');
		});
		window.addEventListener('drop', function (e) {
			e.preventDefault();
			root.classList.remove('is-drop');

			var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
			var path = file && file.path ? String(file.path) : '';

			if (!path || state.busy) return;

			try {
				var stat = window.cep && window.cep.fs && window.cep.fs.stat(path);

				if (stat && stat.err === 0 && stat.data && !stat.data.isDirectory()) path = path.replace(/[\\/][^\\/]*$/, '');
			} catch (err) { }

			load(path);
		});
		$('fl-path').addEventListener('keydown', function (e) {
			if (e.key !== 'Enter') return;

			e.preventDefault();
			if (state.busy || e.repeat) return; // renomeando, a pasta não troca (a leitura nova desfaria a renomeação na tela)

			var path = PAD_UTIL.limparCaminho(this.value); // o caminho colado com aspas ("Copiar como caminho" do Windows)

			if (path) load(path);
		});

		// o primeiro clique mostra quantos mudam e pede a confirmação; o segundo renomeia
		// (renomeando, o mesmo botão é o Parar)
		$('fl-go').addEventListener('click', function (e) {
			if (state.renomeando) return parar();
			if (state.busy) return;
			if (!sequencia.vale()) return sequencia.armar(); // ainda é a de quem clicava no Parar: não recomeça a renomeação
			if (state.step === 0) {
				state.step = 1;
				state.note = '';
				segundo.armar();

				return void render(true); // o Ctrl+Enter num campo da lista: o foco fica nele
			}
			if (!segundo.vale(e)) return; // o segundo do clique duplo, ou o Ctrl+Enter logo atrás do primeiro: não confirma
			state.step = 0;
			rename();
		});
		$('fl-back').addEventListener('click', function () {
			state.step = 0;
			render();
			$('fl-go').focus(); // a seta some
		});
		$('fl-undo').addEventListener('click', undo);
		PAD_KEYS.primary($('fl-go')); // Ctrl+Enter faz o botão principal

		var menu = $('app-menu');

		menu.addEventListener('click', async function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			try {
				if (btn.dataset.action === 'reread' && state.path && !state.busy) await load(state.path);
				if (btn.dataset.action === 'folder' && state.path) await call('openFolder', { path: state.path });
				if (btn.dataset.action === 'csv') exportCsv();
				if (btn.dataset.action === 'config') {
					await call('promeiroPedir', { para: 'configuracao', dados: { aba: 'rename' } });
					PAD_BRIDGE.openPanel('com.jmbillard.opadeiro.productions');
				}
				if (btn.dataset.action === 'docs') PAD_BRIDGE.openUrl(DOCS_URL);
				if (btn.dataset.action === 'reload') location.reload();
			} catch (err) {
				status(err.message, 'error');
			}
		});

		// fechar a janela no meio: o host ainda termina o lote que recebeu. pede o religar do que já foi; se o pedido não chegar, a
		// anotação dele avisa quando a janela abrir de novo
		window.addEventListener('beforeunload', function () {
			if (state.renomeando) call('filesReligar').catch(function () { });
		});

		start();
	}

	// a janela abre sempre vazia: a pasta é escolhida aqui (a pastinha, ou o caminho digitado e Enter). nada vem do
	// projeto aberto nem da última vez
	async function start() {
		try {
			var res = await call('filesStart');

			state.undo = res.undo || null;
			state.note = res.aviso || ''; // a renomeação de antes ficou por religar
		} catch (err) { }

		state.loaded = true;
		render();
		if (state.note) status(state.note, 'error');
		$('fl-path').focus();
	}

	bind();
})();
