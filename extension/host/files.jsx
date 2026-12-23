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

O registro (arquivista_desfazer.json, neste computador) guarda, além do que desfazer, o que falta religar em cada projeto:
a rede pode cair, a janela fechar ou o After abrir outro projeto entre renomear e religar. o que falta é religado quando a
pasta volta a ser lida com o projeto dele aberto (filesList), e a janela avisa enquanto faltar. a troca de nomes de cada
lote é anotada antes de começar (arquivista_andamento_….json, um por After, só o lote): se o After cair no meio, a leitura
seguinte confere no disco o que chegou a mudar (padFilesAcertar).

Dois After abertos dividem o registro: cada pasta tem nele a renomeação dela (a última que mudou fica em cima, as outras em
'guardadas'), e cada janela desfaz a da pasta que está nela. quem grava lê de novo logo antes.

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

// este After (dois abertos dividem a pasta das preferências). o código recarregado continua com o mesmo
var padFilesApp = (typeof padFilesApp != 'undefined' && padFilesApp) || new Date().getTime() + '-' + Math.floor(Math.random() * 100000);

// o lote que este After está renomeando: { lote, vez, app, when, folder, restam, id, projeto, ops (as trocas previstas) }
function padFilesAndamentoFile() {
	return new File(scriptPreferencesPath + '/arquivista_andamento_' + padFilesApp + '.json');
}

// os lotes anotados que não chegaram ao registro, de qualquer After, do mais antigo ao mais novo: [{ file, lote }]
function padFilesAndamentos() {
	var list = new Folder(scriptPreferencesPath).getFiles() || [];
	var out = [];

	for (var i = 0; i < list.length; i++) {
		if (!(list[i] instanceof File) || !/^arquivista_andamento.*\.json$/.test(decodeURI(list[i].name))) continue;

		var lote = padLerJson(list[i], null);

		if (lote && lote.lote && lote.folder && padFilesOpsBoas(lote.ops).length) {
			lote.ops = padFilesOpsBoas(lote.ops);
			out.push({ file: list[i], lote: lote });
		} else {
			list[i].remove(); // estragado, ou sem nada para conferir
		}
	}
	out.sort(function (a, b) {
		return a.lote.when - b.lote.when;
	});

	return out;
}

// só as trocas inteiras: um arquivo estragado não para a janela
function padFilesOpsBoas(ops) {
	var out = [];

	for (var i = 0; ops instanceof Array && i < ops.length; i++) {
		if (ops[i] && ops[i].from && ops[i].to) out.push(ops[i]);
	}

	return out;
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

	if (!entries && !dir) throw new Error('#PAD_118 - arquivos: a pasta não respondeu: ' + padDisplayPath(folder.fsName));
	entries = entries || [];

	var folders = [];
	var files = [];
	var names = [];
	var listed = {};
	var base = PAD_CAMINHOS.barras(folder.fsName);
	var baseKey = padChaveDoLugar(base); // + o nome em minúsculas + '/': a chave de cada arquivo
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

/* ---------- o registro: o que desfazer e o que falta religar ---------- */

// { folder, count, when, ops, vez, lote, app, restam, faltaram, projetos, guardadas }
//   ops      as trocas de nome, na ordem em que foram feitas: [{ from, to, dir, g }] (g: a vez e o id do item na janela; os
//            quadros de uma sequência têm o mesmo)
//   vez      a renomeação (uma confirmação da janela) do último lote gravado; lote: o último lote gravado; app: o After dela
//   restam, faltaram   os itens que ela não chegou a tentar e os que a pasta não respondeu: parou no meio, e a seguinte na
//            mesma pasta continua esta (padFilesContinua). o arquivo em uso não conta: ela terminou
//   projetos os que usam estes arquivos: [{ id, app, projeto (o caminho; '' = nunca salvo), folder, quando, usou, itens, ops,
//            desde }]. falta religar neles: itens ([{ id, de, para, tomado }]: tentados, e o arquivo novo não respondeu),
//            depois ops e depois as do registro a partir de 'desde'
//   guardadas   a última renomeação das outras pastas: [{ folder, when, vez, lote, app, restam, faltaram, ops, usaram:
//            [{ id, app, projeto, quando }] }]. o que falta religar delas já está em 'projetos'
var PAD_FILES_CONTINUA_MS = 3 * 24 * 3600 * 1000; // até quando a renomeação que parou é continuada (cobre o fim de semana)
var PAD_FILES_POR_RELIGAR_MS = 30 * 24 * 3600 * 1000; // até quando lembrar de um projeto que não foi mais aberto
var PAD_FILES_LOTE_MS = 10 * 60 * 1000; // até quando um lote anotado por outro After pode estar andando
var PAD_FILES_GUARDADAS = 3; // de quantas pastas, além da última, guardar o desfazer
var PAD_FILES_SEM_RESPOSTA = 'a pasta não respondeu';

// a guarda do projeto (padGuardarProjeto) de cada entrada de 'projetos', pelo id, e a da renomeação em andamento. o código
// recarregado no meio dos lotes não as perde
var padFilesGuardas = (typeof padFilesGuardas != 'undefined' && padFilesGuardas) || {};
var padFilesVez = (typeof padFilesVez != 'undefined' && padFilesVez) || null; // { id, guarda }
var padFilesLida = (typeof padFilesLida != 'undefined' && padFilesLida) || null; // a guarda do projeto aberto quando a pasta foi lida

function padFilesLer() {
	var data = padLerJson(padArquivoOuTroca(padFilesUndoFile()), null);
	var i;

	if (!data || !(data.ops instanceof Array)) data = { folder: '', count: 0, when: 0, ops: [] };
	data.ops = padFilesOpsBoas(data.ops);
	data.faltaram = data.faltaram || 0;

	var projetos = data.projetos instanceof Array ? data.projetos : [];
	var guardadas = data.guardadas instanceof Array ? data.guardadas : [];

	data.projetos = [];
	data.guardadas = [];
	for (i = 0; i < projetos.length; i++) {
		if (projetos[i] && projetos[i].id && projetos[i].itens instanceof Array && projetos[i].ops instanceof Array) data.projetos.push(projetos[i]);
	}
	for (i = 0; i < guardadas.length; i++) {
		if (guardadas[i] && guardadas[i].folder && guardadas[i].usaram instanceof Array && padFilesOpsBoas(guardadas[i].ops).length) data.guardadas.push(guardadas[i]);
	}

	return data;
}

// passou do prazo? a data no futuro (o relógio estava adiantado e foi acertado) também
function padFilesVencido(quando, prazo) {
	var idade = new Date().getTime() - quando;

	return idade > prazo || idade < -3600 * 1000;
}

// quantos itens da lista estas trocas são: uma sequência conta uma vez
function padFilesContar(ops) {
	var seen = {};
	var n = 0;

	for (var i = 0; i < ops.length; i++) {
		if (ops[i].g && seen['g' + ops[i].g]) continue;
		if (ops[i].g) seen['g' + ops[i].g] = true;
		n++;
	}

	return n;
}

function padFilesTemPendencia(data, e) {
	return e.itens.length > 0 || e.ops.length > 0 || e.desde < data.ops.length;
}

// grava o registro (lança se não gravou); sem nada para desfazer nem para religar, o arquivo sai
function padFilesGravar(data) {
	var keep = [];

	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		// nunca foi salvo e o After já fechou: o projeto não existe mais (o do outro After pode estar aberto: espera um dia)
		if (!e.projeto && !padFilesGuardas[e.id] && (!e.app || e.app == padFilesApp || padFilesVencido(e.quando, 24 * 3600 * 1000))) continue;
		if (padFilesTemPendencia(data, e)) keep.push(e); // a vencida só sai com o aviso (padFilesVencer)
		else if (e.usou && data.ops.length && !padFilesVencido(e.quando, PAD_FILES_POR_RELIGAR_MS)) keep.push(e);
	}
	data.projetos = keep;
	data.count = padFilesContar(data.ops);

	var file = padFilesUndoFile();

	if (!data.ops.length && !keep.length && !data.guardadas.length) {
		if (file.exists && !file.remove()) throw new Error('#PAD_170 - não foi possível apagar ' + padDisplayPath(file.fsName));

		return;
	}

	var prefs = new Folder(scriptPreferencesPath);

	if (!prefs.exists) prefs.create();
	padGravarJson(file, data);
}

function padFilesGuardaDe(e) {
	return padFilesGuardas[e.id] || { path: e.projeto, itens: [], vazio: false };
}

// o projeto aberto é o da guarda? o vazio que foi salvo no meio continua sendo ele (sem item nenhum, não há o que religar errado)
function padFilesMesmoProjeto(guarda) {
	if (padMesmoProjeto(guarda)) return true;

	return guarda.vazio && !guarda.path && app.project.numItems == 0;
}

function padFilesConferirProjeto(guarda, saida) {
	if (!padFilesMesmoProjeto(guarda)) padConferirProjeto(guarda, 'arquivos', saida);
}

// a entrada do projeto que está aberto agora, ou null
function padFilesProjetoAberto(data) {
	for (var i = 0; i < data.projetos.length; i++) {
		if (padFilesMesmoProjeto(padFilesGuardaDe(data.projetos[i]))) return data.projetos[i];
	}

	return null;
}

// uma entrada nova, em dia até a última troca
function padFilesNovaEntrada(data, id, app, projeto, quando) {
	var e = { id: id, app: app, projeto: projeto, folder: data.folder, quando: quando, usou: false, itens: [], ops: [], desde: data.ops.length };

	data.projetos.push(e);

	return e;
}

// a entrada do projeto aberto, criada se ele ainda não está no registro
function padFilesEntrada(data, id) {
	var now = new Date().getTime();
	var e = padFilesProjetoAberto(data) || padFilesNovaEntrada(data, id || 'p' + now, padFilesApp, padProjectFilePath(), now);

	padFilesGuardas[e.id] = padGuardarProjeto();

	return e;
}

// a entrada do projeto de um lote interrompido, pelo caminho anotado nele
function padFilesEntradaDoLote(data, lote) {
	var mapa = padMapaDeDrives();

	for (var i = 0; i < data.projetos.length; i++) {
		if (lote.projeto && PAD_CAMINHOS.chave(data.projetos[i].projeto, mapa) == PAD_CAMINHOS.chave(lote.projeto, mapa)) return data.projetos[i];
	}

	return padFilesNovaEntrada(data, lote.id, lote.app, lote.projeto, lote.when);
}

// as trocas que faltam em cada projeto passam para a entrada dele, com mais estas depois: as do registro vão mudar
function padFilesSoltar(data, mais) {
	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		e.ops = e.ops.concat(data.ops.slice(e.desde), mais);
		e.desde = data.ops.length;
	}
}

// as trocas do registro saem dele: ficam os projetos em que falta religar (com elas)
function padFilesTirar(data) {
	var rest = [];

	padFilesSoltar(data, []);
	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		e.desde = 0;
		if (e.itens.length || e.ops.length) rest.push(e);
	}
	data.projetos = rest;
	data.ops = [];
}

// as trocas do registro passam para as guardadas: outra pasta vai para o lugar delas
function padFilesGuardar(data) {
	if (!data.ops.length) return padFilesTirar(data);

	var g = { folder: data.folder, when: data.when, vez: data.vez, lote: data.lote, app: data.app, restam: data.restam, faltaram: data.faltaram, ops: data.ops, usaram: [] };

	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		if (padFilesMesmaPasta(e.folder || data.folder, data.folder) && (e.usou || e.desde < data.ops.length)) g.usaram.push({ id: e.id, app: e.app, projeto: e.projeto, quando: e.quando });
	}
	padFilesTirar(data);
	data.guardadas.push(g);
	if (data.guardadas.length > PAD_FILES_GUARDADAS) data.guardadas.shift();
}

// põe no registro a renomeação desta vez (ou, sem a vez, a desta pasta), se é uma das guardadas. → é ela que está no registro?
function padFilesTrazer(data, vez, folder) {
	var esta = function (r) {
		return vez ? r.vez == vez : padFilesMesmaPasta(r.folder, folder);
	};

	if (data.ops.length && esta(data)) return true;

	for (var i = 0; i < data.guardadas.length; i++) {
		var g = data.guardadas[i];

		if (!esta(g)) continue;

		data.guardadas.splice(i, 1);
		padFilesGuardar(data);
		data.folder = g.folder;
		data.when = g.when;
		data.vez = g.vez;
		data.lote = g.lote;
		data.app = g.app;
		data.restam = g.restam;
		data.faltaram = g.faltaram;
		data.ops = g.ops;

		var known = {};
		var k;

		for (k = 0; k < data.projetos.length; k++) {
			data.projetos[k].desde = g.ops.length; // o que falta neles saiu com padFilesTirar: está em 'ops'
			known['p' + data.projetos[k].id] = true;
		}
		for (k = 0; k < g.usaram.length; k++) {
			var u = g.usaram[k];

			if (!known['p' + u.id]) padFilesNovaEntrada(data, u.id, u.app, u.projeto, u.quando).usou = true;
		}

		return true;
	}

	return false;
}

// a renomeação do registro parou no meio, ou a pasta deixou de responder? a seguinte na mesma pasta continua ela, e o
// desfazer volta as duas
function padFilesContinua(data) {
	return (data.restam > 0 || data.faltaram > 0) && !padFilesVencido(data.when, PAD_FILES_CONTINUA_MS);
}

function padFilesMesmaPasta(a, b) {
	var mapa = padMapaDeDrives();

	return PAD_CAMINHOS.chaveDoLugar(a, mapa) == PAD_CAMINHOS.chaveDoLugar(b, mapa);
}

// junta ao registro o que um lote renomeou e grava. o primeiro lote que renomeia abre a vez: continua a renomeação de
// antes nesta pasta ou começa outra, no lugar dela. a de outra pasta fica guardada
function padFilesJuntar(data, lote, feitas, semResposta) {
	if (!padFilesTrazer(data, lote.vez)) {
		if (!padFilesTrazer(data, '', lote.folder)) padFilesGuardar(data);
		else if (!padFilesContinua(data)) padFilesTirar(data);
		data.folder = lote.folder;
		data.vez = lote.vez;
		data.app = lote.app;
		data.faltaram = 0;
		if (padFilesVez && padFilesVez.id == lote.vez && padFilesMesmoProjeto(padFilesVez.guarda)) padFilesEntrada(data, lote.id).folder = lote.folder;
		else padFilesEntradaDoLote(data, lote).folder = lote.folder; // o After caiu no meio
	}
	padFilesTirarDoLote(data, feitas);
	data.ops = data.ops.concat(feitas);
	data.when = lote.when;
	data.restam = lote.restam;
	data.faltaram += semResposta;
	data.lote = lote.lote;
	padFilesGravar(data);
}

// o outro After leu a pasta no meio deste lote e já juntou um pedaço dele (padFilesAcertar): vale o lote inteiro
function padFilesTirarDoLote(data, feitas) {
	var ids = {};
	var n = data.ops.length;
	var i;

	for (i = 0; i < feitas.length; i++) ids['g' + feitas[i].g] = true;
	while (n > 0 && ids['g' + data.ops[n - 1].g]) n--;
	if (n == data.ops.length) return;

	data.ops = data.ops.slice(0, n);
	for (i = 0; i < data.projetos.length; i++) {
		if (data.projetos[i].desde > n) data.projetos[i].desde = n;
	}
}

// os lotes anotados que não chegaram ao registro (o After caiu, ou o registro não gravou): confere no disco o que mudou e
// junta. → [lote] os que não deram para saber (a pasta não respondeu): ficam anotados. folder: a pasta da janela; o lote de
// outra pasta que o outro After acabou de anotar ainda pode estar andando, e fica com ele
function padFilesAcertar(data, folder) {
	var list = padFilesAndamentos();
	var soltos = [];

	for (var i = 0; i < list.length; i++) {
		var lote = list[i].lote;

		if (lote.app != padFilesApp && !padFilesVencido(lote.when, PAD_FILES_LOTE_MS) && !padFilesMesmaPasta(lote.folder, folder)) continue;
		if (!padFilesAcertarLote(data, lote)) soltos.push(lote);
		else list[i].file.remove();
	}

	return soltos;
}

function padFilesAcertarLote(data, lote) {
	if (lote.lote == data.lote) return true;

	var root = new Folder(lote.folder);

	if (!root.exists) return false;

	var feitas = padFilesFeitas(lote.ops);

	if (!feitas || !root.exists) return false;

	try {
		if (feitas.length) padFilesJuntar(data, lote, feitas, lote.ops.length - feitas.length);
	} catch (err) {
		return false;
	}

	return true;
}

// das trocas previstas, as que aconteceram, pelo disco. de trás para a frente: a pasta trocada depois muda o caminho dos
// itens de dentro dela. null se uma pasta não disse o que tem
function padFilesFeitas(ops) {
	var feitas = [];

	for (var i = ops.length - 1; i >= 0; i--) {
		var op = { from: ops[i].from, to: ops[i].to, dir: ops[i].dir, g: ops[i].g };
		var from = padFilesMap(op.from, feitas);
		var to = padFilesMap(op.to, feitas);
		var tomado = false; // o nome de antes já é de outro item, trocado depois

		for (var f = 0; f < feitas.length; f++) {
			if (feitas[f].to == op.from) tomado = true;
		}

		if (ops[i].tmp) {
			// só a caixa muda: o disco diz que os dois nomes existem. vale o nome que está na pasta
			var name = padFilesNomeNoDisco(to, op.dir);
			var tmp = ops[i].tmp;

			if (name === null) return null;

			if (padFilesNomeNoDisco(to.replace(/[^\/]*$/, '') + tmp, op.dir)) op.to = op.to.replace(/[^\/]*$/, '') + tmp;
			else if (name != to.replace(/^.*\//, '')) continue;
		} else if (!padFilesRef(to, op.dir).exists || (!tomado && padFilesRef(from, op.dir).exists)) {
			continue;
		}
		feitas.unshift(op);
	}

	return feitas;
}

// o nome de um item como está na pasta, com a caixa de verdade; '' se não está, null se a pasta não respondeu
function padFilesNomeNoDisco(path, isFolder) {
	var want = path.replace(/^.*\//, '').toLowerCase();
	var list = new Folder(path.replace(/\/[^\/]*$/, '')).getFiles();

	if (!list) return null;

	for (var i = 0; i < list.length; i++) {
		var name = decodeURI(list[i].name);

		if (name.toLowerCase() == want && (list[i] instanceof Folder) == (isFolder === true)) return name;
	}

	return '';
}

function padFilesRef(path, isFolder) {
	return isFolder ? new Folder(path) : new File(path);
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

// o que está neste caminho agora foi posto ali por uma destas trocas? a última que mexe nele responde
function padFilesTomado(path, ops) {
	for (var i = ops.length - 1; i >= 0; i--) {
		if (path == ops[i].from || path.indexOf(ops[i].from + '/') == 0) return false;
		if (path == ops[i].to || path.indexOf(ops[i].to + '/') == 0) return true;
	}

	return false;
}

// a chave da pasta ou do arquivo de antes de cada renomeação (uma vez para todos os itens do projeto)
function padFilesOpKeys(ops) {
	var keys = [];

	for (var i = 0; i < ops.length; i++) keys.push(padChaveDoLugar(ops[i].from));

	return keys;
}

// aponta os itens do projeto aberto para onde os arquivos estão agora, num grupo de desfazer do After (um passo do
// Ctrl+Z). ops: as trocas, em ordem; itens: os que já ficaram por religar ([{ id, de, para }]), de antes destas trocas.
// → { religados, itens: os que continuam por religar (o arquivo novo não respondeu, ou o After recusou), nome: o de um deles }
function padFilesReligar(ops, itens, label) {
	var res = { religados: 0, itens: [], nome: '' };

	if (!ops.length && !(itens && itens.length)) return res;

	var keys = padFilesOpKeys(ops);
	var known = {};
	var tried = {};
	var dead = {}; // as pastas que não responderam: uma pergunta só por pasta (sem rede, cada uma demora)
	var i;

	for (i = 0; itens && i < itens.length; i++) known['i' + itens[i].id] = itens[i];

	var falta = function (item, t) {
		t.id = item.id;
		res.itens.push(t);
		if (!res.nome) res.nome = String(item.name);
	};

	var responde = function (path) {
		var parent = path.replace(/\/[^\/]*$/, '');
		var file = new File(path);

		if (dead[parent]) return null;
		if (file.exists) return file;
		if (!new Folder(parent).exists) dead[parent] = true;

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

			var rec = known['i' + item.id];
			var start = rec && rec.de == was ? rec.para : was;
			var now = padFilesMap(start, ops);

			// por outro caminho, só o item que ficou faltando: um arquivo que ainda abre é de outro lugar com o mesmo nome.
			// primeiro a conta do caminho, depois o disco: o projeto pode ter milhares de itens que não são desta pasta
			if (now == start) {
				now = padFilesMapByKey(start, ops, keys);
				if (now != start && item.file.exists) now = start;
			}
			if (now == was) return null;

			var file = responde(now);
			var troca = { de: was, para: now, tomado: (start != was && rec.tomado) || padFilesTomado(was, ops) };

			// o item que ainda abre não é tocado: a troca foi desfeita por fora, ou a pessoa pôs ali outro arquivo com este nome.
			// menos quando só a caixa muda (é o mesmo arquivo) e quando foi o arquivista que pôs outro ali (a → b, b → c)
			if (now.toLowerCase() != was.toLowerCase() && !(file && troca.tomado) && item.file.exists) return null;
			if (!file) {
				falta(item, troca);

				return null;
			}
			tried['i' + item.id] = troca;

			return file;
		});
	});

	for (i = 0; i < feito.itensComFalha.length; i++) {
		falta(feito.itensComFalha[i], tried['i' + feito.itensComFalha[i].id]);
	}
	res.religados = feito.religados;

	return res;
}

// religa o que falta no projeto aberto e atualiza a entrada dele no registro (quem chama grava). ops: as trocas, quando o
// registro não as tem todas (não gravou); e: a entrada dele, se quem chama já a tem. → como padFilesReligar, com 'mudou' se havia o que fazer
function padFilesReligarOAberto(data, ops, label, e) {
	if (!e) e = padFilesProjetoAberto(data);

	if (e && !ops) ops = e.ops.concat(data.ops.slice(e.desde));

	var res = padFilesReligar(ops || [], e ? e.itens : [], label);

	res.mudou = !!e && padFilesTemPendencia(data, e);
	if (!e && res.itens.length) e = padFilesEntrada(data);
	if (!e) return res;

	e.itens = res.itens;
	e.ops = [];
	e.desde = data.ops.length;
	e.projeto = padProjectFilePath(); // pode ter sido salvo (ou salvo com outro nome) no meio
	if (res.religados || res.itens.length) {
		e.usou = true;
		e.quando = new Date().getTime();
	}

	return res;
}

// o aviso do que ficou por religar no projeto aberto; '' se nada
function padFilesAvisoDoAberto(res) {
	if (!res.itens.length) return '';

	var quantos = res.itens.length == 1 ? '1 item do projeto ficou por religar' : res.itens.length + ' itens do projeto ficaram por religar';

	return '#PAD_190 - ' + quantos + ' (' + res.nome + '): releia a pasta quando ela voltar a responder.';
}

// o aviso dos outros projetos que ficaram por religar (com a pasta: só os dela); '' se nenhum
function padFilesAvisoDosOutros(data, folder) {
	var aberto = padFilesProjetoAberto(data);

	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		if (e === aberto || !e.projeto || !padFilesTemPendencia(data, e)) continue;
		if (folder && !padFilesMesmaPasta(e.folder || data.folder, folder)) continue;

		return '#PAD_191 - o ' + padFilesNomeDoProjeto(e) + ' ficou por religar: abra ele e leia aqui a pasta ' + padDisplayPath(e.folder || data.folder) + '.';
	}

	return '';
}

function padFilesNomeDoProjeto(e) {
	return padSlash(e.projeto).replace(/^.*\//, '');
}

// um projeto por religar que passou do prazo sem abrir sai do registro, com o aviso; '' se nenhum. o aberto não chega
// aqui: quem chama já o religou, ou avisa dele
function padFilesVencer(data) {
	for (var i = 0; i < data.projetos.length; i++) {
		var e = data.projetos[i];

		if (!e.projeto || !padFilesTemPendencia(data, e) || !padFilesVencido(e.quando, PAD_FILES_POR_RELIGAR_MS)) continue;

		data.projetos.splice(i, 1);
		try {
			padFilesGravar(data);
		} catch (err) { } // avisa de novo na próxima

		return '#PAD_193 - o ' + padFilesNomeDoProjeto(e) + ' passou dos 30 dias sem ser religado e não será mais lembrado: se faltar arquivo nele, procure na pasta ' + padDisplayPath(e.folder || data.folder) + '.';
	}

	return '';
}

/* ---------- a janela ---------- */

// a janela abre sempre vazia (a pessoa escolhe a pasta): só diz se há uma renomeação para desfazer e se a de antes ficou por
// religar (a janela fechou no meio, a rede caiu). quem religa é a leitura da pasta (filesList)
PADX.filesStart = function () {
	var data = padFilesLer();
	var lotes = padFilesAndamentos();
	var aberto = padFilesProjetoAberto(data);
	var aviso = '';

	if (lotes.length && lotes[0].lote.lote != data.lote) aviso = padFilesAvisoDaPasta(lotes[0].lote.folder);
	else if (aberto && padFilesTemPendencia(data, aberto)) aviso = padFilesAvisoDaPasta(aberto.folder || data.folder);

	return { undo: padFilesUndoInfo(data), aviso: aviso || padFilesVencer(data) || padFilesAvisoDosOutros(data) };
};

function padFilesAvisoDaPasta(folder) {
	return '#PAD_190 - a renomeação de antes parou no meio e pode ter itens do projeto por religar: escolha de novo a pasta ' + padDisplayPath(folder) + '.';
}

// a: { path, sub } → { path, name, items, others, truncated, undo, religados, porReligar, aviso }
// religados, porReligar: o que a renomeação de antes tinha deixado por religar no projeto aberto e foi (ou não) religado agora
PADX.filesList = function (a) {
	var folder = new Folder(padMountedPath(padPath(a.path)));

	if (!a.path || !folder.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + padDisplayPath(a.path || ''));

	var data = padFilesLer();
	var base = PAD_CAMINHOS.barras(folder.fsName);
	var soltos = padFilesAcertar(data, base);
	var feito = padFilesReligarOAberto(data);
	var aviso = padFilesAvisoDoAberto(feito);

	if (feito.mudou) {
		try {
			padFilesGravar(data);
		} catch (err) {
			aviso = aviso || '#PAD_172 - arquivos: o registro para desfazer não pôde ser atualizado com o que foi religado.';
		}
	}
	if (!aviso && soltos.length) aviso = padFilesAvisoDaPasta(soltos[0].folder);
	if (!aviso) aviso = padFilesVencer(data) || padFilesAvisoDosOutros(data, base);

	var out = [];
	var state = { truncated: false, others: {} };

	padFilesRead(folder, '', a.sub === true, padFilesUsed(), out, state);
	padFilesLida = padGuardarProjeto();

	return { path: padDisplayPath(folder.fsName), name: decodeURI(folder.name), items: out, others: state.others, truncated: state.truncated, undo: padFilesUndoInfo(data, base), religados: feito.religados, porReligar: feito.itens.length, aviso: aviso };
};

// o que dá para desfazer: { count, folder, when } ou null. base: a pasta da janela: a renomeação dela, ou a última deste After
function padFilesUndoInfo(data, base) {
	var r = data;

	if (base && !(data.ops.length && padFilesMesmaPasta(data.folder, base))) {
		if (data.app != padFilesApp) r = null;
		for (var i = 0; i < data.guardadas.length; i++) {
			if (padFilesMesmaPasta(data.guardadas[i].folder, base)) r = data.guardadas[i];
		}
	}
	if (!r || !r.ops.length) return null;

	return { count: padFilesContar(r.ops), folder: padDisplayPath(r.folder || ''), when: r.when || 0 };
}

/* ---------- renomear ---------- */

function padFilesTmp() {
	return '__padeiro_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000);
}

// renomeia um arquivo ou uma pasta para o nome novo, na mesma pasta. só a caixa muda (a → A): passa por um nome
// provisório (tmp), porque nos discos que não diferenciam a caixa o nome novo "já existe". → { why: '' ou o motivo, name: o
// nome com que ficou } (o provisório, se a rede caiu entre as duas trocas)
function padFilesMove(ref, parentPath, newName, isFolder, tmp) {
	var oldName = decodeURI(ref.name);
	var recusou = 'não foi possível renomear (em uso ou sem permissão)';
	var motivo = function () {
		return new Folder(parentPath).exists ? recusou : PAD_FILES_SEM_RESPOSTA;
	};

	if (oldName == newName) return { why: '', name: oldName };

	if (oldName.toLowerCase() != newName.toLowerCase()) {
		if (padFilesRef(parentPath + '/' + newName, isFolder).exists) return { why: 'já existe ' + newName, name: oldName };

		return ref.rename(newName) ? { why: '', name: newName } : { why: motivo(), name: oldName };
	}

	if (!tmp) tmp = padFilesTmp();
	if (!ref.rename(tmp)) return { why: motivo(), name: oldName };

	if (padFilesRef(parentPath + '/' + tmp, isFolder).rename(newName)) return { why: '', name: newName };
	if (padFilesRef(parentPath + '/' + tmp, isFolder).rename(oldName)) return { why: motivo(), name: oldName };

	return { why: PAD_FILES_SEM_RESPOSTA + ' e ele ficou com o nome provisório ' + tmp + ': o desfazer volta o de antes', name: tmp };
}

// as trocas previstas de um item da lista. lidas: os arquivos de cada pasta (uma leitura por pasta, para as sequências)
// → { name, id, why, ops: [{ from, to, dir, g, tmp }] }
function padFilesPlanejar(base, it, g, lidas) {
	var ext = it.ext ? '.' + it.ext : '';
	var plan = { name: it.name + ext, id: it.id, why: '', ops: [], seq: it.kind == 'seq' };
	var to = PAD_REGRA_DO_RENOMEAR.fileName(String(it.to == null ? '' : it.to));
	var parent = base + (it.dir ? '/' + it.dir : '');

	var add = function (was, now, dir) {
		var op = { from: parent + '/' + was, to: parent + '/' + now, g: g };

		if (dir) op.dir = true;
		if (was.toLowerCase() == now.toLowerCase()) op.tmp = padFilesTmp();
		if (was != now) plan.ops.push(op);
	};

	if (!to) plan.why = 'sem nome';
	else if (it.kind == 'folder') add(it.name, to, true);
	else if (!plan.seq) add(it.name + ext, to + ext, false);
	if (!to || !plan.seq) return plan;

	// os quadros: o mesmo prefixo, separador, quantidade de dígitos e extensão
	if (!lidas[parent]) lidas[parent] = new Folder(parent).getFiles() || [];

	for (var f = 0; f < lidas[parent].length; f++) {
		if (!(lidas[parent][f] instanceof File)) continue;

		var fname = decodeURI(lidas[parent][f].name);
		var fp = padFilesSplit(fname, false);
		var fm = /^(.*?)([\s._\-]*)(\d{3,})$/.exec(fp.base);

		if (!fm || fm[1] != it.name || fm[2] != (it.sep || '') || fm[3].length != it.pad || fp.ext.toLowerCase() != String(it.ext || '').toLowerCase()) continue;

		add(fname, to + fm[2] + fm[3] + '.' + fp.ext, false);
	}
	if (!plan.ops.length) plan.why = 'não está mais na pasta';

	return plan;
}

// uma troca prevista no disco: a que aconteceu entra em feitas (também a que parou no nome provisório). → '' ou o motivo
function padFilesTrocar(op, seq, feitas) {
	var at = op.from.lastIndexOf('/');
	var parent = op.from.slice(0, at);
	var ref = padFilesRef(op.from, op.dir);

	// o quadro acabou de ser visto na leitura da pasta: não pergunta de novo
	if (!seq && !ref.exists) return new Folder(parent).exists ? 'não está mais na pasta' : PAD_FILES_SEM_RESPOSTA;

	var res = padFilesMove(ref, parent, op.to.slice(at + 1), op.dir, op.tmp);
	var done = { from: op.from, to: parent + '/' + res.name, g: op.g };

	if (op.dir) done.dir = true;
	if (done.to != op.from) feitas.push(done);

	return res.why;
}

// renomeia um item planejado; o que mudou entra em ops. a sequência com um quadro que não muda volta inteira ao nome de
// antes: pela metade, ela deixaria de ser uma. → '' ou o motivo
function padFilesExecutar(plan, ops) {
	var feitas = [];
	var why = plan.why;

	try {
		for (var i = 0; i < plan.ops.length && !why; i++) why = padFilesTrocar(plan.ops[i], plan.seq, feitas);

		if (why && plan.seq && feitas.length) {
			var ficaram = [];

			for (var r = feitas.length - 1; r >= 0; r--) {
				var back = [];

				padFilesTrocar({ from: feitas[r].to, to: feitas[r].from, tmp: feitas[r].to.toLowerCase() == feitas[r].from.toLowerCase() ? padFilesTmp() : '' }, true, back);
				if (!back.length) ficaram.unshift(feitas[r]);
				else if (back[0].to != feitas[r].from) ficaram.unshift({ from: feitas[r].from, to: back[0].to, g: feitas[r].g });
			}
			if (ficaram.length) why = 'só ' + ficaram.length + ' de ' + plan.ops.length + ' quadros mudaram: ' + why;
			else why += ', e a sequência ficou como estava';
			feitas = ficaram;
		}
	} catch (err) {
		why = why || err.message;
	}

	for (var n = 0; n < feitas.length; n++) ops.push(feitas[n]);

	return why;
}

// a: { path, items: [{ id, dir, name, ext, kind, sep, pad, to }], vez, restam, append, religar }
//   → { count, feitos: [id], religados, errors: [{ name, error }], ops: [{ from, to, dir, g }], undo, warnings, registrado }
// vez: a renomeação de que o lote faz parte (um id da janela): os lotes dela se juntam no registro; restam: quantos itens
// ainda vêm nos lotes seguintes (se não vierem, a renomeação seguinte continua esta)
// append: sem a vez, o lote é da mesma renomeação do anterior
// registrado: false → o registro do desfazer não foi gravado
// religar: false → não religa aqui: a janela chama filesReligar no fim (um passo do Ctrl+Z)
PADX.filesRename = function (a) {
	var root = new Folder(padMountedPath(padPath(a.path)));

	if (!a.path || !root.exists) throw new Error('#PAD_118 - arquivos: a pasta não foi encontrada: ' + padDisplayPath(a.path || ''));

	var base = PAD_CAMINHOS.barras(root.fsName);
	var list = a.items instanceof Array ? a.items.slice(0) : [];
	var now = new Date().getTime();
	var vez = a.vez;
	var data = padFilesLer();
	var warnings = [];
	var i;

	if (!vez) vez = a.append === true && padFilesVez ? padFilesVez.id : 'v' + now + '-' + Math.floor(Math.random() * 100000);

	// entre dois lotes o After responde, e a pessoa pode abrir outro projeto: a renomeação para antes deste lote
	if (padFilesVez && padFilesVez.id == vez) padFilesConferirProjeto(padFilesVez.guarda, 'e leia aqui a pasta de novo, para religar.');
	else {
		// a lista mostrou o que o projeto usa: com outro aberto, a janela lê a pasta de novo antes de renomear
		if (a.vez) padFilesConferirProjeto(padFilesLida, 'ou confira a lista de novo e renomeie.');
	}
	padFilesVez = { id: vez, guarda: padGuardarProjeto() }; // o de agora: ele pode ter sido salvo, ou ganhado itens

	// o lote de antes deste After que não chegou ao registro: a anotação deste vai para o lugar dela
	var soltos = padFilesAcertar(data, base);
	var solto = null;
	var naMemoria = false;

	for (i = 0; i < soltos.length; i++) {
		if (soltos[i].app == padFilesApp) solto = soltos[i];
	}
	if (solto) {
		// a pasta dele não responde: as trocas previstas ficam por conferir no projeto dele
		var dono = padFilesEntradaDoLote(data, solto);

		dono.ops = dono.ops.concat(data.ops.slice(dono.desde), solto.ops);
		dono.desde = data.ops.length;
	}
	// o que a renomeação de antes deixou por religar no projeto aberto (o desta vez é religado no fim)
	if ((!padFilesTrazer(data, vez) && padFilesReligarOAberto(data).mudou) || solto) {
		try {
			padFilesGravar(data);
		} catch (errAntes) { // o registro deste lote avisa, se também não gravar
			naMemoria = true;
		}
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

	// o lote anotado antes de mexer no disco (um arquivo pequeno, neste computador): se o After cair no meio, a leitura
	// seguinte sabe o que conferir
	var lote = { lote: now + '-' + Math.floor(Math.random() * 100000), vez: vez, app: padFilesApp, when: now, folder: base, restam: a.restam || 0, id: 'p' + vez, projeto: padProjectFilePath(), ops: [] };
	var plans = [];
	var lidas = {};

	for (i = 0; i < list.length; i++) {
		plans.push(padFilesPlanejar(base, list[i], vez + '/' + (list[i].id == null ? lote.lote + '#' + i : list[i].id), lidas));
		lote.ops = lote.ops.concat(plans[i].ops);
	}
	try {
		if (lote.ops.length) padGravarJson(padFilesAndamentoFile(), lote);
	} catch (errLote) { } // sem a anotação: o registro, depois do lote, avisa se também não gravar

	var ops = [];
	var errors = [];
	var feitos = [];
	var count = 0;
	var semResposta = 0;

	for (i = 0; i < plans.length; i++) {
		var before = ops.length;
		var why = padFilesExecutar(plans[i], ops);

		if (why) errors.push({ name: plans[i].name, error: why });
		else feitos.push(plans[i].id);
		if (why.indexOf(PAD_FILES_SEM_RESPOSTA) >= 0) semResposta++;
		if (!why || ops.length > before) count++;
	}

	try {
		if (!naMemoria) data = padFilesLer(); // o outro After pode ter gravado no meio
		// o lote em que nada mudou também conta para a vez dele: quantos faltam
		if (ops.length || padFilesTrazer(data, vez)) padFilesJuntar(data, lote, ops, semResposta);
		padFilesAndamentoFile().remove();
	} catch (err) {
		warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser gravado: esta renomeação não volta pelo botão de desfazer.');
	}

	var res = { count: count, feitos: feitos, religados: 0, errors: errors, ops: ops, undo: null, warnings: warnings, registrado: !warnings.length };

	if (a.religar !== false && ops.length) {
		var feito = PADX.filesReligar({ ops: ops });

		res.religados = feito.religados;
		res.warnings = warnings.concat(feito.warnings);
	}
	res.undo = padFilesUndoInfo(padFilesLer(), base);

	return res;
};

// religa no projeto aberto o que falta, pelo registro. a: { vez, ops (as dos lotes que a janela recebeu: valem se o registro não
// gravou) } → { religados, porReligar, renomeados: [id] (os que esta vez mudou, pelo registro: a resposta de um lote pode se
// perder), warnings }
PADX.filesReligar = function (a) {
	if (padFilesVez && a.vez == padFilesVez.id) padFilesConferirProjeto(padFilesVez.guarda, 'e leia aqui a pasta de novo, para religar.');

	var data = padFilesLer();

	padFilesAcertar(data, ''); // a janela religa a vez dela
	if (a.vez) padFilesTrazer(data, a.vez);

	var ops = a.ops instanceof Array ? a.ops : [];
	var e = padFilesProjetoAberto(data);
	var noRegistro = !!e && e.ops.length + data.ops.length - e.desde >= ops.length;
	var feito = padFilesReligarOAberto(data, noRegistro || !ops.length ? null : ops);
	var warnings = [];
	var renomeados = [];
	var seen = {};

	try {
		if (feito.mudou || feito.itens.length) padFilesGravar(data);
	} catch (err) {
		warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser atualizado com o que foi religado.');
	}
	if (feito.itens.length) warnings.unshift(padFilesAvisoDoAberto(feito));

	var head = a.vez + '/';

	for (var i = 0; a.vez && i < data.ops.length; i++) {
		var g = String(data.ops[i].g || '');

		if (g.indexOf(head) != 0 || seen[g]) continue;
		seen[g] = true;
		renomeados.push(g.substring(head.length));
	}

	return { religados: feito.religados, porReligar: feito.itens.length, renomeados: renomeados, warnings: warnings };
};

/* ---------- desfazer ---------- */

// desfaz a última renomeação: de trás para a frente, cada item volta para o nome de antes (e o projeto é religado).
// o que não voltar (travado, sem permissão) fica no registro: o desfazer continua disponível para tentar de novo. o que
// voltou e não deu para religar (a rede caiu, ou o projeto que usava é outro) também fica, para a leitura seguinte da pasta
// a: { folder }: a pasta da renomeação que a janela oferece desfazer (sem ela, a última)
PADX.filesUndo = function (a) {
	var data = padFilesLer();

	padFilesAcertar(data, (a && a.folder) || data.folder);

	if (!data.ops.length && !(a && a.folder) || (a && a.folder && !padFilesTrazer(data, '', PAD_CAMINHOS.barras(a.folder)))) throw new Error('#PAD_114 - não há renomeação para desfazer.');

	var back = [];
	var errors = [];
	var left = [];
	var failed = {};

	padFilesVez = null;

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
		else if (padFilesRef(parent + '/' + oldName, isFolder).exists) res.name = oldName; // já voltou (o After caiu no meio do desfazer)
		else res.why = new Folder(parent).exists ? 'não está mais na pasta' : PAD_FILES_SEM_RESPOSTA;

		var fim = parent + '/' + res.name;

		if (fim != now) back.push({ from: now, to: fim, dir: isFolder, g: op.g });
		if (!res.why) continue;

		if (!op.g || !failed['g' + op.g]) errors.push({ name: now.slice(at + 1), error: res.why });
		if (op.g) failed['g' + op.g] = true;
		// na ordem em que foram feitas; o que parou no nome provisório volta dele
		left.unshift(fim == now ? op : { from: op.from, to: op.to.slice(0, op.to.lastIndexOf('/') + 1) + res.name, dir: isFolder, g: op.g });
	}

	var count = padFilesContar(data.ops) - padFilesContar(left);
	var agora = padFilesLer(); // o outro After pode ter gravado enquanto os nomes voltavam

	if (padFilesTrazer(agora, data.vez, data.folder)) data = agora;

	var warnings = [];

	// o que voltou está por religar em cada projeto que usa os arquivos, e no que está aberto. gravado antes de religar
	var aberto = padFilesEntrada(data);

	padFilesSoltar(data, back);
	data.ops = left;
	data.vez = '';
	data.restam = left.length; // parou no meio: a renomeação seguinte na pasta não apaga o que falta voltar
	data.faltaram = 0;
	for (var p = 0; p < data.projetos.length; p++) data.projetos[p].desde = left.length;

	var gravou = true;

	try {
		padFilesGravar(data);
	} catch (err) { } // o de depois do religar avisa

	var feito = padFilesReligarOAberto(data, null, PAD_FILES_RELIGAR_LABEL + ' (desfazer)', aberto);

	try {
		padFilesGravar(data);
	} catch (err2) {
		gravou = false;
	}
	if (feito.itens.length) warnings.push(padFilesAvisoDoAberto(feito));

	var outros = padFilesAvisoDosOutros(data, data.folder);

	if (!feito.itens.length && outros) warnings.push(outros);
	if (!gravou) warnings.push('#PAD_172 - arquivos: o registro para desfazer não pôde ser atualizado com o que falta voltar.');

	return { count: count, missing: errors.length, religados: feito.religados, porReligar: feito.itens.length, errors: errors, folder: padDisplayPath(data.folder || ''), undo: padFilesUndoInfo(data, data.folder), warnings: warnings };
};
