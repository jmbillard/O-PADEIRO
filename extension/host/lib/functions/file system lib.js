/* eslint-disable no-empty */
/* eslint-disable no-redeclare */
/* eslint-disable no-useless-escape */
/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> 🖌️ files, folders and system
---------------------------------------------------------------

*/

/*
MAC caminho:
- /Volumes/SHARE/PROMO/ESPORTES/FUTEBOL/2026/LETTERINGS

Windows caminho:
- //servidor/SHARE/PROMO/ESPORTES/FUTEBOL/2026/LETTERINGS

---------------------------------------------------------------
> command line
---------------------------------------------------------------

*/
// Copia um texto para a área de transferência (Windows ou macOS).
// O texto vai por um arquivo temporário em UTF-8 para acentos e caracteres como & e # passarem intactos.
function copyToClipboard(str) {
	var tempFile = new File(tempPath + '/clipboard.txt');

	tempFile.encoding = 'UTF-8';

	if (appOs == 'Win') {
		padGravarTexto(tempFile, '﻿' + str); // lança: sem o arquivo, seria copiado outro texto (ou nenhum)
		system.callSystem(
			'cmd.exe /c powershell.exe -NoProfile -c "Get-Content -Raw -Encoding UTF8 -LiteralPath \'' +
				tempFile.fsName.replace(/'/g, "''") +
				'\' | Set-Clipboard"'
		);
	} else {
		padGravarTexto(tempFile, str);
		system.callSystem("LANG=en_US.UTF-8 pbcopy < '" + tempFile.fsName.replace(/'/g, "'\\''") + "'");
	}

	try {
		tempFile.remove();
	} catch (err) { }
}

// Um caminho em texto (o fsName, o digitado) para o new File e o new Folder: eles leem o texto como uma URI, e a pasta
// 'A%20B' (com esses três caracteres no nome) viraria 'A B'. o '%' que não é um código fica: eles já o deixam
function padLiteralPath(path) {
	return String(path).replace(/%(?=[0-9a-f]{2})/gi, '%25');
}

// O ponto único que transforma um caminho em texto (digitado, colado, gravado, ou um fsName) em Folder. sem %XX no texto,
// é o new Folder. com ele, há duas leituras, ao pé da letra (a pasta 'A%20B') e decodificada (smb://srv/VFX/MEU%20PROJETO
// colado do navegador): vale a que existe; sem nenhuma, a que chega mais fundo no disco; na dúvida, a decodificada, que é
// como o resto do host lê
function padFolderFromText(path) {
	if (padLiteralPath(path) == String(path)) return new Folder(path);

	var folder = new Folder(padLiteralPath(path));

	if (folder.exists) return folder;

	var decoded = new Folder(path);

	if (decoded.exists) return decoded;

	var above = padFirstExisting(folder);
	var aboveDecoded = padFirstExisting(decoded);

	if (above == null) return decoded;
	if (aboveDecoded == null || padDepth(above) > padDepth(aboveDecoded)) return folder;

	return padDepth(above) == padDepth(aboveDecoded) && above.fsName != aboveDecoded.fsName ? folder : decoded;
}

// O File de um caminho já lido do disco (um fsName, ou montado a partir de um): ao pé da letra
function padLiteralFile(path) {
	return new File(padLiteralPath(path));
}

// O File de um caminho em texto. com %XX, as mesmas duas leituras da pasta dele (padFolderFromText): a pasta do jeito
// que está escrita, e o nome também; ou a decodificada, e o texto todo era uma URI
function padFileFromText(path) {
	if (padLiteralPath(path) == String(path)) return new File(path);

	var file = padLiteralFile(path);
	var above = String(path).replace(/[\\\/][^\\\/]*$/, '');

	return above == String(path) || padFolderFromText(above).fsName == file.parent.fsName ? file : new File(path);
}

// O caminho como está no disco (padFolderFromText); sem %XX no texto, ele mesmo
function padPathOnDisk(path) {
	return padLiteralPath(path) == String(path) ? path : padFolderFromText(path).fsName;
}

// O caminho para um fluxo que o relê em texto a cada passo (o projeto novo, o coletar): a leitura do new Folder, a mesma do
// começo ao fim. sem %XX no texto, ele mesmo
function padDecodedPath(path) {
	return padLiteralPath(path) == String(path) ? path : new Folder(path).fsName;
}

// A pasta do caminho ou, se ela ainda não existir, a pasta pai mais próxima que existe.
// Retorna null se nada no caminho existir (ex: volume não montado).
function nearestExistingFolder(path) {
	return padFirstExisting(padFolderFromText(path));
}

function padFirstExisting(folder) {
	while (folder != null && !folder.exists) {
		folder = folder.parent;
	}

	return folder;
}

function padDepth(folder) {
	return PAD_CAMINHOS.barras(folder.fsName).split('/').length;
}

/**
 * macOS: quando um volume de rede já está montado, uma nova montagem do mesmo share
 * recebe um sufixo (/Volumes/VFX-1, /Volumes/VFX-2 ... /Volumes/VFX-5).
 * Retorna o caminho que realmente existe, testando o volume sem sufixo e as variantes -1 a -5.
 * Se nenhuma variante contém o caminho completo (ex: pasta de output ainda não criada),
 * escolhe o volume onde existe o maior trecho do caminho.
 * No Windows, ou fora de /Volumes, devolve o caminho original.
 * @param {string} pathStr - Caminho do macOS (/Volumes/SHARE/...)
 * @returns {string} Caminho existente (ou o original, se nada for encontrado)
 */
function resolveMacVolumePath(pathStr) {
	if (appOs != 'Mac' || !pathStr || typeof pathStr !== 'string') return pathStr;

	var match = pathStr.match(/^\/Volumes\/([^\/]+)(\/.*)?$/);

	if (!match) return pathStr;

	// o caminho original (ou a variante já informada) tem prioridade
	if (padFolderFromText(pathStr).exists) return pathStr;

	var baseName = match[1].replace(/-[1-5]$/, '');
	var parts = (match[2] || '').split('/').filter(function (p) {
		return p !== '';
	});
	var candidates = [match[1]];

	for (var i = 0; i <= 5; i++) {
		var name = i == 0 ? baseName : baseName + '-' + i;

		if (name != match[1]) candidates.push(name);
	}

	var bestPath = pathStr;
	var bestDepth = -1;

	for (var c = 0; c < candidates.length; c++) {
		var current = '/Volumes/' + candidates[c];

		if (!padFolderFromText(current).exists) continue;

		var depth = 0;

		for (var p = 0; p < parts.length; p++) {
			current += '/' + parts[p];

			if (!padFolderFromText(current).exists) break;
			depth++;
		}

		// caminho completo encontrado
		if (depth == parts.length) return current;

		if (depth > bestDepth) {
			bestDepth = depth;
			bestPath = '/Volumes/' + candidates[c] + (parts.length > 0 ? '/' + parts.join('/') : '');
		}
	}

	return bestPath;
}

// Abre uma pasta no sistema operacional (Windows ou macOS).
function openFolder(folderPath) {
	var folder = padFolderFromText(resolveMacVolumePath(folderPath)); // Obtém um objeto Folder representando o caminho da pasta (já ajustado para o volume montado)

	if (appOs == 'Win') {
		// Comando para abrir a pasta no Windows Explorer, com o caminho entre aspas (um espaço, '&' ou ',' no nome não
		// corta o caminho; o Windows não aceita '"' em nome de pasta). fsName já vem decodificado
		var winPath = String(folder.fsName).replace(/"/g, '');

		// a raiz de um drive (L:\) vai sem aspas: a barra do fim escaparia a aspa que fecha
		system.callSystem(/^[A-Za-z]:\\?$/.test(winPath) ? 'explorer ' + winPath : 'explorer "' + winPath + '"');
	} else if (appOs == 'Mac') {
		// Comando para abrir a pasta no Finder (macOS)
		// fsName já vem decodificado; aspas simples no shell (um '%', '$' ou '`' no nome não atrapalha)
		system.callSystem('open \'' + String(folder.fsName).replace(/'/g, "'\\''") + '\'');
	}
}

// Extensão de um nome de arquivo, com o ponto e em minúsculas ('' sem extensão).
function getFileExt(fileName) {
	var dotIndex = fileName.lastIndexOf('.');
	if (dotIndex === -1) return '';
	return fileName.substring(dotIndex).toLowerCase();
}
/*

---------------------------------------------------------------
> folders
---------------------------------------------------------------

*/

/*

---------------------------------------------------------------
> files
---------------------------------------------------------------

*/

function readFileContent(file) {
	var fileContent;

	file.open('r');
	file.encoding = 'UTF-8'; // → file encoding
	fileContent = file.read();
	file.close();

	return fileContent.toString();
}

// o erro de gravação, com o arquivo e o motivo
function padErroDeGravacao(path, motivo) {
	var p = PAD_CAMINHOS.barras(path);
	var at = p.lastIndexOf('/');

	return new Error('#PAD_170 - não foi possível gravar ' + p.substring(at + 1) + ' em ' + p.substring(0, at) + ': ' + (motivo || 'sem permissão, disco cheio ou rede fora') + '.');
}

// Grava o texto (UTF-8) por cima do arquivo e lança se o sistema disser que não gravou. file: um File ou um caminho
function padGravarTexto(file, texto) {
	var dest = file instanceof File ? file : new File(file);

	dest.encoding = 'UTF-8';
	if (dest.open('w') === false) throw padErroDeGravacao(dest.fsName, dest.error);

	var wrote = dest.write(texto) !== false;
	var why = dest.error;

	if (dest.close() === false || !wrote) throw padErroDeGravacao(dest.fsName, why || dest.error);

	return dest;
}

// saveTextFile e writeFileContent são dos _script.js dos templates (docs/scripts-de-template.md): devolvem o File e não
// lançam, para o script de antes não parar no meio; a falha vira um aviso ao painel. o host grava pelo padGravarTexto (aqui)
// ou pelo padGravarJson e pelo padGravarTrocando (disco.js), que lançam.
function saveTextFile(fileContent, filePath) {
	var newFile = new File(filePath);

	newFile.encoding = 'UTF-8'; // → file encoding
	return writeFileContent(newFile, fileContent);
}

function writeFileContent(newFile, fileContent) {
	var wrote = newFile.open('w') !== false;

	if (wrote) wrote = newFile.write(fileContent) !== false;
	if (newFile.close() === false || !wrote) padAviso(padErroDeGravacao(newFile.fsName, newFile.error).message);

	return newFile;
}

