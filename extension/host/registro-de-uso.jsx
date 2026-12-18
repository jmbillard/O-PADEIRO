/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> registro de uso dos preenchimentos
---------------------------------------------------------------

O da equipe é a seção registroDeUso da tabela de seções ('LOG' no O_PADEIRO_GLOBAL_config.json), editável no painel
de produções: 'webhook' (envia o registro para a URL), 'csv' (uma linha em 'O_PADEIRO_log.csv', na pasta de
templates da produção usada), 'csvEquipe' (ao lado da configuração da equipe; antes 'csvGlobal') ou 'off' (nenhum registro). Sem 'LOG' no
arquivo: o modo webhook sem endereço (nada é enviado; o endereço fica só na configuração da equipe). Neste computador, registroDeUsoLigado desliga só aqui.

*/

var PAD_LOG_FILE_NAME = 'O_PADEIRO_log.csv';

// colunas do CSV (o webhook recebe também atracao, quadro, o_que_e, pasta, output e versao_padeiro)
var PAD_LOG_COLUMNS = ['data', 'producao', 'template', 'quantidade', 'user', 'work_station', 'caminho'];

function padCsvValue(value) {
	return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
}

// Pasta de templates de uma produção da lista (onde fica o CSV do log).
function padProductionFolder(name) {
	if (!name) return null;

	var list = padLerSecao('producoes');

	for (var i = 0; i < list.length; i++) {
		if (list[i].name == name && !PAD_CAMINHOS.desteComputador(list[i].templatesPath, padMapaDeDrives())) return new Folder(padPath(list[i].templatesPath));
	}

	// as produções deste computador (configuração > templates)
	var desteComputador = padProducoesDesteComputador();

	for (var p = 0; p < desteComputador.length; p++) {
		if (desteComputador[p].name == name) return new Folder(padPath(desteComputador[p].path));
	}

	return null;
}

// Acrescenta linhas ao CSV de uma pasta (um arquivo só por produção). Devolve false se não conseguiu gravar.
function padAppendCsv(folderPath, lines) {
	var folder = new Folder(folderPath);

	if (!folder.exists) return false;

	var file = new File(folder.fsName + '/' + PAD_LOG_FILE_NAME);
	var isNew = !file.exists;

	file.encoding = 'UTF-8';
	file.lineFeed = 'Unix';

	// aberto no Excel (bloqueado) ou rede fora: fica para a próxima
	if (!file.open('a')) return false;

	// arquivo novo: BOM (o Excel reconhece os acentos) e o cabeçalho; ';' é o separador do Excel em pt-BR
	var ok = isNew ? file.write('\uFEFF' + PAD_LOG_COLUMNS.join(';') + '\n') : true;

	ok = ok && file.write(lines.join('\n') + '\n');
	file.close();

	return ok !== false;
}

// Linhas que não puderam ser gravadas, guardadas na máquina até a próxima vez: [{ folder, line }]
function padPendingLogFile() {
	return new File(scriptPreferencesPath + '/log_pendente.json');
}

function padWriteLog(record) {
	var settings = padLerSecao('registroDeUso');

	if (settings.mode == 'off' || !padLerSecao('registroDeUsoLigado')) return; // desligado pela equipe ou neste computador
	var local = padLocalMode();

	if (settings.mode == 'webhook') return local ? null : sendToWebhookWithCurl(record, settings.webhook);

	// CSV da equipe: ao lado da lista de produções (na rede); por produção: na pasta de templates dela
	var config = local ? new File(padSharedConfigPath()) : padConfigFile();
	var folder = settings.mode == 'csvEquipe' ? (config && (local || config.exists) ? config.parent : null) : padProductionFolder(record.producao);
	var line = [];

	for (var c = 0; c < PAD_LOG_COLUMNS.length; c++) line.push(padCsvValue(record[PAD_LOG_COLUMNS[c]]));

	var pendingFile = padPendingLogFile();
	var pending = [];

	if (pendingFile.exists) {
		try {
			pending = JSON.parse(readFileContent(pendingFile)) || [];
		} catch (err) { }
	}

	if (folder) pending.push({ folder: folder.fsName, line: line.join(';') });

	// modo local: nada na rede; as linhas esperam a volta (gravadas no próximo preenchimento fora dele)
	if (local) {
		if (pending.length) saveTextFile(JSON.stringify(pending), pendingFile.fsName);

		return;
	}

	// agrupa por pasta, mantendo a ordem; o que não puder ser gravado continua pendente
	var folders = [];
	var lines = {};
	var left = [];

	for (var i = 0; i < pending.length; i++) {
		if (!lines[pending[i].folder]) {
			lines[pending[i].folder] = [];
			folders.push(pending[i].folder);
		}

		lines[pending[i].folder].push(pending[i].line);
	}

	for (var f = 0; f < folders.length; f++) {
		if (padAppendCsv(folders[f], lines[folders[f]])) continue;

		for (var l = 0; l < lines[folders[f]].length; l++) left.push({ folder: folders[f], line: lines[folders[f]][l] });
	}

	if (left.length) saveTextFile(JSON.stringify(left), pendingFile.fsName);
	else if (pendingFile.exists) pendingFile.remove();
}
