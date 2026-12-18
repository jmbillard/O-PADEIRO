/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> registro de uso dos preenchimentos
---------------------------------------------------------------

O da equipe é a seção registroDeUso da tabela de seções ('REGISTRO_DE_USO' no O_PADEIRO_GLOBAL_config.json; antes 'LOG'), editável no painel
de produções: 'webhook' (envia o registro para a URL), 'csv' (uma linha em 'O_PADEIRO_log.csv', na pasta de
templates da produção usada), 'csvEquipe' (ao lado da configuração da equipe; antes 'csvGlobal') ou 'off' (nenhum registro). Sem a seção no
arquivo: o modo webhook sem endereço (nada é enviado; o endereço fica só na configuração da equipe). Neste computador, registroDeUsoLigado desliga só aqui.

*/

// o nome do CSV fica: as linhas de antes estão nele, e a equipe abre esse arquivo
var PAD_REGISTRO_DE_USO_CSV = 'O_PADEIRO_log.csv';

// colunas do CSV (o webhook recebe também atracao, quadro, o_que_e, pasta, output e versao_padeiro)
var PAD_REGISTRO_DE_USO_COLUMNS = ['data', 'producao', 'template', 'quantidade', 'user', 'work_station', 'caminho'];

function padCsvValue(value) {
	return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
}

// Pasta de templates de uma produção da lista (onde fica o CSV do registro de uso).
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

	var file = new File(folder.fsName + '/' + PAD_REGISTRO_DE_USO_CSV);
	var isNew = !file.exists;

	file.encoding = 'UTF-8';
	file.lineFeed = 'Unix';

	// aberto no Excel (bloqueado) ou rede fora: fica para a próxima
	if (!file.open('a')) return false;

	// arquivo novo: BOM (o Excel reconhece os acentos) e o cabeçalho; ';' é o separador do Excel em pt-BR
	var ok = isNew ? file.write('\uFEFF' + PAD_REGISTRO_DE_USO_COLUMNS.join(';') + '\n') : true;

	ok = ok && file.write(lines.join('\n') + '\n');
	file.close();

	return ok !== false;
}

// Linhas que não puderam ser gravadas, guardadas na máquina até a próxima vez: [{ folder, line }]. antigo: o
// arquivo com o nome de antes (log_pendente.json), lido enquanto o novo não existe
function padRegistroDeUsoPendenteFile(antigo) {
	return new File(scriptPreferencesPath + (antigo ? '/log_pendente.json' : '/registro-de-uso-pendente.json'));
}

// as linhas pendentes de um arquivo: [] sem o arquivo; null quando ele existe e não se lê, ou não é uma lista
function padRegistroDeUsoPendenteLer(file) {
	if (!file.exists) return [];

	try {
		var data = JSON.parse(readFileContent(file));
		var out = [];

		if (!(data instanceof Array)) return null;

		// a linha sem pasta ou sem texto não se grava em lugar nenhum: fica de fora
		for (var i = 0; i < data.length; i++) {
			if (data[i] && typeof data[i].folder == 'string' && typeof data[i].line == 'string') out.push(data[i]);
		}

		return out;
	} catch (err) {
		return null;
	}
}

// guarda de lado o arquivo das pendentes que não se lê (registro-de-uso-pendente-ilegivel-<data>.json), com o aviso.
// → false quando nem isso deu: o arquivo fica onde está, intocado, e a linha de agora não é gravada
function padRegistroDeUsoPendenteDeLado(file) {
	var nome = 'registro-de-uso-pendente-ilegivel-' + new Date().getTime() + '.json';
	var antes = file.name;

	if (file.rename(nome)) {
		padAviso('#PAD_153 - registro de uso: as linhas pendentes deste computador não puderam ser lidas; o arquivo ficou guardado como ' + nome + ' na pasta de dados.');

		return true;
	}

	padAviso('#PAD_153 - registro de uso: as linhas pendentes deste computador não puderam ser lidas, e o arquivo ' + antes + ' não pôde ser guardado de lado; a linha de agora não foi gravada.');

	return false;
}

function padWriteRegistroDeUso(record) {
	var settings = padLerSecao('registroDeUso');

	if (settings.mode == 'off' || !padLerSecao('registroDeUsoLigado')) return; // desligado pela equipe ou neste computador
	var local = padLocalMode();

	if (settings.mode == 'webhook') return local ? null : sendToWebhookWithCurl(record, settings.webhook);

	// CSV da equipe: ao lado da lista de produções (na rede); por produção: na pasta de templates dela
	var config = local ? new File(padSharedConfigPath()) : padConfigFile();
	var folder = settings.mode == 'csvEquipe' ? (config && (local || config.exists) ? config.parent : null) : padProductionFolder(record.producao);
	var line = [];

	for (var c = 0; c < PAD_REGISTRO_DE_USO_COLUMNS.length; c++) line.push(padCsvValue(record[PAD_REGISTRO_DE_USO_COLUMNS[c]]));

	var pendingFile = padRegistroDeUsoPendenteFile();
	var oldFile = padRegistroDeUsoPendenteFile(true);
	var readFrom = pendingFile.exists ? pendingFile : oldFile;
	var pending = padRegistroDeUsoPendenteLer(readFrom);

	// o arquivo das pendentes que não se lê (ou não é uma lista) não é apagado nem regravado por cima: fica de lado,
	// com outro nome, e as linhas de agora seguem num arquivo novo
	if (pending === null) {
		if (!padRegistroDeUsoPendenteDeLado(readFrom)) return;

		// o File renomeado passa a apontar para o arquivo de lado: os dois de novo, pelos nomes
		pendingFile = padRegistroDeUsoPendenteFile();
		oldFile = padRegistroDeUsoPendenteFile(true);
		pending = [];
	}

	if (folder) pending.push({ folder: folder.fsName, line: line.join(';') });

	// modo local: nada na rede; as linhas esperam a volta (gravadas no próximo preenchimento fora dele)
	if (local) {
		if (pending.length) saveTextFile(JSON.stringify(pending), pendingFile.fsName);
		if (pending.length && oldFile.exists) oldFile.remove();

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
	if (oldFile.exists) oldFile.remove();
}
