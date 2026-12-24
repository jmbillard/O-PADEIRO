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
- filesRename → renomeia um lote (os arquivos antes das pastas, as pastas de dentro para fora) e guarda o registro para
                desfazer; religa no projeto aberto o que mudou de caminho, ou deixa por religar (religar: false) para a
                janela religar tudo de uma vez no fim dos lotes
- filesReligar → religa no projeto aberto o que os lotes renomearam: um passo só do Ctrl+Z
- filesUndo   → desfaz a última renomeação (e religa de volta, num passo só do Ctrl+Z). o que não voltar fica no
                registro, para tentar de novo

O registro (arquivista_desfazer.json, neste computador) é um só, o da última renomeação: o que desfazer e as trocas para
religar. cada lote é anotado nele antes de mexer no disco: se o After cair no meio, a leitura seguinte confere o que mudou
(padFilesAcertar). se a rede cair, a janela fechar ou o After abrir outro projeto antes de religar, ele fica marcado (falta),
a janela avisa e a leitura seguinte de uma pasta religa.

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

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		try {
			if (item instanceof FootageItem && item.file) used[padChaveDoLugar(item.file.fsName)] = true;
		} catch (err) { }
	}

	return used;
}

// a pasta tem algum arquivo usado no projeto aberto (em qualquer nível dentro dela)? renomeá-la também religa
function padFilesUsedInside(used, path) {
	var head = padChaveDoLugar(path); // com a barra no fim

	for (var k in used) {
		if (used.hasOwnProperty(k) && k != head && k.indexOf(head) == 0) return true;
	}

	return false;
}

// os itens de uma pasta: as pastas e os arquivos, com as sequências juntas. dir: o caminho relativo à pasta lida.
// state.others[dir]: os nomes do disco que não viraram item (os de fora e os que passaram do limite): a janela conta
// com eles para o nome novo não repetir um que já existe
function padFilesRead(folder, dir, sub, used, out, state) {
	var entries = folder.getFiles(); // null: a pasta não respondeu

	if (!entries && !dir) throw new Error('#PAD_118 - arquivos: a pasta não respondeu: ' + padFilesPasta(folder.fsName));
	entries = entries || [];

	var folders = [];
	var files = [];
	var names = [];
	var listed = {};
	var base = PAD_CAMINHOS.barras(folder.fsName);
	var baseKey = padChaveDoLugar(base); // + o nome (PAD_CAMINHOS.nomeNaChave) + '/': a chave de cada arquivo
	var i;

	var finish = function () {
		var rest = [];

		for (var r = 0; r < names.length; r++) {
			if (!listed[names[r]]) rest.push(names[r]);
		}
		if (rest.length) state.others[dir] = rest;
	};

	for (i = 0; i < entries.length; i++) {
		var name = padDecodedName(entries[i]);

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
			if (used[baseKey + PAD_CAMINHOS.nomeNaChave(g.files[i]) + '/']) inUse = true;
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

		out.push({ dir: dir, name: sp.base, ext: sp.ext, kind: 'file', plain: sg.plain, prefixed: sg.prefixed, use: !!used[baseKey + PAD_CAMINHOS.nomeNaChave(solo[i]) + '/'] });
	}

	finish();

	if (!sub) return;

	for (i = 0; i < folders.length; i++) {
		if (state.truncated) return;
		padFilesRead(folders[i].ref, dir ? dir + '/' + folders[i].name : folders[i].name, true, used, out, state);
	}
}

/* ---------- o registro ---------- */

// { folder, count, when, vez, app, projeto, usou, voltando, previstas, ops, religar }
//   ops        o que desfazer: as trocas de nome, na ordem em que foram feitas: [{ from, to, dir }]
//   religar    as trocas que o projeto ainda não acompanhou, também as do desfazer (religou tudo: nenhuma)
//   vez        a renomeação (um id da janela): o lote da mesma vez se soma, também o de continuar depois de parar
//   projeto    o que estava aberto ('' = nunca salvo); usou: ele usava algum destes arquivos
//   previstas  as trocas do lote que está andando; voltando: o desfazer está andando
var PAD_FILES_SEM_RESPOSTA = 'a pasta não respondeu';

// este After (dois abertos dividem o registro). o código recarregado continua com o mesmo
var padFilesApp = (typeof padFilesApp != 'undefined' && padFilesApp) || new Date().getTime() + '-' + Math.floor(Math.random() * 100000);

function padFilesLer() {
	var data = padLerJson(padArquivoOuTroca(padFilesUndoFile()), null);
	var ops = data && data.ops instanceof Array ? data.ops : [];

	if (!ops.length && !(data && data.religar instanceof Array)) data = { folder: '', count: 0, when: 0, ops: [] };
	if (!(data.religar instanceof Array)) data.religar = []; // o registro da versão de antes

	return data;
}

// lança se não gravou
function padFilesGravar(data) {
	var prefs = new Folder(scriptPreferencesPath);

	if (!prefs.exists) prefs.create();
	padGravarJson(padFilesUndoFile(), data);
}

function padFilesFalta(data) {
	return data.religar.length > 0 || !!data.previstas || data.voltando === true;
}

function padFilesSomar(data, ops) {
	data.ops = data.ops.concat(ops);
	data.religar = data.religar.concat(ops);
}

// o After caiu no meio de um lote: confere no disco quais das trocas previstas aconteceram. a pasta não respondeu: continua
// anotado. de trás para a frente: a pasta trocada depois muda o caminho dos itens de dentro dela
function padFilesAcertar(data) {
	if (!data.previstas) return;

	var root = padFilesRef(data.folder, true);
	var feitas = [];
	var tomados = {}; // o nome de antes que já é de outro item, trocado depois (b → c, a → b)

	if (!root.exists) return;

	for (var i = data.previstas.length - 1; i >= 0; i--) {
		var op = data.previstas[i];

		if (!padFilesRef(padFilesMap(op.to, feitas), op.dir).exists || (!tomados[op.from] && padFilesRef(padFilesMap(op.from, feitas), op.dir).exists)) continue;
		feitas.unshift(op);
		tomados[op.to] = true;
	}
	if (!root.exists) return;

	padFilesSomar(data, feitas);
	data.count += feitas.length;
	data.previstas = null;
}

// ao pé da letra: o caminho veio do disco, e a pasta 'A%20B' de verdade não é a 'A B'
function padFilesRef(path, isFolder) {
	return isFolder ? new Folder(padLiteralPath(path)) : padLiteralFile(path);
}

// a pasta lida, para mostrar e para a janela devolver no renomear: sem ir ao disco (sem resposta, o padDisplayPath diria 'A B')
function padFilesPasta(path) {
	return path ? padNoVolumeSuffix(padFilesRef(path, true).fsName) : '';
}

/* ---------- religar ---------- */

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
	var p = PAD_CAMINHOS.barras(path);
	var key = padChaveDoLugar(p);

	for (var i = 0; i < ops.length; i++) {
		if (key.indexOf(keys[i]) != 0) continue;

		// as pastas de dentro (o que sobra depois da renomeada), do caminho original
		var inside = key.substring(keys[i].length).split('/').length - 1;
		var parts = p.split('/');

		p = [ops[i].to].concat(parts.slice(parts.length - inside)).join('/');
		key = padChaveDoLugar(p);
	}

	return p;
}

// a chave da pasta ou do arquivo de antes de cada renomeação (uma vez para todos os itens do projeto)
function padFilesOpKeys(ops) {
	var keys = [];

	for (var i = 0; i < ops.length; i++) keys.push(padChaveDoLugar(ops[i].from));

	return keys;
}

// aponta os itens do projeto aberto para onde os arquivos estão agora, num grupo de desfazer do After (um passo do
// Ctrl+Z). → { religados, faltam (o arquivo novo não respondeu, ou o After recusou), conferir (o item abre, e pode ser
// outro arquivo, que ficou com o nome de antes), nome (o de um deles) }
// agora: as trocas são de agora, e o caminho do item diz qual é o arquivo dele. sem isso, o item que abre não é tocado
function padFilesReligar(ops, label, agora) {
	var res = { religados: 0, faltam: 0, conferir: 0, nome: '' };

	if (!ops.length) return res;

	var keys = padFilesOpKeys(ops);
	var dead = {}; // as pastas que não responderam: uma pergunta só por pasta (sem rede, cada uma demora)
	var tomados = {}; // os nomes que a renomeação deu
	var donos = {}; // o primeiro arquivo que teve cada nome (o caminho do começo); onde: o que está nele agora
	var onde = {};
	var doisDonos = {}; // o nome que passou de um arquivo para outro (b → c, a → b): qual dos dois o item quer?

	for (var i = 0; i < ops.length; i++) {
		var dono = onde[ops[i].from] || ops[i].from;

		donos[ops[i].from] = donos[ops[i].from] || dono;
		donos[ops[i].to] = donos[ops[i].to] || dono;
		if (donos[ops[i].to] != dono) doisDonos[ops[i].to] = true;
		onde[ops[i].from] = '';
		onde[ops[i].to] = dono;
		tomados[ops[i].to] = true;
	}

	var anotar = function (item, campo) {
		res[campo]++;
		if (!res.nome) res.nome = String(item.name);

		return null;
	};

	var feito = padGroup(label || PAD_FILES_RELIGAR_LABEL, function () {
		return padReligar(function (item) {
			var was = '';

			try {
				if (!item.file) return null;
				was = PAD_CAMINHOS.barras(item.file.fsName);
			} catch (err) {
				return null;
			}

			// primeiro a conta do caminho, depois o disco: o projeto pode ter milhares de itens que não são desta pasta
			var now = padFilesMap(was, ops);

			if (now == was) now = padFilesMapByKey(was, ops, keys);
			if (now == was) return !agora && doisDonos[was] && item.file.exists ? anotar(item, 'conferir') : null;

			var parent = now.replace(/\/[^\/]*$/, '');

			if (dead[parent]) return anotar(item, 'faltam');

			// o item que abre não é tocado: pode ser outro arquivo, que a pessoa pôs ali. só a caixa muda: é o mesmo arquivo
			if (!agora && now.toLowerCase() != was.toLowerCase() && item.file.exists) return tomados[was] ? anotar(item, 'conferir') : null;

			var file = padFilesRef(now, false);

			if (file.exists) return file;
			if (!padFilesRef(parent, true).exists) dead[parent] = true;

			return anotar(item, 'faltam');
		});
	});

	res.faltam += feito.falhas.length;
	res.nome = res.nome || feito.falhas[0] || '';
	res.religados = feito.religados;

	return res;
}

function padFilesProjetoDoRegistro(data) {
	var mapa = padMapaDeDrives();

	return !data.projeto || PAD_CAMINHOS.chave(data.projeto, mapa) == PAD_CAMINHOS.chave(padProjectFilePath(), mapa);
}

// religa o projeto aberto pelo registro e grava. → como padFilesReligar, com gravou
function padFilesReligarDoRegistro(data, label, agora) {
	var res = padFilesReligar(data.religar, label, agora);

	if (padFilesProjetoDoRegistro(data)) {
		if (!res.faltam) data.religar = [];
		data.usou = data.usou || res.religados > 0;
	}
	try {
		padFilesGravar(data);
		res.gravou = true;
	} catch (err) { }

	return res;
}

// o que a pessoa precisa saber do religar; '' se nada. res: o de agora (sem ele, a janela acabou de abrir)
function padFilesAviso(data, res) {
	var pasta = padFilesPasta(data.folder);

	if (res && res.faltam) return '#PAD_190 - ' + (res.faltam == 1 ? '1 item do projeto ficou' : res.faltam + ' itens do projeto ficaram') + ' por religar (' + res.nome + '): releia a pasta quando ela voltar a responder.';
	if (res && res.conferir) return '#PAD_190 - confira no projeto: ' + res.nome + (res.conferir > 1 ? ' e mais ' + (res.conferir - 1) : '') + ' abre, mas o nome já foi de outro arquivo.';
	// outro After (dois abertos) está renomeando ou desfazendo agora: o que falta é com ele
	if (data.app != padFilesApp && new Date().getTime() - data.when < 30 * 1000) return '';
	if (data.voltando) return '#PAD_190 - o desfazer de antes parou no meio: desfaça de novo para terminar.';
	if (!padFilesFalta(data) || !data.usou) return '';
	if (padFilesProjetoDoRegistro(data)) return '#PAD_190 - a renomeação de antes parou no meio e pode ter itens do projeto por religar: escolha de novo a pasta ' + pasta + '.';

	return '#PAD_191 - o ' + padSlash(data.projeto).replace(/^.*\//, '') + ' pode ter itens por religar: abra ele e leia aqui a pasta ' + pasta + '.';
}

/* ---------- a janela ---------- */

// a janela abre sempre vazia (a pessoa escolhe a pasta): só diz se há uma renomeação para desfazer, e se a de antes ficou por
// religar. quem religa é a leitura da pasta (filesList)
PADX.filesStart = function () {
	var data = padFilesLer();

	return { undo: padFilesUndoInfo(data), aviso: padFilesAviso(data) };
};

// a: { path, sub } → { path, name, items, others, truncated, undo, religados, aviso, projeto (o aberto) }
// religados: os que a renomeação de antes tinha deixado por religar no projeto aberto
PADX.filesList = function (a) {
	var folder = padFolderFromText(padMountedPath(padPath(a.path)));

	if (!a.path || !folder.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + padDisplayPath(a.path || ''));

	var data = padFilesLer();
	var feito = { religados: 0 };

	if (padFilesFalta(data)) {
		padFilesAcertar(data);
		feito = padFilesReligarDoRegistro(data);
	}

	var out = [];
	var state = { truncated: false, others: {} };

	padFilesRead(folder, '', a.sub === true, padFilesUsed(), out, state);

	return { path: padFilesPasta(folder.fsName), name: padDecodedName(folder), items: out, others: state.others, truncated: state.truncated, undo: padFilesUndoInfo(data), religados: feito.religados, aviso: padFilesAviso(data, feito), projeto: padProjectFilePath() };
};

// o que dá para desfazer: { count, folder, when } ou null
function padFilesUndoInfo(data) {
	if (!data.ops.length) return null;

	return { count: data.count || data.ops.length, folder: padFilesPasta(data.folder), when: data.when || 0 };
}

/* ---------- renomear ---------- */

// renomeia um arquivo ou uma pasta para o nome novo, na mesma pasta. só a caixa muda (a → A): passa por um nome
// provisório, porque nos discos que não diferenciam a caixa o nome novo "já existe". → { why: '' ou o motivo, name: o nome com
// que ficou } (o provisório, se a rede caiu entre as duas trocas: o registro guarda, para o desfazer achar)
function padFilesMove(ref, parentPath, newName, isFolder) {
	var oldName = padDecodedName(ref);

	if (oldName == newName) return { why: '', name: oldName };

	var recusou = function () {
		return { why: padFilesRef(parentPath, true).exists ? 'não foi possível renomear (em uso ou sem permissão)' : PAD_FILES_SEM_RESPOSTA, name: oldName };
	};

	if (oldName.toLowerCase() != newName.toLowerCase()) {
		if (padFilesRef(parentPath + '/' + newName, isFolder).exists) return { why: 'já existe ' + newName, name: oldName };

		return ref.rename(newName) ? { why: '', name: newName } : recusou();
	}

	var tmp = '__padeiro_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000);

	if (!ref.rename(tmp)) return recusou();
	if (padFilesRef(parentPath + '/' + tmp, isFolder).rename(newName)) return { why: '', name: newName };
	if (padFilesRef(parentPath + '/' + tmp, isFolder).rename(oldName)) return recusou();

	return { why: PAD_FILES_SEM_RESPOSTA + ' e ele ficou com o nome provisório ' + tmp + ': o desfazer volta o de antes', name: tmp };
}

// as trocas feitas por esta janela do After, na ordem, com as dos desfazeres: o registro só guarda a última renomeação
var padFilesFeitas = padFilesFeitas || [];

// o item que está em path já teve este nome? (as trocas de trás para a frente, também quando a pasta de cima mudou)
function padFilesJaTeve(path, name, ops) {
	var p = path;

	for (var i = ops.length - 1; i >= 0; i--) {
		if (p == ops[i].to) {
			p = ops[i].from;
			if (padNomeDoCaminho(p) == name) return true;
		} else if (p.indexOf(ops[i].to + '/') == 0) p = ops[i].from + p.slice(ops[i].to.length);
	}

	return false;
}

// por que o Windows não aceita o nome novo, ou ''. voltar ao nome que o item já teve sempre pode
function padFilesRecusa(op, soTamanho, feitas) {
	var name = padNomeDoCaminho(op.to);
	var why = (soTamanho ? '' : PAD_NOME_DE_PASTA.recusa(name)) || padLongoDemais(op.to);

	return why && (padFilesJaTeve(op.from, name, padFilesFeitas) || padFilesJaTeve(op.from, name, feitas)) ? '' : why;
}

// as trocas de um item da lista, antes de mexer no disco. feitas: as do registro → { why, ops: [{ from, to, dir }] }
function padFilesPlanejar(base, it, feitas) {
	var ext = it.ext ? '.' + it.ext : '';
	var to = PAD_REGRA_DO_RENOMEAR.fileName(String(it.to == null ? '' : it.to));
	var folder = base + (it.dir ? '/' + it.dir : '');
	var parent = folder + '/';

	if (!to) return { why: 'sem nome', ops: [] };

	var ruim = '';

	if (it.kind != 'seq') {
		var op = it.kind == 'folder' ? { from: parent + it.name, to: parent + to, dir: true } : { from: parent + it.name + ext, to: parent + to + ext };

		ruim = padFilesRecusa(op, false, feitas);

		return { why: ruim, ops: ruim ? [] : [op] };
	}

	// os quadros: o mesmo prefixo, separador, quantidade de dígitos e extensão
	var frames = padFilesRef(folder, true).getFiles() || [];
	var ops = [];

	for (var f = 0; f < frames.length; f++) {
		if (!(frames[f] instanceof File)) continue;

		var fname = padDecodedName(frames[f]);
		var fp = padFilesSplit(fname, false);
		var fm = /^(.*?)([\s._\-]*)(\d{3,})$/.exec(fp.base);

		if (!fm || fm[1] != it.name || fm[2] != (it.sep || '') || fm[3].length != it.pad || fp.ext.toLowerCase() != String(it.ext || '').toLowerCase()) continue;

		ops.push({ from: parent + fname, to: parent + to + fm[2] + fm[3] + '.' + fp.ext });
		ruim = ruim || padFilesRecusa(ops[ops.length - 1], true, feitas);
	}

	return { why: ruim || (ops.length ? '' : 'não está mais na pasta'), ops: ruim ? [] : ops };
}

// faz as trocas de um item; as que aconteceram entram em feitas. a sequência com um quadro que não muda volta inteira ao nome
// de antes: pela metade, o projeto ficaria com quadros faltando. → '' ou o motivo
function padFilesExecutar(plan, feitas) {
	var why = plan.why;
	var minhas = [];
	var i;

	var trocar = function (from, to, dir) {
		var at = from.lastIndexOf('/');
		var ref = padFilesRef(from, dir);

		// o quadro acabou de ser visto na leitura da pasta: não pergunta de novo
		if (plan.ops.length == 1 && !ref.exists) return { why: padFilesRef(from.slice(0, at), true).exists ? 'não está mais na pasta' : PAD_FILES_SEM_RESPOSTA, name: from.slice(at + 1) };

		return padFilesMove(ref, from.slice(0, at), to.slice(at + 1), dir);
	};

	for (i = 0; i < plan.ops.length && !why; i++) {
		var op = plan.ops[i];
		var res = trocar(op.from, op.to, op.dir);

		why = res.why;
		op.to = op.to.slice(0, op.to.lastIndexOf('/') + 1) + res.name;
		if (op.to != op.from) minhas.push(op);
	}
	if (why && plan.ops.length > 1) {
		for (i = minhas.length - 1; i >= 0; i--) {
			if (!trocar(minhas[i].to, minhas[i].from, false).why) minhas.splice(i, 1);
		}
	}
	for (i = 0; i < minhas.length; i++) feitas.push(minhas[i]);

	return why;
}

// a: { path, items: [{ id, dir, name, ext, kind, sep, pad, to }], vez, projeto, usa, append, religar }
//   → { count, feitos: [id], religados, errors: [{ name, error }], ops: [{ from, to, dir }], undo, warnings, registrado }
// vez: a renomeação de que o lote faz parte (um id da janela): os lotes dela se somam no registro; outra o substitui
// projeto: o que estava aberto quando a pasta foi lida; usa: ele usa algum destes arquivos?
// append: o lote se junta ao registro que está lá, se é da mesma pasta (o outro After gravou no meio desta)
// registrado: false → o registro do desfazer não foi gravado: o lote seguinte não se junta a ele (append)
// religar: false → não religa aqui: a janela chama filesReligar no fim (um passo do Ctrl+Z)
PADX.filesRename = function (a) {
	var root = padFilesRef(padMountedPath(padPath(a.path)), true); // o caminho que a leitura (filesList) devolveu

	if (!a.path || !root.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + (a.path || ''));

	var base = PAD_CAMINHOS.barras(root.fsName);
	var list = a.items instanceof Array ? a.items.slice(0) : [];
	var antes = padFilesLer();
	var data = antes;
	var warnings = [];
	var i;

	if (!(antes.ops.length && a.vez && antes.vez == a.vez) && !(a.append === true && antes.folder == base)) {
		data = { folder: base, count: 0, vez: a.vez || '', app: padFilesApp, projeto: a.projeto || padProjectFilePath(), usou: a.usa !== false, ops: [], religar: [] };
	}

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

	var plans = [];

	data.previstas = [];
	for (i = 0; i < list.length; i++) {
		plans.push(padFilesPlanejar(base, list[i], antes.ops));
		data.previstas = data.previstas.concat(plans[i].ops);
	}
	data.when = new Date().getTime();
	try {
		padFilesGravar(data);
	} catch (errAntes) { } // o de depois do lote avisa

	var ops = [];
	var errors = [];
	var feitos = [];

	for (i = 0; i < plans.length; i++) {
		var why = padFilesExecutar(plans[i], ops);

		if (why) errors.push({ name: list[i].name + (list[i].ext ? '.' + list[i].ext : ''), error: why });
		else feitos.push(list[i].id);
	}

	data.previstas = null;
	padFilesSomar(data, ops);
	padFilesFeitas = padFilesFeitas.concat(ops);
	data.count += feitos.length;
	try {
		padFilesGravar(data.ops.length ? data : antes); // nada mudou: o registro continua o de antes
	} catch (err) {
		warnings.unshift('#PAD_172 - arquivos: o registro para desfazer não pôde ser gravado: esta renomeação não volta pelo botão de desfazer.');
	}

	var res = { count: feitos.length, feitos: feitos, religados: 0, errors: errors, ops: ops, undo: padFilesUndoInfo(padFilesLer()), warnings: warnings, registrado: !/^#PAD_172/.test(warnings[0] || '') };

	if (a.religar !== false && ops.length) {
		var feito = PADX.filesReligar({ ops: ops, vez: a.vez });

		res.religados = feito.religados;
		res.warnings = warnings.concat(feito.warnings);
	}

	return res;
};

// religa no projeto aberto. a: { vez, ops (as dos lotes que a janela recebeu) } → { religados, warnings }. vale o registro, que
// sabe também do lote cuja resposta se perdeu; se ele é de outra renomeação ou não gravou tudo, as ops
PADX.filesReligar = function (a) {
	var ops = a.ops instanceof Array ? a.ops : [];
	var data = padFilesLer();
	var meu = data.vez == (a.vez || '');
	var feito;

	if (meu && data.religar.length >= ops.length) {
		feito = padFilesReligarDoRegistro(data, '', data.religar.length == ops.length && padFilesProjetoDoRegistro(data));
	} else {
		data = { religar: [] };
		feito = padFilesReligar(ops, '', true);
	}

	var aviso = padFilesAviso(data, feito);

	return { religados: feito.religados, warnings: aviso ? [aviso] : [] };
};

/* ---------- desfazer ---------- */

// desfaz a última renomeação: de trás para a frente, cada item volta para o nome de antes (e o projeto é religado).
// o que não voltar (travado, sem permissão) fica no registro: o desfazer continua disponível para tentar de novo
PADX.filesUndo = function () {
	var data = padFilesLer();
	var voltando = data.voltando === true; // o desfazer de antes caiu no meio: uma parte já voltou

	padFilesAcertar(data);
	if (!data.ops.length) throw new Error('#PAD_114 - não há renomeação para desfazer.');

	var back = [];
	var errors = [];
	var left = [];

	var agora = !padFilesFalta(data); // senão, há trocas de antes

	data.voltando = true;
	data.app = padFilesApp; // daqui em diante é deste After: o que falta voltar e o que ficar por religar
	data.when = new Date().getTime();
	try {
		padFilesGravar(data);
	} catch (errAntes) { } // o de depois avisa

	for (var i = data.ops.length - 1; i >= 0; i--) {
		var op = data.ops[i];
		// onde o item está agora: as renomeações feitas depois dele que não voltaram (left) continuam valendo. ex.: a
		// pasta que não voltou ainda tem o nome novo, e o arquivo de dentro está nela
		var now = padFilesMap(op.to, left);
		var at = now.lastIndexOf('/');
		var parent = now.slice(0, at);
		var oldName = op.from.slice(op.from.lastIndexOf('/') + 1);
		var isFolder = op.dir === true;
		var ref = padFilesRef(now, isFolder);
		var res = { why: '', name: now.slice(at + 1) };

		if (ref.exists) res = padFilesMove(ref, parent, oldName, isFolder);
		else if (voltando && padFilesRef(parent + '/' + oldName, isFolder).exists) res.name = oldName;
		else res.why = padFilesRef(parent, true).exists ? 'não está mais na pasta' : PAD_FILES_SEM_RESPOSTA;

		var fim = parent + '/' + res.name;

		if (fim != now) back.push({ from: now, to: fim, dir: isFolder });
		if (!res.why) continue;

		errors.push({ name: now.slice(at + 1), error: res.why });
		// na ordem em que foram feitas; o que parou no nome provisório volta dele
		left.unshift(fim == now ? op : { from: op.from, to: op.to.slice(0, op.to.lastIndexOf('/') + 1) + res.name, dir: isFolder });
	}

	var count = left.length ? data.ops.length - left.length : data.count; // a sequência é um item
	var warnings = [];

	data.ops = left;
	data.count = left.length;
	data.religar = data.religar.concat(back);
	data.voltando = false;
	padFilesFeitas = padFilesFeitas.concat(back);

	var feito = padFilesReligarDoRegistro(data, PAD_FILES_RELIGAR_LABEL + ' (desfazer)', agora);
	var aviso = padFilesAviso(data, feito);

	if (aviso) warnings.push(aviso);
	if (!feito.gravou) warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser atualizado com o que falta voltar.');

	return { count: count, missing: errors.length, religados: feito.religados, errors: errors, folder: padFilesPasta(data.folder), undo: padFilesUndoInfo(data), warnings: warnings };
};
