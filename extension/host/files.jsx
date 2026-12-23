/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> O ARQUIVISTA: renomear os arquivos e as pastas de um diretório
---------------------------------------------------------------

A mesma regra do renomear das comps (configuração > renomear: o formato pelos termos, o prefixo do formato, a caixa,
o separador, os especiais e os nomes fixos), aplicada aos nomes dos arquivos e das pastas de um diretório
(PAD_REGRA_DO_RENOMEAR.suggest, regras/regra-do-renomear.js). A única diferença: o formato vem do PRÓPRIO nome (_CRT_HOJE → CRT - HOJE; a pasta
RODAPES JOGO → RDP - JOGO), nunca da pasta onde o item está.

- filesStart  → se há uma renomeação para desfazer (a janela abre sempre vazia: a pessoa escolhe a pasta)
- filesList   → os itens da pasta (e das subpastas, se pedido), com a sugestão de cada um
- filesRename → renomeia (os arquivos antes das pastas, as pastas de dentro para fora) e guarda o registro para
                desfazer; religa no projeto aberto o que mudou de caminho, ou devolve as trocas (religar: false) para a
                janela religar tudo de uma vez no fim dos lotes
- filesReligar → religa no projeto aberto as trocas de caminho dos lotes: um passo só do Ctrl+Z
- filesUndo   → desfaz a última renomeação (e religa de volta, num passo só do Ctrl+Z). o que não voltar fica no
                registro, para tentar de novo

Ficam de fora: os arquivos escondidos e de sistema, as pastas de autosave e de logs do After e os projetos (.aep,
.aet e os de outros programas). Uma sequência de imagens é um item só: o nome muda, os números ficam.

ES3: sem ternário encadeado (node extension/scripts/check-ternary.js).

*/

var PAD_FILES_MAX = 3000; // itens lidos numa pasta (com as subpastas): acima disso, a lista avisa que parou
var PAD_FILES_SKIP_EXT = /\.(aep|aet|aepx|prproj|c4d|blend|ma|mb|max|drp|nk|hip|hipnc|sesx|fcpxml)$/i;
var PAD_FILES_SKIP_NAME = /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$|^adobe after effects auto-save$|\.aep logs$|^tmpaetoameproject/i;
var PAD_FILES_SEQ_MIN = 3; // a partir de quantos arquivos numerados um grupo é uma sequência
var PAD_FILES_RELIGAR_LABEL = 'O ARQUIVISTA: religar'; // o passo do Ctrl+Z do After

function padFilesUndoFile() {
	return new File(scriptPreferencesPath + '/arquivista_desfazer.json');
}

// o nome de um arquivo: { base, ext } (ext sem o ponto; pasta: ext vazio)
function padFilesSplit(name, isFolder) {
	var at = isFolder ? -1 : name.lastIndexOf('.');

	if (at <= 0) return { base: name, ext: '' };

	return { base: name.slice(0, at), ext: name.slice(at + 1) };
}

// o nome novo de um item (sem a extensão e sem os quadros), pela regra do renomear da equipe que o host tem agora:
// { plain (sem o prefixo do formato), prefixed (com ele) }. o formato vem só do PRÓPRIO nome (arquivo ou pasta),
// nunca da pasta onde ele está: a única diferença em relação às comps (regras/regra-do-renomear.js, suggest)
function padFilesSuggest(name) {
	return PAD_REGRA_DO_RENOMEAR.suggest(padRenameRule(), name);
}

// os arquivos que o projeto aberto usa: a chave do caminho (PAD_CAMINHOS.chaveDoLugar: a mesma para L:\\…, \\\\servidor\\…
// e /Volumes/VFX-1/…; outro servidor ou outro disco, não) → true
function padFilesUsed() {
	var used = {};
	var mapa = padMapaDeDrives();

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		try {
			if (item instanceof FootageItem && item.file) used[PAD_CAMINHOS.chaveDoLugar(item.file.fsName, mapa)] = true;
		} catch (err) { }
	}

	return used;
}

// a pasta tem algum arquivo usado no projeto aberto (em qualquer nível dentro dela)? renomeá-la também religa
function padFilesUsedInside(used, path) {
	var head = PAD_CAMINHOS.chaveDoLugar(path, padMapaDeDrives()); // com a barra no fim

	for (var k in used) {
		if (used.hasOwnProperty(k) && k != head && k.indexOf(head) == 0) return true;
	}

	return false;
}

// os itens de uma pasta: as pastas e os arquivos, com as sequências juntas. dir: o caminho relativo à pasta lida.
// state.others[dir]: os nomes do disco que não viraram item (os de fora e os que passaram do limite): a janela conta
// com eles para o nome novo não repetir um que já existe
function padFilesRead(folder, dir, sub, used, out, state) {
	var entries = folder.getFiles();
	var folders = [];
	var files = [];
	var names = [];
	var listed = {};
	var base = PAD_CAMINHOS.barras(folder.fsName);
	var baseKey = PAD_CAMINHOS.chaveDoLugar(base, padMapaDeDrives()); // + o nome em minúsculas + '/': a chave de cada arquivo
	var i;

	var finish = function () {
		var rest = [];

		for (var r = 0; r < names.length; r++) {
			if (!listed[names[r]]) rest.push(names[r]);
		}
		if (rest.length) state.others[dir] = rest;
	};

	for (i = 0; i < entries.length; i++) {
		var name = decodeURI(entries[i].name);

		names.push(name);
		if (PAD_FILES_SKIP_NAME.test(name)) continue;
		if (entries[i] instanceof Folder) folders.push({ name: name, ref: entries[i] });
		else if (!PAD_FILES_SKIP_EXT.test(name)) files.push(name);
	}

	folders.sort(function (a, b) {
		return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
	});
	files.sort(function (a, b) {
		return a.toLowerCase() < b.toLowerCase() ? -1 : 1;
	});

	for (i = 0; i < folders.length; i++) {
		if (out.length >= PAD_FILES_MAX) {
			state.truncated = true;
			finish();

			return;
		}

		var fs = padFilesSuggest(folders[i].name);

		listed[folders[i].name] = true;

		out.push({ dir: dir, name: folders[i].name, ext: '', kind: 'folder', plain: fs.plain, prefixed: fs.prefixed, use: padFilesUsedInside(used, base + '/' + folders[i].name) });
	}

	// as sequências: prefixo + número (3 dígitos ou mais) + extensão, com pelo menos PAD_FILES_SEQ_MIN arquivos
	var groups = {};
	var order = [];
	var solo = [];

	for (i = 0; i < files.length; i++) {
		var parts = padFilesSplit(files[i], false);
		var m = /^(.*?)([\s._\-]*)(\d{3,})$/.exec(parts.base);

		if (m && m[1] && PAD_IMAGE_EXT.test(files[i])) {
			var key = m[1] + '\n' + m[2] + '\n' + m[3].length + '\n' + parts.ext.toLowerCase();

			if (!groups[key]) {
				groups[key] = { prefix: m[1], sep: m[2], pad: m[3].length, ext: parts.ext, nums: [], files: [] };
				order.push(key);
			}
			groups[key].nums.push(parseInt(m[3], 10));
			groups[key].files.push(files[i]);
		} else {
			solo.push(files[i]);
		}
	}

	var k;

	for (k = 0; k < order.length; k++) {
		var g = groups[order[k]];

		if (g.files.length < PAD_FILES_SEQ_MIN) {
			for (i = 0; i < g.files.length; i++) solo.push(g.files[i]);
			continue;
		}

		var min = g.nums[0];
		var max = g.nums[0];
		var inUse = false;

		for (i = 0; i < g.nums.length; i++) {
			if (g.nums[i] < min) min = g.nums[i];
			if (g.nums[i] > max) max = g.nums[i];
			if (used[baseKey + g.files[i].toLowerCase() + '/']) inUse = true;
		}

		var two = function (n) {
			var s = String(n);

			while (s.length < g.pad) s = '0' + s;

			return s;
		};
		var ss = padFilesSuggest(g.prefix);

		for (i = 0; i < g.files.length; i++) listed[g.files[i]] = true;

		out.push({ dir: dir, name: g.prefix, ext: g.ext, kind: 'seq', sep: g.sep, pad: g.pad, frames: g.sep + '[' + two(min) + '-' + two(max) + ']', count: g.files.length, plain: ss.plain, prefixed: ss.prefixed, use: inUse });
	}

	solo.sort(function (a, b) {
		return a.toLowerCase() < b.toLowerCase() ? -1 : 1;
	});

	for (i = 0; i < solo.length; i++) {
		if (out.length >= PAD_FILES_MAX) {
			state.truncated = true;
			finish();

			return;
		}

		var sp = padFilesSplit(solo[i], false);

		listed[solo[i]] = true;
		var sg = padFilesSuggest(sp.base);

		out.push({ dir: dir, name: sp.base, ext: sp.ext, kind: 'file', plain: sg.plain, prefixed: sg.prefixed, use: !!used[baseKey + solo[i].toLowerCase() + '/'] });
	}

	finish();

	if (!sub) return;

	for (i = 0; i < folders.length; i++) {
		if (state.truncated) return;
		padFilesRead(folders[i].ref, dir ? dir + '/' + folders[i].name : folders[i].name, true, used, out, state);
	}
}

// a janela abre sempre vazia (a pessoa escolhe a pasta): só diz se há uma renomeação para desfazer
PADX.filesStart = function () {
	return { undo: padFilesUndoInfo() };
};

// a: { path, sub } → { path, name, items, others, truncated, undo }
PADX.filesList = function (a) {
	var folder = new Folder(padMountedPath(padPath(a.path)));

	if (!a.path || !folder.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + padDisplayPath(a.path || ''));

	var out = [];
	var state = { truncated: false, others: {} };

	padFilesRead(folder, '', a.sub === true, padFilesUsed(), out, state);

	return { path: padDisplayPath(folder.fsName), name: decodeURI(folder.name), items: out, others: state.others, truncated: state.truncated, undo: padFilesUndoInfo() };
};

// o que dá para desfazer: { count, folder, when } ou null
function padFilesUndoInfo() {
	try {
		var file = padFilesUndoFile();

		if (!file.exists) return null;

		var data = padLerJson(file);

		if (!data || !(data.ops instanceof Array) || !data.ops.length) return null;

		return { count: data.count || data.ops.length, folder: padDisplayPath(data.folder || ''), when: data.when || 0 };
	} catch (err) {
		return null;
	}
}

// renomeia um arquivo ou uma pasta para o nome novo, na mesma pasta. só a caixa muda (a → A): passa por um nome
// provisório, porque nos discos que não diferenciam a caixa o nome novo "já existe". devolve '' ou o motivo
function padFilesMove(ref, parentPath, newName, isFolder) {
	var oldName = decodeURI(ref.name);

	if (oldName == newName) return '';

	var target = isFolder ? new Folder(parentPath + '/' + newName) : new File(parentPath + '/' + newName);
	var caseOnly = oldName.toLowerCase() == newName.toLowerCase();

	if (target.exists && !caseOnly) return 'já existe ' + newName;

	if (caseOnly) {
		var tmp = '__padeiro_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000);

		if (!ref.rename(tmp)) return 'não foi possível renomear (em uso ou sem permissão)';

		var mid = isFolder ? new Folder(parentPath + '/' + tmp) : new File(parentPath + '/' + tmp);

		if (!mid.rename(newName)) {
			mid.rename(oldName);

			return 'não foi possível renomear (em uso ou sem permissão)';
		}

		return '';
	}

	return ref.rename(newName) ? '' : 'não foi possível renomear (em uso ou sem permissão)';
}

// um caminho de antes → onde ele está agora, passando pelas renomeações na ordem em que foram feitas
function padFilesMap(path, ops) {
	var p = PAD_CAMINHOS.barras(path);

	for (var i = 0; i < ops.length; i++) {
		if (p == ops[i].from) p = ops[i].to;
		else if (p.indexOf(ops[i].from + '/') == 0) p = ops[i].to + p.slice(ops[i].from.length);
	}

	return p;
}

// o caminho de um item do projeto → onde ele está agora, quando ele diz a mesma pasta de outro jeito (a letra do mapa de
// drives, o volume com sufixo): compara pela chave e monta o novo com o caminho da pasta renomeada, na caixa certa.
// sem nenhuma renomeação que valha, o próprio caminho
function padFilesMapByKey(path, ops, keys) {
	var mapa = padMapaDeDrives();
	var p = PAD_CAMINHOS.barras(path);
	var key = PAD_CAMINHOS.chaveDoLugar(p, mapa);

	for (var i = 0; i < ops.length; i++) {
		if (key.indexOf(keys[i]) != 0) continue;

		// as pastas de dentro (o que sobra depois da renomeada), do caminho original
		var inside = key.substring(keys[i].length).split('/').length - 1;
		var parts = p.split('/');

		p = [ops[i].to].concat(parts.slice(parts.length - inside)).join('/');
		key = PAD_CAMINHOS.chaveDoLugar(p, mapa);
	}

	return p;
}

// a chave da pasta ou do arquivo de antes de cada renomeação (uma vez para todos os itens do projeto)
function padFilesOpKeys(ops) {
	var mapa = padMapaDeDrives();
	var keys = [];

	for (var i = 0; i < ops.length; i++) keys.push(PAD_CAMINHOS.chaveDoLugar(ops[i].from, mapa));

	return keys;
}

// religa no projeto aberto os arquivos que mudaram de caminho, num grupo de desfazer do After (um passo do Ctrl+Z).
// devolve quantos foram religados
function padFilesReligarGroup(ops, label) {
	if (!ops.length) return 0;

	return padGroup(label, function () {
		return padFilesReligar(ops);
	});
}

function padFilesReligar(ops) {
	var keys = padFilesOpKeys(ops);

	return padReligar(function (item) {
		try {
			if (!item.file) return null;

			var was = PAD_CAMINHOS.barras(item.file.fsName);
			var now = padFilesMap(was, ops);

			// por outro caminho, só o item que ficou faltando: um arquivo que ainda abre é de outro lugar com o mesmo nome.
			// primeiro a conta do caminho, depois o disco: o projeto pode ter milhares de itens que não são desta pasta
			if (now == was) {
				now = padFilesMapByKey(was, ops, keys);
				if (now == was || item.file.exists) return null;
			}

			var file = new File(now);

			return file.exists ? file : null;
		} catch (err) {
			return null;
		}
	}).religados;
}

// a: { path, items: [{ dir, name, ext, kind, sep, pad, to }], append, religar }
//   → { count, religados, errors: [{ name, error }], ops: [{ from, to, dir }], undo, warnings, registrado }
// registrado: false → o registro do desfazer não foi gravado: o lote seguinte não se junta a ele (append)
// religar: false → não religa aqui: a janela junta as ops dos lotes e chama filesReligar no fim (um passo do Ctrl+Z)
PADX.filesRename = function (a) {
	var root = new Folder(padMountedPath(padPath(a.path)));

	if (!a.path || !root.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + padDisplayPath(a.path || ''));

	var base = PAD_CAMINHOS.barras(root.fsName);
	var list = a.items instanceof Array ? a.items.slice(0) : [];
	var ops = [];
	var errors = [];
	var count = 0;
	var i;

	// os arquivos (e as sequências) antes das pastas; as pastas de dentro para fora: o caminho de cada item ainda
	// vale na hora dele
	var depth = function (it) {
		return it.dir ? String(it.dir).split('/').length : 0;
	};

	list.sort(function (x, y) {
		var fx = x.kind == 'folder' ? 1 : 0;
		var fy = y.kind == 'folder' ? 1 : 0;

		if (fx != fy) return fx - fy;

		return depth(y) - depth(x);
	});

	for (i = 0; i < list.length; i++) {
		var it = list[i];
		var to = PAD_REGRA_DO_RENOMEAR.fileName(String(it.to == null ? '' : it.to));
		var parent = base + (it.dir ? '/' + it.dir : '');
		var why = '';

		if (!to) {
			errors.push({ name: it.name, error: 'sem nome' });
			continue;
		}

		if (it.kind == 'folder') {
			var dref = new Folder(parent + '/' + it.name);

			if (!dref.exists) why = 'não está mais na pasta';
			else why = padFilesMove(dref, parent, to, true);
			if (!why && it.name != to) ops.push({ from: parent + '/' + it.name, to: parent + '/' + to, dir: true });
		} else if (it.kind == 'seq') {
			// os quadros: o mesmo prefixo, separador, quantidade de dígitos e extensão
			var frames = new Folder(parent).getFiles();
			var done = 0;

			for (var f = 0; f < frames.length && !why; f++) {
				if (!(frames[f] instanceof File)) continue;

				var fname = decodeURI(frames[f].name);
				var fp = padFilesSplit(fname, false);
				var fm = /^(.*?)([\s._\-]*)(\d{3,})$/.exec(fp.base);

				if (!fm || fm[1] != it.name || fm[2] != (it.sep || '') || fm[3].length != it.pad || fp.ext.toLowerCase() != String(it.ext || '').toLowerCase()) continue;

				var newFrame = to + fm[2] + fm[3] + '.' + fp.ext;

				why = padFilesMove(frames[f], parent, newFrame, false);
				if (!why && fname != newFrame) {
					ops.push({ from: parent + '/' + fname, to: parent + '/' + newFrame });
					done++;
				}
			}
			if (!why && !done) why = 'não está mais na pasta';
		} else {
			var full = it.name + (it.ext ? '.' + it.ext : '');
			var fref = new File(parent + '/' + full);
			var newFull = to + (it.ext ? '.' + it.ext : '');

			if (!fref.exists) why = 'não está mais na pasta';
			else why = padFilesMove(fref, parent, newFull, false);
			if (!why && full != newFull) ops.push({ from: parent + '/' + full, to: parent + '/' + newFull });
		}

		if (why) errors.push({ name: it.name + (it.ext ? '.' + it.ext : ''), error: why });
		else count++;
	}

	var religados = 0;
	var warnings = [];

	if (ops.length) {
		if (a.religar !== false) religados = padFilesReligarGroup(ops, PAD_FILES_RELIGAR_LABEL);

		// o registro para desfazer: as renomeações na ordem em que foram feitas
		try {
			var prefs = new Folder(scriptPreferencesPath);

			if (!prefs.exists) prefs.create();
			// a.append: mais um lote da mesma renomeação (a janela manda em lotes para mostrar o progresso); o
			// registro continua o do lote anterior, para o desfazer voltar tudo de uma vez
			var all = ops;
			var total = count;

			if (a.append === true && padFilesUndoFile().exists) {
				try {
					var prev = padLerJson(padFilesUndoFile());

					if (prev && prev.ops instanceof Array && PAD_CAMINHOS.barras(prev.folder) == base) {
						all = prev.ops.concat(ops);
						total = (prev.count || 0) + count;
					}
				} catch (errPrev) { }
			}

			padGravarJson(padFilesUndoFile(), { folder: base, count: total, when: new Date().getTime(), ops: all });
		} catch (err) {
			warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser gravado: esta renomeação não volta pelo botão de desfazer.');
		}
	}

	return { count: count, religados: religados, errors: errors, ops: ops, undo: padFilesUndoInfo(), warnings: warnings, registrado: !warnings.length };
};

// a: { ops: [{ from, to, dir }] } (as dos lotes de filesRename) → { religados }
PADX.filesReligar = function (a) {
	var ops = a && a.ops instanceof Array ? a.ops : [];

	return { religados: padFilesReligarGroup(ops, PAD_FILES_RELIGAR_LABEL) };
};

// desfaz a última renomeação: de trás para a frente, cada item volta para o nome de antes (e o projeto é religado).
// o que não voltar (travado, sem permissão) fica no registro: o desfazer continua disponível para tentar de novo; o
// registro só é apagado quando tudo voltou
PADX.filesUndo = function () {
	var file = padFilesUndoFile();
	var data = padLerJson(file, null);

	if (!data || !(data.ops instanceof Array) || !data.ops.length) throw new Error('#PAD_114 - não há renomeação para desfazer.');

	var back = [];
	var errors = [];
	var left = [];

	for (var i = data.ops.length - 1; i >= 0; i--) {
		var op = data.ops[i];
		// onde o item está agora: as renomeações feitas depois dele que não voltaram (left) continuam valendo. ex.: a
		// pasta que não voltou ainda tem o nome novo, e o arquivo de dentro está nela
		var now = padFilesMap(op.to, left);
		var at = now.lastIndexOf('/');
		var parent = now.slice(0, at);
		var oldName = op.from.slice(op.from.lastIndexOf('/') + 1);
		var isFolder = op.dir === true;
		var ref = isFolder ? new Folder(now) : new File(now);
		var why = '';

		if (!ref.exists) why = 'não está mais na pasta';
		else why = padFilesMove(ref, parent, oldName, isFolder);

		if (why) {
			errors.push({ name: now.slice(at + 1), error: why });
			left.unshift(op); // na ordem em que foram feitas
		} else {
			back.push({ from: now, to: parent + '/' + oldName, dir: isFolder });
		}
	}

	var religados = padFilesReligarGroup(back, PAD_FILES_RELIGAR_LABEL + ' (desfazer)');

	var warnings = [];

	try {
		if (left.length) padGravarJson(file, { folder: data.folder, count: left.length, when: data.when || new Date().getTime(), ops: left });
		else file.remove();
	} catch (err2) {
		warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser atualizado com o que falta voltar.');
	}

	return { count: back.length, missing: errors.length, religados: religados, errors: errors, folder: padDisplayPath(data.folder || ''), undo: padFilesUndoInfo(), warnings: warnings };
};
