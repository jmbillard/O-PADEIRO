/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> desfazer a migração (O CATADOR)
---------------------------------------------------------------

A migração deixa na raiz do projeto o registro (PAD_MIGRATION_LOG) ou, parada no meio, o diário
(PAD_MIGRATION_JOURNAL), migrate.jsx. Daqui sai o estado (há o que desfazer?) e o desfazer: os arquivos voltam, os
itens são religados, o .aep e a fila de render voltam para o lugar de antes.

*/

// A pasta do projeto aberto tem uma migração parada no meio (o diário) ou já feita (o registro)? leve: só confere
// os dois arquivos. → { interrupted, undo }
PADX.migrateState = function () {
	var file = app.project.file;

	if (!file) return { interrupted: false, undo: false };

	var root = new Folder(padLiteralPath(padColetarRoot(file, padLerSecao('coletar')))).fsName;
	var hasLog = padMigrationHasLog(root);
	var hasJournal = padLiteralFile(root + '/' + PAD_MIGRATION_JOURNAL).exists;

	return { interrupted: hasJournal && !hasLog, undo: hasLog || hasJournal };
};

// Desfaz a última migração da pasta do projeto aberto, pelo registro: os arquivos voltam, os itens são religados,
// o .aep volta para o lugar de antes e a fila de render também. nunca apaga nem sobrescreve o que alguém fez depois da
// migração: na dúvida, o arquivo fica onde está e o nome dele volta na resposta. o que não voltou continua no registro,
// para tentar de novo. → { restored, failed: [nome], religados, naoReligados: [nome do item],
//   newer: [nome]    (outros projetos salvos de novo depois da migração: ficam como estão, sem o original por cima)
//   mantidos: [nome] (as cópias dos arquivos de fora, ou o .aep do lugar novo, que ficaram: editados, em uso…) }
// em padAviso: os projetos da pasta que o registro não conhece (#PAD_165) e os arquivos que sumiram (#PAD_166)
PADX.migrateUndo = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');

	var root = new Folder(padLiteralPath(padColetarRoot(file, padLerSecao('coletar')))).fsName;
	var log = null;

	try {
		log = padMigrationLog(root);
		padEstragadoVisto = null;
	} catch (err) {
		log = padUndoEstragado(root);
		if (!log) throw err;
	}

	if (!log) throw new Error('#PAD_108 - migrar: não há um registro de migração nesta pasta para desfazer.');

	padUndoCheckProject(root, log);

	var res = { restored: 0, failed: [], religados: 0, naoReligados: [], newer: [], mantidos: [] };
	var rest = { version: 1, date: log.date, project: null, moves: [], copies: [], queue: [], backups: [], aeps: log.aeps, partial: log.partial }; // o que não voltou
	var map = {};
	var dirs = {};

	// o que mudou depois da migração, antes de mexer em qualquer coisa
	var copies = padUndoCopies(root, log);
	var backups = padUndoBackups(root, log);
	var fora = padUndoForaDoRegistro(root, log);
	var back = padUndoMoves(root, log, { res: res, rest: rest, map: map, dirs: dirs, backups: backups });

	padUndoRestoreBackups(root, backups, { res: res, rest: rest, dirs: dirs, back: back });

	padUndoBegin('PADEIRO - desfazer a migração');

	try {
		for (var c = 0; c < copies.length; c++) {
			if (copies[c].gone || !copies[c].keep) padMigrateMapear(map, copies[c].path, copies[c].original, padMapaDeDrives());
		}

		var feito = padMigrateReligar(map);

		res.religados = feito.religados;
		res.naoReligados = feito.falhas;
		padUndoQueue(log);
	} finally {
		padUndoEnd();
	}

	// o projeto é salvo antes de as cópias saírem: parando entre um e outro, sobra uma cópia, nunca um item sem arquivo
	padUndoSaveProject(root, log, { res: res, rest: rest, back: back });
	// com um projeto que ficou como está (ele aponta para as cópias), elas ficam; com o registro incompleto também: ele pode
	// não dizer de um projeto religado
	padUndoRemoveCopies(copies, { res: res, dirs: dirs, hold: !!log.partial || res.newer.length > 0 || fora.length > 0 || res.mantidos.length > 0 });

	// as pastas que a migração encheu e ficaram vazias saem (as da estrutura, o coletar cria de novo quando precisar)
	for (var d in dirs) {
		if (dirs.hasOwnProperty(d)) padRemoveEmpty(new Folder(padLiteralPath(root + '/' + d)));
	}

	if (rest.aeps) rest.aeps = rest.aeps.concat(padUndoAepsDeVolta(root, back, backups));

	var journal = padUndoJournalIgual(root, log);

	if (journal == 'igual') padUndoCloseLog(root, res.failed.length ? rest : null);
	else if (journal == 'travado') padAviso('#PAD_108 - migrar: os arquivos voltaram' + (res.failed.length ? ' (menos ' + padListaCurta(res.failed) + ')' : '') + ', mas não deu para gravar no registro para desfazer (disco cheio ou sem permissão?): ele continua na pasta. libere o disco ou o arquivo e desfaça de novo.');
	else padAviso('#PAD_108 - migrar: o registro para desfazer não é mais o que foi lido no começo (ele não tinha vindo inteiro da rede, ou outro computador está migrando esta pasta): ele continua na pasta, e pode faltar arquivo para voltar. desfaça de novo.');

	if (log.partial) padAviso('#PAD_108 - migrar: o registro para desfazer estava incompleto: voltou o que ele diz. veja se ficou algum arquivo no lugar novo e se os outros projetos da pasta abrem sem faltar arquivo.' + (log.partial === true ? '' : ' o registro ficou guardado na pasta como ' + log.partial + '.'));
	if (fora.length) padAviso('#PAD_165 - migrar: ' + (fora.length == 1 ? 'um projeto da pasta não está' : fora.length + ' projetos da pasta não estão') + ' no registro da migração, ou o arquivo mudou desde ela (' + padListaCurta(fora) + '): o desfazer não mexeu nele' + (fora.length == 1 ? '' : 's') + '. se ao abrir faltar arquivo, religue: ele voltou ao lugar de antes.');

	return res;
};

// o registro que não se leu na tentativa de antes: { key (o caminho, o tamanho, a data e o texto), at (quando apareceu) }.
// 'X = X || null': o host recarregado no meio (o código mudou na rede) não recomeça a conta
var padEstragadoVisto = padEstragadoVisto || null;
var PAD_ESTRAGADO_MS = 60 * 1000; // o registro sem nenhuma linha que sirva só sai do lugar igual por mais do que isto

// O registro não foi lido. a rede fora do ar, outro computador gravando agora, ou ele está estragado no disco (a gravação
// dele caiu no meio)? na primeira tentativa, não faz nada. noutra, com o mesmo texto, tamanho e data: o que tem ao menos
// uma linha inteira vira um registro só com elas (o cortado fica guardado com outro nome); o que não tem nenhuma, só
// depois de um minuto assim, é guardado com outro nome, e lança. mudou qualquer coisa, ou o relógio andou para trás, a
// conta recomeça. → o registro | null (vale o erro de antes); lança também enquanto o minuto não passou
function padUndoEstragado(root) {
	var paths = [root + '/' + PAD_MIGRATION_LOG];
	var side = padSobraDaTroca(paths[0]);
	var before = padEstragadoVisto;
	var bad = [];
	var log = null;
	var key = '';

	if (side) paths.push(side.fsName);
	paths.push(root + '/' + PAD_MIGRATION_JOURNAL);
	padEstragadoVisto = null;

	for (var i = 0; i < paths.length; i++) {
		var file = padLiteralFile(paths[i]);

		if (!file.exists) continue;

		// daqui em diante, tudo é decidido por este texto: outra leitura pode falhar
		var text = padLerInteiro(paths[i]);
		var mark = padFileMark(file);

		if (text === null) {
			// vazio: só com o .aep aberto respondendo na mesma pasta
			if (mark[0] != 0 || !padVazioDeVerdade(file, padLiteralFile(app.project.file.fsName))) return null;
			text = '';
		}
		// sem a data não há como saber se mudou
		if (!mark[1]) return null;
		// a rede voltou agora: a próxima tentativa lê
		if (i == paths.length - 1 ? padJournalParse(text) : padMigrationParse(text)) return null;

		log = log || padMigrationAproveitar(text);
		bad.push(paths[i]);
		key += paths[i] + '|' + mark.join('|') + '|' + text + '|';
	}

	if (!bad.length) return null;

	var now = new Date().getTime();
	var same = !!before && before.key === key && now >= before.at;

	padEstragadoVisto = same ? before : { key: key, at: now };

	if (log && !same) return null;
	if (!log && now - padEstragadoVisto.at <= PAD_ESTRAGADO_MS) throw new Error('#PAD_108 - migrar: o registro para desfazer está na pasta, mas não pôde ser lido inteiro (a rede caiu, ou outro computador está gravando nele?). nada foi mexido: tente desfazer de novo daqui a um minuto.');

	// com o que aproveitar: o registro novo entra no lugar do cortado (padGravarTrocando), que antes é copiado. a pasta
	// nunca fica sem um dos dois, nem com o After caindo no meio
	if (log) {
		var copies = padUndoCopiarAoLado(bad);

		if (!copies) return null;

		log.partial = copies.join(' e ');
		if (padMigrationGravar(root, log)) {
			padEstragadoVisto = null;

			return log;
		}
		for (i = 0; i < copies.length; i++) padApagar(root + '/' + copies[i]);

		return null;
	}

	var names = padUndoGuardar(bad);

	if (!names) return null;

	padEstragadoVisto = null;

	throw new Error('#PAD_108 - migrar: o registro para desfazer está estragado (a gravação dele foi cortada) e esta migração não tem mais como ser desfeita por aqui: os arquivos ficam onde estão, e nada foi apagado. o registro ficou guardado na pasta como ' + names.join(' e ') + '.' + padUndoUsoDasPastasNovas(root));
}

// O aviso dos itens do projeto aberto que estão nas pastas da estrutura (as que a migração enche), ou ''
function padUndoUsoDasPastasNovas(root) {
	var mapa = padMapaDeDrives();
	var folders = padStructureFolders(padLerSecao('coletar'));
	var n = 0;

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);
		var path = item instanceof FootageItem ? padFootagePath(item) : '';
		var key = path ? PAD_CAMINHOS.chave(path, mapa) : '';

		for (var f = 0; key && f < folders.length; f++) {
			if (key.indexOf(PAD_CAMINHOS.chave(root + '/' + folders[f].path, mapa).replace(/\/+$/, '') + '/') != 0) continue;

			n++;
			break;
		}
	}

	if (!n) return '';

	return ' ' + (n == 1 ? '1 item do projeto aberto usa um arquivo' : n + ' itens do projeto aberto usam arquivos') + ' das pastas novas: não tire de lá.';
}

// O nome com que o registro estragado é guardado, na mesma pasta. n: o número dele, se são mais de um
function padUndoNomeEstragado(path, n) {
	return '_migracao_padeiro.estragado-' + (new Date().getTime() + n) + (/\.andamento$/.test(path) ? '.andamento' : '.json');
}

// Copia os arquivos para o nome dos estragados. → os nomes | null (algum não pôde: não fica nenhuma cópia)
function padUndoCopiarAoLado(paths) {
	var names = [];

	for (var i = 0; i < paths.length; i++) {
		var folder = padSlash(paths[i]).replace(/[^\/]*$/, '');
		var name = padUndoNomeEstragado(paths[i], i);

		if (!padCopiarInteiro(padLiteralFile(paths[i]), padLiteralFile(folder + name)).ok) {
			while (i--) padApagar(folder + names[i]);

			return null;
		}
		names.push(name);
	}

	return names;
}

// Guarda os arquivos com outro nome, na mesma pasta. → os nomes | null (algum não pôde: ficam todos como estavam). lança
// se algum que já tinha saído não pôde voltar: a mensagem diz o nome em que ele ficou
function padUndoGuardar(paths) {
	var names = [];

	for (var i = 0; i < paths.length; i++) {
		var folder = padSlash(paths[i]).replace(/[^\/]*$/, '');
		var name = padUndoNomeEstragado(paths[i], i);

		if (!padTrocarNome(paths[i], name)) {
			var stuck = [];

			while (i--) {
				if (!padTrocarNome(folder + names[i], padSlash(paths[i]).replace(/^.*\//, ''))) stuck.push(names[i]);
			}
			if (stuck.length) throw new Error('#PAD_108 - migrar: o registro para desfazer está estragado, e a rede caiu ao guardar ele com outro nome: ele ficou na pasta como ' + stuck.join(' e ') + '. os arquivos ficam onde estão, e nada foi apagado.');

			return null;
		}
		names.push(name);
	}

	return names;
}

// Os projetos da pasta que a migração não conhece, ou que não estão mais como ela os viu (o Salvar como, um projeto novo,
// um religado que uma tentativa de antes guardou ao lado): podem usar os arquivos no lugar novo, e o desfazer não os abre. → [o caminho na pasta]
function padUndoForaDoRegistro(root, log) {
	var state = { files: [], deep: [], until: new Date().getTime() + 5000, partial: false };
	var known = {};
	var out = [];
	var i;

	var know = function (rel) {
		if (rel) known[String(rel).toLowerCase()] = true;
	};

	know((log.project || [])[0]);
	know((log.project || [])[1]);

	for (i = 0; i < log.moves.length; i++) {
		know(log.moves[i][0]);
		know(log.moves[i][1]);
	}

	// os que já estavam no lugar e ninguém salvou depois
	for (i = 0; log.aeps && i < log.aeps.length; i++) {
		if (padUnchangedSince(padLiteralFile(root + '/' + log.aeps[i][0]), log.aeps[i][1], log.aeps[i][2])) know(log.aeps[i][0]);
	}

	padMigrateScan(new Folder(padLiteralPath(root)), '', PAD_MIGRATION_DEPTH, state);

	for (i = 0; i < state.files.length; i++) {
		var f = state.files[i];

		if (!/\.aep$/i.test(f.rel) || known[f.rel.toLowerCase()] || PAD_DESTINO_NA_MIGRACAO.naPastaLixo(f.rel)) continue;
		if (padSamePath(f.path, app.project.file.fsName)) continue;
		// o registro antigo não tem a lista dos que já estavam lá: só a data da migração
		if (!log.aeps && log.date && padLiteralFile(f.path).modified.getTime() < log.date) continue;

		out.push(f.rel);
	}

	return out;
}

// Os outros projetos que já voltaram saem dos movidos do registro que fica: a marca de cada um, para a próxima tentativa
// não os tomar por projetos novos. o que alguém salvou depois (newer) fica de fora: ele ainda usa os arquivos daqui
function padUndoAepsDeVolta(root, back, backups) {
	var newer = {};
	var out = [];

	for (var i = 0; i < backups.length; i++) {
		if (backups[i].newer) newer[backups[i].row[1]] = true;
	}

	for (var rel in back) {
		if (!back.hasOwnProperty(rel) || !/\.aep$/i.test(rel) || newer[rel]) continue;

		var file = padLiteralFile(root + '/' + back[rel]);

		if (file.exists) out.push([back[rel]].concat(padFileMark(file)));
	}

	return out;
}

// O desfazer salva o projeto aberto no lugar de antes do migrado: só com o migrado aberto (outro .aep da pasta passaria
// por cima dele). o migrado que saiu do lugar novo (alguém o renomeou, ou uma tentativa de antes já o levou de volta)
// não prende o desfazer, nem a queda entre salvar no lugar novo e apagar o antigo, com o antigo aberto
function padUndoCheckProject(root, log) {
	if (!log.project) return;

	var cur = padLiteralFile(root + '/' + log.project[1]);
	var old = padLiteralFile(root + '/' + log.project[0]);
	var here = app.project.file.fsName;

	if (!cur.exists || padSamePath(here, cur.fsName)) return;
	// o antigo aberto: como era antes da migração, ou já salvo por um desfazer que parou logo depois (project[4])
	if (padSamePath(here, old.fsName) && (log.project[4] || padUnchangedSince(old, log.project[2], log.project[3]))) return;

	throw new Error('#PAD_161 - migrar: o projeto migrado não é o que está aberto. abra o ' + log.project[1] + ' para desfazer a migração. nada foi mexido.');
}

// As cópias dos arquivos de fora: [{ path, name, original, keep, gone }]. fica (keep) a que mudou depois de copiada, a sem
// marca (o registro antigo), a que perdeu o original, a que tem o original trocado (ela é a versão que o projeto usa) e, numa sequência, todos os quadros quando um deles fica. gone: a
// que não está mais lá (alguém apagou, ou um desfazer que parou no meio), com o original de volta para o item
function padUndoCopies(root, log) {
	var out = [];
	var group = {};
	var i;

	for (i = 0; i < (log.copies || []).length; i++) {
		var row = log.copies[i];
		var copy = padLiteralFile(root + '/' + row[1]);

		var gone = !copy.exists;

		if (gone && !padLiteralFile(row[0]).exists) continue;

		var one = { gone: gone, path: copy.fsName, rel: row[1], name: row[1].replace(/^.*\//, ''), original: row[0], key: row[1].replace(/\d+(\.[^.\/]+)$/, '#$1') };

		one.keep = !gone && (!padLiteralFile(row[0]).exists || !padUndoCopyIntact(copy, row, log.journal) || !padUndoOriginalIgual(copy, row));
		if (one.keep) group[one.key] = true;
		out.push(one);
	}

	for (i = 0; i < out.length; i++) {
		if (group[out[i].key]) out[i].keep = true;
	}

	return out;
}

// Ninguém mexeu na cópia? a data igual à da marca basta; perto dela (a rede arredonda, ou alguém editou logo em seguida),
// só se ela ainda é igual ao original
function padUndoCopyIntact(copy, row, journal) {
	if (padSameMark(copy, row[2], row[3])) return true;

	// sem marca no diário: a gravação dela caiu junto. a cópia (inteira ou cortada) sai se tudo nela está no original
	if (!row[3]) return !!journal && padCopiaCortada(copy, padLiteralFile(row[0]));

	return padUnchangedSince(copy, row[2], row[3]) && padSameFile(copy, padLiteralFile(row[0]));
}

// O original de fora ainda é o que foi copiado? com a marca dele como estava, sim; mexido (ou sem marca), só se é igual à cópia
function padUndoOriginalIgual(copy, row) {
	var original = padLiteralFile(row[0]);

	if (!row[3]) return true; // a cópia sem marca já foi comparada com ele

	return (!!row[5] && padSameMark(original, row[4], row[5])) || padSameFile(copy, original);
}

// Os originais guardados dos outros projetos, com o que foi feito do religado: [{ row, newer, sure }]. sure: o religado
// é com certeza o que a migração deixou (pode ser apagado); sem a certeza, ele fica ao lado do original
function padUndoBackups(root, log) {
	var out = [];
	var oldPlace = {};

	for (var m = 0; m < log.moves.length; m++) oldPlace[log.moves[m][1]] = log.moves[m][0];

	for (var i = 0; i < (log.backups || []).length; i++) {
		var row = log.backups[i];
		var original = padLiteralFile(root + '/' + row[0]);
		var religado = padLiteralFile(root + '/' + row[1]);
		var newer = false;
		var cut = false;

		if (!original.exists) continue;

		// o religado que não está no lugar novo (uma tentativa de antes parou no meio): o que está no lugar de antes dele
		if (!religado.exists && oldPlace[row[1]]) religado = padLiteralFile(root + '/' + oldPlace[row[1]]);

		// o que está aberto agora também fica: ele é salvo no fim
		if (padSamePath(app.project.file.fsName, religado.fsName)) newer = true;
		else if (religado.exists) {
			// a marca de quando a migração o salvou; sem ela, a migração caiu antes de salvar (ou no meio): só volta o
			// original se o arquivo ainda é igual a ele. o registro antigo não tem o lugar da marca: a data da migração
			if (row[3]) newer = !padUnchangedSince(religado, row[2], row[3]);
			else if (row.length > 2) newer = !padSameFile(religado, original);
			else newer = !!log.date && religado.modified.getTime() > log.date + 10 * 60 * 1000;

			// a rede caiu numa tentativa de antes, com o original pela metade no lugar: não é trabalho de ninguém
			if (newer && padCopiaCortada(religado, original)) {
				newer = false;
				cut = true;
			}
		}

		// sem marca e não newer: ou é igual ao original (row.length > 2), ou o registro antigo, que só sabe a data
		out.push({ row: row, newer: newer, sure: cut || (row[3] ? padSameMark(religado, row[2], row[3]) : row.length > 2) });
	}

	return out;
}

// Os arquivos movidos voltam. o diário anota antes de mover: o que já está no lugar de antes (e não no novo) não saiu
// dele, ou já voltou numa tentativa anterior. o que não está em nenhum dos dois (alguém apagou ou levou) sai do registro,
// com um aviso: senão a pasta ficaria presa a ele. o que só não respondeu (a rede) continua nele, para a próxima tentativa. → { caminho no lugar novo: o de antes }, dos que estão no lugar de antes
function padUndoMoves(root, log, ctx) {
	var mapa = padMapaDeDrives();
	var back = {};
	var saved = {};
	var lost = [];
	var i;

	for (i = 0; i < ctx.backups.length; i++) saved[ctx.backups[i].row[1]] = true;

	for (i = log.moves.length - 1; i >= 0; i--) {
		var row = log.moves[i];
		var from = root + '/' + row[1];
		var to = root + '/' + row[0];

		padUndoSobraDaRede(from, to);

		if (!padLiteralFile(from).exists && (padLiteralFile(to).exists || saved[row[1]])) back[row[1]] = row[0];
		else if (padMoveFile(from, to)) {
			back[row[1]] = row[0];
			ctx.res.restored++;
		} else if (padSumiu(root, row[1]) && padSumiu(root, row[0])) {
			lost.push(row[1]);
			continue;
		} else {
			ctx.res.failed.push(row[1]);
			ctx.rest.moves.unshift(row);
			continue;
		}

		ctx.map[PAD_CAMINHOS.chave(from, mapa)] = to;
		ctx.dirs[row[1].split('/')[0]] = true;
	}

	if (lost.length) padAviso('#PAD_166 - migrar: ' + (lost.length == 1 ? '1 arquivo movido na migração sumiu' : lost.length + ' arquivos movidos na migração sumiram') + ' (não está no lugar novo nem no de antes): ' + padListaCurta(lost) + '.');

	return back;
}

// O arquivo não existe mais? só com a resposta da pasta onde ele estaria (ou, se ela também saiu, da pasta de cima dela), sem
// ele na lista. a pasta que não responde não diz nada
function padSumiu(root, rel) {
	var parts = rel.split('/');
	var at = root;

	if (padLiteralFile(root + '/' + rel).exists) return false;

	for (var i = 0; i < parts.length; i++) {
		var names = padNomesNaPasta(at);
		var found = false;

		// a raiz tem o registro: vazia, é a rede que não respondeu
		if (!names || (i == 0 && !names.length)) return false;

		for (var n = 0; n < names.length && !found; n++) found = PAD_CAMINHOS.mesmoNome(names[n], parts[i]);
		if (!found) return true;

		at += '/' + parts[i];
	}

	return false;
}

// O arquivo está nos dois lugares: a rede caiu no meio de levar um para o outro, e ficou uma cópia cortada (ou a cópia
// inteira, sem apagar o de antes). sai o que está todo no outro; com conteúdos diferentes, ninguém sai
function padUndoSobraDaRede(from, to) {
	var here = padLiteralFile(from);
	var there = padLiteralFile(to);

	if (!here.exists || !there.exists) return;

	if (padCopiaCortada(here, there)) padApagar(from);
	else if (padCopiaCortada(there, here)) padApagar(to);
}

// O original de cada outro projeto (guardado antes de religar) volta para o lugar de antes, por cima do religado
function padUndoRestoreBackups(root, backups, ctx) {
	for (var i = 0; i < backups.length; i++) {
		var row = backups[i].row;
		var place = padLiteralFile(root + '/' + (ctx.back[row[1]] || ''));

		// o religado não voltou (está nas falhas): o original espera a próxima tentativa
		if (!ctx.back[row[1]]) {
			ctx.rest.backups.push(row);
			continue;
		}

		// salvo de novo depois da migração (alguém trabalhou nele): não passa por cima. ele voltou para o lugar de antes
		// como está, e o original fica guardado onde estava (nos externos)
		if (backups[i].newer) {
			ctx.res.newer.push(padDecodedName(place));
			continue;
		}

		// o religado sai do caminho sem ser apagado: só depois de o original entrar, e com a certeza de que é o da migração
		var side = place.exists ? padGuardarAoLado(place) : null;

		if (!padLiteralFile(place.fsName).exists && padMoveFile(root + '/' + row[0], place.fsName)) {
			ctx.dirs[row[0].split('/')[0]] = true;

			if (side && backups[i].sure) padApagar(side.fsName);
			if (side && side.exists) ctx.res.mantidos.push(padDecodedName(side));
		} else {
			if (side) padTrocarNome(side.fsName, padDecodedName(place));
			ctx.res.failed.push(row[1]);
			ctx.rest.backups.push(row);
			ctx.rest.moves.push([ctx.back[row[1]], row[1]]); // o lugar de antes dele, para a próxima tentativa
		}
	}
}

function padUndoQueue(log) {
	var mapa = padMapaDeDrives();

	for (var i = 0; i < (log.queue || []).length; i++) {
		for (var q = 1; q <= app.project.renderQueue.numItems; q++) {
			var rq = app.project.renderQueue.item(q);

			for (var m = 1; m <= rq.numOutputModules; m++) {
				try {
					var om = rq.outputModule(m);

					if (om.file && PAD_CAMINHOS.chave(om.file.fsName, mapa) == PAD_CAMINHOS.chave(log.queue[i][1], mapa)) om.file = padLiteralFile(log.queue[i][0]);
				} catch (err) { }
			}
		}
	}
}

// As cópias que ninguém mudou saem. ficam as de keep, as que algum item ainda usa e, com um projeto que ficou como está
// (hold: ele aponta para elas), todas
function padUndoRemoveCopies(copies, ctx) {
	var mapa = padMapaDeDrives();
	var used = {};
	var i;

	for (i = 1; copies.length && i <= app.project.numItems; i++) {
		var item = app.project.item(i);
		var path = item instanceof FootageItem ? padFootagePath(item) : '';

		if (path) used[PAD_CAMINHOS.chave(path, mapa)] = true;
	}

	// a sequência em uso é o item no primeiro quadro: os outros quadros dela ficam junto
	var group = {};

	for (i = 0; i < copies.length; i++) {
		if (copies[i].keep || ctx.hold || used[PAD_CAMINHOS.chave(copies[i].path, mapa)]) group[copies[i].key] = true;
	}

	for (i = 0; i < copies.length; i++) {
		if (copies[i].gone) continue;

		if (!group[copies[i].key]) {
			try {
				padLiteralFile(copies[i].path).remove();
			} catch (err) { }
		}

		if (padLiteralFile(copies[i].path).exists) ctx.res.mantidos.push(copies[i].name);
		else {
			ctx.res.restored++;
			ctx.dirs[copies[i].rel.split('/')[0]] = true;
		}
	}
}

// Salva o projeto aberto: o migrado volta para o lugar de antes, se ninguém pôs outro .aep lá; os outros ficam onde o
// arquivo deles está agora
function padUndoSaveProject(root, log, ctx) {
	var here = app.project.file.fsName;
	var cur = log.project ? padLiteralFile(root + '/' + log.project[1]) : null;
	var old = log.project ? padLiteralFile(root + '/' + log.project[0]) : null;

	// o projeto que já estava no lugar certo: a migração só o religou
	if (cur && log.project[0] == log.project[1]) cur = null;

	if (cur && padSamePath(here, cur.fsName) && cur.exists) {
		if (old.exists && !padUnchangedSince(old, log.project[2], log.project[3])) {
			// um desfazer que parou depois de salvar aqui (project[4]), ou o registro do padeiro de antes, que não dizia do .aep
			// antigo que não saiu (parado desde antes da migração): o que está lá fica ao lado
			var parado = !log.project[2] && !!log.date && old.modified.getTime() <= log.date;
			var side = log.project[4] || parado ? padGuardarAoLado(old) : null;

			if (!side) {
				padUndoSalvar(null);
				ctx.res.failed.push(log.project[1]);
				ctx.rest.project = log.project;

				return;
			}
			ctx.res.mantidos.push(padDecodedName(side));
		}

		padCreateFolder(old.parent);
		padUndoNoteSaving(root, log);
		padUndoSalvar(old);

		if (padLiteralFile(old.fsName).exists) padApagar(cur.fsName);
		if (padLiteralFile(cur.fsName).exists) ctx.res.mantidos.push(padDecodedName(cur));

		return;
	}

	// a queda entre salvar no lugar novo e apagar o antigo, com o antigo aberto: o do lugar novo fica
	if (cur && cur.exists) ctx.res.mantidos.push(log.project[1].replace(/^.*\//, ''));

	// o aberto é um dos que voltaram: salva no lugar de antes dele, para onde o arquivo foi
	for (var rel in ctx.back) {
		if (ctx.back.hasOwnProperty(rel) && padSamePath(here, root + '/' + rel)) {
			padUndoSalvar(padLiteralFile(root + '/' + ctx.back[rel]));

			return;
		}
	}

	padUndoSalvar(null);
}

// Salva o projeto aberto (file: num lugar novo). sem salvar, o desfazer para aqui: o registro e as cópias continuam
function padUndoSalvar(file) {
	try {
		if (file) app.project.save(file);
		else app.project.save();
	} catch (err) {
		throw new Error('#PAD_164 - migrar: o After não salvou o projeto ao desfazer (' + err.message + '). o registro continua na pasta: veja se o arquivo está em uso ou sem permissão e desfaça de novo.');
	}
}

// Anota no registro (ou no diário) que o projeto vai ser salvo no lugar de antes: parando entre salvar e apagar o do lugar
// novo, o próximo desfazer reconhece os dois
function padUndoNoteSaving(root, log) {
	log.project = [log.project[0], log.project[1], log.project[2] || 0, log.project[3] || 0, 1];

	if (log.journal) padUndoJournalAdd(root, log, ['o'].concat(log.project));
	else padMigrationGravar(root, log);
}

// Acrescenta uma linha ao diário que está sendo desfeito, também no texto lido. → true se gravou
function padUndoJournalAdd(root, log, row) {
	log.text += JSON.stringify(row) + '\n';

	return padJournalAdd(root, [row]);
}

// O diário ainda é o que foi lido? o que veio curto da rede, com o tamanho também curto, passa por inteiro: apagar ele
// perderia o resto. uma linha a mais (o 'x', que ninguém lê) faz a rede olhar o arquivo de novo, em vez de repetir o que
// guardou. a quebra de linha não entra na conta (o Windows grava duas letras).
// → 'igual' | 'travado' (não deu para gravar) | 'outro' (mudou, ou não deu para ler)
function padUndoJournalIgual(root, log) {
	if (!log.journal) return 'igual';
	if (!padUndoJournalAdd(root, log, ['x'])) return 'travado';

	var text = padLerInteiro(root + '/' + PAD_MIGRATION_JOURNAL);

	return text !== null && text.replace(/[\r\n]/g, '') === log.text.replace(/[\r\n]/g, '') ? 'igual' : 'outro';
}

// Tudo voltou: o registro e o diário saem. senão, o registro fica só com o que falta (sem conseguir gravar, ficam os de
// antes, inteiros: a próxima tentativa pula o que já voltou)
function padUndoCloseLog(root, rest) {
	var logPath = root + '/' + PAD_MIGRATION_LOG;

	if (rest && !padMigrationGravar(root, rest)) return;

	// as sobras de uma troca que parou no meio (padGravarTrocando) saem antes do registro: sozinhas, valeriam por ele
	var list = new Folder(padLiteralPath(root)).getFiles() || [];

	for (var i = 0; i < list.length; i++) {
		var name = padDecodedName(list[i]);

		if (PAD_MIGRATION_OWN.test(name) && !/\.estragado-/i.test(name) && name != PAD_MIGRATION_LOG && name != PAD_MIGRATION_JOURNAL) padApagar(list[i].fsName);
	}

	padApagar(root + '/' + PAD_MIGRATION_JOURNAL);
	if (!rest) padApagar(logPath);
}
