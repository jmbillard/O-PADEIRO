/*

---------------------------------------------------------------
> a configuração: os tipos de projeto (aba TIPOS DE PROJETO)
---------------------------------------------------------------

Os tipos da atração nova d'O PROJETISTA: a pasta e o output com os tokens do caminho, o ícone e a categoria.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var call = C.call;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var REMOVE_OPTS = C.REMOVE_OPTS;
	var toast = C.toast;
	var updateDirty = C.updateDirty;

	function tiposDeProjetoForSave() {
		return {
			tipos: state.tiposDeProjeto.tipos.map(function (c) {
				return { name: c.name.trim().toUpperCase(), path: c.path.trim(), output: (c.output || '').trim(), file: (c.file || '').trim(), icon: c.icon || '', categoria: (c.categoria || '').trim() };
			})
		};
	}

	// cada tipo: o nome (a lista "dentro de"), o caminho da pasta da atração nova com tokens e o ícone
	// (do seletor, ou '' = o automático pelo nome). um tipo com {letra} ganha a etapa dos parecidos.
	// os tokens do caminho, também com os nomes antigos (regras/tokens-do-caminho.js)
	var TOK = window.PAD_TOKENS_DO_CAMINHO;
	var TIPO_FOLDER_SVG = PAD_UTIL.iconMarkup('pasta');

	function setTiposDeProjeto(p) {
		var data = JSON.parse(JSON.stringify(p || {}));

		carregarCategorias();

		state.tiposDeProjeto = {
			tipos: (data.tipos || []).map(function (c) {
				return { name: c.name || '', path: c.path || '', output: c.output || '', file: c.file || '', icon: c.icon || '', categoria: c.categoria || '' };
			})
		};
		renderTiposDeProjeto();
	}

	function tipoIcon(row) {
		return PAD_UTIL.tipoIcon(row.icon) || TIPO_FOLDER_SVG;
	}

	// a prévia de um caminho (key: 'path', o do projeto, ou 'output'): os tokens trocados por um exemplo, em
	// destaque (o começo fica de fora)
	function tipoPreview(row, key) {
		var path = String(row[key] || '').trim().replace(/\\/g, '/');
		// o exemplo: a palavra ATRACAO no lugar do nome da atração nova
		var sample = TOK.valores(new Date(), { atracao: 'ATRACAO', o_que_e: 'O QUE E', ano_producao: '2022', tipo: row.name.trim().toUpperCase() || 'TIPO', letra: 'A', designer: 'DESIGNER' });

		var at = path.indexOf('{');
		var head = at < 0 ? path : path.slice(0, at);
		var cut = head.lastIndexOf('/', head.length - 2);
		var esc = function (text) {
			return String(text).replace(/[&<>"]/g, function (c) {
				return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
			});
		};
		var shown = esc(cut > 0 ? '…' + path.slice(cut) : path);

		if (!path) return '';

		// o exemplo também passa pelo escape: o {tipo} é o nome do tipo, digitado
		return '→ ' + shown.replace(/\{(\w+)\}/g, function (all, k) {
			return sample.hasOwnProperty(k) ? '<b>' + esc(sample[k]) + '</b>' : '<i>' + all + '</i>';
		});
	}

	// cada tipo num cartão: NOME (com o ícone dentro do campo; a lixeira, que exclui o tipo, fica fora
	// dele), PROJETO e OUTPUT, os dois com a prévia embaixo
	function renderTiposDeProjeto() {
		var list = $('tipo-list');
		var tipos = state.tiposDeProjeto.tipos;

		if (!list) return;

		list.textContent = '';
		categorias.previas = [];
		$('tipo-empty').hidden = tipos.length > 0;
		$('btn-new-tipo').disabled = !state.available;

		tipos.forEach(function (row, i) {
			var card = el('div', 'tipo-card');
			var body = el('div', 'tipo-body');
			var nameLine = el('div', 'tipo-line');
			var nameBox = el('div', 'tipo-name');
			var iconBtn = el('button', 'tipo-icon');
			var name = el('input', 'cfg-input');
			var remove = PAD_UTIL.trashButton('excluir o tipo de projeto', function () {
				PAD_UTIL.removeRow(card, function () {
					state.tiposDeProjeto.tipos.splice(i, 1);
					renderTiposDeProjeto();
					updateDirty();
				}, REMOVE_OPTS);
			});
			var previews = {};

			card.appendChild(PAD_SORT.handle());

			iconBtn.type = 'button';
			iconBtn.title = 'trocar o ícone';
			iconBtn.disabled = !state.available;
			iconBtn.innerHTML = tipoIcon(row);
			iconBtn.addEventListener('click', function (e) {
				e.stopPropagation();
				openIconPicker(iconBtn, row);
			});

			name.type = 'text';
			name.value = row.name;
			name.placeholder = 'nome (ex: PROGRAMAS)';
			name.spellcheck = false;
			name.disabled = !state.available;
			name.setAttribute('aria-label', 'nome do tipo de projeto ' + (i + 1));
			name.addEventListener('input', function () {
				row.name = name.value;
				// {tipo} nas prévias
				previews.path.innerHTML = tipoPreview(row, 'path');
				previews.output.innerHTML = tipoPreview(row, 'output');
				updateDirty();
			});

			remove.className = 'tipo-del';
			remove.setAttribute('aria-label', 'excluir o tipo ' + (row.name || i + 1));
			remove.disabled = !state.available;

			nameBox.appendChild(iconBtn);
			nameBox.appendChild(name);
			nameLine.appendChild(el('span', 'tipo-label', 'NOME'));
			nameLine.appendChild(nameBox);
			nameLine.appendChild(remove);
			body.appendChild(nameLine);

			[['path', 'PROJETO', '//servidor/share/PROGRAMAS/{atracao}'], ['output', 'OUTPUT', 'opcional: a pasta de output da atração nova']].forEach(function (k) {
				var line = el('div', 'tipo-line');
				var preview = el('p', 'tipo-preview');
				var field = C.pathField(row[k[0]], k[2], (k[0] === 'path' ? 'pasta da atração nova em ' : 'pasta de output em ') + (row.name || 'tipo ' + (i + 1)), function (v) {
					row[k[0]] = v;
					preview.innerHTML = tipoPreview(row, k[0]);
				}, function (picked) {
					// a pasta escolhida é a do tipo: a atração nova fica dentro dela
					row[k[0]] = picked.replace(/[\\/]+$/, '') + '/{atracao}';
					if (k[0] === 'path' && !row.name) row.name = picked.replace(/[\\/]+$/, '').split(/[\\/]/).pop().toUpperCase();
					renderTiposDeProjeto();
					updateDirty();
				}, function () { });
				var input = field.querySelector('input');

				field.removeChild(field.lastChild); // sem o × do campo: o do tipo fica no nome

				// os tokens entram no último caminho em foco; fora dele, o campo mostra o fim do caminho
				input.addEventListener('focus', function () {
					state.tipoInput = { input: input, row: row, key: k[0], preview: preview };
				});
				input.addEventListener('blur', function () {
					input.scrollLeft = input.scrollWidth;
				});

				line.appendChild(el('span', 'tipo-label', k[1]));
				line.appendChild(field);
				line.appendChild(el('span')); // a coluna da lixeira (os campos alinham com o do nome)
				body.appendChild(line);
				preview.innerHTML = tipoPreview(row, k[0]);
				previews[k[0]] = preview;
				body.appendChild(preview);
			});

			// o nome do .aep (opcional, com tokens): sem ele, a atração (ou o último nível) + o que é
			var fileLine = el('div', 'tipo-line');
			var fileBox = el('div', 'cfg-path');
			var fileInput = el('input', 'cfg-input');
			var filePreview = el('p', 'tipo-preview');

			fileInput.type = 'text';
			fileInput.value = row.file || '';
			fileInput.placeholder = 'opcional: o nome do .aep, ex: {proximo_mes} NA GLOBO';
			fileInput.spellcheck = false;
			fileInput.setAttribute('aria-label', 'nome do .aep de ' + (row.name || 'tipo ' + (i + 1)));
			fileInput.addEventListener('input', function () {
				row.file = fileInput.value;
				filePreview.innerHTML = tipoPreview(row, 'file');
				updateDirty();
			});
			fileInput.addEventListener('focus', function () {
				state.tipoInput = { input: fileInput, row: row, key: 'file', preview: filePreview };
			});
			fileBox.appendChild(fileInput);
			fileLine.appendChild(el('span', 'tipo-label', 'ARQUIVO'));
			fileLine.appendChild(fileBox);
			fileLine.appendChild(el('span'));
			body.appendChild(fileLine);
			filePreview.innerHTML = tipoPreview(row, 'file') && tipoPreview(row, 'file') + '<b>.aep</b>';
			body.appendChild(filePreview);
			categoriaLine(body, row, i);

			card.appendChild(body);
			list.appendChild(card);
		});

		requestAnimationFrame(tipoPathsToEnd);
	}

	/* ---------------------------------------------------------------
	   a CATEGORIA do tipo de projeto: a categoria da atração nova no banco das atrações, que vai no envio do projeto
	   (docs/webhook-projeto.md). Texto livre: a lista das opções do banco não chega ao painel, e quem recebe o envio
	   grava só a que for uma delas. As sugestões são as categorias das atrações da cópia do índice da busca (o 'cat'
	   de cada uma); sem a cópia, o campo fica sem a lista e sem a prévia
	   --------------------------------------------------------------- */

	var categorias = { lista: null, carregando: null, previas: [] };

	function chaveDaCategoria(s) {
		return String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, '');
	}

	// as categorias da cópia do índice da busca (pelo Node do painel ou, sem ele, pelo host): [] sem a cópia. a leitura
	// vazia (sem a cópia ainda, ou com erro) não fica guardada: o próximo foco lê de novo
	function carregarCategorias() {
		if (categorias.carregando) return categorias.carregando;

		categorias.carregando = (async function () {
			var info = await call('searchInfo');
			var fs = PAD_NODE.fs;

			var copy = fs ? PAD_SEARCH_INDEX.readCopy(fs, info) : await call('searchCopy');
			var vistas = {};

			if (!copy || !copy.text) return [];

			(PAD_SEARCH_INDEX.unwrap(JSON.parse(copy.text)).atracoes || []).forEach(function (a) {
				var c = String(a && a.cat || '').replace(/\s+/g, ' ').trim().toUpperCase();

				if (c && !vistas[chaveDaCategoria(c)]) vistas[chaveDaCategoria(c)] = c;
			});

			return Object.keys(vistas).map(function (k) {
				return vistas[k];
			}).sort(function (a, b) {
				return a.localeCompare(b, 'pt-BR');
			});
		})().catch(function () {
			return [];
		}).then(function (lista) {
			categorias.lista = lista;
			if (!lista.length) categorias.carregando = null;
			categorias.previas.forEach(function (atualizar) {
				atualizar();
			});

			return lista;
		});

		return categorias.carregando;
	}

	// a prévia: a categoria do banco em destaque, ou o aviso de que a atração nova pode ficar sem. sem a lista (sem a
	// cópia do índice, ou ainda carregando), nada: o painel não sabe dizer
	function categoriaPreview(value) {
		var key = chaveDaCategoria(value);
		var hit;

		if (!key || !categorias.lista || !categorias.lista.length) return '';

		hit = categorias.lista.filter(function (c) {
			return chaveDaCategoria(c) === key;
		})[0];

		if (hit) return '→ a atração nova entra em <b>' + hit.replace(/[&<>"]/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }) + '</b>';

		return '→ fora das categorias do banco: a atração nova pode ficar sem categoria';
	}

	var LISTA_SAI_MS = 180; // a saída da lista da CATEGORIA: o mesmo tempo da entrada (menu-enter)

	function semMovimento() {
		return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
	}

	// a linha CATEGORIA: o campo, a lista das sugestões embaixo dele (filtrada ao digitar; setas, Enter e Esc) e a
	// prévia. a escolha só preenche o campo
	function categoriaLine(body, row, i) {
		var line = el('div', 'tipo-line');
		var box = el('div', 'cfg-path');
		var input = el('input', 'cfg-input');
		var preview = el('p', 'tipo-preview');
		var listId = 'tipo-categorias-' + i;
		var popover = null;
		var itens = [];
		var ativo = -1;

		// a prévia só com o campo fora do foco ou com a categoria escolhida na lista (agora): nunca no meio da digitação,
		// quando a palavra pela metade já daria o aviso de fora das categorias
		function atualizarPrevia(agora) {
			var html = agora || document.activeElement !== input ? categoriaPreview(input.value) : '';

			if (html) preview.innerHTML = html;
			preview.hidden = !html; // motion.js anima a entrada e a saída
		}

		function marcar(n) {
			ativo = n;
			itens.forEach(function (item, k) {
				item.classList.toggle('is-active', k === n);
			});
			if (n >= 0 && itens[n]) {
				input.setAttribute('aria-activedescendant', itens[n].id);
				itens[n].scrollIntoView({ block: 'nearest' });
			} else {
				input.removeAttribute('aria-activedescendant');
			}
		}

		// depois: o que roda quando a lista acabou de sair (a prévia aparece só então, sem cruzar o canto da lista)
		function fechar(depois) {
			var saindo = popover;

			popover = null;
			itens = [];
			ativo = -1;
			input.setAttribute('aria-expanded', 'false');
			input.removeAttribute('aria-activedescendant');
			if (!saindo) return depois && depois();
			window.removeEventListener('scroll', aoRolar, true);
			if (semMovimento() || !saindo.animate) {
				saindo.remove();
				return depois && depois();
			}

			saindo.style.pointerEvents = 'none';
			saindo.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-4px)' }], {
				duration: LISTA_SAI_MS,
				easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-soft').trim() || 'ease-out'
			}).onfinish = function () {
				saindo.remove();
				if (depois) depois();
			};
		}

		// a folha rolou com a lista aberta: a lista (fixa na janela) ficaria longe do campo
		function aoRolar(e) {
			if (popover && !popover.contains(e.target)) fechar();
		}

		function escolher(c) {
			input.value = c;
			row.categoria = c;
			updateDirty();
			fechar(function () {
				atualizarPrevia(true);
			});
		}

		// as sugestões que batem com o que foi digitado; a lista aberta só troca os itens (a entrada anima uma vez)
		function abrir() {
			var key = chaveDaCategoria(input.value);
			var lista = (categorias.lista || []).filter(function (c) {
				return !key || chaveDaCategoria(c).indexOf(key) >= 0;
			});
			var rect = box.getBoundingClientRect();

			if (!lista.length) return fechar();

			if (!popover) {
				popover = el('div', 'dropdown-popover tipo-categorias');
				popover.id = listId;
				popover.setAttribute('role', 'listbox');
				popover.setAttribute('aria-label', 'categorias do banco das atrações');
				if (semMovimento()) popover.style.animation = 'none';
				document.body.appendChild(popover);
				input.setAttribute('aria-expanded', 'true');
				window.addEventListener('scroll', aoRolar, true);
			}

			popover.textContent = '';
			popover.appendChild(el('p', 'dropdown-group', 'no banco das atrações'));
			itens = lista.map(function (c, n) {
				var item = el('button', 'dropdown-item' + (chaveDaCategoria(c) === chaveDaCategoria(row.categoria) ? ' is-selected' : ''), c);

				item.type = 'button';
				item.id = listId + '-' + n;
				item.tabIndex = -1;
				item.setAttribute('role', 'option');
				// mousedown: escolhe antes de o campo perder o foco (o blur fecha a lista)
				item.addEventListener('mousedown', function (e) {
					e.preventDefault();
					escolher(c);
				});
				item.addEventListener('mousemove', function (e) {
					if (PAD_COMBO.mexeu(e)) marcar(n);
				});
				popover.appendChild(item);

				return item;
			});
			ativo = -1;
			// abaixo do campo ou, sem lugar, acima, sem sair do painel: a mesma conta das listas (dropdown.js)
			popover.style.maxHeight = '';
			PAD_DROPDOWN.place(popover, rect);
		}

		input.type = 'text';
		input.value = row.categoria || '';
		input.placeholder = 'opcional: a categoria no banco das atrações, ex: INSTITUCIONAL';
		input.spellcheck = false;
		input.autocomplete = 'off';
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		input.setAttribute('aria-expanded', 'false');
		input.setAttribute('aria-controls', listId);
		input.setAttribute('aria-label', 'categoria da atração nova de ' + (row.name || 'tipo ' + (i + 1)));
		input.addEventListener('focus', function () {
			carregarCategorias().then(function () {
				if (document.activeElement === input) abrir();
			});
		});
		input.addEventListener('input', function () {
			row.categoria = input.value;
			atualizarPrevia();
			updateDirty();
			abrir();
		});
		input.addEventListener('blur', function () {
			fechar(function () {
				atualizarPrevia();
			});
		});
		PAD_COMBO.keys(input, {
			isOpen: function () {
				return !!popover;
			},
			openOnArrow: abrir,
			wrap: true,
			count: function () {
				return itens.length;
			},
			current: function () {
				return ativo;
			},
			mark: marcar,
			enter: function (at, e) {
				if (at < 0) return;
				e.preventDefault();
				escolher(itens[at].textContent);
			},
			escape: function (e) {
				e.preventDefault();
				e.stopPropagation(); // fecha só a lista, não a janela
				fechar();
			}
		});
		box.appendChild(input);
		line.appendChild(el('span', 'tipo-label', 'CATEGORIA'));
		line.appendChild(box);
		line.appendChild(el('span'));
		body.appendChild(line);
		preview.hidden = true;
		body.appendChild(preview);
		atualizarPrevia();
		categorias.previas.push(atualizarPrevia);
	}

	// o fim de cada caminho (a parte que muda de um tipo para outro). também ao abrir a aba: montada
	// escondida, o campo ainda não tem largura e fica no começo
	function tipoPathsToEnd() {
		pathsToEnd($('tipo-list'));
	}

	// o fim de cada caminho (campos com a pasta: os de caminho e os de rede), menos o que está sendo editado
	function pathsToEnd(root) {
		if (!root) return;

		Array.prototype.forEach.call(root.querySelectorAll('.cfg-path input.cfg-input, .prod-path input.cfg-input'), function (input) {
			if (document.activeElement !== input && /[\\\/]/.test(input.value)) input.scrollLeft = input.scrollWidth;
		});
	}

	// põe o token no caminho em foco (ou no do projeto do último tipo), onde está o cursor
	function insertToken(token) {
		var target = state.tipoInput;

		if (!target || !document.body.contains(target.input)) {
			var cards = $('tipo-list').querySelectorAll('.tipo-card');
			var rows = state.tiposDeProjeto.tipos;

			if (!cards.length) return toast(null, 'crie um tipo de projeto antes (+ novo tipo).');

			var last = cards[cards.length - 1];

			target = { input: last.querySelector('.cfg-path input'), row: rows[rows.length - 1], key: 'path', preview: last.querySelector('.tipo-preview') };
		}

		var input = target.input;
		var start = input.selectionStart == null ? input.value.length : input.selectionStart;
		var end = input.selectionEnd == null ? start : input.selectionEnd;
		var text = '{' + token + '}';

		input.value = input.value.slice(0, start) + text + input.value.slice(end);
		target.row[target.key] = input.value;
		target.preview.innerHTML = tipoPreview(target.row, target.key);
		input.focus();
		input.setSelectionRange(start + text.length, start + text.length);
		updateDirty();
	}

	// o seletor de ícones: os desenhos do padeiro (estáticos)
	// o seletor de ícones (a biblioteca da pasta icons/): tipos de projeto (aba TIPOS DE PROJETO) e produções (aba TEMPLATES).
	// opts: { title, pane, render, none } (none: mostra o "sem ícone")
	function openIconPicker(anchor, row, opts) {
		closeIconPicker();

		opts = opts || { title: 'ícone do tipo de projeto', pane: 'pane-tipos-de-projeto', render: renderTiposDeProjeto };

		var pop = el('div', 'icon-pop');
		var grid = el('div', 'icon-grid');
		var choose = function (key) {
			row.icon = key;
			closeIconPicker();
			opts.render();
			updateDirty();
		};

		pop.appendChild(el('p', null, opts.title));
		if (opts.none) {
			var none = el('button', 'icon-none' + (!row.icon ? ' is-on' : ''), 'sem ícone');

			none.type = 'button';
			none.addEventListener('click', function () {
				choose('');
			});
			grid.appendChild(none);
		}
		PAD_UTIL.iconLibrary().forEach(function (it) {
			var current = row.icon && PAD_UTIL.iconEntry(row.icon); // um nome antigo aponta para o ícone de agora
			var b = el('button', current && current.key === it.key ? 'is-on' : '');

			b.type = 'button';
			b.title = it.label;
			b.setAttribute('aria-label', it.label);
			b.innerHTML = it.svg;
			b.addEventListener('click', function () {
				choose(it.key);
			});
			grid.appendChild(b);
		});
		pop.appendChild(grid);
		pop.addEventListener('click', function (e) {
			e.stopPropagation();
		});

		// abaixo do botão (ou acima, sem espaço embaixo), dentro da folha
		var pane = $(opts.pane);
		var a = anchor.getBoundingClientRect();
		var box = pane.getBoundingClientRect();

		pane.appendChild(pop);

		var top = a.bottom - box.top + pane.scrollTop + 6;

		if (a.bottom + pop.offsetHeight + 12 > window.innerHeight) top = a.top - box.top + pane.scrollTop - pop.offsetHeight - 6;

		pop.style.top = top + 'px';
		pop.style.left = Math.max(8, a.left - box.left) + 'px';
		state.iconPop = pop;
	}

	function closeIconPicker() {
		if (state.iconPop) state.iconPop.remove();
		state.iconPop = null;
	}

	function bindTiposDeProjeto() {
		$('btn-new-tipo').addEventListener('click', function () {
			state.tiposDeProjeto.tipos.push({ name: '', path: '', output: '', icon: 'pasta' });
			renderTiposDeProjeto();
			updateDirty();
			$('tipo-list').lastChild.querySelector('.tipo-name input').focus();
		});

		Array.prototype.forEach.call($('tipo-tokens').querySelectorAll('[data-token]'), function (btn) {
			// sem roubar o foco do caminho (o token entra onde está o cursor)
			btn.addEventListener('mousedown', function (e) {
				e.preventDefault();
			});
			btn.addEventListener('click', function () {
				insertToken(btn.dataset.token);
			});
		});

		document.addEventListener('click', closeIconPicker);
		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape') closeIconPicker();
		});

		PAD_SORT.enable($('tipo-list'), '.tipo-card', function (from, to) {
			var moved = state.tiposDeProjeto.tipos.splice(from, 1)[0];

			state.tiposDeProjeto.tipos.splice(to, 0, moved);
			renderTiposDeProjeto();
			updateDirty();
		});

	}

	Object.assign(C, {
		renderTiposDeProjeto: renderTiposDeProjeto,
		pathsToEnd: pathsToEnd,
		openIconPicker: openIconPicker
	});
	C.registrarAba({
		secoes: { tiposDeProjeto: { set: setTiposDeProjeto, forSave: tiposDeProjetoForSave } },
		bind: bindTiposDeProjeto
	});
})();
