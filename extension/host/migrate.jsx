/*

---------------------------------------------------------------
> migração da pasta do projeto para a estrutura da configuração (O CATADOR)
---------------------------------------------------------------

O coletar COPIA para a pasta do projeto o que está fora dela. A migração ARRUMA a pasta que já existe: tudo o que
está na raiz do projeto (a pasta da atração / do quadro) vai para a estrutura de configuração > coletar, as pastas
com outra grafia (02 ARQUIVOS, 02_ARQUIVOS) se juntam e nada fica solto.

  o .aep aberto e os outros .aep da pasta      → a pasta do tipo 'projeto' (os outros, sem religar)
  os arquivos usados pelo projeto no After     → a pasta do tipo de cada um (vídeos, imagens, sequências, áudio, dados)
  o que está numa pasta de renders             → a pasta do tipo 'saidas', com as subpastas
  as fontes de uma pasta de fontes             → a pasta do tipo 'fontes'
  todo o resto                                 → a pasta do tipo 'externos', com o caminho de antes dentro dela
  as pastas grandes de arquivos sem uso        → FICAM COMO ESTÃO (banco de presets, stock footage…): a pasta de segundo
                                                 nível (03 EXTERNOS/STOCK) com mais de PAD_MIGRATION_BULK arquivos sem
                                                 uso, ou com pastas além de PAD_MIGRATION_DEPTH níveis (que nem são
                                                 lidas). a janela mostra cada uma e deixa mover também ({ move })
  os arquivos usados que estão FORA da raiz    → COPIADOS (não movidos: outros projetos podem usar) para a pasta do
                                                 tipo de cada um, como o coletar faz

  PADX.migratePlan()   → o plano, sem mexer em nada (para o desenho: de onde sai, para onde vai, quantos, de que tipo)
  PADX.migrateBegin()  → refaz o plano, cria as pastas e guarda a lista do que mover
  PADX.migrateStep()   → move um lote
  PADX.migrateEnd()    → religa os itens, salva o .aep no lugar novo, aponta a fila de render, apaga as pastas antigas
                         que ficaram vazias e grava o registro (PAD_MIGRATION_LOG, na raiz)
  PADX.migrateUndo()   → desfaz pelo registro (ou, parada no meio, pelo diário: PAD_MIGRATION_JOURNAL)
  PADX.migrateState()  → { interrupted, undo }: há uma migração parada no meio / um registro, na pasta do projeto

Todos os projetos da pasta (opcional; o padrão é só o aberto): para saber o que cada .aep usa e religar os arquivos
dele, o After Effects precisa abrir cada um.

  PADX.migrateReadBegin / Step / End   → abre cada outro projeto (sem salvar), anota o que ele usa e volta ao de antes:
                                         'usado' passa a ser usado por qualquer projeto da pasta
  PADX.migratePlan / Begin / Step / End, com { all: true }   → o mesmo plano, com esse uso somado
  PADX.migrateOthersStep / End         → depois de mover: abre cada outro projeto, religa, salva e fecha (o original
                                         de cada um fica guardado em PAD_MIGRATION_BACKUP, dentro dos externos); no fim
                                         volta ao projeto de antes, apaga as pastas vazias e grava o registro

Arquivo movido no disco não volta com o Ctrl+Z do After Effects: por isso o registro.

*/

var PAD_MIGRATION_LOG = '_migracao_padeiro.json';
var PAD_MIGRATION_MS = 15000; // o tempo máximo da leitura da pasta
var PAD_MIGRATION_FILES = 30000; // e o máximo de arquivos
var PAD_MIGRATION_DEPTH = 3; // até quantas pastas para dentro a leitura vai (as de saída e as que o designer manda mover, inteiras)
var PAD_MIGRATION_BULK = 100; // mais arquivos sem uso do que isto numa pasta: é um banco, fica como está
var PAD_MIGRATION_FALLBACK = { projeto: '01_PROJETOS', saidas: '03_SAIDA', externos: '05_EXTERNOS' };
var PAD_FONT_EXT = /\.(otf|ttf|ttc|otc|woff2?|pfb|pfm|dfont)$/i;
var PAD_PROJECT_EXT = /\.(aep|aet|aepx)$/i;
// os projetos de outros programas: com um deles entre os arquivos que seriam movidos, a pasta não é migrada (o padeiro
// só religa os projetos do After; o Cinema 4D, o Max, o Premiere… perderiam os arquivos). o caminho é o Coletar, que copia
var PAD_FOREIGN_EXT = /\.(c4d|max|blend|ma|mb|hip|hiplc|hipnc|prproj|nk|drp|spp|sbs|ztl|zpr|uproject|indd)$/i;

var PAD_MIGRATION_BACKUP = '_originais_migracao'; // os .aep como eram antes de religar (dentro dos externos)

// o diário: o registro EM ANDAMENTO, gravado a cada lote (uma linha por arquivo movido). se a migração parar no
// meio (a janela fechada, o After travou, a rede caiu, o .aep não salvou), o que já foi movido está nele e o
// desfazer leva de volta. no fim, vira o registro (PAD_MIGRATION_LOG) e o diário sai
var PAD_MIGRATION_JOURNAL = '_migracao_padeiro.andamento';

var padMigration = null; // o plano da migração em andamento: { root, ops, done, failed, ... }
var padMigrationRead = null; // a leitura dos outros projetos: { root, origin, list, at, used, failed }
var padMigrationRest = null; // o que falta depois de mover, com todos os projetos: { plan, log, res, map, ... }

function padSlash(path) {
	return String(path).replace(/\\/g, '/');
}

// Acrescenta linhas ao diário (cada uma, um array em JSON: ['m', de, para] movido, ['c', de, para] copiado de
// fora, ['p', de, para] o .aep aberto, ['q', de, para] output da fila, ['b', cópia, projeto] original guardado,
// ['v', versão, data] o começo). → true se gravou
function padJournalAdd(root, lines) {
	var file = new File(root + '/' + PAD_MIGRATION_JOURNAL);
	var ok = false;

	file.encoding = 'UTF-8';

	try {
		if (file.open('a')) {
			ok = true;
			for (var i = 0; i < lines.length; i++) {
				if (!file.writeln(JSON.stringify(lines[i]))) ok = false;
			}
			file.close();
		}
	} catch (err) {
		ok = false;
	}

	return ok;
}

// Lê o diário como um registro: { version, date, project, moves, copies, queue, backups, journal: true } | null
function padJournalRead(root) {
	var file = new File(root + '/' + PAD_MIGRATION_JOURNAL);

	if (!file.exists) return null;

	var log = { version: 1, date: 0, project: null, moves: [], copies: [], queue: [], backups: [], journal: true };
	var lines = String(readFileContent(file) || '').split(/\r\n|\r|\n/);

	for (var i = 0; i < lines.length; i++) {
		if (!lines[i]) continue;

		var row;

		try {
			row = JSON.parse(lines[i]);
		} catch (err) {
			continue; // uma linha cortada (parou no meio da gravação): o arquivo dela não chegou a ser movido
		}

		if (row[0] == 'v') log.date = row[2];
		else if (row[0] == 'm') log.moves.push([row[1], row[2]]);
		else if (row[0] == 'c') log.copies.push([row[1], row[2]]);
		else if (row[0] == 'p') log.project = [row[1], row[2]];
		else if (row[0] == 'q') log.queue.push([row[1], row[2]]);
		else if (row[0] == 'b') log.backups.push([row[1], row[2]]);
	}

	return log;
}

// A pasta pode ser migrada? a migração arruma a pasta INTEIRA onde o .aep está: tem que ser a pasta de um projeto,
// dentro das pastas de projetos da configuração (aba TIPOS DE PROJETO), nunca uma pasta do sistema nem a pasta de uma
// tipo inteiro. isto é só sobre ONDE O .AEP ESTÁ SALVO: os arquivos que o projeto usa e estão espalhados por
// aí (a Área de Trabalho de alguém, outra pasta da rede) continuam sendo copiados para a estrutura, como sempre.
// → '' (pode) | o motivo
function padMigrateBlocked(rootPath) {
	var mapa = padMapaDeDrives();
	var key = PAD_CAMINHOS.chave(rootPath, mapa);
	// quantas pastas abaixo do volume: /Volumes/VFX/PROGRAMAS → 1; L:/PROGRAMAS → 1; //servidor/share/PROGRAMAS → 1;
	// /Users/fulano/Projetos → 1 (abaixo da pasta do usuário)
	var full = padSlash(new Folder(rootPath).fsName).replace(/\/+$/, '');
	var parts = full.split('/');
	var names = [];

	for (var s = 0; s < parts.length; s++) {
		if (parts[s] != '') names.push(parts[s]);
	}

	var below = /^[A-Za-z]:$/.test(names[0] || '') ? names.length - 1 : names.length - 2;
	var system = [Folder.desktop, Folder.myDocuments, new Folder('~'), new Folder('~/Downloads'), new Folder('~/Documents'), new Folder('~/Desktop'), Folder.temp, Folder.userData];
	var i;

	for (i = 0; i < system.length; i++) {
		try {
			if (system[i] && PAD_CAMINHOS.chave(system[i].fsName, mapa) == key) return 'o .aep está salvo direto numa pasta do sistema (Área de Trabalho, Documentos, Downloads…), e a migração arruma a pasta inteira onde ele está. leve o projeto para a pasta dele (gaveta Projeto, botão Projetos) e use o Coletar: ele copia para lá os arquivos usados, estejam onde estiverem';
		} catch (err) { }
	}

	// a raiz de um volume ou a primeira pasta dele (/Volumes/VFX, L:\, //servidor/share)
	if (below <= 1) return 'a pasta do projeto é a raiz de um volume (ou a primeira pasta dele): a migração arrumaria tudo o que está nela';

	var roots = padProjectsRoots();

	for (i = 0; i < roots.length; i++) {
		// a própria pasta de um tipo (…/PROGRAMAS), ou uma acima dela: lá dentro estão as atrações todas
		if (roots[i].indexOf(key) == 0) return 'a pasta do projeto é a pasta de um tipo de projeto inteiro (configuração > tipos de projeto): a migração arrumaria todas as atrações dele';
	}

	if (roots.length && !padInProjects(rootPath, roots)) return 'a pasta do projeto está fora das pastas de projetos da configuração (aba TIPOS DE PROJETO): a migração só arruma pastas que estão nelas';

	return '';
}

// A pasta (relativa à raiz) que recebe o tipo; sem pasta na árvore, o padrão do tipo (ou a dos externos).
function padMigrateDest(settings, type) {
	var path = padColetarFolderPath(settings, type);

	if (path != null) return path;
	if (PAD_MIGRATION_FALLBACK[type]) return PAD_MIGRATION_FALLBACK[type];

	return padMigrateDest(settings, 'externos');
}

// Os arquivos usados pelo projeto: { chave do caminho: { id, kind, seq (o nome da subpasta da sequência), first, path } }.
function padMigrateUsed() {
	var mapa = padMapaDeDrives();
	var used = {};

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem) || padFootageMissing(item)) continue;

		var path = padFootagePath(item);

		if (!path) continue;

		var kind = padColetarKind(item);

		if (kind == 'sequencias') {
			var seq = padSequenceFrames(item);

			for (var f = 0; f < seq.files.length; f++) {
				used[PAD_CAMINHOS.chave(seq.files[f].fsName, mapa)] = { id: item.id, kind: kind, seq: seq.base, first: PAD_CAMINHOS.chave(seq.files[f].fsName, mapa) == PAD_CAMINHOS.chave(seq.first.fsName, mapa), path: seq.files[f].fsName };
			}
		} else used[PAD_CAMINHOS.chave(path, mapa)] = { id: item.id, kind: kind, seq: '', first: true, path: path };
	}

	return used;
}

// A pasta de segundo nível de um arquivo ('03 EXTERNOS/STOCK/a/b.png' → '03 EXTERNOS/STOCK'): a unidade das pastas grandes.
function padMigrateGroup(rel) {
	var dirs = rel.split('/');

	dirs.pop();

	return dirs.slice(0, 2).join('/');
}

// Todos os arquivos da pasta (para dentro, até 'depth' níveis): [{ path, rel, top }]. pula os escondidos e o registro.
// as pastas além do limite não são lidas: ficam em state.deep [{ path, rel }]
function padMigrateScan(folder, rel, depth, state) {
	var list = [];

	try {
		list = folder.getFiles() || [];
	} catch (err) { }

	for (var i = 0; i < list.length; i++) {
		if (state.files.length >= PAD_MIGRATION_FILES || new Date().getTime() > state.until) {
			state.partial = true;
			return;
		}

		var name = decodeURI(list[i].name);

		if (name.charAt(0) == '.' || /^(thumbs\.db|desktop\.ini)$/i.test(name) || (rel == '' && (name == PAD_MIGRATION_LOG || name == PAD_MIGRATION_JOURNAL))) continue;

		var here = rel == '' ? name : rel + '/' + name;
		var isFolder = list[i] instanceof Folder || (!/\.[A-Za-z0-9]{1,5}$/.test(name) && new Folder(list[i].fsName).exists);

		if (isFolder) {
			if (depth > 0) padMigrateScan(new Folder(list[i].fsName), here, depth - 1, state);
			else state.deep.push({ path: list[i].fsName, rel: here });
			continue;
		}

		state.files.push({ path: list[i].fsName, rel: here, top: here.indexOf('/') < 0 ? '' : here.split('/')[0] });
	}
}

// A pasta é de saída (render)? pelo nome, sem números e símbolos: SAIDA, SAIDAS, OUTPUT, RENDER(S), EXPORT…
function padIsOutputFolder(name, destKey) {
	var key = padFolderKey(name);

	return key == destKey || /^\d*(SAIDAS?|OUTPUTS?|RENDERS?|EXPORTS?|EXPORTADOS?)$/.test(key);
}

// O arquivo está dentro de uma pasta que não interessa (autosave, OLD, NÃO VALE…)?
function padMigrateInJunk(rel) {
	var parts = rel.split('/');

	for (var i = 0; i < parts.length - 1; i++) {
		if (padIsJunkFolder(parts[i])) return true;
	}

	return false;
}

function padIsFontsFolder(name) {
	return /^\d*(FONTS?|FONTES?)$/.test(padFolderKey(name));
}

// O plano: o que vai para onde. → { root, name, project, ops, stay, conflicts, others, outside, partial, sources, ... }
// ops: [{ from, to (relativo à raiz), type, top, id (o item do After, se usado), first, project (o .aep aberto) }]
// all: soma o que os outros projetos da pasta usam (lido pelo migrateRead*)
// move: as pastas grandes que o designer mandou mover também (as outras ficam como estão: plan.bulk, plan.kept)
function padMigrateBuild(all, move) {
	var mapa = padMapaDeDrives();
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');

	var settings = padLerSecao('coletar');
	var root = new Folder(padColetarRoot(file, settings));
	var rootKey = PAD_CAMINHOS.chave(root.fsName, mapa);
	var used = padMigrateUsed();
	var state = { files: [], deep: [], until: new Date().getTime() + PAD_MIGRATION_MS, partial: false };
	var plan = { root: root.fsName, name: decodeURI(root.name), project: file.fsName, ops: [], stay: 0, conflicts: 0, others: 0, outside: 0, partial: false, settings: settings, all: false, bulk: [], kept: 0, blocked: '', loose: false };

	// a pasta que não pode ser migrada nem é lida (pode ser enorme): o plano volta vazio, com o motivo
	plan.blocked = padMigrateBlocked(root.fsName);
	plan.loose = PAD_CAMINHOS.chave(root.fsName, mapa) == PAD_CAMINHOS.chave(file.parent.fsName, mapa); // o .aep fora de uma pasta de projetos: a raiz é a pasta onde ele está
	if (plan.blocked) return plan;

	var moveSet = {};
	var deepGroup = {};
	var groupCount = {};
	var m;

	for (m = 0; move && m < move.length; m++) moveSet[move[m]] = true;
	var extra = all && padMigrationRead && PAD_CAMINHOS.chave(padMigrationRead.root, mapa) == rootKey ? padMigrationRead.used : null;

	// o que os outros projetos usam (o projeto aberto vem primeiro: os itens dele são os que este After religa agora)
	if (extra) {
		plan.all = true;

		for (var e in extra) {
			if (extra.hasOwnProperty(e) && !used[e]) used[e] = extra[e];
		}
	}
	var taken = {};
	var destSaidas = padMigrateDest(settings, 'saidas');
	var destExt = padMigrateDest(settings, 'externos');
	var saidasKey = padFolderKey(destSaidas.split('/')[0]);
	var extKey = PAD_CAMINHOS.chave(root.fsName + '/' + destExt, mapa);
	var k;

	padMigrateScan(root, '', PAD_MIGRATION_DEPTH, state);

	// as pastas fundas: as de saída e as das pastas que o designer mandou mover são lidas inteiras; as outras marcam
	// a pasta de segundo nível como grande (fica como está)
	var deep = state.deep;

	state.deep = [];
	for (m = 0; m < deep.length; m++) {
		var group = padMigrateGroup(deep[m].rel + '/x');

		if (moveSet[group] || padIsOutputFolder(deep[m].rel.split('/')[0], saidasKey)) padMigrateScan(new Folder(deep[m].path), deep[m].rel, 10 - PAD_MIGRATION_DEPTH, state);
		else deepGroup[group] = true;
	}
	plan.partial = state.partial;

	// os projetos de outros programas (até o fim da leitura): com um, a pasta não é migrada
	var foreign = [];

	for (m = 0; m < state.files.length; m++) {
		if (PAD_FOREIGN_EXT.test(state.files[m].rel)) foreign.push(state.files[m].rel);
	}
	if (foreign.length && !plan.blocked) plan.blocked = 'a pasta tem ' + (foreign.length == 1 ? 'um projeto de outro programa' : foreign.length + ' projetos de outros programas') + ' (' + foreign[0] + (foreign.length > 1 ? '…' : '') + '), e mover os arquivos quebraria ' + (foreign.length == 1 ? 'ele' : 'eles') + '. use o Coletar, que copia o que o projeto do After usa para a pasta nova';

	// os usados que estão na raiz mas fundo demais para a leitura: entram pelo caminho do item do After
	var scanned = {};

	for (m = 0; m < state.files.length; m++) scanned[PAD_CAMINHOS.chave(state.files[m].path, mapa)] = true;

	for (k in used) {
		if (!used.hasOwnProperty(k) || k.indexOf(rootKey) != 0 || scanned[k]) continue;

		var deepRel = padSlash(used[k].path).substring(padSlash(root.fsName).length + 1);

		if (PAD_CAMINHOS.chave(root.fsName + '/' + deepRel, mapa) != k) continue;

		state.files.push({ path: used[k].path, rel: deepRel, top: deepRel.indexOf('/') < 0 ? '' : deepRel.split('/')[0] });
	}

	// os usados que estão fora da raiz: copiados para a pasta do tipo (o original fica onde está). 'top' = '..' é a
	// origem "fora da pasta" no desenho; 'from' é o caminho inteiro
	for (k in used) {
		if (!used.hasOwnProperty(k) || k.indexOf(rootKey) == 0 || padColetarFolderPath(settings, used[k].kind) == null) continue;

		var outName = padSlash(used[k].path).replace(/^.*\//, '');

		plan.ops.push({ from: used[k].path, to: padColetarFolderPath(settings, used[k].kind) + (used[k].seq ? '/' + used[k].seq : '') + '/' + outName, type: used[k].kind, top: '..', id: used[k].id, first: used[k].first, project: false, copy: true });
		plan.outside++;
	}

	for (var i = 0; i < state.files.length; i++) {
		var f = state.files[i];
		var name = f.rel.replace(/^.*\//, '');
		var key = PAD_CAMINHOS.chave(f.path, mapa);
		var u = used[key];
		var op = { from: f.rel, to: '', type: 'externos', top: f.top, id: 0, first: false, project: false };

		// os projetos mantêm a subpasta em que estavam (01 PROJETOS/versoes/x.aep → 01_PROJETOS/versoes/x.aep): só a
		// pasta de cima muda
		var below = f.top == '' ? name : f.rel.split('/').slice(1).join('/');

		if (key == PAD_CAMINHOS.chave(file.fsName, mapa)) {
			op.type = 'projeto';
			op.project = true;
			op.to = padMigrateDest(settings, 'projeto') + '/' + below;
		} else if (padMigrateInJunk(f.rel)) {
			// autosave, OLD, NÃO VALE…: não é do projeto de hoje; vai inteiro para os externos, com o caminho de antes
			op.to = key.indexOf(extKey) == 0 ? f.rel : destExt + '/' + f.rel;
		} else if (PAD_PROJECT_EXT.test(name)) {
			op.type = 'projeto';
			op.other = true;
			op.to = padMigrateDest(settings, 'projeto') + '/' + below;
			plan.others++;
		} else if (u && padColetarFolderPath(settings, u.kind) != null) {
			op.type = u.kind;
			op.id = u.id;
			op.first = u.first;
			op.to = padColetarFolderPath(settings, u.kind) + (u.seq ? '/' + u.seq : '') + '/' + name;
		} else if (f.top != '' && padIsOutputFolder(f.top, saidasKey)) {
			op.type = 'saidas';
			op.to = destSaidas + '/' + f.rel.split('/').slice(1).join('/');
		} else if (PAD_FONT_EXT.test(name) && f.rel.indexOf('/') >= 0 && padIsFontsFolder(f.rel.split('/').slice(-2)[0])) {
			op.type = 'fontes';
			op.to = padMigrateDest(settings, 'fontes') + '/' + name;
		} else {
			if (u) {
				op.id = u.id;
				op.first = u.first;
			}
			// o que já está na pasta dos externos fica onde está; o resto entra nela com o caminho de antes
			op.to = key.indexOf(extKey) == 0 ? f.rel : destExt + '/' + f.rel;
		}

		// já está no lugar
		if (PAD_CAMINHOS.chave(root.fsName + '/' + op.to, mapa) == key) {
			taken[key] = true;
			plan.stay++;
			continue;
		}

		// sem uso e dentro de uma pasta: conta para a pasta de segundo nível (as grandes ficam como estão)
		if (op.type == 'externos' && !op.id && f.top != '') {
			op.bulk = padMigrateGroup(f.rel);
			groupCount[op.bulk] = (groupCount[op.bulk] || 0) + 1;
		}

		plan.ops.push(op);
	}

	// as pastas grandes (muitos arquivos sem uso, ou fundas demais): ficam como estão, a não ser as que o designer
	// mandou mover
	var heavy = {};
	var kept = [];

	for (k in deepGroup) {
		if (deepGroup.hasOwnProperty(k) && !groupCount[k]) groupCount[k] = 0;
	}

	for (k in groupCount) {
		if (!groupCount.hasOwnProperty(k) || (groupCount[k] <= PAD_MIGRATION_BULK && !deepGroup[k])) continue;

		heavy[k] = true;
		plan.bulk.push({ path: k, count: groupCount[k], deep: !!deepGroup[k], keep: !moveSet[k] });
	}

	for (m = 0; m < plan.ops.length; m++) {
		if (plan.ops[m].bulk && heavy[plan.ops[m].bulk] && !moveSet[plan.ops[m].bulk]) plan.kept++;
		else kept.push(plan.ops[m]);
	}
	plan.ops = kept;

	// nomes repetidos no destino (dois arquivos com o mesmo nome, ou um que já existe lá): o segundo ganha _2, _3…
	for (var o = 0; o < plan.ops.length; o++) {
		var to = plan.ops[o].to;
		var n = 1;

		while (taken[PAD_CAMINHOS.chave(root.fsName + '/' + to, mapa)] || new File(root.fsName + '/' + to).exists) {
			n++;
			to = plan.ops[o].to.replace(/(\.[^.\/]+)?$/, '_' + n + '$1');
		}

		if (n > 1) {
			plan.ops[o].to = to;
			plan.conflicts++;
		}
		taken[PAD_CAMINHOS.chave(root.fsName + '/' + to, mapa)] = true;
	}

	// a pasta de destino de cada arquivo no desenho (a mais funda da árvore que o contém, ou a primeira parte do
	// caminho) e os arquivos de uma mesma faixa juntos, na ordem das faixas: a janela enche uma faixa por vez
	var tree = padStructureFolders(settings);
	var inTree = {};
	var order = [];
	var groups = {};

	for (m = 0; m < tree.length; m++) inTree[tree[m].path] = true;

	for (o = 0; o < plan.ops.length; o++) {
		var parts = plan.ops[o].to.split('/');
		var dest = '';

		for (var p = parts.length - 1; p >= 1 && dest == ''; p--) {
			if (inTree[parts.slice(0, p).join('/')]) dest = parts.slice(0, p).join('/');
		}
		plan.ops[o].dest = dest == '' ? parts[0] : dest;

		var lk = plan.ops[o].top + '>' + plan.ops[o].dest + '>' + plan.ops[o].type;

		if (!groups[lk]) {
			groups[lk] = [];
			order.push(lk);
		}
		groups[lk].push(plan.ops[o]);
	}

	plan.ops = [];
	for (o = 0; o < order.length; o++) plan.ops = plan.ops.concat(groups[order[o]]);

	return plan;
}

// O plano para o desenho da janela: as pastas de hoje, a estrutura nova e os fluxos entre elas.
// → { root, name, total, stay, conflicts, others, outside, partial, undo (há um registro para desfazer),
//     sources: [{ name ('' = soltos na raiz), count }], dests: [{ path, depth, type, count, extra (fora da árvore) }],
//     links: [{ from, to, type, count, names (os primeiros arquivos) }],
//     bulk: [{ path, count, deep (tem pastas que nem foram lidas), keep }] (as pastas grandes), kept (quantos ficam) }
// a: { all } (com o uso dos outros projetos, já lido), { move } (as pastas grandes para mover também)
PADX.migratePlan = function (a) {
	var plan = padMigrateBuild(a && a.all, a && a.move);
	var folders = padStructureFolders(plan.settings);
	var hasLog = new File(plan.root + '/' + PAD_MIGRATION_LOG).exists;
	var journal = hasLog ? null : padJournalRead(plan.root);
	// undo: há o que desfazer (o registro, ou o diário de uma migração que parou no meio: interrupted, com quantos
	// arquivos já tinham sido movidos); blocked: o motivo de a pasta não poder ser migrada; loose: o .aep está solto
	var res = { root: padDisplayPath(plan.root), name: plan.name, total: plan.ops.length, stay: plan.stay, conflicts: plan.conflicts, others: plan.others, outside: plan.outside, partial: plan.partial, all: plan.all, bulk: plan.bulk, kept: plan.kept, undo: hasLog || !!journal, interrupted: !!journal, interruptedCount: journal ? journal.moves.length + journal.copies.length : 0, blocked: plan.blocked, loose: plan.loose, sources: [], dests: [], links: [] };
	var srcIndex = {};
	var dstIndex = {};
	var linkIndex = {};
	var i;

	for (i = 0; i < folders.length; i++) {
		dstIndex[folders[i].path] = res.dests.length;
		res.dests.push({ path: folders[i].path, depth: folders[i].depth, type: '', count: 0, extra: false });
	}

	// o tipo de cada pasta da árvore (a cor dela no desenho)
	for (i = 0; i < plan.settings.folders.length; i++) {
		var cf = plan.settings.folders[i];
		var at = dstIndex[padColetarPathOf(plan.settings, cf)];

		if (at != null && cf.contents.length) res.dests[at].type = cf.contents[0];
	}

	for (i = 0; i < plan.ops.length; i++) {
		var op = plan.ops[i];
		var dest = op.dest;

		// fora da árvore de configuração: a pasta entra no desenho
		if (dstIndex[dest] == null) {
			dstIndex[dest] = res.dests.length;
			res.dests.push({ path: dest, depth: 0, type: op.type, count: 0, extra: true });
		}

		if (srcIndex[op.top] == null) {
			srcIndex[op.top] = res.sources.length;
			res.sources.push({ name: op.top, count: 0 });
		}

		res.sources[srcIndex[op.top]].count++;
		res.dests[dstIndex[dest]].count++;
		if (res.dests[dstIndex[dest]].type == '') res.dests[dstIndex[dest]].type = op.type;

		var lk = op.top + '>' + dest + '>' + op.type;

		if (linkIndex[lk] == null) {
			linkIndex[lk] = res.links.length;
			res.links.push({ from: op.top, to: dest, type: op.type, count: 0, names: [] });
		}
		res.links[linkIndex[lk]].count++;
		// os primeiros 15 nomes de cada faixa (só o nome, com a extensão), para a dica do número dizer quais são
		if (res.links[linkIndex[lk]].names.length < 15) res.links[linkIndex[lk]].names.push(padSlash(op.from).replace(/^.*\//, ''));
	}

	// as pastas, por nome; os soltos na raiz e os de fora da pasta ('..') por último
	res.sources.sort(function (a, b) {
		if (a.name == '..') return 1;
		if (b.name == '..') return -1;
		if (a.name == '') return 1;
		if (b.name == '') return -1;
		if (a.name < b.name) return -1;
		if (a.name > b.name) return 1;
		return 0;
	});

	return res;
};

// Move um arquivo: pelo sistema (na mesma unidade é só trocar o nome: instantâneo, mesmo com vídeo grande); se não
// der, copia, confere o tamanho e apaga o original. → true se o arquivo está no lugar novo e saiu do antigo
function padMoveFile(from, to) {
	var src = new File(from);
	var dst = new File(to);

	if (!src.exists || dst.exists) return false;

	padEnsureFolder(dst.parent.fsName);

	try {
		system.callSystem(appOs == 'Win'
			? 'cmd.exe /c move /Y "' + src.fsName.replace(/"/g, '') + '" "' + dst.fsName.replace(/"/g, '') + '" 2>&1'
			: 'mv -n ' + psShellQuote(src.fsName) + ' ' + psShellQuote(dst.fsName) + ' 2>&1');
	} catch (err) { }

	src = new File(from);
	dst = new File(to);

	if (dst.exists && !src.exists) return true;
	if (dst.exists) return false; // os dois existem: algo no meio do caminho; não apaga nada

	var size = src.length;

	if (!src.copy(dst.fsName)) return false;

	dst = new File(to);
	if (!dst.exists || dst.length != size) return false;

	return src.remove();
}

// Apaga a pasta se ela ficou vazia (e as de dentro, antes); o lixo do sistema (.DS_Store, Thumbs.db) não conta.
// → quantas pastas saíram
function padRemoveEmpty(folder) {
	var list = [];
	var removed = 0;
	var left = 0;
	var i;

	if (!folder.exists) return 0;

	try {
		list = folder.getFiles() || [];
	} catch (err) {
		return 0;
	}

	for (i = 0; i < list.length; i++) {
		var name = decodeURI(list[i].name);

		if (list[i] instanceof Folder) {
			removed += padRemoveEmpty(list[i]);
			if (new Folder(list[i].fsName).exists) left++;
		} else if (!/^(\.DS_Store|\._.*|Thumbs\.db|desktop\.ini)$/i.test(name)) left++;
	}

	if (left > 0) return removed;

	for (i = 0; i < list.length; i++) {
		if (list[i] instanceof File) {
			try {
				list[i].remove();
			} catch (err) { }
		}
	}

	try {
		if (folder.remove()) removed++;
	} catch (err) { }

	return removed;
}

// Religa os itens do After que apontavam para 'fromKey → to' (o mapa { chave do caminho antigo: caminho novo }).
// → quantos itens
function padMigrateReligar(map) {
	var mapa = padMapaDeDrives();
	var count = 0;

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem)) continue;

		var path = padFootagePath(item);
		var to = path ? map[PAD_CAMINHOS.chave(path, mapa)] : null;

		if (!to) continue;

		var file = new File(to);

		if (!file.exists) continue;

		try {
			if (padPathKind(item, path) == 'sequencias') padReplaceSequence(item, file);
			else item.replace(file);
			count++;
		} catch (err) { }
	}

	return count;
}

// A fila de render: os outputs que apontam para uma pasta que mudou passam a apontar para a nova.
// prefixes: [{ from (chave da pasta antiga), fromPath, toPath }] → [[de, para]] do que mudou
function padMigrateQueue(prefixes) {
	var mapa = padMapaDeDrives();
	var changed = [];

	for (var i = 1; i <= app.project.renderQueue.numItems; i++) {
		var rq = app.project.renderQueue.item(i);

		for (var m = 1; m <= rq.numOutputModules; m++) {
			try {
				var om = rq.outputModule(m);
				var path = om.file ? om.file.fsName : '';
				var key = path ? PAD_CAMINHOS.chave(path, mapa) : '';

				for (var p = 0; p < prefixes.length; p++) {
					if (key.indexOf(prefixes[p].from) != 0) continue;

					var rest = padSlash(path).substring(padSlash(prefixes[p].fromPath).length);
					var next = prefixes[p].toPath + rest;

					om.file = new File(next);
					changed.push([path, next]);
					break;
				}
			} catch (err) { }
		}
	}

	return changed;
}

/* ---------------------------------------------------------------
   todos os projetos da pasta: a leitura do que cada um usa
   --------------------------------------------------------------- */

// Fecha o projeto aberto sem salvar e sem perguntar.
function padMigrateClose() {
	try {
		app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
	} catch (err) { }
}

// Abre um projeto sem os avisos do After Effects (arquivos faltando, fontes…). → true se abriu
function padMigrateOpen(path) {
	var mapa = padMapaDeDrives();
	var ok = false;

	try {
		app.beginSuppressDialogs();
	} catch (err) { }

	try {
		app.open(new File(path));
		ok = !!app.project.file && PAD_CAMINHOS.chave(app.project.file.fsName, mapa) == PAD_CAMINHOS.chave(path, mapa);
	} catch (err) { }

	try {
		app.endSuppressDialogs(false);
	} catch (err) { }

	return ok;
}

// Começa a leitura: os outros projetos da pasta (os de autosave e OLD ficam de fora). → { total }
PADX.migrateReadBegin = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');
	if (app.project.dirty) throw new Error('#PAD_109 - migrar todos os projetos: salve o projeto aberto antes (a migração fecha e abre cada projeto da pasta).');

	var plan = padMigrateBuild(false);
	var list = [];

	for (var i = 0; i < plan.ops.length; i++) {
		if (plan.ops[i].other) list.push(plan.root + '/' + plan.ops[i].from);
	}

	padMigrationRead = { root: plan.root, origin: file.fsName, list: list, at: 0, used: {}, failed: [] };

	return { total: list.length };
};

// Lê um projeto: abre, anota o que ele usa e fecha sem salvar. → { done, total, failed }
PADX.migrateReadStep = function () {
	var read = padMigrationRead;

	if (!read) throw new Error('#PAD_107 - migrar: a leitura dos projetos não foi começada.');

	if (read.at < read.list.length) {
		var path = read.list[read.at++];

		if (padMigrateOpen(path)) {
			var used = padMigrateUsed();

			for (var k in used) {
				if (used.hasOwnProperty(k) && !read.used[k]) read.used[k] = { id: 0, kind: used[k].kind, seq: used[k].seq, first: used[k].first };
			}
		} else read.failed.push(decodeURI(new File(path).name));

		padMigrateClose();
	}

	return { done: read.at, total: read.list.length, failed: read.failed.length };
};

// Termina a leitura: volta ao projeto de antes. → { failed: [nome] } (os que não abriram: versão mais nova, corrompido…)
PADX.migrateReadEnd = function () {
	var mapa = padMapaDeDrives();
	var read = padMigrationRead;

	if (!read) throw new Error('#PAD_107 - migrar: a leitura dos projetos não foi começada.');

	if (!app.project.file || PAD_CAMINHOS.chave(app.project.file.fsName, mapa) != PAD_CAMINHOS.chave(read.origin, mapa)) {
		padMigrateClose();
		padMigrateOpen(read.origin);
	}

	return { failed: read.failed };
};

// Começa: refaz o plano (a pasta pode ter mudado desde o desenho) e cria as pastas da estrutura. → { total }
// a: { all } (com os outros projetos: o uso deles já foi lido), { move } (as pastas grandes para mover também)
PADX.migrateBegin = function (a) {
	var plan = padMigrateBuild(a && a.all, a && a.move);

	if (plan.partial) throw new Error('#PAD_105 - migrar: a pasta é grande demais para ler de uma vez (mais de ' + PAD_MIGRATION_FILES + ' arquivos ou muito lenta). nada foi movido.');
	if (plan.blocked) throw new Error('#PAD_111 - migrar: ' + plan.blocked + '. nada foi movido.');
	if (new File(plan.root + '/' + PAD_MIGRATION_LOG).exists) throw new Error('#PAD_106 - migrar: esta pasta já foi migrada (há um registro nela). desfaça a migração antes de migrar de novo.');
	if (new File(plan.root + '/' + PAD_MIGRATION_JOURNAL).exists) throw new Error('#PAD_106 - migrar: uma migração desta pasta parou no meio (há um registro em andamento nela). desfaça antes de migrar de novo.');
	// o diário primeiro: sem conseguir gravar o registro, nada é movido (não haveria como desfazer)
	if (!padJournalAdd(plan.root, [['v', 1, new Date().getTime()]])) throw new Error('#PAD_110 - migrar: não foi possível gravar o registro na pasta do projeto (sem permissão de escrita?). nada foi movido.');

	var folders = padStructureFolders(plan.settings);

	for (var i = 0; i < folders.length; i++) padEnsureFolder(plan.root + '/' + folders[i].path);

	plan.at = 0;
	plan.moved = [];
	plan.failed = [];
	padMigration = plan;

	return { total: plan.ops.length };
};

// Move um lote. a: { count } → { done, total, failed }
PADX.migrateStep = function (a) {
	var plan = padMigration;

	if (!plan) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	var end = Math.min(plan.ops.length, plan.at + Math.max(1, (a && a.count) || 10));
	var lines = [];

	for (; plan.at < end; plan.at++) {
		var op = plan.ops[plan.at];

		if (op.project) continue; // o .aep aberto: o After salva no lugar novo, no fim

		if (op.copy) {
			// de fora da pasta: copia (confere o tamanho); o original fica
			var src = new File(op.from);
			var dst = new File(plan.root + '/' + op.to);

			padEnsureFolder(dst.parent.fsName);
			if (src.exists && !dst.exists && src.copy(dst.fsName) && new File(dst.fsName).length == src.length) {
				plan.moved.push(op);
				lines.push(['c', padSlash(op.from), op.to]);
			} else plan.failed.push(padSlash(op.from).replace(/^.*\//, ''));
			continue;
		}

		if (padMoveFile(plan.root + '/' + op.from, plan.root + '/' + op.to)) {
			plan.moved.push(op);
			lines.push(['m', op.from, op.to]);
		} else plan.failed.push(op.from);
	}

	// o lote vai para o diário antes de a chamada voltar: o que foi movido até aqui sempre tem como voltar. sem
	// conseguir gravar (a rede caiu?), a migração para aqui, com o que o diário já tem
	if (lines.length && !padJournalAdd(plan.root, lines)) throw new Error('#PAD_110 - migrar: o registro parou de gravar no meio (a rede caiu?). a migração parou: abra a migração de novo e desfaça para voltar o que foi movido.');

	return { done: plan.at, total: plan.ops.length, failed: plan.failed.length };
};

// Termina: religa, salva o .aep no lugar novo, aponta a fila de render, apaga as pastas vazias e grava o registro.
// → { moved, failed: [nome], religados, folders (apagadas), queue, project, others }
// com todos os projetos (o plano com all), as pastas vazias e o registro ficam para o migrateOthersEnd: 'others' diz
// quantos projetos falta religar
PADX.migrateEnd = function () {
	var mapa = padMapaDeDrives();
	var plan = padMigration;

	if (!plan) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	padMigration = null;

	var map = {};
	var tops = {};
	var prefixes = [];
	var log = { version: 1, date: new Date().getTime(), project: null, moves: [], copies: [], queue: [], backups: [] };
	var res = { moved: plan.moved.length, failed: plan.failed, religados: 0, folders: 0, queue: 0, project: '', others: 0 };
	var others = [];
	var destSaidas = padMigrateDest(plan.settings, 'saidas');
	var saidasKey = padFolderKey(destSaidas.split('/')[0]);
	var i;

	for (i = 0; i < plan.moved.length; i++) {
		var op = plan.moved[i];

		// copiado de fora: o registro guarda o caminho inteiro do original (o desfazer religa e apaga a cópia)
		if (op.copy) {
			log.copies.push([padSlash(op.from), op.to]);
			map[PAD_CAMINHOS.chave(op.from, mapa)] = plan.root + '/' + op.to;
			continue;
		}

		log.moves.push([op.from, op.to]);
		map[PAD_CAMINHOS.chave(plan.root + '/' + op.from, mapa)] = plan.root + '/' + op.to;
		if (op.top != '') tops[op.top] = true;
		if (op.other) others.push(op);
	}

	padUndoBegin('PADEIRO - migrar a pasta do projeto');

	try {
		res.religados = padMigrateReligar(map);

		// as pastas de saída antigas → a nova
		for (var top in tops) {
			if (!tops.hasOwnProperty(top) || !padIsOutputFolder(top, saidasKey) || padFolderKey(top) == padFolderKey(destSaidas)) continue;
			prefixes.push({ from: PAD_CAMINHOS.chave(plan.root + '/' + top, mapa), fromPath: plan.root + '/' + top, toPath: plan.root + '/' + destSaidas });
		}

		var changed = padMigrateQueue(prefixes);

		for (i = 0; i < changed.length; i++) log.queue.push([padSlash(changed[i][0]), padSlash(changed[i][1])]);
		res.queue = changed.length;
	} finally {
		padUndoEnd();
	}

	// o .aep aberto: salva no lugar novo e, salvo, tira o antigo
	for (i = 0; i < plan.ops.length; i++) {
		if (!plan.ops[i].project) continue;

		var old = new File(plan.root + '/' + plan.ops[i].from);
		var next = new File(plan.root + '/' + plan.ops[i].to);

		padEnsureFolder(next.parent.fsName);
		app.project.save(next);

		if (new File(next.fsName).exists && PAD_CAMINHOS.chave(old.fsName, mapa) != PAD_CAMINHOS.chave(next.fsName, mapa)) {
			try {
				old.remove();
			} catch (err) { }
			log.project = [plan.ops[i].from, plan.ops[i].to];
			res.project = padDisplayPath(next.fsName);
			padJournalAdd(plan.root, [['p', plan.ops[i].from, plan.ops[i].to]]);
		}
	}

	if (log.queue.length) {
		var qlines = [];

		for (i = 0; i < log.queue.length; i++) qlines.push(['q', log.queue[i][0], log.queue[i][1]]);
		padJournalAdd(plan.root, qlines);
	}

	if (!res.project) app.project.save();

	// com todos os projetos: falta religar cada um dos outros
	if (plan.all && others.length) {
		padMigrationRest = { plan: plan, log: log, res: res, map: map, tops: tops, prefixes: prefixes, list: others, at: 0, done: 0, failed: [], origin: app.project.file.fsName };
		res.others = others.length;

		return res;
	}

	padMigrateFinish(plan, log, tops, res);

	return res;
};

// O fim de tudo: as pastas antigas que ficaram vazias saem e o registro é gravado.
function padMigrateFinish(plan, log, tops, res) {
	// o registro primeiro (o diário só sai com ele gravado); as pastas vazias, depois
	saveTextFile(JSON.stringify(log), plan.root + '/' + PAD_MIGRATION_LOG);

	if (new File(plan.root + '/' + PAD_MIGRATION_LOG).exists) {
		try {
			new File(plan.root + '/' + PAD_MIGRATION_JOURNAL).remove();
		} catch (err) { }
	}

	for (var t in tops) {
		if (tops.hasOwnProperty(t)) res.folders += padRemoveEmpty(new Folder(plan.root + '/' + t));
	}
}

// Religa um dos outros projetos (já no lugar novo): guarda o original, abre, religa os itens e a fila de render,
// salva e fecha. → { done, total, failed }
PADX.migrateOthersStep = function () {
	var rest = padMigrationRest;

	if (!rest) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	if (rest.at < rest.list.length) {
		var op = rest.list[rest.at++];
		var path = rest.plan.root + '/' + op.to;
		var backup = padMigrateDest(rest.plan.settings, 'externos') + '/' + PAD_MIGRATION_BACKUP + '/' + op.from;
		var saved = false;

		// o original, como estava (o After salva por cima: de uma versão mais velha, ele sai convertido)
		padEnsureFolder(new File(rest.plan.root + '/' + backup).parent.fsName);

		if (new File(path).copy(rest.plan.root + '/' + backup)) {
			if (padMigrateOpen(path)) {
				try {
					padMigrateReligar(rest.map);
					padMigrateQueue(rest.prefixes);
					app.project.save();
					saved = true;
				} catch (err) { }
			}

			padMigrateClose();
		}

		if (saved) {
			rest.log.backups.push([backup, op.to]);
			padJournalAdd(rest.plan.root, [['b', backup, op.to]]);
			rest.done++;
		} else {
			// não abriu (versão mais nova, corrompido): fica movido, sem religar, e a cópia não é precisa
			try {
				new File(rest.plan.root + '/' + backup).remove();
			} catch (err) { }
			rest.failed.push(op.to.replace(/^.*\//, ''));
		}
	}

	return { done: rest.at, total: rest.list.length, failed: rest.failed.length };
};

// Termina com todos os projetos: volta ao de antes, apaga as pastas vazias e grava o registro.
// → { projects (religados), failed: [nome], folders }
PADX.migrateOthersEnd = function () {
	var mapa = padMapaDeDrives();
	var rest = padMigrationRest;

	if (!rest) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	padMigrationRest = null;
	padMigrationRead = null;

	if (!app.project.file || PAD_CAMINHOS.chave(app.project.file.fsName, mapa) != PAD_CAMINHOS.chave(rest.origin, mapa)) {
		padMigrateClose();
		padMigrateOpen(rest.origin);
	}

	padMigrateFinish(rest.plan, rest.log, rest.tops, rest.res);

	return { projects: rest.done, failed: rest.failed, folders: rest.res.folders };
};

// A pasta do projeto aberto tem uma migração parada no meio (o diário) ou já feita (o registro)? leve: só confere
// os dois arquivos. → { interrupted, undo }
PADX.migrateState = function () {
	var file = app.project.file;

	if (!file) return { interrupted: false, undo: false };

	var root = new Folder(padColetarRoot(file, padLerSecao('coletar'))).fsName;
	var hasLog = new File(root + '/' + PAD_MIGRATION_LOG).exists;
	var hasJournal = new File(root + '/' + PAD_MIGRATION_JOURNAL).exists;

	return { interrupted: hasJournal && !hasLog, undo: hasLog || hasJournal };
};

// Desfaz a última migração da pasta do projeto aberto, pelo registro: os arquivos voltam, os itens são religados,
// o .aep volta para o lugar de antes e a fila de render também. → { restored, failed: [nome], religados,
// newer: [nome] (outros projetos salvos de novo depois da migração: ficam como estão, sem o original por cima) }
PADX.migrateUndo = function () {
	var mapa = padMapaDeDrives();
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');

	var settings = padLerSecao('coletar');
	var root = new Folder(padColetarRoot(file, settings)).fsName;
	var logFile = new File(root + '/' + PAD_MIGRATION_LOG);

	var journalFile = new File(root + '/' + PAD_MIGRATION_JOURNAL);
	// o registro ou, se a migração parou no meio, o diário (o que foi movido até ali)
	var log = logFile.exists ? JSON.parse(readFileContent(logFile)) : padJournalRead(root);

	if (!log) throw new Error('#PAD_108 - migrar: não há um registro de migração nesta pasta para desfazer.');

	var res = { restored: 0, failed: [], religados: 0, newer: [] };
	var map = {};
	var dirs = {};
	var i;

	for (i = log.moves.length - 1; i >= 0; i--) {
		var from = root + '/' + log.moves[i][1];
		var to = root + '/' + log.moves[i][0];

		if (padMoveFile(from, to)) {
			res.restored++;
			map[PAD_CAMINHOS.chave(from, mapa)] = to;
			dirs[log.moves[i][1].split('/')[0]] = true;
		} else res.failed.push(log.moves[i][1]);
	}

	// os copiados de fora da pasta: os itens voltam a apontar para o original (se ele ainda existe) e a cópia sai
	var copies = [];

	for (i = 0; i < (log.copies || []).length; i++) {
		if (!new File(log.copies[i][0]).exists) continue; // o original sumiu: a cópia fica, e o item com ela

		map[PAD_CAMINHOS.chave(root + '/' + log.copies[i][1], mapa)] = log.copies[i][0];
		copies.push(root + '/' + log.copies[i][1]);
		dirs[log.copies[i][1].split('/')[0]] = true;
	}

	// os outros projetos: o original de cada um (guardado antes de religar) volta para o lugar de antes, por cima
	// do religado
	var backTo = {};

	for (i = 0; i < log.moves.length; i++) backTo[log.moves[i][1]] = log.moves[i][0];

	for (i = 0; i < (log.backups || []).length; i++) {
		var original = new File(root + '/' + log.backups[i][0]);
		var place = backTo[log.backups[i][1]] ? root + '/' + backTo[log.backups[i][1]] : '';

		if (!place || !original.exists) continue;

		// o projeto religado foi salvo de novo depois da migração (alguém trabalhou nele): não passa por cima. ele
		// volta para o lugar de antes como está, e o original fica guardado onde estava (nos externos)
		var religados = new File(place);

		if (religados.exists && log.date && religados.modified && religados.modified.getTime() > log.date + 10 * 60 * 1000) {
			res.newer.push(decodeURI(religados.name));
			continue;
		}

		try {
			new File(place).remove();
		} catch (err) { }

		padMoveFile(original.fsName, place);
		dirs[log.backups[i][0].split('/')[0]] = true;
	}

	padUndoBegin('PADEIRO - desfazer a migração');

	try {
		res.religados = padMigrateReligar(map);

		for (i = 0; i < (log.queue || []).length; i++) {
			for (var q = 1; q <= app.project.renderQueue.numItems; q++) {
				var rq = app.project.renderQueue.item(q);

				for (var m = 1; m <= rq.numOutputModules; m++) {
					try {
						var om = rq.outputModule(m);

						if (om.file && PAD_CAMINHOS.chave(om.file.fsName, mapa) == PAD_CAMINHOS.chave(log.queue[i][1], mapa)) om.file = new File(log.queue[i][0]);
					} catch (err) { }
				}
			}
		}
	} finally {
		padUndoEnd();
	}

	for (i = 0; i < copies.length; i++) {
		try {
			new File(copies[i]).remove();
			res.restored++;
		} catch (err) { }
	}

	if (log.project) {
		var back = new File(root + '/' + log.project[0]);
		var cur = new File(root + '/' + log.project[1]);

		padEnsureFolder(back.parent.fsName);
		app.project.save(back);

		if (new File(back.fsName).exists) {
			try {
				cur.remove();
			} catch (err) { }
		}
	} else app.project.save();

	// as pastas que a migração encheu e ficaram vazias saem (as da estrutura, o coletar cria de novo quando precisar)
	for (var d in dirs) {
		if (dirs.hasOwnProperty(d)) padRemoveEmpty(new Folder(root + '/' + d));
	}

	if (!res.failed.length) {
		try {
			logFile.remove();
		} catch (err) { }
		try {
			journalFile.remove();
		} catch (err) { }
	}

	return res;
};
