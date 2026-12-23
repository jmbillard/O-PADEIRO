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

	var root = new Folder(padColetarRoot(file, padLerSecao('coletar'))).fsName;
	var hasLog = new File(root + '/' + PAD_MIGRATION_LOG).exists;
	var hasJournal = new File(root + '/' + PAD_MIGRATION_JOURNAL).exists;

	return { interrupted: hasJournal && !hasLog, undo: hasLog || hasJournal };
};

// Desfaz a última migração da pasta do projeto aberto, pelo registro: os arquivos voltam, os itens são religados,
// o .aep volta para o lugar de antes e a fila de render também. nunca apaga nem sobrescreve o que alguém fez depois da
// migração: na dúvida, o arquivo fica onde está e o nome dele volta na resposta. o que não voltou continua no registro,
// para tentar de novo. → { restored, failed: [nome], religados, naoReligados: [nome do item],
//   newer: [nome]    (outros projetos salvos de novo depois da migração: ficam como estão, sem o original por cima)
//   mantidos: [nome] (as cópias dos arquivos de fora, ou o .aep do lugar novo, que ficaram: editados, em uso…) }
PADX.migrateUndo = function () {
	var file = app.project.file;

	if (!file) throw new Error('#PAD_104 - migrar: salve o projeto antes (a migração arruma a pasta onde ele está).');

	var root = new Folder(padColetarRoot(file, padLerSecao('coletar'))).fsName;
	var log = padMigrationLog(root);

	if (!log) throw new Error('#PAD_108 - migrar: não há um registro de migração nesta pasta para desfazer.');

	padUndoCheckProject(root, log);

	var res = { restored: 0, failed: [], religados: 0, naoReligados: [], newer: [], mantidos: [] };
	var rest = { version: 1, date: log.date, project: null, moves: [], copies: [], queue: [], backups: [] }; // o que não voltou
	var map = {};
	var dirs = {};

	// o que mudou depois da migração, antes de mexer em qualquer coisa
	var copies = padUndoCopies(root, log);
	var backups = padUndoBackups(root, log);
	var back = padUndoMoves(root, log, { res: res, rest: rest, map: map, dirs: dirs, backups: backups });

	padUndoRestoreBackups(root, backups, { res: res, rest: rest, dirs: dirs, back: back });

	padUndoBegin('PADEIRO - desfazer a migração');

	try {
		for (var c = 0; c < copies.length; c++) {
			if (!copies[c].keep) map[PAD_CAMINHOS.chave(copies[c].path, padMapaDeDrives())] = copies[c].original;
		}

		var feito = padMigrateReligar(map);

		res.religados = feito.religados;
		res.naoReligados = feito.falhas;
		padUndoQueue(log);
	} finally {
		padUndoEnd();
	}

	padUndoRemoveCopies(copies, { res: res, dirs: dirs, hold: res.newer.length > 0 });
	padUndoSaveProject(root, log, { res: res, rest: rest, back: back });

	// as pastas que a migração encheu e ficaram vazias saem (as da estrutura, o coletar cria de novo quando precisar)
	for (var d in dirs) {
		if (dirs.hasOwnProperty(d)) padRemoveEmpty(new Folder(root + '/' + d));
	}

	padUndoCloseLog(root, res.failed.length ? rest : null);

	return res;
};

// O desfazer salva o projeto aberto no lugar de antes do migrado: só com o migrado aberto (outro .aep da pasta passaria
// por cima dele). o migrado que saiu do lugar novo (alguém o renomeou, ou uma tentativa de antes já o levou de volta)
// não prende o desfazer, nem a queda entre salvar no lugar novo e apagar o antigo, com o antigo aberto
function padUndoCheckProject(root, log) {
	if (!log.project) return;

	var cur = new File(root + '/' + log.project[1]);
	var old = new File(root + '/' + log.project[0]);
	var here = app.project.file.fsName;

	if (!cur.exists || padSamePath(here, cur.fsName)) return;
	if (padSamePath(here, old.fsName) && padUnchangedSince(old, log.project[2], log.project[3])) return;

	throw new Error('#PAD_161 - migrar: o projeto migrado não é o que está aberto. abra o ' + log.project[1] + ' para desfazer a migração. nada foi mexido.');
}

// As cópias dos arquivos de fora: [{ path, name, original, keep }]. fica (keep) a que mudou depois de copiada, a sem
// marca (o registro antigo), a que perdeu o original e, numa sequência, todos os quadros quando um deles fica
function padUndoCopies(root, log) {
	var out = [];
	var group = {};
	var i;

	for (i = 0; i < (log.copies || []).length; i++) {
		var row = log.copies[i];
		var copy = new File(root + '/' + row[1]);

		if (!copy.exists) continue;

		var one = { path: copy.fsName, rel: row[1], name: row[1].replace(/^.*\//, ''), original: row[0], key: row[1].replace(/\d+(\.[^.\/]+)$/, '#$1') };

		one.keep = !new File(row[0]).exists || !padUnchangedSince(copy, row[2], row[3]);
		if (one.keep) group[one.key] = true;
		out.push(one);
	}

	for (i = 0; i < out.length; i++) {
		if (group[out[i].key]) out[i].keep = true;
	}

	return out;
}

// Os originais guardados dos outros projetos, com o que foi feito do religado: [{ row, newer }]
function padUndoBackups(root, log) {
	var out = [];
	var oldPlace = {};

	for (var m = 0; m < log.moves.length; m++) oldPlace[log.moves[m][1]] = log.moves[m][0];

	for (var i = 0; i < (log.backups || []).length; i++) {
		var row = log.backups[i];
		var original = new File(root + '/' + row[0]);
		var religado = new File(root + '/' + row[1]);
		var newer = false;

		if (!original.exists) continue;

		// o religado que não está no lugar novo (uma tentativa de antes parou no meio): o que está no lugar de antes dele
		if (!religado.exists && oldPlace[row[1]]) religado = new File(root + '/' + oldPlace[row[1]]);

		// o que está aberto agora também fica: ele é salvo no fim
		if (padSamePath(app.project.file.fsName, religado.fsName)) newer = true;
		else if (religado.exists) {
			// a marca de quando a migração o salvou; sem ela, a migração caiu antes de salvar (ou no meio): só volta o
			// original se o arquivo ainda é igual a ele. o registro antigo não tem o lugar da marca: a data da migração
			if (row[3]) newer = !padUnchangedSince(religado, row[2], row[3]);
			else if (row.length > 2) newer = !padSameFile(religado, original);
			else newer = !!log.date && religado.modified.getTime() > log.date + 10 * 60 * 1000;
		}

		out.push({ row: row, newer: newer });
	}

	return out;
}

// Os arquivos movidos voltam. o diário anota antes de mover: o que já está no lugar de antes (e não no novo) não saiu
// dele, ou já voltou numa tentativa anterior. → { caminho no lugar novo: o de antes }, dos que estão no lugar de antes
function padUndoMoves(root, log, ctx) {
	var mapa = padMapaDeDrives();
	var back = {};
	var saved = {};
	var i;

	for (i = 0; i < ctx.backups.length; i++) saved[ctx.backups[i].row[1]] = true;

	for (i = log.moves.length - 1; i >= 0; i--) {
		var row = log.moves[i];
		var from = root + '/' + row[1];
		var to = root + '/' + row[0];

		if (!new File(from).exists && (new File(to).exists || saved[row[1]])) back[row[1]] = row[0];
		else if (padMoveFile(from, to)) {
			back[row[1]] = row[0];
			ctx.res.restored++;
		} else {
			ctx.res.failed.push(row[1]);
			ctx.rest.moves.unshift(row);
			continue;
		}

		ctx.map[PAD_CAMINHOS.chave(from, mapa)] = to;
		ctx.dirs[row[1].split('/')[0]] = true;
	}

	return back;
}

// O original de cada outro projeto (guardado antes de religar) volta para o lugar de antes, por cima do religado
function padUndoRestoreBackups(root, backups, ctx) {
	for (var i = 0; i < backups.length; i++) {
		var row = backups[i].row;
		var place = new File(root + '/' + (ctx.back[row[1]] || ''));

		// o religado não voltou (está nas falhas): o original espera a próxima tentativa
		if (!ctx.back[row[1]]) {
			ctx.rest.backups.push(row);
			continue;
		}

		// salvo de novo depois da migração (alguém trabalhou nele): não passa por cima. ele voltou para o lugar de antes
		// como está, e o original fica guardado onde estava (nos externos)
		if (backups[i].newer) {
			ctx.res.newer.push(decodeURI(place.name));
			continue;
		}

		try {
			place.remove();
		} catch (err) { }

		if (padMoveFile(root + '/' + row[0], place.fsName)) ctx.dirs[row[0].split('/')[0]] = true;
		else {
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

					if (om.file && PAD_CAMINHOS.chave(om.file.fsName, mapa) == PAD_CAMINHOS.chave(log.queue[i][1], mapa)) om.file = new File(log.queue[i][0]);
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
		if (!group[copies[i].key]) {
			try {
				new File(copies[i].path).remove();
			} catch (err) { }
		}

		if (new File(copies[i].path).exists) ctx.res.mantidos.push(copies[i].name);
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
	var cur = log.project ? new File(root + '/' + log.project[1]) : null;
	var old = log.project ? new File(root + '/' + log.project[0]) : null;

	// o projeto que já estava no lugar certo: a migração só o religou
	if (cur && log.project[0] == log.project[1]) cur = null;

	if (cur && padSamePath(here, cur.fsName) && cur.exists) {
		if (old.exists && !padUnchangedSince(old, log.project[2], log.project[3])) {
			app.project.save();
			ctx.res.failed.push(log.project[1]);
			ctx.rest.project = log.project;

			return;
		}

		padEnsureFolder(old.parent.fsName);
		app.project.save(old);

		if (new File(old.fsName).exists) {
			try {
				cur.remove();
			} catch (err) { }
		}

		return;
	}

	// a queda entre salvar no lugar novo e apagar o antigo, com o antigo aberto: o do lugar novo fica
	if (cur && cur.exists) ctx.res.mantidos.push(log.project[1].replace(/^.*\//, ''));

	// o aberto é um dos que voltaram: salva no lugar de antes dele, para onde o arquivo foi
	for (var rel in ctx.back) {
		if (ctx.back.hasOwnProperty(rel) && padSamePath(here, root + '/' + rel)) {
			app.project.save(new File(root + '/' + ctx.back[rel]));

			return;
		}
	}

	app.project.save();
}

// Tudo voltou: o registro e o diário saem. senão, o registro fica só com o que falta
function padUndoCloseLog(root, rest) {
	var logFile = new File(root + '/' + PAD_MIGRATION_LOG);
	var journalFile = new File(root + '/' + PAD_MIGRATION_JOURNAL);

	try {
		if (rest) {
			padGravarJson(logFile, rest);

			var saved = padLerJson(logFile, null);

			if (saved && saved.moves && saved.moves.length == rest.moves.length) journalFile.remove();

			return;
		}

		logFile.remove();
	} catch (err) { }

	try {
		journalFile.remove();
	} catch (err) { }
}
