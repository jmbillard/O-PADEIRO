/*

---------------------------------------------------------------
> a configuração: a árvore de pastas
---------------------------------------------------------------

A árvore de pastas com os tipos de item arrastáveis (makeTree), usada pelas abas ORGANIZAR e COLETAR.
O arquivo não é uma aba: as duas chamam C.makeTree.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var svg = C.svg;
	var ICONS = C.ICONS;
	var updateDirty = C.updateDirty;

	// Árvore de pastas com tipos de item arrastáveis (organizar e coletar usam a mesma).
	// cfg: { model() → { folders }, types, treeId, typesId, paneId, newBtnId, rootLabel, rootWhere,
	//        removeTitle, rowHint(folder, depth) → nó | null, after() (depois de redesenhar) }
	function makeTree(cfg) {
		function M() {
			return cfg.model();
		}

		function renderAll() {
			render();
			if (cfg.after) cfg.after();
		}

		function typeLabel(key) {
			var t = cfg.types.filter(function (x) {
				return x[0] === key;
			})[0];

			return t ? t[1] : key;
		}

		function sameName(a, b) {
			return String(a).trim().toUpperCase() === String(b).trim().toUpperCase();
		}

		function folderByName(name) {
			return M().folders.filter(function (f) {
				return sameName(f.name, name);
			})[0] || null;
		}

		// a pasta e as que estão dentro dela (em qualquer nível)
		function subtree(folder) {
			var out = [folder];

			for (var i = 0; i < out.length; i++) {
				M().folders.forEach(function (f) {
					if (out.indexOf(f) < 0 && f.parent && sameName(f.parent, out[i].name)) out.push(f);
				});
			}

			return out;
		}

		// ordem de árvore: cada pasta logo depois da pasta pai, com a profundidade (para o recuo)
		function folderTree() {
			var folders = M().folders;
			var out = [];
			var placed = [];

			function add(parentName, depth) {
				folders.forEach(function (f) {
					if (placed.indexOf(f) >= 0) return;

					var isRoot = f.parent === '' || !folderByName(f.parent) || sameName(f.parent, f.name);

					if (parentName === null ? isRoot : sameName(f.parent, parentName)) {
						placed.push(f);
						out.push({ folder: f, depth: depth });
						if (depth < 12) add(f.name, depth + 1);
					}
				});
			}

			add(null, 0);
			folders.forEach(function (f) {
				if (placed.indexOf(f) < 0) out.push({ folder: f, depth: 0 }); // ciclo: aparece na raiz (o salvar avisa)
			});

			return out;
		}

		function folderOf(type) {
			return M().folders.filter(function (f) {
				return f.contents.indexOf(type) >= 0;
			})[0] || null;
		}

		function svgIcon(paths) {
			var node = svg(paths);

			node.setAttribute('aria-hidden', 'true');

			return node;
		}

		function chip(type, onRemove) {
			var node = el('span', 'org-chip');
			var x = el('button');

			node.setAttribute('data-type', type);
			node.appendChild(svgIcon(cfg.types.filter(function (t) {
				return t[0] === type;
			})[0][2]));
			node.appendChild(document.createTextNode(typeLabel(type)));
			x.type = 'button';
			x.title = cfg.removeTitle;
			x.setAttribute('aria-label', 'tirar ' + typeLabel(type) + ' da pasta');
			x.appendChild(svgIcon(ICONS.remove));
			x.addEventListener('click', onRemove);
			node.appendChild(x);

			return node;
		}

		// as posições das pastas (pela pasta) e dos tipos (pelo tipo) antes de redesenhar a árvore
		function flipCapture(tree) {
			var snap = { rows: new Map(), chips: {}, any: false };

			Array.prototype.forEach.call(tree.querySelectorAll('.org-folder'), function (row) {
				snap.rows.set(row._folder || 'root', row.getBoundingClientRect());
				snap.any = true;
			});
			Array.prototype.forEach.call(tree.querySelectorAll('.org-chip'), function (c) {
				snap.chips[c.getAttribute('data-type')] = c.getBoundingClientRect();
			});

			return snap;
		}

		// depois de redesenhar: o que mudou de lugar desliza do lugar antigo (como ao reordenar as listas) e o que
		// é novo entra suave. na primeira vez (a aba abrindo) nada anima
		function flipPlay(tree, snap) {
			if (!snap.any || !tree.animate) return;

			var shift = new Map(); // quanto cada pasta desliza (os tipos dentro dela já vão junto)
			var move = function (node, old, parentShift) {
				var now = node.getBoundingClientRect();
				var dx = old.left - now.left - (parentShift ? parentShift[0] : 0);
				var dy = old.top - now.top - (parentShift ? parentShift[1] : 0);

				if (!parentShift) shift.set(node, [old.left - now.left, old.top - now.top]);
				if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
				node.animate([{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });
			};
			var enter = function (node) {
				node.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
			};

			Array.prototype.forEach.call(tree.querySelectorAll('.org-folder'), function (row) {
				var old = snap.rows.get(row._folder || 'root');

				if (old) move(row, old);
				else enter(row);
			});
			Array.prototype.forEach.call(tree.querySelectorAll('.org-chip'), function (c) {
				var old = snap.chips[c.getAttribute('data-type')];

				if (old) move(c, old, shift.get(c.closest('.org-folder')) || [0, 0]);
				else enter(c);
			});
		}

		function unassign(type) {
			M().folders.forEach(function (f) {
				var i = f.contents.indexOf(type);

				if (i >= 0) f.contents.splice(i, 1);
			});
		}

		function render() {
			if (!M()) return;

			var tree = $(cfg.treeId);
			var o = M();
			var scroll = tree.scrollTop;
			var before = flipCapture(tree);

			tree.textContent = '';

			// a raiz do projeto: recebe pastas soltas aqui e mostra os tipos que não entram em pasta nenhuma
			var root = el('div', 'org-folder is-root');
			var rootChips = el('div', 'org-chips');

			root.setAttribute('data-root', '1');
			root.appendChild(svgIcon(['M3.5 7.5A2 2 0 0 1 5.5 5.5h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M3.5 9.5h17']));
			root.appendChild(el('span', 'org-root-label', cfg.rootLabel));
			cfg.types.forEach(function (t) {
				if (!folderOf(t[0])) rootChips.appendChild(chip(t[0], function () { }));
			});
			Array.prototype.forEach.call(rootChips.querySelectorAll('button'), function (b) {
				b.remove(); // na raiz não há o que tirar
			});
			rootChips.style.paddingLeft = '22px';
			root.appendChild(rootChips);
			tree.appendChild(root);

			folderTree().forEach(function (item) {
				var f = item.folder;
				var row = el('div', 'org-folder' + (item.depth ? ' is-child' : ''));
				var name = el('input', 'org-name');
				var remove = el('button', 'org-remove');
				var chips = el('div', 'org-chips');

				row.setAttribute('data-index', o.folders.indexOf(f));
				row._folder = f; // a chave da animação (a mesma pasta antes e depois)
				row.style.setProperty('--depth', item.depth + 1);
				row.appendChild(PAD_SORT.handle());
				row.appendChild(svgIcon('pasta'));

				name.type = 'text';
				name.value = f.name;
				name.placeholder = 'nome da pasta';
				name.spellcheck = false;
				name.disabled = !state.available;
				name.setAttribute('aria-label', 'nome da pasta');
				name.addEventListener('input', function () {
					// as pastas da estrutura do projeto (aba coletar) seguem o padrão da promo: só maiúsculas, números,
					// _ e -, sem acento nem cedilha (VÍDEOS → VIDEOS)
					if (cfg.cleanNames) {
						var at = name.selectionStart;
						var clean = name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '');

						if (clean !== name.value) {
							name.value = clean;
							name.setSelectionRange(Math.min(at, clean.length), Math.min(at, clean.length));
						}
					}
					// renomear leva as subpastas junto
					o.folders.forEach(function (child) {
						if (child !== f && child.parent && sameName(child.parent, f.name)) child.parent = name.value.trim();
					});
					f.name = name.value;
					renderTypes();
					updateDirty();
				});
				// Enter aplica o nome: sai do campo
				name.addEventListener('keydown', function (e) {
					if (e.key !== 'Enter') return;

					e.preventDefault();
					name.blur();
				});
				row.appendChild(name);

				remove.type = 'button';
				remove.title = 'excluir a pasta (as subpastas e os tipos sobem um nível)';
				remove.setAttribute('aria-label', 'excluir a pasta ' + f.name);
				remove.disabled = !state.available;
				remove.appendChild(svgIcon(ICONS.remove));
				remove.addEventListener('click', function () {
					var up = folderByName(f.parent);

					o.folders.forEach(function (child) {
						if (child !== f && sameName(child.parent, f.name)) child.parent = f.parent;
					});
					if (up) up.contents = up.contents.concat(f.contents);
					o.folders.splice(o.folders.indexOf(f), 1);
					renderAll();
					updateDirty();
				});
				row.appendChild(remove);

				f.contents.forEach(function (type) {
					chips.appendChild(chip(type, function () {
						unassign(type);
						renderAll();
						updateDirty();
					}));
				});
				row.appendChild(chips);
				tree.appendChild(row);

				if (cfg.rowHint) {
					var hintNode = cfg.rowHint(f, item.depth);

					if (hintNode) tree.appendChild(hintNode);
				}
			});

			tree.scrollTop = scroll;
			flipPlay(tree, before);
			renderTypes();

		}

		// os cartões dos tipos (direita), com o lugar de cada um
		function renderTypes() {
			var box = $(cfg.typesId);

			box.textContent = '';

			cfg.types.forEach(function (t) {
				var card = el('div', 'org-type');
				var text = el('span', 'org-type-text');
				var where = folderOf(t[0]);

				card.setAttribute('data-type', t[0]);
				card.title = 'arraste para uma pasta da árvore';
				card.appendChild(svgIcon(t[2]));
				text.appendChild(el('strong', null, t[1]));
				text.appendChild(el('span', null, where ? 'em ' + (where.name.trim() || '(sem nome)') : (cfg.whereFor && cfg.whereFor(t[0])) || cfg.rootWhere));
				card.appendChild(text);
				box.appendChild(card);
			});
		}

		/* ---------- arrastar ---------- */

		var drag = null; // { kind: 'folder' | 'type', folder, type, x, y, active, ghost, target }

		function dropTarget(x, y) {
			var hit = document.elementFromPoint(x, y);

			if (!hit) return null;

			var tree = $(cfg.treeId);
			var row = hit.closest('.org-folder');

			if (drag.kind === 'type') {
				if (row && row.hasAttribute('data-index')) return { mode: 'inside', folder: M().folders[+row.getAttribute('data-index')], row: row };
				if ((row && row.hasAttribute('data-root')) || hit.closest('.org-side') || hit.closest('.org-tree')) return { mode: 'root' };

				return null;
			}

			if (row && row.hasAttribute('data-index')) {
				var target = M().folders[+row.getAttribute('data-index')];
				var box = row.getBoundingClientRect();
				var rel = (y - box.top) / box.height;
				var mode = rel < 0.28 ? 'before' : rel > 0.72 ? 'after' : 'inside';

				if (subtree(drag.folder).indexOf(target) >= 0) return null; // não entra nela mesma

				return { mode: mode, folder: target, row: row };
			}

			if ((row && row.hasAttribute('data-root')) || (hit.closest('.org-tree') === tree)) return { mode: 'root' };

			return null;
		}

		function showTarget(t) {
			var tree = $(cfg.treeId);
			var line = tree.querySelector('.org-line');

			Array.prototype.forEach.call(tree.querySelectorAll('.is-drop-inside'), function (r) {
				r.classList.remove('is-drop-inside');
			});
			$(cfg.paneId).querySelector('.org-side').classList.toggle('is-drop-target', !!(t && t.mode === 'root' && drag.kind === 'type'));

			if (!t) {
				if (line) line.remove();
				return;
			}

			if (t.mode === 'inside') t.row.classList.add('is-drop-inside');
			if (t.mode === 'root') tree.querySelector('[data-root]').classList.add('is-drop-inside');

			if (t.mode === 'before' || t.mode === 'after') {
				if (!line) {
					line = el('div', 'org-line');
					tree.appendChild(line);
				}

				var treeBox = tree.getBoundingClientRect();
				var rowBox = t.row.getBoundingClientRect();

				line.style.left = rowBox.left - treeBox.left + 'px';
				line.style.width = rowBox.width + 'px';
				line.style.top = (t.mode === 'before' ? rowBox.top : rowBox.bottom) - treeBox.top + tree.scrollTop - 1 + 'px';
			} else if (line) {
				line.remove();
			}
		}

		function applyDrop(t) {
			var o = M();

			if (drag.kind === 'type') {
				unassign(drag.type);
				if (t.mode === 'inside') t.folder.contents.push(drag.type);
				return;
			}

			var f = drag.folder;

			o.folders.splice(o.folders.indexOf(f), 1);

			if (t.mode === 'inside') {
				f.parent = t.folder.name.trim();
				o.folders.push(f);
			} else if (t.mode === 'root') {
				f.parent = '';
				o.folders.push(f);
			} else {
				f.parent = t.folder.parent;
				o.folders.splice(o.folders.indexOf(t.folder) + (t.mode === 'after' ? 1 : 0), 0, f);
			}
		}

		function onDragMove(e) {
			if (!drag) return;

			if (!drag.active) {
				if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 5) return;

				drag.active = true;
				drag.ghost = el('div', 'org-ghost', drag.kind === 'folder' ? (drag.folder.name.trim() || 'pasta') : typeLabel(drag.type));
				document.body.appendChild(drag.ghost);
				document.body.classList.add('is-org-dragging');
			}

			e.preventDefault();
			drag.ghost.style.left = e.clientX + 'px';
			drag.ghost.style.top = e.clientY + 'px';
			drag.lastX = e.clientX;
			drag.lastY = e.clientY;
			drag.target = dropTarget(e.clientX, e.clientY);
			showTarget(drag.target);
			autoScroll();
		}

		// perto das bordas da árvore, ela rola sozinha enquanto o arrasto continua
		function autoScroll() {
			clearTimeout(drag.scrollTimer);

			var tree = $(cfg.treeId);
			var box = tree.getBoundingClientRect();
			var y = drag.lastY;
			var step = 0;

			if (drag.lastX < box.left || drag.lastX > box.right) return;
			if (y < box.top + 28 && y > box.top - 40) step = -8;
			if (y > box.bottom - 28 && y < box.bottom + 40) step = 8;
			if (!step) return;

			tree.scrollTop += step;
			drag.target = dropTarget(drag.lastX, drag.lastY);
			showTarget(drag.target);
			drag.scrollTimer = setTimeout(function () {
				if (drag && drag.active) autoScroll();
			}, 30);
		}

		function endDrag(e, cancel) {
			window.removeEventListener('mousemove', onDragMove, true);
			window.removeEventListener('mouseup', onDragUp, true);
			window.removeEventListener('keydown', onDragKey, true);

			if (!drag) return;

			var d = drag;

			clearTimeout(d.scrollTimer);
			if (d.ghost) d.ghost.remove();
			document.body.classList.remove('is-org-dragging');
			showTarget(null);
			drag = null;

			if (d.active && !cancel && d.target) {
				drag = d;
				applyDrop(d.target);
				drag = null;
				renderAll();
				updateDirty();
			}
		}

		function onDragUp(e) {
			endDrag(e, false);
		}

		function onDragKey(e) {
			if (e.key === 'Escape') {
				e.preventDefault();
				endDrag(e, true);
			}
		}

		function startDrag(e, data) {
			if (e.button !== 0 || !state.available) return;

			e.preventDefault();
			drag = Object.assign({ x: e.clientX, y: e.clientY, active: false, target: null }, data);
			window.addEventListener('mousemove', onDragMove, true);
			window.addEventListener('mouseup', onDragUp, true);
			window.addEventListener('keydown', onDragKey, true);
		}

		function bind() {
			// pastas: pelo puxador (ou pelo ícone); tipos: pelas etiquetas da árvore e pelos cartões da direita
			function onDown(e) {
				if (e.target.closest('button:not(.drag-handle), input')) return;

				var row = e.target.closest('.org-folder[data-index]');
				var tag = e.target.closest('.org-chip, .org-type');

				if (tag) return startDrag(e, { kind: 'type', type: tag.getAttribute('data-type') });
				if (row && e.target.closest('.drag-handle, svg')) startDrag(e, { kind: 'folder', folder: M().folders[+row.getAttribute('data-index')] });
			}

			$(cfg.paneId).addEventListener('mousedown', onDown);

			$(cfg.newBtnId).addEventListener('click', function () {
				var name = 'NOVA PASTA';

				for (var n = 2; folderByName(name); n++) name = 'NOVA PASTA ' + n;

				M().folders.push({ name: name, parent: '', contents: [] });
				renderAll();
				updateDirty();

				var inputs = $(cfg.treeId).querySelectorAll('.org-name');
				var last = inputs[inputs.length - 1];

				last.focus();
				last.select();
			});

		}

		return { render: renderAll, bind: bind };
	}

	Object.assign(C, {
		makeTree: makeTree
	});
})();
