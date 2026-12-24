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
  PADX.migrateUndo()   → (desfazer-a-migracao.jsx) desfaz pelo registro (ou, parada no meio, pelo diário: PAD_MIGRATION_JOURNAL)
  PADX.migrateState()  → (desfazer-a-migracao.jsx) { interrupted, undo }: há uma migração parada no meio / um registro, na pasta do projeto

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

var PAD_MIGRATION_MS = 15000; // o tempo máximo da leitura da pasta
var PAD_MIGRATION_FILES = 30000; // e o máximo de arquivos
var PAD_MIGRATION_DEPTH = 3; // até quantas pastas para dentro a leitura vai (as de saída e as que o designer manda mover, inteiras)
var PAD_MIGRATION_BULK = 100; // mais arquivos sem uso do que isto numa pasta: é um banco, fica como está
// os projetos de outros programas: com um deles entre os arquivos que seriam movidos, a pasta não é migrada (o padeiro
// só religa os projetos do After; o Cinema 4D, o Max, o Premiere… perderiam os arquivos). o caminho é o Coletar, que copia
var PAD_FOREIGN_EXT = /\.(c4d|max|blend|ma|mb|hip|hiplc|hipnc|prproj|nk|drp|spp|sbs|ztl|zpr|uproject|indd)$/i;

var PAD_MIGRATION_BACKUP = '_originais_migracao'; // os .aep como eram antes de religar (dentro dos externos)

// o diário: o registro EM ANDAMENTO, gravado a cada lote (uma linha por arquivo movido). se a migração parar no
// meio (a janela fechada, o After travou, a rede caiu, o .aep não salvou), o que já foi movido está nele e o
// desfazer leva de volta. no fim, vira o registro (PAD_MIGRATION_LOG) e o diário sai
var PAD_MIGRATION_JOURNAL = '_migracao_padeiro.andamento';

// os arquivos do registro na raiz da pasta, com as sobras de uma gravação que parou no meio (padGravarTrocando) e os
// estragados que o desfazer guardou (padUndoEstragado)
var PAD_MIGRATION_OWN = /^_migracao_padeiro\.(json|andamento|(troca|novo)-[\d\-]+\.(json|andamento)|estragado-\d+\.(json|andamento))$/i;

// 'X = X || null': o host recarregado no meio (o código mudou na rede) não perde a migração em andamento
var padMigration = padMigration || null; // o plano da migração em andamento: { root, ops, done, failed, guarda, ... }
var padMigrationRead = padMigrationRead || null; // a leitura dos outros projetos: { root, origin, list, at, used, failed, guarda }
var padMigrationRest = padMigrationRest || null; // o que falta depois de mover, com todos os projetos: { plan, log, res, map, guarda, ... }

// Acrescenta linhas ao diário, cada uma um array em JSON, ANTES de fazer o que ela diz (o After pode cair entre as
// duas coisas; o desfazer confere no disco o que chegou a acontecer):
//   ['v', versão, 1, data]                       o começo (o 1: PAD_MIGRATION_DATA_DE_ANTES)
//   ['a', projeto, tamanho, data]                outro .aep que já estava no lugar, com a marca; ['a'], o fim da lista
//   ['m', de, para]                              movido
//   ['f', de, para]                              copiado de fora; de novo, com a marca da cópia e a do original, depois
//   ['o', de, para, tamanho, data]               o .aep aberto, com a marca do que está no lugar de antes
//   ['q', de, para]                              output da fila
//   ['b', original guardado, projeto, 0, 0]      outro projeto; de novo, com a marca dele, depois de religar e salvar
//   ['x']                                        nada: o desfazer confere o diário antes de apagar (padUndoJournalIgual)
// a marca (padFileMark: tamanho e data) diz depois se alguém mexeu no arquivo. → true se gravou
// o 'c' e o 'p' eram o 'f' e o 'o' do padeiro de antes, e o desfazer dele APAGA o que está neles sem olhar se mudou: por
// isso as letras novas, que ele pula (o mesmo no registro: padMigrationGravar)
function padJournalAdd(root, lines) {
	var file = padLiteralFile(root + '/' + PAD_MIGRATION_JOURNAL);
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

// A equipe convive com duas versões do padeiro, e a de antes também desfaz o que esta migrou. o desfazer dela apaga, sem
// conferir: as cópias (copies), o .aep do lugar novo (project, mesmo quando é o lugar de antes) e o religado dos outros
// projetos que não foi salvo depois de 'date' + 10 min (backups). então o registro leva as cópias e o projeto em chaves
// que ela não conhece (deFora, aberto), e a data verdadeira em 'data': com a 'date' de 1970, todo religado é 'salvo
// depois', e fica. ela volta os arquivos e a fila; o que apagaria fica na pasta
var PAD_MIGRATION_DATA_DE_ANTES = 1;

// Grava o registro da migração (log: como o padMigrationLog devolve). → true se gravou
function padMigrationGravar(root, log) {
	var out = { version: 1, date: PAD_MIGRATION_DATA_DE_ANTES, data: log.date, aberto: log.project, moves: log.moves, deFora: log.copies, queue: log.queue, backups: log.backups, aeps: log.aeps, parcial: log.partial };

	return padGravarAcessorio(root + '/' + PAD_MIGRATION_LOG, out, '', true);
}

// Começa o diário: ele aparece na pasta já com as primeiras linhas (o After caindo no meio não deixa um diário vazio, que
// o desfazer não saberia separar de um que a rede não leu). → true se gravou
function padJournalCriar(root, lines) {
	var text = '';

	for (var i = 0; i < lines.length; i++) text += JSON.stringify(lines[i]) + '\n';

	try {
		padGravarTrocando(root + '/' + PAD_MIGRATION_JOURNAL, text);
	} catch (err) {
		return false;
	}

	return true;
}

// Põe na lista a linha do diário: a repetida (o mesmo arquivo, agora com a marca) troca a de antes. key: a posição do
// que não se repete
function padJournalPut(list, row, key, at) {
	var id = row[key];

	if (at.hasOwnProperty(id)) list[at[id]] = row;
	else {
		at[id] = list.length;
		list.push(row);
	}
}

// O registro (ou o diário) que está na pasta e não veio inteiro: seguir com o que veio apagaria ele, e o que falta não
// teria mais como voltar
function padMigrationIlegivel(name) {
	return new Error('#PAD_108 - migrar: o registro para desfazer (' + name + ') está na pasta, mas não pôde ser lido inteiro (a rede caiu?). nada foi mexido: tente desfazer de novo daqui a pouco.');
}

// Lê o diário como um registro (padJournalParse) | null (não há). lança se ele não veio inteiro ou não tem o que desfazer
function padJournalRead(root) {
	var file = padLiteralFile(root + '/' + PAD_MIGRATION_JOURNAL);

	if (!file.exists) return null;

	var text = padLerInteiro(file.fsName);
	var log = padJournalParse(text);

	if (!log) throw padMigrationIlegivel(PAD_MIGRATION_JOURNAL);
	log.text = text; // o que foi lido: o desfazer confere antes de apagar (padUndoJournalIgual)

	return log;
}

// O texto do diário (inteiro: padLerInteiro) → { version, date, project, moves, copies, queue, backups, journal: true,
// partial } | null (nenhuma linha que sirva). partial: sem a linha do começo ('v'). outro computador desfez enquanto este
// migrava, e o diário nasceu de novo no meio: o que ele diz é bom, mas a data e a lista dos outros projetos não estão nele
function padJournalParse(text) {
	var log = { version: 1, date: 0, project: null, moves: [], copies: [], queue: [], backups: [], journal: true };
	var lines = String(text || '').split(/\r\n|\r|\n/);
	var begun = false;
	var copyAt = {};
	var backupAt = {};

	for (var i = 0; i < lines.length; i++) {
		if (!lines[i]) continue;

		var row;

		try {
			row = JSON.parse(lines[i]);
		} catch (err) {
			continue; // uma linha cortada (parou no meio da gravação): o arquivo dela não chegou a ser movido
		}

		if (row[0] == 'v') {
			begun = true;
			log.date = row[3] || row[2];
		} else if (row[0] == 'a') {
			if (!log.aeps) log.aeps = [];
			if (row.length > 1) log.aeps.push(row.slice(1));
		} else if (row[0] == 'm') log.moves.push([row[1], row[2]]);
		else if (row[0] == 'f' || row[0] == 'c') padJournalPut(log.copies, row.slice(1), 1, copyAt);
		else if (row[0] == 'o' || row[0] == 'p') log.project = row.slice(1);
		else if (row[0] == 'q') log.queue.push([row[1], row[2]]);
		else if (row[0] == 'b') padJournalPut(log.backups, row.slice(1), 0, backupAt);
	}

	if (!begun && !log.moves.length && !log.copies.length && !log.backups.length) return null;
	log.partial = !begun;

	return log;
}

// O texto do registro → o registro, com os nomes daqui (date, project, copies) | null (não é um registro inteiro)
function padMigrationParse(text) {
	var log = null;

	try {
		log = JSON.parse(text);
	} catch (err) { }

	if (!log || !log.moves) return null;

	log.date = log.data || log.date;
	log.project = log.aberto || log.project;
	log.copies = log.deFora || log.copies;
	log.partial = log.parcial;

	return log;
}

// O texto de um registro cortado no meio → um registro com as linhas que chegaram inteiras | null (nenhuma). corta depois
// do último valor fechado e fecha o que ficou aberto
function padMigrationAproveitar(text) {
	var stack = [];
	var end = 0;
	var close = '';
	var quoted = false;

	for (var i = 0; i < text.length; i++) {
		var c = text.charAt(i);

		if (quoted) {
			if (c == '\\') i++;
			else if (c == '"') quoted = false;
		} else if (c == '"') quoted = true;
		else if (c == '[') stack.push(']');
		else if (c == '{') stack.push('}');
		else if (c == ']' || c == '}') {
			if (stack.pop() != c) return null;

			end = i + 1;
			close = stack.slice(0).reverse().join('');
		}
	}

	var log = quoted || stack.length ? padMigrationParse(text.slice(0, end) + close) : null;

	if (!log) return null;

	log.copies = log.copies || [];
	log.queue = log.queue || [];
	log.backups = log.backups || [];
	log.partial = true;

	return log.moves.length || log.copies.length || log.backups.length ? log : null;
}

// Lê um dos dois arquivos do registro. → { log | null, cut (está lá, e não veio inteiro) }
function padMigrationLer(path) {
	if (!padLiteralFile(path).exists) return { log: null, cut: false };

	var log = padMigrationParse(padLerInteiro(path));

	return { log: log, cut: !log };
}

// O registro da migração da pasta (o do fim ou, se ela parou no meio, o diário): null sem nenhum que se leia. a gravação
// que parou no meio pode ter deixado o registro só no arquivo da troca (padGravarTrocando). lança se o que está lá não
// veio inteiro (padMigrationIlegivel)
function padMigrationLog(root) {
	var path = root + '/' + PAD_MIGRATION_LOG;
	var read = padMigrationLer(path);
	var cut = read.cut;

	var side = read.log ? null : padSobraDaTroca(path);

	if (side) read = padMigrationLer(side.fsName);

	var log = read.log;

	if (!log) {
		// o diário que ainda está lá tem tudo o que o registro teria (o que já voltou, o desfazer pula)
		log = padJournalRead(root);
		if (!log && (cut || read.cut)) throw padMigrationIlegivel(PAD_MIGRATION_LOG);
	}

	return log;
}

// Quantos arquivos a migração parada no meio já tinha levado: as últimas linhas do diário podem não ter acontecido
function padJournalCount(root, journal) {
	var n = journal.moves.length;

	while (n > 0 && !padLiteralFile(root + '/' + journal.moves[n - 1][1]).exists) n--;

	return n + journal.copies.length;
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
	var full = padSlash(new Folder(padLiteralPath(rootPath)).fsName).replace(/\/+$/, '');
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

// Dois arquivos que só diferem na caixa ou no acento têm a mesma chave: num disco que diferencia, o segundo entra na lista
// com o caminho exato junto
function padMigrateChaveExata(key, path) {
	return key + '=' + padSlash(path);
}

function padMigrateUsar(used, one, mapa) {
	var key = PAD_CAMINHOS.chave(one.path, mapa);

	used[used[key] && padSaoDois(used[key].path, one.path) ? padMigrateChaveExata(key, one.path) : key] = one;
}

// O uso deste arquivo da pasta, ou undefined
function padMigrateUsoDe(used, key, path) {
	var exact = used[padMigrateChaveExata(key, path)];

	if (exact || !used[key]) return exact;

	return padSaoDois(used[key].path, path) ? undefined : used[key];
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
				padMigrateUsar(used, { id: item.id, kind: kind, seq: seq.base, first: PAD_CAMINHOS.chave(seq.files[f].fsName, mapa) == PAD_CAMINHOS.chave(seq.first.fsName, mapa), path: seq.files[f].fsName }, mapa);
			}
		} else padMigrateUsar(used, { id: item.id, kind: kind, seq: '', first: true, path: path }, mapa);
	}

	return used;
}

// A pasta de segundo nível de um arquivo ('03 EXTERNOS/STOCK/a/b.png' → '03 EXTERNOS/STOCK'): a unidade das pastas grandes.
function padMigrateGroup(rel) {
	var dirs = rel.split('/');

	dirs.pop();

	return dirs.slice(0, 2).join('/');
}

// Todos os arquivos da pasta (para dentro, até 'depth' níveis): [{ path, rel, top }]. pula os escondidos, o registro e
// os originais que uma migração de antes guardou (PAD_MIGRATION_BACKUP).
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

		var name = padDecodedName(list[i]);

		if (name.charAt(0) == '.' || /^(thumbs\.db|desktop\.ini)$/i.test(name) || (rel == '' && PAD_MIGRATION_OWN.test(name)) || name == PAD_MIGRATION_BACKUP) continue;

		var here = rel == '' ? name : rel + '/' + name;
		var isFolder = list[i] instanceof Folder || (!/\.[A-Za-z0-9]{1,5}$/.test(name) && new Folder(padLiteralPath(list[i].fsName)).exists);

		if (isFolder) {
			if (depth > 0) padMigrateScan(new Folder(padLiteralPath(list[i].fsName)), here, depth - 1, state);
			else state.deep.push({ path: list[i].fsName, rel: here });
			continue;
		}

		state.files.push({ path: list[i].fsName, rel: here, top: here.indexOf('/') < 0 ? '' : here.split('/')[0] });
	}
}

// O arquivo está dentro de uma pasta que não interessa (autosave, OLD, NÃO VALE…)?
// O plano: o que vai para onde. → { root, name, project, ops, stay, conflicts, others, outside, partial, sources, ... }
// ops: [{ from, to (relativo à raiz), type, top, id (o item do After, se usado), first, project (o .aep aberto) }]
// all: soma o que os outros projetos da pasta usam (lido pelo migrateRead*)
// move: as pastas grandes que o designer mandou mover também (as outras ficam como estão: plan.bulk, plan.kept)
function padMigrateBuild(all, move) {
	return padComAsListas(function () {
		return padMigrateMontar(all, move);
	});
}

function padMigrateMontar(all, move) {
	var mapa = padMapaDeDrives();
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');

	var settings = padLerSecao('coletar');
	var root = new Folder(padLiteralPath(padColetarRoot(file, settings)));
	var rootKey = PAD_CAMINHOS.chave(root.fsName, mapa);
	var used = padMigrateUsed();
	var state = { files: [], deep: [], until: new Date().getTime() + PAD_MIGRATION_MS, partial: false };
	var plan = { root: root.fsName, name: padDecodedName(root), project: file.fsName, ops: [], stay: 0, conflicts: 0, others: 0, outside: 0, partial: false, settings: settings, all: false, bulk: [], kept: 0, blocked: '', loose: false, aeps: [], longos: [] };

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
			if (extra.hasOwnProperty(e) && (!used[e] || padSaoDois(used[e].path, extra[e].path))) padMigrateUsar(used, extra[e], mapa);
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

		if (moveSet[group] || padIsOutputFolder(deep[m].rel.split('/')[0], saidasKey)) padMigrateScan(new Folder(padLiteralPath(deep[m].path)), deep[m].rel, 10 - PAD_MIGRATION_DEPTH, state);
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

		plan.ops.push({ from: used[k].path, to: padColetarFolderPath(settings, used[k].kind) + (used[k].seq ? '/' + used[k].seq : '') + '/' + outName, type: used[k].kind, top: '..', id: used[k].id, first: used[k].first, project: false, copy: true, seqFrom: padMigrateSeqFrom(used[k], mapa) });
		plan.outside++;
	}

	// a escada de cada arquivo (regras/destino-na-migracao.js)
	var aepKey = PAD_CAMINHOS.chave(file.fsName, mapa);
	var destinos = { projeto: padMigrateDest(settings, 'projeto'), saidas: destSaidas, fontes: padMigrateDest(settings, 'fontes'), externos: destExt };
	var pastaDoTipo = function (kind) {
		return padColetarFolderPath(settings, kind);
	};

	for (var i = 0; i < state.files.length; i++) {
		var f = state.files[i];
		var key = PAD_CAMINHOS.chave(f.path, mapa);
		var u = padMigrateUsoDe(used, key, f.path);
		var op = PAD_DESTINO_NA_MIGRACAO.destino(f, {
			eOProjeto: key == aepKey,
			usado: u,
			naPastaDosExternos: key.indexOf(extKey) == 0,
			pastaDeRender: f.top != '' && padIsOutputFolder(f.top, saidasKey),
			pastaDeFontes: f.rel.indexOf('/') >= 0 && padIsFontsFolder(f.rel.split('/').slice(-2)[0]),
			pastaDoTipo: pastaDoTipo,
			destinos: destinos
		});

		// a marca de cada outro projeto diz, no desfazer, se alguém salvou depois o que não saiu do lugar (ou o que a
		// migração não chegou a mover)
		if (op.other) {
			plan.others++;
			plan.aeps.push([f.rel].concat(padFileMark(padLiteralFile(f.path))));
		}
		if (u && op.type == u.kind) op.seqFrom = padMigrateSeqFrom(u, mapa);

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
	// a sequência inteira muda de subpasta (o número no quadro a partiria em duas)
	plan.conflicts += padMigrateSeqFolders(plan.ops, root.fsName, taken, mapa);

	for (var o = 0; o < plan.ops.length; o++) {
		if (plan.ops[o].seqFrom) continue;

		var to = plan.ops[o].to;
		var n = 1;

		while (taken[PAD_CAMINHOS.chave(root.fsName + '/' + to, mapa)] || padLiteralFile(root.fsName + '/' + to).exists) {
			n++;
			to = plan.ops[o].to.replace(/(\.[^.\/]+)?$/, '_' + n + '$1');
		}

		if (n > 1) {
			plan.ops[o].to = to;
			plan.conflicts++;
		}
		taken[PAD_CAMINHOS.chave(root.fsName + '/' + to, mapa)] = true;
	}

	padMigrateTirarLongos(plan);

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

// O arquivo que não cabe no lugar novo (o limite do Windows) fica onde está, com o motivo em plan.longos; com um quadro que
// não cabe, a sequência inteira
function padMigrateTirarLongos(plan) {
	var seqs = {};
	var kept = [];
	var why = [];
	var i;

	for (i = 0; i < plan.ops.length; i++) {
		why.push(padLongoDemais(plan.root + '/' + plan.ops[i].to));
		if (why[i] && plan.ops[i].seqFrom) seqs[plan.ops[i].seqFrom] = why[i];
	}

	for (i = 0; i < plan.ops.length; i++) {
		var motivo = why[i] || (plan.ops[i].seqFrom && seqs[plan.ops[i].seqFrom]);

		if (motivo) plan.longos.push(plan.ops[i].from + ' (' + motivo + ')');
		else kept.push(plan.ops[i]);
	}
	plan.ops = kept;
}

// De qual sequência é o quadro (a pasta de origem e o nome dela); '' se não é de uma sequência
function padMigrateSeqFrom(used, mapa) {
	return used.seq ? PAD_CAMINHOS.chave(padSlash(used.path).replace(/\/[^\/]*$/, ''), mapa) + used.seq : '';
}

// A subpasta de cada sequência no lugar novo: com um quadro que já existe lá (outra sequência de mesmo nome), a
// sequência inteira vai para a livre (SEQ_2, SEQ_3…), com os nomes dos quadros como estavam. → quantas mudaram
function padMigrateSeqFolders(ops, rootPath, taken, mapa) {
	var groups = {};
	var changed = 0;
	var i;

	for (i = 0; i < ops.length; i++) {
		if (!ops[i].seqFrom) continue;
		if (!groups[ops[i].seqFrom]) groups[ops[i].seqFrom] = [];
		groups[ops[i].seqFrom].push(ops[i]);
	}

	for (var g in groups) {
		if (!groups.hasOwnProperty(g)) continue;

		var list = groups[g];
		var n = 0;
		var clash = true;
		var to = [];

		while (clash) {
			n++;
			clash = false;
			to = [];

			for (i = 0; i < list.length && !clash; i++) {
				to.push(n == 1 ? list[i].to : list[i].to.replace(/(\/[^\/]*)$/, '_' + n + '$1'));
				clash = !!taken[PAD_CAMINHOS.chave(rootPath + '/' + to[i], mapa)] || padLiteralFile(rootPath + '/' + to[i]).exists;
			}
		}

		for (i = 0; i < list.length; i++) {
			list[i].to = to[i];
			taken[PAD_CAMINHOS.chave(rootPath + '/' + to[i], mapa)] = true;
		}
		if (n > 1) changed++;
	}

	return changed;
}

// O diário da migração parada no meio, para o desenho. o que não pôde ser lido agora vale como parado, sem a contagem: o
// desfazer diz o que houve
function padMigrateParada(root) {
	try {
		return padJournalRead(root);
	} catch (err) {
		return { moves: [], copies: [] };
	}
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
	var hasLog = padMigrationHasLog(plan.root);
	var journal = hasLog ? null : padMigrateParada(plan.root);
	// undo: há o que desfazer (o registro, ou o diário de uma migração que parou no meio: interrupted, com quantos
	// arquivos já tinham sido movidos); blocked: o motivo de a pasta não poder ser migrada; loose: o .aep está solto; longos: os que não
	// cabem no lugar novo, com o motivo
	var res = { root: padDisplayPath(plan.root), name: plan.name, total: plan.ops.length, stay: plan.stay, conflicts: plan.conflicts, others: plan.others, outside: plan.outside, partial: plan.partial, all: plan.all, bulk: plan.bulk, kept: plan.kept, undo: hasLog || !!journal, interrupted: !!journal, interruptedCount: journal ? padJournalCount(plan.root, journal) : 0, blocked: plan.blocked, loose: plan.loose, longos: plan.longos, sources: [], dests: [], links: [] };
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

// Põe no mapa do religar. a chave que serve a dois arquivos não vale para nenhum: sem o caminho exato, o item fica como está
function padMigrateMapear(map, from, to, mapa) {
	var key = PAD_CAMINHOS.chave(from, mapa);

	map['=' + padSlash(from)] = to;
	map[key] = map.hasOwnProperty(key) && map[key] != to ? '' : to;
}

// Religa os itens do After que apontavam para 'fromKey → to' (o mapa { chave do caminho antigo: caminho novo }).
// → { religados: quantos itens, falhas: [nome] (o arquivo não está no lugar novo, ou o After recusou) }
// o caminho exato vem primeiro: num disco que diferencia maiúsculas, dois arquivos têm a mesma chave (padMigrateMapear)
function padMigrateReligar(map) {
	var mapa = padMapaDeDrives();
	var semArquivo = [];
	var res = padReligar(function (item) {
		var path = padFootagePath(item);
		var to = path ? map['=' + padSlash(path)] || map[PAD_CAMINHOS.chave(path, mapa)] : null;
		var file = to ? padLiteralFile(to) : null;

		if (file && !file.exists) semArquivo.push(item.name);

		return file && file.exists ? file : null;
	});

	res.falhas = semArquivo.concat(res.falhas);

	return res;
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

					om.file = padLiteralFile(next);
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

// O projeto aberto é o que a migração deixou no passo de antes? senão o designer abriu outro (ou começou um novo no vazio
// que ela deixou), e ela não pode fechá-lo
function padMigrateDeixado(guarda) {
	return padMesmoProjeto(guarda) && !(guarda && guarda.vazio && app.project.numItems > 0);
}

// Fecha o projeto aberto sem salvar e sem perguntar. só depois de conferir que ele é o da migração (padMigrateDeixado)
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
		app.open(padLiteralFile(path));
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

	padMigrationRead = { root: plan.root, origin: file.fsName, list: list, at: 0, used: {}, failed: [], guarda: padGuardarProjeto() };

	return { total: list.length };
};

// Soma em 'all' o que mais um projeto usa
function padMigrateSomar(all, used) {
	for (var k in used) {
		if (used.hasOwnProperty(k) && (!all[k] || padSaoDois(all[k].path, used[k].path))) all[all[k] ? padMigrateChaveExata(k, used[k].path) : k] = { id: 0, kind: used[k].kind, seq: used[k].seq, first: used[k].first, path: used[k].path };
	}
}

// Lê um projeto: abre, anota o que ele usa e fecha sem salvar. → { done, total, failed }
PADX.migrateReadStep = function () {
	var read = padMigrationRead;

	if (!read) throw new Error('#PAD_107 - migrar: a leitura dos projetos não foi começada.');
	if (!padMigrateDeixado(read.guarda)) throw new Error(padMigrateReadMessage(read));
	if (app.project.file && app.project.dirty) throw new Error('#PAD_109 - migrar todos os projetos: o projeto aberto mudou durante a leitura. salve o projeto e ligue a chave de novo.');

	if (read.at < read.list.length) {
		var path = read.list[read.at++];

		if (padMigrateOpen(path)) {
			padComAsListas(function () {
				padMigrateSomar(read.used, padMigrateUsed());
			});
		} else read.failed.push(padDecodedName(padLiteralFile(path)));

		padMigrateClose();
		read.guarda = padGuardarProjeto();
	}

	return { done: read.at, total: read.list.length, failed: read.failed.length };
};

function padMigrateReadMessage(read) {
	return '#PAD_160 - migrar: outro projeto foi aberto durante a leitura dos projetos da pasta, e nada foi mexido nele. abra o ' + padSlash(read.origin).replace(/^.*\//, '') + ' e ligue a chave de novo.';
}

// Termina a leitura: volta ao projeto de antes. → { failed: [nome] } (os que não abriram: versão mais nova, corrompido…)
PADX.migrateReadEnd = function () {
	var mapa = padMapaDeDrives();
	var read = padMigrationRead;

	if (!read) throw new Error('#PAD_107 - migrar: a leitura dos projetos não foi começada.');

	if (!app.project.file || PAD_CAMINHOS.chave(app.project.file.fsName, mapa) != PAD_CAMINHOS.chave(read.origin, mapa)) {
		if (!padMigrateDeixado(read.guarda)) {
			padMigrationRead = null;
			throw new Error(padMigrateReadMessage(read));
		}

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
	if (padMigrationHasLog(plan.root)) throw new Error('#PAD_106 - migrar: esta pasta já foi migrada (há um registro nela). desfaça a migração antes de migrar de novo.');
	if (padLiteralFile(plan.root + '/' + PAD_MIGRATION_JOURNAL).exists) throw new Error('#PAD_106 - migrar: uma migração desta pasta parou no meio (há um registro em andamento nela). desfaça antes de migrar de novo.');
	// o diário primeiro: sem conseguir gravar o registro, nada é movido (não haveria como desfazer)
	var first = [['v', 1, PAD_MIGRATION_DATA_DE_ANTES, new Date().getTime()]];

	for (var s = 0; s < plan.aeps.length; s++) first.push(['a'].concat(plan.aeps[s]));
	first.push(['a']); // a lista está inteira (vazia, inclusive)

	if (!padJournalCriar(plan.root, first)) throw new Error('#PAD_110 - migrar: não foi possível gravar o registro na pasta do projeto (sem permissão de escrita?). nada foi movido.');

	var folders = padStructureFolders(plan.settings);

	for (var i = 0; i < folders.length; i++) padCreateFolder(new Folder(padLiteralPath(plan.root + '/' + folders[i].path)));

	plan.at = 0;
	plan.moved = [];
	plan.failed = plan.longos; // os que não cabem no Windows já contam como não movidos
	plan.guarda = padGuardarProjeto();
	padMigration = plan;

	return { total: plan.ops.length };
};

// Outro projeto aberto no meio da migração: recusa, e o diário fica (o desfazer leva de volta o que já foi movido)
function padMigrateConferir(plan) {
	if (padMesmoProjeto(plan.guarda)) return;

	padMigration = null;
	padConferirProjeto(plan.guarda, 'migrar', 'e, n\'O CATADOR, desfaça a migração para voltar o que já foi movido.');
}

// Move um lote. a: { count } → { done, total, failed }
PADX.migrateStep = function (a) {
	var plan = padMigration;

	if (!plan) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	padMigrateConferir(plan);

	var end = Math.min(plan.ops.length, plan.at + Math.max(1, (a && a.count) || 10));
	var lines = [];
	var batch = [];
	var op;
	var i;

	for (; plan.at < end; plan.at++) {
		op = plan.ops[plan.at];

		if (op.project) continue; // o .aep aberto: o After salva no lugar novo, no fim

		// só entra no diário o que tem como ir: o arquivo está no lugar e o destino está livre
		if (padLiteralFile(op.copy ? op.from : plan.root + '/' + op.from).exists && !padLiteralFile(plan.root + '/' + op.to).exists) {
			batch.push(op);
			lines.push(op.copy ? ['f', padSlash(op.from), op.to] : ['m', op.from, op.to]);
		} else plan.failed.push(op.copy ? padSlash(op.from).replace(/^.*\//, '') : op.from);
	}

	// o lote vai para o diário antes de mover: se o After cair no meio, o que foi movido tem como voltar. sem conseguir
	// gravar (a rede caiu?), a migração para aqui, e este lote nem sai do lugar
	if (lines.length) padMigrateAnotar(plan, lines);
	lines = [];

	for (i = 0; i < batch.length; i++) {
		op = batch[i];

		if (op.copy) {
			// de fora da pasta: copia (confere o tamanho); o original fica
			var src = padLiteralFile(op.from);
			var dst = padLiteralFile(plan.root + '/' + op.to);

			padCreateFolder(dst.parent);

			var copy = padCopiarInteiro(src, dst);

			if (copy.ok) {
				op.mark = copy.dest.concat(copy.src);
				plan.moved.push(op);
				lines.push(['f', padSlash(op.from), op.to].concat(op.mark));
			} else plan.failed.push(padSlash(op.from).replace(/^.*\//, ''));
			continue;
		}

		if (padMoveFile(plan.root + '/' + op.from, plan.root + '/' + op.to)) plan.moved.push(op);
		else plan.failed.push(op.from);
	}

	if (lines.length) padMigrateAnotar(plan, lines);

	return { done: plan.at, total: plan.ops.length, failed: plan.failed.length };
};

function padMigrateAnotar(plan, lines) {
	if (!padJournalAdd(plan.root, lines)) throw new Error('#PAD_110 - migrar: o registro parou de gravar no meio (a rede caiu?). a migração parou: abra a migração de novo e desfaça para voltar o que foi movido.');
}

// Termina: religa, salva o .aep no lugar novo, aponta a fila de render, apaga as pastas vazias e grava o registro.
// → { moved, failed: [nome], religados, naoReligados: [nome do item], folders (apagadas), queue, project, others }
// com todos os projetos (o plano com all), as pastas vazias e o registro ficam para o migrateOthersEnd: 'others' diz
// quantos projetos falta religar
PADX.migrateEnd = function () {
	var mapa = padMapaDeDrives();
	var plan = padMigration;

	if (!plan) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	padMigrateConferir(plan);
	padMigration = null;

	var map = {};
	var tops = {};
	var prefixes = [];
	var log = { version: 1, date: new Date().getTime(), project: null, moves: [], copies: [], queue: [], backups: [], aeps: plan.aeps };
	var res = { moved: plan.moved.length, failed: plan.failed, religados: 0, naoReligados: [], folders: 0, queue: 0, project: '', others: 0 };
	var others = [];
	var destSaidas = padMigrateDest(plan.settings, 'saidas');
	var saidasKey = padFolderKey(destSaidas.split('/')[0]);
	var i;

	for (i = 0; i < plan.moved.length; i++) {
		var op = plan.moved[i];

		// copiado de fora: o registro guarda o caminho inteiro do original (o desfazer religa e apaga a cópia)
		if (op.copy) {
			log.copies.push([padSlash(op.from), op.to].concat(op.mark || []));
			padMigrateMapear(map, op.from, plan.root + '/' + op.to, mapa);
			continue;
		}

		log.moves.push([op.from, op.to]);
		padMigrateMapear(map, plan.root + '/' + op.from, plan.root + '/' + op.to, mapa);
		if (op.top != '') tops[op.top] = true;
		if (op.other) others.push(op);
	}

	padUndoBegin('PADEIRO - migrar a pasta do projeto');

	try {
		var feito = padMigrateReligar(map);

		res.religados = feito.religados;
		res.naoReligados = feito.falhas;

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

	if (log.queue.length) {
		var qlines = [];

		for (i = 0; i < log.queue.length; i++) qlines.push(['q', log.queue[i][0], log.queue[i][1]]);
		padMigrateAnotar(plan, qlines);
	}

	// o .aep aberto: salva no lugar novo e, salvo, tira o antigo
	for (i = 0; i < plan.ops.length; i++) {
		if (!plan.ops[i].project) continue;

		var old = padLiteralFile(plan.root + '/' + plan.ops[i].from);
		var next = padLiteralFile(plan.root + '/' + plan.ops[i].to);
		var project = [plan.ops[i].from, plan.ops[i].to].concat(padFileMark(old));

		// antes de salvar: se o After cair entre o salvar e o apagar, o desfazer sabe dos dois
		padMigrateAnotar(plan, [['o'].concat(project)]);
		padCreateFolder(next.parent);
		padMigrateSalvar(next);

		if (padLiteralFile(next.fsName).exists && PAD_CAMINHOS.chave(old.fsName, mapa) != PAD_CAMINHOS.chave(next.fsName, mapa)) {
			padApagar(old.fsName);
			if (padLiteralFile(old.fsName).exists) padAviso('#PAD_169 - migrar: o .aep antigo (' + plan.ops[i].from + ') não pôde ser apagado (em uso?). o projeto agora é o ' + plan.ops[i].to + ': continue nele.');
			log.project = project;
			res.project = padDisplayPath(next.fsName);
		}
	}

	// o .aep que já estava no lugar dele: só salva. vai para o registro com o mesmo lugar nas duas pontas (o desfazer
	// pede ele aberto: os itens dele têm de voltar)
	if (!res.project) {
		var stay = padSlash(app.project.file.fsName);

		if (PAD_CAMINHOS.chave(stay, mapa).indexOf(PAD_CAMINHOS.chave(plan.root, mapa)) == 0) {
			stay = stay.substring(padSlash(plan.root).length + 1);
			log.project = [stay, stay];
			padMigrateAnotar(plan, [['o', stay, stay]]);
		}
		padMigrateSalvar(null);
	}

	// com todos os projetos: falta religar cada um dos outros
	if (plan.all && others.length) {
		padMigrationRest = { plan: plan, log: log, res: res, map: map, tops: tops, prefixes: prefixes, list: others, at: 0, done: 0, failed: [], naoReligados: [], origin: app.project.file.fsName, guarda: padGuardarProjeto() };
		res.others = others.length;

		return res;
	}

	padMigrateFinish(plan, log, tops, res);

	return res;
};

// Salva o projeto aberto (file: num lugar novo). sem salvar, a migração para, e o diário fica: o desfazer leva tudo de volta
function padMigrateSalvar(file) {
	try {
		if (file) app.project.save(file);
		else app.project.save();
	} catch (err) {
		throw new Error('#PAD_163 - migrar: os arquivos foram movidos, mas o After não salvou o projeto (' + err.message + '). veja se o arquivo está em uso ou sem permissão, desfaça a migração (ela leva os arquivos de volta) e migre de novo.');
	}
}

// O fim de tudo: as pastas antigas que ficaram vazias saem e o registro é gravado.
function padMigrateFinish(plan, log, tops, res) {
	// o registro primeiro (o diário só sai com ele gravado e conferido: padGravarJson); as pastas vazias, depois. sem
	// conseguir gravar, a migração está feita do mesmo jeito: o diário fica, e o desfazer lê ele
	if (padMigrationGravar(plan.root, log)) padApagar(plan.root + '/' + PAD_MIGRATION_JOURNAL);
	else padAviso('#PAD_162 - migrar: a pasta foi migrada, mas o registro para desfazer (' + PAD_MIGRATION_LOG + ') não pôde ser gravado. não apague o ' + PAD_MIGRATION_JOURNAL + ' da pasta do projeto: agora só dá para desfazer por ele.');

	for (var t in tops) {
		if (tops.hasOwnProperty(t)) res.folders += padRemoveEmpty(new Folder(padLiteralPath(plan.root + '/' + t)));
	}
}

// Onde guardar o original de um projeto: sem passar por cima do que uma migração de antes guardou
function padMigrateBackupPath(plan, from) {
	var base = padMigrateDest(plan.settings, 'externos') + '/' + PAD_MIGRATION_BACKUP + '/' + from;
	var path = base;

	for (var n = 2; padLiteralFile(plan.root + '/' + path).exists; n++) path = base.replace(/(\.[^.\/]+)?$/, '_' + n + '$1');

	return path;
}

// Religa um dos outros projetos (já no lugar novo): guarda o original, abre, religa os itens e a fila de render,
// salva e fecha. → { done, total, failed }
PADX.migrateOthersStep = function () {
	var rest = padMigrationRest;

	if (!rest) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	if (!padMigrateDeixado(rest.guarda)) {
		rest.parou = true;
		throw new Error('#PAD_160 - migrar: outro projeto foi aberto no meio, e nada foi mexido nele. a pasta já foi migrada, mas ' + (rest.list.length - rest.at) + ' dos outros projetos ficaram sem religar. para religar todos, abra o ' + padSlash(rest.origin).replace(/^.*\//, '') + ', desfaça a migração e migre de novo.');
	}
	// o projeto aberto (o que a migração acabou de salvar) mudou antes de sair da tela: salva, para não se perder
	if (app.project.file && app.project.dirty) padMigrateSalvar(null);

	if (rest.at < rest.list.length) {
		var op = rest.list[rest.at++];
		var path = rest.plan.root + '/' + op.to;
		var backup = padMigrateBackupPath(rest.plan, op.from);
		var saved = false;

		// o original, como estava (o After salva por cima: de uma versão mais velha, ele sai convertido)
		padCreateFolder(padLiteralFile(rest.plan.root + '/' + backup).parent);

		// anotado antes de mexer nele (sem a marca: ainda não foi salvo)
		if (padJournalAdd(rest.plan.root, [['b', backup, op.to, 0, 0]]) && padLiteralFile(path).copy(padLiteralFile(rest.plan.root + '/' + backup))) {
			if (padMigrateOpen(path)) {
				try {
					var falhas = padMigrateReligar(rest.map).falhas;

					padMigrateQueue(rest.prefixes);
					app.project.save();
					saved = true;
					for (var n = 0; n < falhas.length; n++) rest.naoReligados.push(op.to.replace(/^.*\//, '') + ': ' + falhas[n]);
				} catch (err) { }
			}

			padMigrateClose();
		}
		rest.guarda = padGuardarProjeto();

		if (saved) {
			// a marca do projeto como a migração o deixou: no desfazer, outra marca é trabalho de alguém
			var entry = [backup, op.to].concat(padFileMark(padLiteralFile(path)));

			rest.log.backups.push(entry);
			padJournalAdd(rest.plan.root, [['b'].concat(entry)]);
			rest.done++;
		} else {
			// não abriu (versão mais nova, corrompido): fica movido, sem religar, e a cópia não é precisa. se o salvar parou no
			// meio e mudou o arquivo, a cópia é o que resta do original: fica, e vai para o registro
			var original = padLiteralFile(rest.plan.root + '/' + backup);

			try {
				if (padSameFile(padLiteralFile(path), original)) original.remove();
				else if (original.exists) rest.log.backups.push([backup, op.to, 0, 0]);
			} catch (err) { }
			rest.failed.push(op.to.replace(/^.*\//, ''));
		}
	}

	return { done: rest.at, total: rest.list.length, failed: rest.failed.length };
};

// Termina com todos os projetos: volta ao de antes, apaga as pastas vazias e grava o registro. com outro projeto aberto
// no meio, ele fica na tela (o passo já avisou; se foi depois do último, avisa aqui)
// → { projects (religados), failed: [nome], naoReligados: ['X.aep: item'], folders }
PADX.migrateOthersEnd = function () {
	var mapa = padMapaDeDrives();
	var rest = padMigrationRest;

	if (!rest) throw new Error('#PAD_107 - migrar: a migração não foi começada.');

	padMigrationRest = null;
	padMigrationRead = null;

	if (!app.project.file || PAD_CAMINHOS.chave(app.project.file.fsName, mapa) != PAD_CAMINHOS.chave(rest.origin, mapa)) {
		if (padMigrateDeixado(rest.guarda)) {
			padMigrateClose();
			padMigrateOpen(rest.origin);
		} else if (!rest.parou) padAviso('#PAD_160 - migrar: a pasta foi migrada, mas outro projeto foi aberto no meio e ficou na tela. o migrado é o ' + padSlash(rest.origin).replace(/^.*\//, '') + '.');
	}

	padMigrateFinish(rest.plan, rest.log, rest.tops, rest.res);

	return { projects: rest.done, failed: rest.failed, naoReligados: rest.naoReligados, folders: rest.res.folders };
};

