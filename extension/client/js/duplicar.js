/*

---------------------------------------------------------------
> A FORMINHA — duplicar a comp aberta
---------------------------------------------------------------

Duplica a comp aberta e preenche os layers de texto selecionados, só na memória (sem template, sem arquivo). O host
(duplicar.jsx) lê a comp e a seleção, diz o nome de cada versão e faz o trabalho; aqui a pessoa digita o input (o
mesmo do preenchimento completo: uma linha por layer, linha vazia separa as versões), confere os nomes e duplica.

  - o nome de cada versão segue o da comp de hoje: o trecho que é o texto de um layer selecionado muda; a regra
    do renomear (configuração > renomear) dá a caixa, os acentos e o separador;
  - com 1 layer, a versão inteira (pode ter várias linhas) vai para ele; com 2 ou mais, uma linha por layer, como n'A
    FORMA. para um layer com várias linhas, o separador: uma linha só com ele divide a versão em partes. o input é
    dividido pela regra dos dois preenchimentos (regras/config-do-template.js: versoes);
  - o nome digitado na tabela é absoluto: vale como está, por cima até do layer de nome (script_template_name);
  - com menos linhas que layers, o layer sem linha fica escondido; com mais, as que sobram são ignoradas. os dois
    casos aparecem no ícone da linha (o motivo na dica) e a linha ignorada vem riscada entre os chips;
    a primeira delas vai também por extenso, na dica embaixo do input;
  - AA / aa / Aa trocam a caixa de todo o texto do input;
  - no fim, Desfazer tira do projeto as comps que este lote (o clique em Duplicar) criou e devolve o texto.

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)
	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/templates.md#a-forminha';
	var POLL_MS = 1500; // a comp aberta e a seleção
	var PLAN_MS = 220; // a espera depois de digitar, antes de pedir os nomes ao host
	var DICA_MS = 400; // a espera depois de digitar, antes de a dica aparecer (a versão pode estar no meio)
	var DIGITANDO_MS = 2000; // sem tecla por esse tempo, a pessoa parou: a dica fala também do bloco onde está o cursor
	var CONFIRMA_MS = 4000; // o segundo clique do Desfazer
	var DUPLO_MS = 700; // um clique a menos que isso da troca do botão é o segundo de um clique duplo: não vale

	var ICON_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>';
	var ICON_WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>';
	var ICON_WAIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>';
	var ICON_GO = '<svg viewBox="0 0 24 24" aria-hidden="true" class="lt-spin"><path d="M12 4a8 8 0 1 1-8 8" /></svg>';
	var ICON_OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4.5h5.5V10" /><path d="M19.5 4.5 11 13" /><path d="M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10" /></svg>';
	var ICON_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4.5 9.5 9 5" /><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" /></svg>';

	// info: o que o host leu (a comp e os layers); plan: os nomes sugeridos; edits: os nomes digitados, pelo texto
	// da versão (apagar uma versão do meio não leva o nome digitado para a seguinte)
	var state = { info: null, infoKey: '', plan: { names: [], existing: [] }, edits: {}, busy: false, note: '', noteKind: '', run: null };
	// run: duplicando ou feito → { lote, layers: quantos, unit, rows: [{ lines, name, st: 'wait'|'go'|'ok'|'warn'|'err', id, error }],
	// done, finished, aviso (o do host: em uso ou mexidas; espera o segundo clique do Desfazer), erro (do Desfazer) }
	var planTimer = null;
	var dicaTimer = null;
	var digitandoTimer = null;
	var digitando = false; // no input, tecla a tecla
	var enterEm = null; // onde o Enter que está apertado começou
	var confirmaTimer = null;
	var trocouEm = 0; // quando o botão da direita do rodapé trocou (Duplicar, Desfazer, Confirmar): vale para o DUPLO_MS
	var focarInput = true; // ao abrir: o foco vai para o input assim que ele puder ser usado
	var planSeq = 0;

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	var status = PAD_UTIL.statusLine('fw-status', { title: true });

	function plural(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	/* ---------- o input ---------- */

	// o separador das partes de uma versão (um layer cada). vazio, o padrão: uma linha por layer, como n'A FORMA. o
	// sugerido é o padrão de antes, que os textos antigos ainda trazem
	var SEP_SUGERIDO = '---';

	// "linha", a palavra de fundo do campo vazio, vale o mesmo digitada
	function separator() {
		var sep = $('lt-sep').value.trim();

		return sep.toLowerCase() === $('lt-sep').placeholder ? '' : sep;
	}

	// por partes: com 2 layers ou mais e o separador preenchido. com 1 layer, a versão inteira (todas as linhas)
	// vai para ele
	function byParts() {
		return !!(state.info && state.info.layers.length > 1 && separator());
	}

	// as versões, pela regra de todo input (a mesma do host, regras/config-do-template.js): o texto de cada layer
	function versions() {
		return PAD_CONFIG_DO_TEMPLATE.versoes($('lt-input').value, separator(), state.info ? state.info.layers.length : 0);
	}

	function keyOf(lines) {
		return lines.join('\u0001');
	}

	// o texto numa linha só, para os chips e as dicas (a quebra de linha vira ↵)
	function flat(text) {
		return String(text).replace(/\n/g, ' ↵ ');
	}

	function recase(text, how) {
		if (how === 'upper') return text.toUpperCase();
		if (how === 'lower') return text.toLowerCase();

		return text.toLowerCase().replace(/(^|[\s\-\/(])([a-zà-ÿ])/g, function (all, before, letter) {
			return before + letter.toUpperCase();
		});
	}

	function ready() {
		return !!(state.info && state.info.comp && state.info.layers.length);
	}

	/* ---------- a tela ---------- */

	// a comp: o nome de hoje, com cada trecho que é o texto de um layer selecionado marcado
	function renderComp() {
		var info = state.info;
		var box = $('lt-comp');
		var name = $('lt-comp-name');
		var vars = 0;

		name.textContent = '';
		box.classList.toggle('is-empty', !info || !info.comp);

		if (!info || !info.comp) {
			name.textContent = 'nenhuma comp aberta';
			box.title = 'abra a comp que vai ser duplicada';

			return;
		}

		(info.parts || []).forEach(function (part) {
			if (part.layer == null) return name.appendChild(el('span', vars || info.parts.length > 1 ? 'lt-fix' : '', part.text));

			vars++;
			name.appendChild(el('span', 'lt-var', part.text));
		});

		if (info.nameLayer) box.title = info.comp + '\n\na comp tem o layer script_template_name: o texto dele é o nome de cada versão (o nome digitado na tabela vale por cima)';
		else if (vars > 1) box.title = info.comp + '\n\ncada trecho marcado é o texto de um layer selecionado: todos mudam em cada versão';
		else if (vars) box.title = info.comp + '\n\no trecho marcado é o texto de um layer selecionado: muda em cada versão';
		else if (info.layers.length) box.title = info.comp + '\n\no nome não tem o texto dos layers: as versões levam o nome da comp + a 1ª linha';
		else box.title = info.comp;
	}

	function renderLayers() {
		var info = state.info;
		var box = $('lt-layers');
		var inName = {};

		box.textContent = '';
		if (!info) return;

		(info.parts || []).forEach(function (part) {
			if (part.layer != null) inName[part.layer] = true;
		});

		info.layers.forEach(function (layer, i) {
			var pill = el('span', 'lt-layer' + (inName[i] ? ' is-name' : ''));

			pill.title = 'layer ' + layer.index + ' · ' + layer.name + (inName[i] ? '\no texto dele está no nome da comp: muda em cada versão' : '') + '\nrecebe a ' + (i + 1) + 'ª linha de cada bloco';
			pill.appendChild(el('i', 'lt-num', String(i + 1)));
			pill.appendChild(el('span', null, layer.text || layer.name));
			box.appendChild(pill);
		});
	}

	// a situação de uma linha: o que fica de fora ou some nesta versão, e o nome que já existe
	function notesOf(lines, name, custom, planned, seen) {
		var count = state.info.layers.length;
		var extra = lines.length - count;
		var notes = [];
		var key = name.toUpperCase();

		if (custom != null && !name) notes.push('sem nome: a versão fica com o nome sugerido');
		if (custom != null && name && (seen[key] || state.plan.existing.indexOf(key) >= 0)) notes.push('já existe uma comp com este nome');
		if (custom == null && planned && planned.taken) notes.push('o nome já existia no projeto: ganhou o sufixo');
		var unit = byParts() ? ['parte ignorada', 'partes ignoradas'] : ['linha ignorada', 'linhas ignoradas'];

		if (extra > 0) notes.push(plural(extra, unit[0], unit[1]) + ': “' + lines.slice(count).map(flat).join(' / ') + '”');
		var blank = [];

		lines.forEach(function (text, n) {
			if (!text && n < count) blank.push(n + 1);
		});
		if (blank.length) notes.push((blank.length === 1 ? 'layer ' : 'layers ') + blank.join(', ') + (blank.length === 1 ? ' fica escondido' : ' ficam escondidos') + ' (texto vazio)');
		if (extra < 0) {
			var hidden = state.info.layers.slice(lines.length).map(function (layer, i) {
				return lines.length + i + 1;
			});

			notes.push((hidden.length === 1 ? 'layer ' : 'layers ') + hidden.join(', ') + (hidden.length === 1 ? ' fica escondido' : ' ficam escondidos') + ' (sem linha)');
		}
		if (name) seen[key] = true;

		return notes;
	}

	function renderRows(keepFocus) {
		var rows = $('lt-rows');
		var list = ready() ? versions() : [];
		var seen = {};
		var focused = keepFocus && document.activeElement && document.activeElement.getAttribute('data-key');

		rows.textContent = '';
		$('lt-table').hidden = !list.length;

		list.forEach(function (lines, at) {
			var key = keyOf(lines);
			var custom = state.edits.hasOwnProperty(key) ? state.edits[key] : null;
			var planned = state.plan.names[at] || null;
			var auto = planned ? planned.name : '';
			var name = custom != null ? custom.trim() : auto;
			var notes = notesOf(lines, name, custom, planned, seen);
			var row = el('div', 'fl-row' + (custom != null ? ' is-edited' : '') + (notes.length ? ' is-warn' : ''));
			var chips = el('span', 'lt-chips');
			var input = el('input', 'fl-new');
			var side = el('span');
			var st = el('span', 'fl-st ' + (notes.length ? 'is-warn' : 'is-ok'));

			// a versão em chips: um por linha, na ordem dos layers; a que sobra (ignorada) vem riscada
			lines.forEach(function (text, n) {
				var off = n >= state.info.layers.length;
				var chip = el('span', 'tag-chip' + (off ? ' is-off' : ''));

				chip.appendChild(el('span', null, text ? flat(text) : '(vazio)'));

				chip.title = off ? text + '\n\nignorada: não há layer para este texto' : text + '\n\nvai para o layer ' + (n + 1) + (state.info.layers[n] ? ' (' + state.info.layers[n].name + ')' : '');
				chips.appendChild(chip);
			});

			input.type = 'text';
			input.value = custom != null ? custom : auto;
			input.spellcheck = false;
			input.autocomplete = 'off';
			input.disabled = state.busy;
			input.setAttribute('data-key', key);
			input.setAttribute('aria-label', 'nome da comp da versão ' + (at + 1));
			// o layer de nome decide (só dá para saber depois de preencher): o campo vazio diz isso
			if (!auto && state.info.nameLayer) input.placeholder = 'pelo layer de nome';
			input.title = custom != null ? 'nome digitado: vale como está, por cima da regra e do layer de nome' : 'o nome da versão: clique para trocar (o digitado vale como está)';
			input.addEventListener('change', function () {
				var typed = input.value;

				if (typed.trim() === auto || (!typed.trim() && !auto)) delete state.edits[key];
				else state.edits[key] = typed;
				render(true);
			});
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) input.blur();
			});

			if (custom != null) {
				side = el('button', 'fl-reset');
				side.type = 'button';
				side.title = 'voltar ao nome sugerido' + (auto ? ': ' + auto : '');
				side.setAttribute('aria-label', 'voltar ao nome sugerido');
				side.innerHTML = ICON_BACK;
				side.disabled = state.busy;
				side.addEventListener('click', function () {
					delete state.edits[key];
					render();
				});
			}

			st.innerHTML = notes.length ? ICON_WARN : ICON_OK;
			st.title = notes.length ? notes.join('\n') : 'tudo certo';
			st.setAttribute('role', 'img');
			st.setAttribute('aria-label', notes.length ? notes.join('; ') : 'tudo certo');

			row.appendChild(chips);
			row.appendChild(el('span', 'fl-arrow', '→'));
			row.appendChild(input);
			row.appendChild(side);
			row.appendChild(st);
			rows.appendChild(row);
		});

		if (focused) {
			var again = rows.querySelector('[data-key="' + window.CSS.escape(focused) + '"]');

			if (again) again.focus();
		}

		return list.length;
	}

	// o rodapé só orienta quando não há o que duplicar: os avisos de cada versão estão nos ícones da tabela
	// o separador só vale com 2 layers ou mais; o texto de fundo do input diz como digitar
	function renderSeparator() {
		var many = !!(state.info && state.info.layers.length > 1);
		var sep = separator();
		var input = $('lt-input');

		$('lt-sep-box').hidden = !many;
		$('lt-sep').disabled = state.busy;

		if (state.info && state.info.layers.length === 1) input.placeholder = 'o texto do layer (pode ter várias linhas) · linha vazia separa os blocos';
		else if (many && sep) input.placeholder = 'o texto de cada layer separado por uma linha com ' + sep + ' · linha vazia separa os blocos';
		else input.placeholder = 'uma linha por layer · linha vazia separa os blocos';
	}

	// o bloco (a posição em versions()) onde está o cursor enquanto a pessoa digita; -1 se não está digitando
	function blocoDoCursor() {
		var input = $('lt-input');

		if (!digitando || document.activeElement !== input) return -1;

		// com uma letra no lugar do cursor, o último bloco do texto até ali é o dele
		return PAD_CONFIG_DO_TEMPLATE.versoes(input.value.slice(0, input.selectionStart) + 'x', separator(), state.info.layers.length).length - 1;
	}

	// a dica fixa: { longa, curta: [o texto; { b: '…' } em negrito], usar, bloco } da primeira versão com linha sobrando ou
	// faltando, ou do texto que ainda traz o separador de antes. null: nada a dizer. o bloco que está sendo digitado
	// ainda pode mudar: a dica não fala dele, a não ser que já estivesse falando
	function dicaDoInput(list) {
		var layers = state.info.layers;
		var count = layers.length;
		var sep = separator();

		if (count < 2 || !list.length) return null;

		var linhas = $('lt-input').value.split(/\r\n?|\n/).map(function (line) {
			return line.trim();
		});

		if (sep !== SEP_SUGERIDO && linhas.indexOf(SEP_SUGERIDO) >= 0 && (!sep || linhas.indexOf(sep) < 0)) {
			return { longa: ['o texto tem linhas ', { b: SEP_SUGERIDO }, ': usar como separador?'], usar: SEP_SUGERIDO };
		}

		var unit = sep ? ['parte', 'partes'] : ['linha', 'linhas'];

		var noCursor = blocoDoCursor();

		for (var at = 0; at < list.length; at++) {
			if (at === noCursor && Number($('lt-dica').getAttribute('data-bloco')) !== at + 1) continue;

			var lines = list[at];
			var extra = lines.length - count;
			var bloco = 'no bloco ' + (at + 1);

			if (extra > 0) {
				var sobra = { b: curto(lines.slice(count).map(flat).join(' / ')) };
				var quantas = extra === 1 ? 'sobra uma ' + unit[0] + ' ' : 'sobram ' + extra + ' ' + unit[1] + ' ';
				var longa = [quantas + bloco + ' (', sobra, '): são ' + count + ' layers.'];

				if (!sep) longa.push(' duas linhas no mesmo layer? escreva um separador, ex: ', { b: SEP_SUGERIDO });

				return { bloco: at + 1, longa: longa, curta: [quantas + bloco + ': ', sobra, extra === 1 ? ' fica de fora.' : ' ficam de fora.'] };
			}

			var vazio = lines.indexOf('');

			if (vazio >= 0) {
				var sem = 'o bloco ' + (at + 1) + ' não tem texto para o layer ' + (vazio + 1);

				return { bloco: at + 1, longa: [sem + ' (', { b: nomeDoLayer(vazio) }, '): ele fica escondido nessa versão.'], curta: [sem + ': ele fica escondido.'] };
			}

			if (extra < 0) {
				var some = layers.slice(lines.length).map(function (layer, i) {
					return lines.length + i;
				});
				var um = some.length === 1;
				var falta = (um ? 'falta uma ' + unit[0] : 'faltam ' + some.length + ' ' + unit[1]) + ' ' + bloco + ': ' + (um ? 'o layer ' : 'os layers ') + some.map(function (n) { return n + 1; }).join(', ');
				var fica = um ? ' fica escondido' : ' ficam escondidos';

				return { bloco: at + 1, longa: [falta + ' (', { b: curto(some.map(nomeDoLayer).join(', ')) }, ')' + fica + ' nessa versão.'], curta: [falta + fica + '.'] };
			}
		}

		return null;
	}

	function nomeDoLayer(n) {
		var layer = state.info.layers[n];

		return curto(layer.text || layer.name);
	}

	function curto(text) {
		return text.length > 60 ? text.slice(0, 59).trim() + '…' : text;
	}

	// escreve a dica (null: some). a mesma dica fica como está: o foco no botão dela não se perde e ela não é lida de novo
	function mostrarDica(dica, kind) {
		var box = $('lt-dica');
		var key = dica ? JSON.stringify([dica, kind]) : '';

		clearTimeout(dicaTimer);
		if (box.getAttribute('data-dica') === key) return;

		box.setAttribute('data-dica', key);
		box.setAttribute('data-bloco', (dica && dica.bloco) || 0);
		$('duplicar').classList.toggle('has-dica', !!dica && !kind);
		if (!dica) return (box.hidden = true);

		var span = el('span');

		function escrever(node, partes) {
			partes.forEach(function (part) {
				node.appendChild(part.b == null ? document.createTextNode(part) : el('b', null, part.b));
			});
			span.appendChild(node);
		}

		escrever(el('span', dica.curta ? 'lt-longa' : ''), dica.longa);
		if (dica.curta) escrever(el('span', 'lt-curta'), dica.curta);

		box.className = 'lt-dica' + (kind ? ' is-fim is-' + kind : '');
		box.innerHTML = ICON_WARN;
		box.appendChild(span);

		if (dica.usar) {
			var usar = el('button', 'lt-usar', 'usar ' + dica.usar);

			usar.type = 'button';
			usar.addEventListener('click', function () {
				$('lt-sep').value = dica.usar;
				trocarSeparador();
				$('lt-input').focus();
			});
			box.appendChild(usar);
		}

		box.hidden = false;
	}

	// a dica do input: some e se corrige na hora; para aparecer, espera a digitação parar
	function renderDica() {
		var dica = ready() ? dicaDoInput(versions()) : null;

		if (!dica || !$('lt-dica').hidden) return mostrarDica(dica);

		clearTimeout(dicaTimer);
		dicaTimer = setTimeout(function () {
			if (!state.run) mostrarDica(ready() ? dicaDoInput(versions()) : null);
		}, DICA_MS);
	}

	// parou de digitar (um tempo sem tecla, ou saiu do input): a dica pode falar do bloco onde está o cursor
	function parouDeDigitar() {
		clearTimeout(digitandoTimer);
		if (!digitando) return;

		digitando = false;
		if (!state.run) renderDica();
	}

	function renderFooter(count) {
		var go = $('lt-go');
		var info = state.info;
		var ok = ready();

		$('lt-input').disabled = state.busy || !ok;
		$('lt-reread').disabled = state.busy;
		Array.prototype.forEach.call(document.querySelectorAll('.lt-case'), function (btn) {
			btn.disabled = state.busy || !ok || !$('lt-input').value.trim();
		});

		if (state.busy) return;

		go.disabled = !ok || !count;
		go.textContent = ok && count ? 'Duplicar: ' + count : 'Duplicar';

		if (state.note) return status(state.note, state.noteKind);
		if (!info) return status('');
		if (!info.comp) return status('abra a comp que vai ser duplicada');
		if (!info.layers.length) return status('selecione na comp os layers de texto que mudam');
		if (!count) return status('digite o texto das versões');

		status('');
	}

	// duplicando e feito: a barra de progresso no lugar do input; a tabela mostra cada comp (na fila, criando,
	// criada); feita, cada uma abre no visualizador. o rodapé tem o voltar (para um preenchimento novo) e o Desfazer
	function renderRun() {
		var run = state.run;
		var total = run.rows.length;
		var pct = total ? Math.round(run.done / total * 100) : 100;
		var rows = $('lt-rows');

		$('duplicar').classList.toggle('is-running', !run.finished);
		$('duplicar').classList.toggle('is-done', run.finished);
		$('lt-head').hidden = true;
		$('lt-input-box').hidden = true;
		$('lt-progress').hidden = false;
		$('lt-progress-bar').style.width = pct + '%';
		$('lt-table').hidden = false;
		document.querySelector('#lt-table .fl-head').children[2].textContent = run.finished ? 'COMP CRIADA' : 'NOME DA COMP';

		rows.textContent = '';
		run.rows.forEach(function (item) {
			var row = el('div', 'fl-row' + (item.st === 'wait' ? ' is-wait' : ''));
			var chips = el('span', 'lt-chips');
			var st = el('span', 'fl-st is-' + item.st);
			var side = el('span');
			var tips = { wait: 'na fila', go: 'criando…', ok: 'criada', warn: 'criada, mas ' + item.error, err: 'não foi criada: ' + item.error };

			item.lines.forEach(function (text, n) {
				var off = n >= run.layers;
				var chip = el('span', 'tag-chip' + (off ? ' is-off' : ''));

				chip.appendChild(el('span', null, text ? flat(text) : '(vazio)'));
				chip.title = text;
				chips.appendChild(chip);
			});

			if (run.finished && item.id) {
				side = el('button', 'lt-open');
				side.type = 'button';
				side.title = 'abrir a comp ' + item.name;
				side.setAttribute('aria-label', side.title);
				side.innerHTML = ICON_OPEN;
				side.addEventListener('click', function () {
					call('duplicarOpen', { id: item.id }).catch(function (err) {
						status(err.message, 'error');
					});
				});
			}

			if (item.st === 'ok') st.innerHTML = ICON_OK;
			else if (item.st === 'go') st.innerHTML = ICON_GO;
			else if (item.st === 'err' || item.st === 'warn') st.innerHTML = ICON_WARN;
			else st.innerHTML = ICON_WAIT;
			st.title = tips[item.st];
			st.setAttribute('role', 'img');
			st.setAttribute('aria-label', tips[item.st]);

			var name = el('span', 'lt-name', item.name || '…');

			name.title = item.name || '';
			row.appendChild(chips);
			row.appendChild(el('span', 'fl-arrow', '→'));
			row.appendChild(name);
			row.appendChild(side);
			row.appendChild(st);
			rows.appendChild(row);
		});

		$('lt-reread').hidden = true;
		$('lt-go').hidden = run.finished;
		$('lt-go').disabled = true;
		$('lt-go').textContent = 'Duplicando…';
		renderFim();
	}

	function criadas(run) {
		return run.rows.filter(function (item) {
			return item.id;
		});
	}

	// o que não deu certo, por extenso: o erro do Desfazer, as que não foram criadas, as criadas com um layer sem texto ou a
	// linha que ficou de fora (quem digita e duplica depressa não chega a ver a dica do input)
	function dicaDoFim(run) {
		var err = run.rows.filter(function (item) { return item.st === 'err'; });
		var warn = run.rows.filter(function (item) { return item.st === 'warn'; });
		var list = err.length ? err : warn;

		if (run.erro) return { longa: [run.erro] };
		if (!list.length) return dicaDaSobra(run);

		var nome = curto(flat(list[0].lines.filter(Boolean)[0]));
		var mais = list.length > 1 ? ' e mais ' + (list.length - 1) : '';

		if (err.length) return { longa: [nome + mais + (mais ? ' não foram criadas: ' : ' não foi criada: ') + list[0].error] };

		return { longa: [nome + mais + (mais ? ' foram criadas, mas ' : ' foi criada, mas ') + list[0].error] };
	}

	function dicaDaSobra(run) {
		var sobram = run.rows.filter(function (item) { return item.lines.length > run.layers; });

		if (!sobram.length) return null;

		var fora = sobram[0].lines.slice(run.layers);

		return { longa: [
			(fora.length === 1 ? 'sobrou uma ' + run.unit[0] : 'sobraram ' + fora.length + ' ' + run.unit[1]) + ' no bloco ' + (run.rows.indexOf(sobram[0]) + 1) + ': ',
			{ b: curto(fora.map(flat).join(' / ')) },
			(fora.length === 1 ? ' ficou de fora' : ' ficaram de fora') + (sobram.length > 1 ? ' (e em mais ' + plural(sobram.length - 1, 'bloco', 'blocos') + ').' : '.')
		] };
	}

	// onde as versões já estão: 'na comp ABERTURA', 'em 2 comps', 'na fila de render'
	function ondeEstao(uso) {
		var onde = [];

		if (uso.comps.length === 1) onde.push('na comp ' + uso.comps[0]);
		if (uso.comps.length > 1) onde.push('em ' + uso.comps.length + ' comps');
		if (uso.naFila) onde.push('na fila de render');

		return onde.join(' e ');
	}

	// o aviso do primeiro clique no Desfazer, numa linha: { rotulo, status, estreita (o status, na janela sem lugar para ele),
	// title: por extenso, quando são os dois motivos }
	function textoDoAviso(aviso) {
		var mudaram = aviso.mudaram || 0;
		var usadas = plural(aviso.versoes, 'versão já está', 'versões já estão') + ' ' + ondeEstao(aviso);
		var mudadas = plural(mudaram, 'versão mudou depois de criada', 'versões mudaram depois de criadas');
		var saem = aviso.versoes === 1 ? 'sai de lá também' : 'saem de lá também';

		if (!mudaram) return { rotulo: usadas, status: saem, estreita: ': ' + saem, title: '' };
		if (!aviso.versoes) return { rotulo: mudadas, status: mudaram === 1 ? 'a mudança sai junto' : 'as mudanças saem junto', estreita: mudaram === 1 ? ': sai junto' : ': saem junto', title: '' };

		return { rotulo: plural(mudaram, 'mudou', 'mudaram') + ' · ' + aviso.versoes + ' já em uso', status: saem, estreita: ': ' + saem, title: mudadas + '\n' + usadas };
	}

	// a linha do andamento, a dica e os botões do fim (sem refazer a tabela)
	function renderFim() {
		var run = state.run;
		var total = run.rows.length;
		var label = $('lt-progress-label');
		var undo = $('lt-undo');
		var feitas = criadas(run).length;
		var faltam = total - feitas;
		var aviso = run.aviso ? textoDoAviso(run.aviso) : null;

		$('lt-back').hidden = !run.finished;
		$('lt-back').disabled = state.busy;
		undo.hidden = !run.finished || !feitas; // no meio do pedido fica ligado (desligar tira o foco dele): o desfazer() ignora
		undo.textContent = (aviso ? 'Confirmar: ' : 'Desfazer: ') + feitas;
		undo.title = aviso ? '' : 'tirar do projeto as comps que este lote criou';
		undo.className = 'button ' + (aviso ? 'button-primary is-confirm' : 'button-secondary');
		$('lt-progress-pct').textContent = aviso ? '' : (total ? Math.round(run.done / total * 100) : 100) + '%';

		if (!run.finished) {
			label.textContent = 'Duplicando · ' + Math.min(run.done + 1, total) + ' de ' + total;
			mostrarDica(null);

			return status('');
		}

		label.title = aviso ? aviso.title : '';
		if (aviso) {
			label.textContent = aviso.rotulo;
			if (aviso.estreita) label.appendChild(el('span', 'lt-estreita', aviso.estreita));
			mostrarDica(null);

			return status(aviso.status);
		}

		if (!faltam) label.textContent = 'Pronto · ' + plural(feitas, 'versão criada', 'versões criadas');
		else if (feitas) label.textContent = plural(feitas, 'versão criada', 'versões criadas') + ' · ' + plural(faltam, 'não foi criada', 'não foram criadas');
		else label.textContent = plural(faltam, 'versão não foi criada', 'versões não foram criadas');

		mostrarDica(dicaDoFim(run), run.erro || faltam ? 'err' : 'warn');
		status(feitas ? PAD_UTIL.undoKey + (feitas === 1 ? ' desfaz' : ' desfaz uma por vez') : '');
	}

	function render(keepFocus) {
		if (state.run) return renderRun();

		$('duplicar').classList.remove('is-running', 'is-done');
		$('lt-head').hidden = false;
		$('lt-input-box').hidden = false;
		$('lt-progress').hidden = true;
		$('lt-back').hidden = true;
		$('lt-undo').hidden = true;
		$('lt-reread').hidden = false;
		$('lt-go').hidden = false;
		document.querySelector('#lt-table .fl-head').children[2].textContent = 'NOME DA COMP';
		renderComp();
		renderLayers();
		renderSeparator();
		renderFooter(renderRows(keepFocus));
		renderDica();
		focarAoAbrir();
	}

	// ao abrir, o input fica com o foco assim que puder ser usado (sem layer escolhido, ele espera a seleção no After).
	// quem já clicou em outro lugar da janela fica onde está
	function focarAoAbrir() {
		if (!focarInput || !state.info || $('lt-input').disabled) return;

		if (!document.hasFocus()) return; // a pessoa está no After: o foco espera ela vir para a janela

		focarInput = false;
		if (document.activeElement === document.body) $('lt-input').focus();
	}

	/* ---------- ler, planejar, duplicar ---------- */

	// os nomes que as versões vão ter: o host aplica a regra do renomear e confere o que já existe no projeto
	async function plan() {
		var seq = ++planSeq;
		var list = ready() ? versions() : [];

		if (!list.length) {
			state.plan = { names: [], existing: state.plan.existing || [] };

			return render(true);
		}

		try {
			var res = await call('duplicarPlan', { versions: list });

			if (seq !== planSeq) return; // já pediram outro: este ficou velho
			state.plan = { names: res.names || [], existing: res.existing || [] };
		} catch (err) {
			if (seq !== planSeq) return;
			state.note = err.message;
			state.noteKind = 'error';
		}

		render(true);
	}

	function schedulePlan() {
		clearTimeout(planTimer);
		planTimer = setTimeout(plan, PLAN_MS);
	}

	// a comp aberta e a seleção: a tela só é refeita quando elas mudam (não apaga o que está sendo digitado)
	async function read(force) {
		if (state.busy) return;

		try {
			var info = force ? await call('duplicarRead') : await poll('duplicarRead');
			var key = JSON.stringify(info);

			if (!force && key === state.infoKey) return;

			state.info = info;
			state.infoKey = key;
			if (force) {
				state.note = '';
				state.noteKind = '';
			}
		} catch (err) {
			state.note = err.message;
			state.noteKind = 'error';
		}

		render(true);
		plan();
	}

	// uma comp por vez, para a barra andar (cada comp é um passo de desfazer do After)
	async function fill(e) {
		if (cliqueDuplo(e)) return;

		var list = versions();

		if (state.busy || !ready() || !list.length) return;

		var layers = state.info.layers.map(function (layer) {
			return layer.index;
		});

		state.busy = true;
		state.note = '';
		state.run = {
			done: 0,
			finished: false,
			lote: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), // as comps deste clique (o Desfazer)
			layers: layers.length,
			unit: byParts() ? ['parte', 'partes'] : ['linha', 'linhas'],
			aviso: null,
			erro: '',
			rows: list.map(function (lines, at) {
				var key = keyOf(lines);
				var typed = state.edits.hasOwnProperty(key) ? state.edits[key].trim() : '';
				var planned = state.plan.names[at];

				return { lines: lines, typed: typed, name: typed || (planned && planned.name) || '', st: 'wait', id: 0, error: '' };
			})
		};

		for (var i = 0; i < state.run.rows.length; i++) {
			var item = state.run.rows[i];

			item.st = 'go';
			render();

			try {
				var res = await call('duplicar', { id: state.info.id, layers: layers, versions: [item.lines], names: [item.typed], lote: state.run.lote, restam: state.run.rows.length - 1 - i });

				item.name = (res.names && res.names[0]) || item.name;
				item.id = (res.ids && res.ids[0]) || 0;
				item.st = 'ok';
				if (res.errors && res.errors.length) {
					item.st = 'warn';
					item.error = 'o layer ' + res.errors[0].name + ' não recebeu o texto: ' + res.errors[0].error;
				}
			} catch (err) {
				item.st = 'err';
				item.error = mensagem(err);
			}

			state.run.done = i + 1;
		}

		state.run.finished = true;
		state.busy = false;
		trocouEm = Date.now();
		render();
	}

	// a mensagem do host por extenso, com o código no fim e sem o nome da janela (já é ela)
	function mensagem(err) {
		return PAD_UTIL.errorText(err.message).replace(/^a forminha: /, '');
	}

	// o segundo clique de um clique duplo não vale: Duplicar, Desfazer e Confirmar aparecem no mesmo lugar do rodapé
	function cliqueDuplo(e) {
		return (e && e.detail > 1) || Date.now() - trocouEm < DUPLO_MS;
	}

	function esquecerConfirmacao() {
		clearTimeout(confirmaTimer);
		if (state.run) state.run.aviso = null;
	}

	// desfazer: o host tira do projeto as comps deste lote, num passo só do After. com alguma já em uso, o primeiro
	// clique só pergunta. feito, o texto volta para corrigir
	async function desfazer(e) {
		var run = state.run;

		if (state.busy || !run || !run.finished || cliqueDuplo(e)) return;

		var confirmado = run.aviso ? run.aviso.chave : '';
		var res = null;

		clearTimeout(confirmaTimer);
		run.erro = '';
		state.busy = true;
		renderFim();

		try {
			res = await call('duplicarDesfazer', { lote: run.lote, confirmado: confirmado });
		} catch (err) {
			run.erro = mensagem(err);
		}

		state.busy = false;
		run.aviso = null;
		trocouEm = Date.now();

		if (res && res.aviso) {
			run.aviso = res.aviso;
			confirmaTimer = setTimeout(function () {
				esquecerConfirmacao();
				if (state.run === run) renderFim();
			}, CONFIRMA_MS);
		}

		// uma parte não saiu: a tela fica só com ela
		if (res && res.falhas.length) {
			run.rows = res.falhas.map(function (falha) {
				var item = run.rows.filter(function (row) {
					return row.id === falha.id;
				})[0];

				// a comp que ficou pela metade não tem linha (não foi criada): ganha uma
				return item || { lines: [falha.name], typed: '', name: falha.name, st: 'warn', id: falha.id, error: 'ficou pela metade' };
			});
			run.done = run.rows.length;
			run.erro = plural(res.desfeitas, 'versão desfeita', 'versões desfeitas') + '; ' + res.falhas[0].name + (res.falhas.length > 1 ? ' e mais ' + (res.falhas.length - 1) + ' não saíram: ' : ' não saiu: ') + res.falhas[0].error;

			return renderRun();
		}

		if (!res || res.aviso) return renderFim();

		state.run = null;
		state.note = res.desfeitas ? plural(res.desfeitas, 'desfeita', 'desfeitas') + ' · ' + PAD_UTIL.undoKey + ' traz de volta' : 'as versões já tinham saído do projeto';
		state.noteKind = '';
		render();
		$('lt-input').focus();
		await read(false);
		plan();
	}

	// voltar: um preenchimento novo (o input limpo; a comp e os layers continuam os de agora)
	function back() {
		if (state.busy) return;

		esquecerConfirmacao();
		trocouEm = Date.now();
		state.run = null;
		state.edits = {};
		state.note = '';
		$('lt-input').value = '';
		render();
		plan();
		$('lt-input').focus();
	}

	// o separador mudou (digitado ou pela dica): fica guardado neste computador
	function trocarSeparador() {
		try {
			localStorage.setItem('pad.duplicar.sep', $('lt-sep').value);
		} catch (err) { }
		state.note = '';
		render(true);
		schedulePlan();
	}

	/* ---------- início ---------- */

	function bind() {
		$('lt-input').addEventListener('input', function (e) {
			// um texto inteiro de uma vez (colado, arrastado, ditado) não é digitar: a dica fala dele logo
			digitando = /^(insertLineBreak|insertParagraph|insertCompositionText|delete)/.test(e.inputType || '') || (e.inputType === 'insertText' && !!e.data && e.data.length === 1);
			clearTimeout(digitandoTimer);
			if (digitando) digitandoTimer = setTimeout(parouDeDigitar, DIGITANDO_MS);
			state.note = '';
			render(true);
			schedulePlan();
		});

		$('lt-input').addEventListener('blur', parouDeDigitar);

		// o Enter que continua apertado depois de o foco mudar de lugar (Desfazer e voltar levam ao input) não vale lá: ele
		// encheria o texto de linhas vazias
		document.addEventListener('keydown', function (e) {
			if (e.key !== 'Enter') return;
			if (!e.repeat) enterEm = e.target;
			else if (e.target !== enterEm) e.preventDefault();
		}, true);

		Array.prototype.forEach.call(document.querySelectorAll('.lt-case'), function (btn) {
			btn.addEventListener('click', function () {
				var input = $('lt-input');
				var edits = {};

				// os nomes digitados acompanham o texto da versão deles
				Object.keys(state.edits).forEach(function (key) {
					edits[recase(key, btn.dataset.case)] = state.edits[key];
				});
				state.edits = edits;
				input.value = recase(input.value, btn.dataset.case);
				state.note = '';
				render();
				plan();
			});
		});

		// o separador: o último usado neste computador. a chave só existe para quem já mexeu nele: quem deixou o --- (o
		// padrão de antes) guardado continua com ele, e quem nunca mexeu abre com uma linha por layer
		try {
			var saved = localStorage.getItem('pad.duplicar.sep');

			if (saved == null) saved = localStorage.getItem('pad.light.sep'); // a chave antiga

			$('lt-sep').value = saved == null ? '' : saved;
		} catch (err) { }
		$('lt-sep').addEventListener('input', trocarSeparador);

		$('lt-reread').addEventListener('click', function () {
			read(true);
		});
		$('lt-go').addEventListener('click', fill);
		$('lt-back').addEventListener('click', back);
		$('lt-undo').addEventListener('click', desfazer);
		$('lt-undo').addEventListener('keydown', function (e) {
			if (e.repeat) e.preventDefault(); // a tecla presa repete o clique: não confirma
		});
		PAD_KEYS.primary($('lt-go')); // Ctrl+Enter faz o botão principal

		var menu = $('app-menu');

		menu.addEventListener('click', async function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			try {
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
		document.addEventListener('click', function (e) {
			if (!menu.contains(e.target)) menu.removeAttribute('open');
		});

		// a seleção muda no After: a janela acompanha (ao voltar o foco e de tempos em tempos)
		var watch = PAD_UTIL.vigiar(function (force) {
			if (force === true || !document.hidden) return read(false);
		}, POLL_MS);

		window.addEventListener('focus', function () {
			focarAoAbrir();
			watch(true);
		});

		render();
		read(true);
	}

	bind();
})();
