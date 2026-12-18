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
