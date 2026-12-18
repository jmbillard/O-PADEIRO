/*

---------------------------------------------------------------
> editor de config do template (_config.json)
---------------------------------------------------------------

Formulário que ocupa a área de trabalho no lugar do preview. Os campos são os do
'_config.json' (ver README, "criando um novo template"); chaves desconhecidas do arquivo
são preservadas ao salvar.

  PAD_CONFIG_EDITOR.mount(container, { info, pickFolder, normalizePath, onSave, onCancel })
    → { isDirty(), destroy() }

*/

(function () {
	'use strict';

	var CASES = PAD_CONFIG_DO_TEMPLATE.CAIXAS;

	var METHODS = [
		['textContent', 'conteúdo do texto'],
		['layerName', 'nome do layer']
	];

	var RENAME_SEPARATOR = ' - '; // mesmo separador do nome final das comps (host)

	/* =========================================================
	   Utilidades
	   ========================================================= */

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	function svg(paths, className) {
		var node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

		node.setAttribute('viewBox', '0 0 24 24');
		if (className) node.setAttribute('class', className);

		paths.forEach(function (d) {
			var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

			path.setAttribute('d', d);
			node.appendChild(path);
		});

		return node;
	}

	var ICONS = {
		remove: ['M6 6l12 12M18 6 6 18'],
		plus: ['M12 5v14M5 12h14'],
		folder: ['M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z']
	};

	// ícones no início dos campos (os mesmos do criador)
	var FIELD_ICONS = {
		file: '<path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" />',
		tag: '<path d="M3.5 12.6V5A1.5 1.5 0 0 1 5 3.5h7.6l8 8a1.5 1.5 0 0 1 0 2.1l-7 7a1.5 1.5 0 0 1-2.1 0z" /><circle cx="8" cy="8" r="1.4" />',
		comp: '<rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M7.5 5v14M16.5 5v14" />',
		prefix: '<path d="M5 5v14" /><path d="M9 9h10M9 15h7" />',
		time: '<circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" />',
		textCase: '<path d="M3 18 7.5 6 12 18M4.7 13.5h5.6" /><path d="M20.5 12v6M20.5 14.6c0 1.9-1.3 3.4-3 3.4s-2.8-1.4-2.8-3.1 1.2-3.1 2.9-3.1 2.9 1.2 2.9 2.8" />',
		separator: '<path d="M19 5v7a3 3 0 0 1-3 3H6" /><path d="m9.5 11.5-3.5 3.5 3.5 3.5" />'
	};

	// põe o ícone no início do campo: 'box' é o próprio contêiner (span.select, div.cfg-path) ou um novo
	function withIcon(control, icon, box) {
		var wrap = box || el('div');

		wrap.classList.add('has-field-icon');
		wrap.insertAdjacentHTML('afterbegin', '<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true">' + FIELD_ICONS[icon] + '</svg>');
		if (!box) wrap.appendChild(control);

		return wrap;
	}

	function miniButton(icon, title, onClick) {
		var btn = el('button', 'mini-button');

		btn.type = 'button';
		btn.title = title;
		btn.setAttribute('aria-label', title);
		btn.appendChild(svg(ICONS[icon]));
		btn.addEventListener('click', onClick);

		return btn;
	}

	function textButton(label, className, onClick) {
		var btn = el('button', 'button ' + className, label);

		btn.type = 'button';
		btn.addEventListener('click', onClick);

		return btn;
	}

	function normalizeBreaks(str) {
		return String(str).replace(/\r\n|\r/g, '\n');
	}

	// a limpeza do nome da comp: a mesma que o host grava (regras/config-do-template.js)
	var cleanName = PAD_CONFIG_DO_TEMPLATE.limparNome;

	/* =========================================================
	   Editor
	   ========================================================= */

	function mount(container, opts) {
		var info = opts.info;
		var base = JSON.parse(JSON.stringify(info.config || info.defaults));
		var isNew = !info.hasConfig;

		// valores iniciais de um template sem config
		if (isNew) {
			base.configName = info.name;
		}

		var layers = (base.inputLayers || []).map(function (l) {
			return { layerIndex: l.layerIndex, method: l.method };
		});
		var outputs = (base.outputPath && base.outputPath.length ? base.outputPath : info.defaults.outputPath).slice();
		var fx = base.inputFx ? JSON.parse(JSON.stringify(base.inputFx)) : null;

		var fields = {}; // controles de texto por chave
		var initial = '';
		var cancelTimer = null;
		var saving = false;

		container.textContent = '';

		/* ---------- estrutura ---------- */

		var form = el('div', 'cfg-form');
		var alertBox = el('div', 'cfg-alert');

		form.appendChild(alertBox);

		function card(title, hint) {
			var box = el('section', 'cfg-card');
			var head = el('div', 'cfg-card-head');

			head.appendChild(el('h3', 'cfg-title', title));
			if (hint) head.appendChild(el('p', 'cfg-hint', hint));

			box.appendChild(head);
			form.appendChild(box);

			return box;
		}

		function field(parent, key, label, control, hint, icon) {
			var wrap = el('div', 'cfg-field');
			var lab = el('label', 'cfg-label', label);

			control.id = 'cfg-' + key;
			lab.htmlFor = control.id;
			wrap.appendChild(lab);
			wrap.appendChild(icon ? withIcon(control, icon, control.classList.contains('select') ? control : null) : control);
			if (hint) wrap.appendChild(el('p', 'cfg-hint', hint));

			fields[key] = { wrap: wrap, control: control };
			control.addEventListener('input', changed);
			control.addEventListener('change', changed);
			parent.appendChild(wrap);

			return wrap;
		}

		function input(value, type) {
			var node = el('input', 'cfg-input');

			node.type = type || 'text';
			node.value = value == null ? '' : value;
			node.spellcheck = false;
			node.autocomplete = 'off';

			return node;
		}

		function select(options, value, icons) {
			var wrap = el('span', 'select select-large');
			var node = el('select');

			options.forEach(function (o) {
				var option = el('option', null, o[1]);

				option.value = o[0];
				node.appendChild(option);
			});

			node.value = value;
			wrap.appendChild(node);
			wrap.control = node;
			PAD_DROPDOWN.enhance(node, icons);

			return wrap;
		}

		function area(value, rows) {
			var node = el('textarea', 'cfg-input cfg-textarea');

			node.value = value == null ? '' : value;
			node.rows = rows || 4;
			node.spellcheck = false;

			return node;
		}

		// o que os cartões (cardIdentificacao…) usam daqui; o que eles criam e o resto usa volta no ed
		var ed = {
			area: area,
			base: base,
			card: card,
			changed: changed,
			field: field,
			fields: fields,
			fx: fx,
			input: input,
			isNew: isNew,
			layers: layers,
			opts: opts,
			outputs: outputs,
			select: select,
			updatePreview: updatePreview
		};

		cardIdentificacao(ed);
		cardNomenclatura(ed);
		cardFormulario(ed);
		cardLayers(ed);
		cardVariacoes(ed);
		cardCaminhos(ed);

		/* ---------- barra de ações ---------- */

		var bar = el('div', 'action-bar is-anchored');
		var cancelBtn = textButton('Cancelar', 'button-secondary', onCancelClick);
		var saveBtn = textButton(isNew ? 'Criar config' : 'Salvar config', 'button-primary', onSaveClick);

		bar.appendChild(cancelBtn);
		bar.appendChild(saveBtn);

		container.appendChild(form);
		container.appendChild(bar);

		/* ---------- leitura e validação ---------- */

		function text(key) {
			return fields[key].control.value;
		}

		function readForm() {
			var cfg = JSON.parse(JSON.stringify(base)); // chaves desconhecidas continuam no arquivo

			var atr = ed.atrPicker.get();

			if (atr) cfg.atracao = { name: atr.name, path: atr.path, out: atr.out || '' };
			else delete cfg.atracao;
			cfg.configName = text('configName').trim();
			cfg.compName = text('compName').trim();
			cfg.prefix = text('prefix').trim();
			cfg.refTime = parseFloat(String(text('refTime')).replace(',', '.'));
			cfg.textCase = text('textCase');
			cfg.separator = text('separator').replace(/\\n|\\r/g, '\n');
			cfg.exemple = text('exemple');
			cfg.tip = text('tip');
			cfg.importPath = ed.importInput.value.trim();
			cfg.outputPath = outputs.map(function (p) {
				return p.trim();
			});
			cfg.inputLayers = layers.map(function (l) {
				return { layerIndex: l.layerIndex, method: l.method };
			});

			if (ed.fxToggle.checked) {
				cfg.inputFx = {
					layerIndex: parseInt(text('fxLayerIndex'), 10),
					fxName: text('fxName').trim(),
					optionIndex: parseInt(text('fxOptionIndex'), 10),
					kind: fx && fx.kind === 'checkbox' ? 'checkbox' : undefined,
					options: text('fxOptions')
						.split(',')
						.map(function (o) {
							return o.trim();
						})
						.filter(Boolean)
				};
			} else {
				delete cfg.inputFx;
			}

			return cfg;
		}

		// o que a regra recusa (regras/config-do-template.js), com o campo que fica marcado
		function validate(cfg) {
			if (cfg.inputFx && !cfg.inputFx.kind) delete cfg.inputFx.kind;

			return PAD_CONFIG_DO_TEMPLATE.validar(cfg).map(function (e) {
				return { key: e.campo, msg: e.texto };
			});
		}

		function showErrors(errors, message) {
			alertBox.textContent = '';

			Object.keys(fields).forEach(function (key) {
				fields[key].wrap.classList.remove('has-error');
			});

			if (!errors.length && !message) return;

			var box = el('div', 'notice is-error');
			var body = el('div', 'notice-body');

			(errors.length ? errors.map(function (e) { return e.msg; }) : [message]).forEach(function (msg) {
				body.appendChild(el('div', null, msg));
			});

			box.appendChild(body);
			alertBox.appendChild(box);

			errors.forEach(function (e) {
				if (e.key && fields[e.key]) fields[e.key].wrap.classList.add('has-error');
			});

			var first = errors.filter(function (e) { return e.key && fields[e.key]; })[0];

			if (first) fields[first.key].control.focus();
			else alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
		}

		/* ---------- nome final (prévia) ---------- */

		function updatePreview() {
			var sample = normalizeBreaks(text('exemple')).split(/\n{2,}/)[0];
			var sep = text('separator').replace(/\\n|\\r/g, '\n');
			var parts = [sample];

			if (sep !== '' && layers.length > 1) {
				try {
					var pattern = sep === '\n' ? /[\n\r]/i : new RegExp(sep.replace(/\s/g, '\\s'), 'i');

					parts = sample.split(pattern);
				} catch (err) { }
			}

			var info = PAD_CONFIG_DO_TEMPLATE.aplicarCaixa(parts.join(' ').replace(/[\s-]+/g, ' '), text('textCase'));

			var prefix = text('prefix').trim();
			var name = cleanName(((prefix ? prefix + RENAME_SEPARATOR : '') + info).toUpperCase());

			ed.namePreview.textContent = '';
			ed.namePreview.appendChild(el('span', 'cfg-preview-label', 'nome final da comp com o exemplo'));
			ed.namePreview.appendChild(el('strong', null, name));
		}

		function changed() {
			updatePreview();

			if (alertBox.firstChild) showErrors([], null);
		}

		/* ---------- ações ---------- */

		function isDirty() {
			return JSON.stringify(readForm()) !== initial;
		}

		function onCancelClick() {
			if (saving) return;

			if (isDirty() && !cancelTimer) {
				cancelBtn.textContent = 'Descartar alterações?';
				cancelTimer = setTimeout(function () {
					cancelBtn.textContent = 'Cancelar';
					cancelTimer = null;
				}, 3500);

				return;
			}

			opts.onCancel();
		}

		async function onSaveClick() {
			if (saving) return;

			var cfg = readForm();
			var errors = validate(cfg);

			if (errors.length) return showErrors(errors, null);

			saving = true;
			saveBtn.disabled = cancelBtn.disabled = true;
			saveBtn.textContent = 'Salvando…';

			try {
				await opts.onSave(cfg);
			} catch (err) {
				saving = false;
				saveBtn.disabled = cancelBtn.disabled = false;
				saveBtn.textContent = isNew ? 'Criar config' : 'Salvar config';
				showErrors([], err.message);
			}
		}

		ed.syncFx();
		ed.renderLayers();
		ed.renderOutputs();
		updatePreview();
		initial = JSON.stringify(readForm());

		return {
			isDirty: isDirty,
			destroy: function () {
				clearTimeout(cancelTimer);
				container.textContent = '';
			}
		};
	}

	// o cartão identificação do formulário (ed: o que o mount e os outros cartões dividem)
	function cardIdentificacao(ed) {
		var idCard = ed.card('Identificação', ed.isNew ? 'esse template ainda não tem config: salve para criar o arquivo.' : null);
		var idGrid = el('div', 'cfg-grid');

		idCard.appendChild(idGrid);
		// a atração (o mesmo seletor do criador): a do índice ou uma nova; a pasta de output dela entra nos outputs
		var atrWrap = el('div', 'cfg-field cfg-field-wide');
		var atrBox = el('div', 'atr-picker');
		var atrPicker;
		var autoOut = '';

		atrWrap.appendChild(el('label', 'cfg-label', 'Atração'));
		atrWrap.appendChild(atrBox);
		idGrid.appendChild(atrWrap);
		atrPicker = PAD_ATTRACTIONS.picker(atrBox, {
			onChange: function (atr) {
				var out = atr && !atr.isNew && atr.out ? atr.out : '';
				var prev = autoOut ? ed.outputs.indexOf(autoOut) : -1;

				if (out !== autoOut && typeof ed.renderOutputs === 'function') {
					if (prev >= 0) {
						if (out && ed.outputs.indexOf(out) < 0) ed.outputs[prev] = out;
						else ed.outputs.splice(prev, 1);
					} else if (out && ed.outputs.indexOf(out) < 0) {
						var empty = ed.outputs.indexOf('');

						if (empty >= 0) ed.outputs[empty] = out;
						else ed.outputs.push(out);
					}
					if (!ed.outputs.length) ed.outputs.push('');
					autoOut = out;
					ed.renderOutputs();
				}
				ed.changed();
			}
		});
		atrPicker.input.id = 'cfg-atracao';
		atrPicker.set(ed.base.atracao || null);
		ed.fields.atracao = { wrap: atrWrap, control: atrPicker.input };
		ed.field(idGrid, 'configName', 'O que é', ed.input(ed.base.configName), 'ex: SERVIÇO, CONVIDADO, AESP. identifica o template no registro de uso.', 'file');
		ed.field(idGrid, 'compName', 'Nome da comp principal', ed.input(ed.base.compName), 'a comp do projeto (etiqueta TEMPLATE) que será duplicada.', 'comp');

		ed.atrPicker = atrPicker;
	}

	// o cartão nome final e texto do formulário (ed: o que o mount e os outros cartões dividem)
	function cardNomenclatura(ed) {
		var nameCard = ed.card('Nomenclatura');
		var nameGrid = el('div', 'cfg-grid');

		nameCard.appendChild(nameGrid);
		ed.field(nameGrid, 'prefix', 'Prefixo (opcional)', ed.input(ed.base.prefix), 'início do nome de todas as comps criadas. "ignore" não preenche, só importa o template.', 'prefix');
		ed.field(nameGrid, 'refTime', 'Tempo de referência (s)', ed.input(ed.base.refTime, 'number'), 'momento em que todos os campos estão visíveis.', 'time');

		var caseSel = ed.select(CASES, ed.base.textCase, 'textCase');

		ed.field(nameGrid, 'textCase', 'Caixa de texto', caseSel, null, 'textCase');
		ed.fields.textCase.control = caseSel.control;
		caseSel.removeAttribute('id');
		caseSel.control.id = 'cfg-textCase';

		ed.field(nameGrid, 'separator', 'Separador de campos', ed.input(normalizeBreaks(ed.base.separator).replace(/\n/g, '\\n')), 'use \\n para um campo por linha. com 1 layer só, o texto inteiro vai para ele.', 'separator');

		var namePreview = el('p', 'cfg-preview');

		nameCard.appendChild(namePreview);

		ed.namePreview = namePreview;
	}

	// o cartão exemplo e dicas do formulário (ed: o que o mount e os outros cartões dividem)
	function cardFormulario(ed) {
		var textCard = ed.card('Formulário');
		var textGrid = el('div', 'cfg-grid');

		textCard.appendChild(textGrid);
		ed.field(textGrid, 'exemple', 'Exemplo de preenchimento', ed.area(normalizeBreaks(ed.base.exemple), 5), 'linha vazia separa os blocos (cada bloco gera uma versão).');
		ed.field(textGrid, 'tip', 'Dicas', ed.area(normalizeBreaks(ed.base.tip), 5), 'cada linha vira um item da lista de dicas.');
	}

	// o cartão layers do formulário (ed: o que o mount e os outros cartões dividem)
	function cardLayers(ed) {
		var layersCard = ed.card('Layers editáveis', 'o 1º campo do bloco vai para o 1º layer da lista, o 2º para o 2º, e assim por diante.');
		var layersList = el('div', 'cfg-rows');

		layersCard.appendChild(layersList);

		function renderLayers() {
			layersList.textContent = '';
			PAD_SORT.enable(layersList, '.cfg-row', function (from, to) {
				ed.layers.splice(to, 0, ed.layers.splice(from, 1)[0]);
				renderLayers();
				ed.changed();
			});

			if (ed.layers.length === 0) {
				layersList.appendChild(el('p', 'cfg-empty', 'nenhum layer editável: o template será duplicado sem preencher nada.'));
			}

			ed.layers.forEach(function (layer, i) {
				var row = el('div', 'cfg-row');
				var num = ed.input(layer.layerIndex, 'number');
				var methodSel = ed.select(METHODS, layer.method, 'layerMethod');

				num.min = '1';
				num.step = '1';
				num.title = 'índice do layer na comp principal';
				num.className += ' cfg-num';
				num.addEventListener('input', function () {
					layer.layerIndex = parseInt(num.value, 10);
					ed.changed();
				});

				methodSel.control.addEventListener('change', function () {
					layer.method = methodSel.control.value;
					ed.changed();
				});

				// puxador à esquerda (arrastar muda a ordem) e a lixeira no fim da linha, fora do campo
				var remove = PAD_UTIL.trashButton('remover layer', function () {
					PAD_UTIL.removeRow(row, function () {
						ed.layers.splice(i, 1);
						renderLayers();
						ed.changed();
					});
				});

				row.appendChild(PAD_SORT.handle());
				row.appendChild(el('span', 'cfg-row-label', 'campo ' + (i + 1)));
				row.appendChild(el('span', 'cfg-row-prefix', 'layer'));
				row.appendChild(num);
				row.appendChild(methodSel);
				row.appendChild(remove);
				layersList.appendChild(row);
			});

			ed.updatePreview();
		}

		layersCard.appendChild(
			textButton('+ layer', 'button-secondary button-compact add-button', function () {
				var last = ed.layers.length ? ed.layers[ed.layers.length - 1].layerIndex : 0;

				ed.layers.push({ layerIndex: (last || 0) + 1, method: 'textContent' });
				renderLayers();
				ed.changed();
			})
		);

		ed.renderLayers = renderLayers;
	}

	// o cartão variações (inputFx) do formulário (ed: o que o mount e os outros cartões dividem)
	function cardVariacoes(ed) {
		var fxCard = ed.card('Variações de layout', 'opcional: um efeito controlador na comp principal gera uma versão do template para cada sufixo.');
		var fxToggleWrap = el('label', 'cfg-switch');
		var fxToggle = el('input');

		fxToggle.type = 'checkbox';
		fxToggle.checked = !!ed.fx;
		fxToggleWrap.appendChild(fxToggle);
		fxToggleWrap.appendChild(el('span', 'cfg-switch-track'));
		fxToggleWrap.appendChild(el('span', 'cfg-switch-label', 'usar variações'));
		fxCard.appendChild(fxToggleWrap);

		var fxBody = el('div', 'cfg-grid');

		fxCard.appendChild(fxBody);
		ed.field(fxBody, 'fxLayerIndex', 'Layer do efeito', ed.input(ed.fx ? ed.fx.layerIndex : 1, 'number'), 'índice do layer que tem o efeito.');
		ed.field(fxBody, 'fxName', 'Nome do efeito', ed.input(ed.fx ? ed.fx.fxName : ''), 'nome exato do efeito no layer.');
		ed.field(fxBody, 'fxOptionIndex', 'Índice da opção', ed.input(ed.fx ? ed.fx.optionIndex : 1, 'number'), 'posição do controle (menu ou checkbox) dentro do efeito.');
		ed.field(fxBody, 'fxOptions', 'Sufixos', ed.input(ed.fx ? ed.fx.options.join(', ') : ''), ed.fx && ed.fx.kind === 'checkbox' ? 'checkbox: o sufixo desligado e o ligado. ex: SEM LOGO, COM LOGO' : 'separados por vírgula, na ordem das opções. ex: E, D');

		function syncFx() {
			fxBody.hidden = !fxToggle.checked;
		}

		fxToggle.addEventListener('change', function () {
			syncFx();
			ed.changed();
		});

		ed.fxToggle = fxToggle;
		ed.syncFx = syncFx;
	}

	// o cartão pastas do formulário (ed: o que o mount e os outros cartões dividem)
	function cardCaminhos(ed) {
		var pathCard = ed.card('Caminhos');
		var importRow = el('div', 'cfg-field');
		var importLine = el('div', 'cfg-path');
		var importInput = ed.input(ed.base.importPath);

		importInput.id = 'cfg-importPath';
		importInput.addEventListener('input', ed.changed);
		ed.fields.importPath = { wrap: importRow, control: importInput };
		importRow.appendChild(Object.assign(el('label', 'cfg-label', 'Pasta de import (opcional)'), { htmlFor: 'cfg-importPath' }));
		importLine.appendChild(importInput);
		// campo com botão (pastinha): sem ícone antes
		importLine.appendChild(pickButton(importInput));
		importRow.appendChild(importLine);
		importRow.appendChild(el('p', 'cfg-hint', 'pasta padrão para importar novos footages no projeto.'));
		pathCard.appendChild(importRow);

		var outputsWrap = el('div', 'cfg-field');
		var outputsList = el('div', 'cfg-rows');

		var outputsHint = el('p', 'cfg-hint', 'cada pasta gera um output na fila de render. com os tokens, o caminho vale todo ano (…/BBB/BBB {ano}).');

		outputsWrap.appendChild(el('span', 'cfg-label', 'Pastas de output'));
		outputsWrap.appendChild(outputsList);
		outputsWrap.appendChild(PAD_UTIL.outputTokens(outputsList));
		outputsWrap.appendChild(outputsHint);
		pathCard.appendChild(outputsWrap);

		function pickButton(target) {
			var btn = miniButton('folder', 'escolher pasta', async function () {
				var picked = ed.opts.pickFolder('Escolher pasta', target.value);

				if (!picked) return;

				try {
					target.value = (await ed.opts.normalizePath(picked)) || picked;
				} catch (err) {
					target.value = picked;
				}

				ed.changed();
			});

			return btn;
		}

		function renderOutputs() {
			outputsList.textContent = '';

			ed.outputs.forEach(function (path, i) {
				var row = el('div', 'path-row'); // o campo com a pastinha e a lixeira fora dele
				var line = el('div', 'cfg-path one-btn');
				var node = ed.input(path);

				node.setAttribute('aria-label', 'pasta de output ' + (i + 1));
				node.addEventListener('input', function () {
					ed.outputs[i] = node.value;
					ed.changed();
				});

				var pick = miniButton('folder', 'escolher pasta', async function () {
					var picked = ed.opts.pickFolder('Escolher pasta de output', node.value);

					if (!picked) return;

					try {
						node.value = (await ed.opts.normalizePath(picked)) || picked;
					} catch (err) {
						node.value = picked;
					}

					ed.outputs[i] = node.value;
					ed.changed();
				});
				var remove = PAD_UTIL.trashButton('remover output', function () {
					PAD_UTIL.removeRow(row, function () {
						ed.outputs.splice(i, 1);
						renderOutputs();
						ed.changed();
					});
				});

				remove.disabled = ed.outputs.length === 1;
				line.appendChild(node);
				line.appendChild(pick);
				row.appendChild(line);
				row.appendChild(remove);
				outputsList.appendChild(row);
			});
		}

		// o "+" logo abaixo da lista (antes da explicação), como no criador
		outputsWrap.insertBefore(
			textButton('+ novo output', 'button-secondary button-compact add-button', function () {
				ed.outputs.push('');
				renderOutputs();
				ed.changed();

				var inputs = outputsList.querySelectorAll('input');

				inputs[inputs.length - 1].focus();
			}),
			outputsHint
		);

		ed.importInput = importInput;
		ed.renderOutputs = renderOutputs;
	}

	window.PAD_CONFIG_EDITOR = { mount: mount };
})();
