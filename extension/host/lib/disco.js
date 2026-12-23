/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> disco: o caminho deste sistema, as pastas na rede e os arquivos
---------------------------------------------------------------

O que vai ao disco, sem regra do domínio: o caminho no formato deste sistema (padPath) e o de mostrar, criar a
pasta na rede (com os planos B e C), esperar a pasta aparecer, mover, comparar e achar um nome livre para o arquivo.
As libs antigas (lib/functions) e os módulos do host usam; daqui não se chama nenhum módulo.

*/

// O caminho no formato deste sistema, para File e Folder (regras/caminhos.js: a letra do mapa de drives vira o caminho
// de rede; no Mac, /Volumes/share e o volume que existe de fato, VFX-1 … VFX-5).
function padPath(pathStr) {
	if (appOs == 'Mac') return resolveMacVolumePath(PAD_CAMINHOS.paraMac(pathStr, padMapaDeDrives()));

	return PAD_CAMINHOS.paraWin(pathStr, padMapaDeDrives());
}

// Caminho para MOSTRAR nas janelas: sempre no formato do sistema atual (/Volumes/... no macOS,
// \\servidor\... no Windows), qualquer que seja o formato guardado (lista, config, workflow).
// O conversor de caminhos é a exceção: ele mostra os dois formatos.
function padDisplayPath(pathStr) {
	if (!pathStr) return pathStr || '';

	var path = padPath(pathStr) || String(pathStr);
	var shown;

	try {
		shown = Folder.decode(new Folder(path).fsName);
	} catch (err) {
		shown = path;
	}

	return padNoVolumeSuffix(shown);
}

// Sem o sufixo que o macOS põe ao montar o mesmo share de novo (/Volumes/VFX-1 → /Volumes/VFX): os caminhos são
// gravados e mostrados assim; o volume certo (resolveMacVolumePath, via padPath) só entra ao abrir, criar ou montar.
function padNoVolumeSuffix(path) {
	return String(path || '').replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1');
}

function padDisplayPaths(list) {
	var out = [];

	for (var i = 0; i < list.length; i++) out.push(padDisplayPath(list[i]));

	return out;
}

// O compartilhamento do caminho está acessível? macOS: /Volumes/SHARE com a primeira pasta do caminho dentro;
// Windows: \\servidor\share (ou a letra do drive) existe.
function padShareReachable(path) {
	var p = String(path || '').replace(/\\/g, '/');
	var mac = p.match(/^\/Volumes\/[^\/]+\/([^\/]+)/);

	if (mac) return padVolumeHas(p, mac[1]);

	var unc = p.match(/^\/\/[^\/]+\/[^\/]+/);

	if (unc) return new Folder(unc[0]).exists;

	var drive = p.match(/^[A-Za-z]:\//);

	return drive ? new Folder(drive[0]).exists : false;
}

function psShellQuote(text) {
	return "'" + String(text).replace(/'/g, "'\\''") + "'";
}

// O caminho no volume certo (VFX, VFX-1 … VFX-5), sem nunca montar: para o que roda sozinho, de tempos em tempos.
function padResolvedPath(path) {
	if (appOs != 'Mac' || !path) return path;

	return resolveMacVolumePath(path);
}

// O volume do caminho (/Volumes/X) tem a primeira pasta dele? (um volume desmontado não tem)
function padVolumeHas(path, first) {
	var volume = String(path).match(/^\/Volumes\/[^\/]+/);

	return !!volume && padFolderFromText(volume[0] + '/' + first).exists;
}

// A pasta existe? pela lista da pasta de cima, sem perguntar pelo nome dela: no compartilhamento de rede do macOS,
// perguntar por uma pasta que ainda não existe faz o sistema lembrar que "não existe" por uns segundos, e a pasta
// criada logo depois não aparece para o After Effects (o .aep não salva).
function padListedFolder(path) {
	var folder = new Folder(path);
	var parent = folder.parent;

	if (!parent || !parent.exists) return false;

	var items = parent.getFiles() || [];
	var name = decodeURI(folder.name).toLowerCase();

	// a lista vazia (ou que não veio) não prova nada: pergunta direto
	if (!items.length) return folder.exists;

	for (var i = 0; i < items.length; i++) {
		if (decodeURI(items[i].name).toLowerCase() == name) return items[i] instanceof Folder || new Folder(items[i].fsName).exists;
	}

	return false;
}

// Os volumes montados neste Mac (os nomes em /Volumes); [] no Windows.
function padMountedVolumes() {
	var out = [];

	if (appOs != 'Mac') return out;

	try {
		var list = new Folder('/Volumes').getFiles();

		for (var i = 0; i < list.length; i++) {
			if (list[i] instanceof Folder) out.push(decodeURI(list[i].name));
		}
	} catch (err) { }

	return out;
}

// o que o mkdir do sistema respondeu na última vez que o plano B rodou (para a mensagem de erro)
var padLastMkdir = '';

// O JSON de um arquivo. sem padrão: lê e deixa o erro subir (arquivo que falta ou JSON quebrado). com padrão: o
// arquivo que falta, o JSON quebrado ou um null valem o padrão
function padLerJson(file, padrao) {
	if (padrao === undefined) return JSON.parse(readFileContent(file));
	if (!file.exists) return padrao;

	try {
		var data = JSON.parse(readFileContent(file));

		return data == null ? padrao : data;
	} catch (err) {
		return padrao;
	}
}

// Grava o valor como JSON (UTF-8), sem deixar o arquivo pela metade (padGravarTrocando); lança se não gravou. file: um
// File ou um caminho; recuo: o do JSON.stringify ('\t'), ou nenhum
function padGravarJson(file, valor, recuo) {
	return padGravarTrocando(file, padJsonSemPares(recuo ? JSON.stringify(valor, null, recuo) : JSON.stringify(valor)));
}

// Grava o que é acessório (a lista de recentes, um pedido entre janelas, uma marca): a falha não derruba a ação, vira
// um aviso ao painel (calado: nem isso, quando nada se perde). → true se gravou
function padGravarAcessorio(file, valor, recuo, calado) {
	try {
		padGravarJson(file, valor, recuo);

		return true;
	} catch (err) {
		if (!calado) padAviso(err.message);

		return false;
	}
}

// O texto de um JSON com os caracteres de dois códigos (os emojis) escritos como \uXXXX: o mesmo valor, e um arquivo
// que volta igual ao ser relido, qualquer que seja o UTF-8 do ExtendScript para eles
function padJsonSemPares(texto) {
	return String(texto).replace(/[\uD800-\uDFFF]/g, function (c) {
		return '\\u' + c.charCodeAt(0).toString(16);
	});
}

// O texto lido é o gravado? sem contar o BOM e o tipo de quebra de linha (no Windows, o ExtendScript grava \r\n)
function padMesmoTexto(a, b) {
	var clean = function (t) {
		return String(t).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	};

	return clean(a) === clean(b);
}

// Grava um arquivo que não pode ficar pela metade (a configuração da equipe, os ajustes, a config do template): o texto
// vai para um arquivo de passagem na mesma pasta, é relido e conferido, e só então os dois trocam de lugar. O File.rename
// não passa por cima de um arquivo: o de antes sai para '<nome>.troca.<ext>' (padArquivoDaTroca, que quem lê sabe
// procurar no instante sem o arquivo), o novo entra, e o de antes é apagado. Falhando em qualquer ponto, o de antes
// volta e a função lança. → o File gravado
function padGravarTrocando(file, texto) {
	var path = file instanceof File ? file.fsName : new File(file).fsName;
	var name = padSlash(path).replace(/^.*\//, '');
	var side = padArquivoDaTroca(path);
	var pass = padComMarca(path, 'novo-' + new Date().getTime() + '-' + Math.floor(Math.random() * 100000));
	var out = false; // o de antes já saiu do lugar

	try {
		padGravarTexto(pass, texto);
		if (!padMesmoTexto(readFileContent(new File(pass)), texto)) throw padErroDeGravacao(path, 'o que foi gravado não é o que foi enviado (a rede caiu ou o disco encheu)');

		if (new File(path).exists) {
			// a sobra de uma troca antiga: o arquivo está no lugar, ela não serve mais
			if (side.exists) side.remove();
			if (!padTrocarNome(path, side.name)) throw padErroDeGravacao(path, 'o arquivo está em uso ou a pasta não deixa trocar');
			out = true;
		}

		if (!padTrocarNome(pass, name)) throw padErroDeGravacao(path, 'o arquivo novo não pôde entrar no lugar do de antes');
		if (!padMesmoTexto(readFileContent(new File(path)), texto)) throw padErroDeGravacao(path, 'o arquivo novo não ficou inteiro');
	} catch (err) {
		if (out) padDesfazerTroca(path, name);
		padApagar(pass);

		throw err;
	}

	if (out) padApagar(side.fsName);

	return new File(path);
}

// a troca que não terminou: o arquivo de antes de volta ao lugar
function padDesfazerTroca(path, name) {
	padApagar(path); // o novo, que não ficou inteiro
	padTrocarNome(padArquivoDaTroca(path).fsName, name);
}

// '/pasta/nome.json', 'troca' → '/pasta/nome.troca.json'
function padComMarca(path, mark) {
	return String(path).replace(/(\.[^.\/\\]*)?$/, '.' + mark + '$1');
}

// onde o arquivo de antes fica durante a troca do padGravarTrocando
function padArquivoDaTroca(path) {
	var side = new File(padComMarca(path, 'troca'));

	// o nome sem a codificação do File.name (%20): é o que o rename recebe
	return { fsName: side.fsName, name: padSlash(side.fsName).replace(/^.*\//, ''), exists: side.exists, remove: function () { return side.remove(); } };
}

// Troca o nome de um arquivo na mesma pasta, tentando mais duas vezes (alguém pode estar lendo ele agora). → true se trocou
function padTrocarNome(path, name) {
	for (var i = 0; i < 3; i++) {
		if (i) $.sleep(150);

		try {
			if (new File(path).rename(name)) return true;
		} catch (err) { }
	}

	return false;
}

function padApagar(path) {
	try {
		var file = new File(path);

		if (file.exists) file.remove();
	} catch (err) { }
}

// path: o caminho como está no disco (fsName), não uma URI: um '%20' de verdade no nome fica
function padEnsureFolder(path) {
	var folder = new Folder(padLiteralPath(path));

	// cria direto, sem perguntar antes se existe (na rede do macOS, perguntar por uma pasta que ainda não existe
	// atrasa ela aparecer depois de criada). falhou: as pastas de cima primeiro (o Folder.create não cria as
	// intermediárias em todo sistema) e de novo
	if (!folder.create()) {
		if (folder.parent && !folder.parent.exists) padEnsureFolder(folder.parent.fsName);
		folder.create();
	}
	if (!folder.exists) folder = padWaitFolder(folder.fsName, 2000);

	// plano B: o mkdir do sistema (o Folder.create falha calado em alguns compartilhamentos de rede)
	if (!folder.exists) {
		try {
			padLastMkdir = String(system.callSystem(appOs == 'Win'
				? 'cmd.exe /c mkdir "' + folder.fsName.replace(/"/g, '') + '" 2>&1'
				: 'mkdir -p ' + psShellQuote(folder.fsName) + ' 2>&1')).replace(/^\s+|\s+$/g, '');
		} catch (err) {
			padLastMkdir = err.message;
		}
		folder = padWaitFolder(folder.fsName, 4000);
	}

	// plano C: a pasta nasce neste computador e é levada para a rede (há compartilhamento que recusa criar a pasta
	// mas aceita receber uma pronta)
	if (!folder.exists) {
		padStageFolder(folder.fsName);
		folder = padWaitFolder(folder.fsName, 4000);
	}

	return folder;
}

// Cria neste computador (na pasta temporária) as pastas que faltam do caminho e leva a primeira delas, com as de
// dentro, para a pasta de cima que já existe: move; se não der, copia. Só dentro de um compartilhamento acessível
// (nunca uma pasta solta em /Volumes, que esconderia o volume da próxima vez que ele montar).
function padStageFolder(path) {
	var parts = [];
	var above = new Folder(padLiteralPath(path));

	try {
		if (!padShareReachable(path)) return;
	} catch (err) { }

	while (above && !above.exists && above.parent && parts.length < 30) {
		parts.unshift(decodeURI(above.name));
		above = above.parent;
	}
	if (!above || !above.exists || !parts.length) return;

	var stage = new Folder(tempPath + '/pad_pastas_' + new Date().getTime());
	var local = stage;

	stage.create();
	for (var i = 0; i < parts.length; i++) {
		local = new Folder(padLiteralPath(local.fsName + '/' + parts[i]));
		local.create();
	}
	if (!local.exists) return;

	var from = new Folder(padLiteralPath(stage.fsName + '/' + parts[0])).fsName;
	var to = new Folder(padLiteralPath(above.fsName + '/' + parts[0])).fsName;
	var said = '';

	try {
		if (appOs == 'Win') {
			said = String(system.callSystem('cmd.exe /c move "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" 2>&1'));
			if (!new Folder(padLiteralPath(to)).exists) said = String(system.callSystem('cmd.exe /c xcopy "' + from.replace(/"/g, '') + '" "' + to.replace(/"/g, '') + '" /E /I /Y 2>&1'));
		} else {
			said = String(system.callSystem('mv -n ' + psShellQuote(from) + ' ' + psShellQuote(to) + ' 2>&1'));
			if (!new Folder(padLiteralPath(to)).exists) said = String(system.callSystem('cp -R ' + psShellQuote(from) + ' ' + psShellQuote(above.fsName + '/') + ' 2>&1'));
		}
	} catch (err) {
		said = err.message;
	}

	if (PAD_TEXTO.trim(said)) padLastMkdir = PAD_TEXTO.trim(said);

	// a pasta de passagem sai (o que sobrou dela, se foi copiada em vez de movida)
	try {
		system.callSystem(appOs == 'Win' ? 'cmd.exe /c rmdir /S /Q "' + stage.fsName.replace(/"/g, '') + '" 2>&1' : 'rm -rf ' + psShellQuote(stage.fsName) + ' 2>&1');
	} catch (err) { }
}

// Espera a pasta aparecer: no compartilhamento de rede do macOS, uma pasta recém-criada pode demorar uns segundos
// para existir para o After Effects (o sistema guarda que ela "não existia"). listar a pasta de cima ajuda.
function padWaitFolder(path, ms) {
	var folder = new Folder(padLiteralPath(path));

	for (var waited = 0; !folder.exists && waited < ms; waited += 250) {
		if (folder.parent) folder.parent.getFiles();
		$.sleep(250);
		folder = new Folder(padLiteralPath(path));
	}

	return folder;
}

// 'path' existe e é o mesmo arquivo (padSameFile)? Senão, um nome livre (_2, _3...).
function padFreeFile(folderPath, fileName, src) {
	var dest = new File(folderPath + '/' + fileName);

	for (var n = 2; dest.exists && !padSameFile(dest, src); n++) {
		dest = new File(folderPath + '/' + fileName.replace(/(\.[^.]+)?$/, '_' + n + '$1'));
	}

	return dest;
}

// 'dest' é o mesmo arquivo que 'src' (uma cópia de uma coleta anterior)? o mesmo tamanho e os mesmos bytes em três
// trechos de 64 KB (o começo, o meio e o fim; o arquivo de até 192 KB, inteiro). a data não entra na conta: a cópia pode
// ganhar a de agora, e dois quadros renderizados no mesmo segundo têm a mesma. na dúvida (não deu para ler), não é o mesmo.
function padSameFile(dest, src) {
	try {
		if (!dest.exists || dest.length != src.length) return false;
	} catch (err) {
		return false;
	}

	return padSameBytes(dest, src);
}

var PAD_SAME_BYTES_CHUNK = 65536;

function padSameBytes(a, b) {
	var size = a.length;
	var chunk = PAD_SAME_BYTES_CHUNK;
	var spots = [0, chunk, 2 * chunk]; // até três trechos: o arquivo pequeno inteiro
	var same = false;

	if (size > 3 * chunk) spots = [0, Math.floor(size / 2), size - chunk];

	a.encoding = 'BINARY';
	b.encoding = 'BINARY';

	try {
		if (!a.open('r')) return false;

		try {
			if (!b.open('r')) return false;

			try {
				same = true;

				for (var i = 0; i < spots.length && same; i++) {
					a.seek(spots[i], 0);
					b.seek(spots[i], 0);
					if (a.read(chunk) !== b.read(chunk)) same = false;
				}
			} finally {
				b.close();
			}
		} finally {
			a.close();
		}
	} catch (err) {
		return false;
	}

	return same;
}

// A marca de um arquivo, para saber depois se alguém mexeu nele: [tamanho, data de modificação em ms]
function padFileMark(file) {
	try {
		var now = new File(file.fsName); // o File de antes pode guardar o tamanho e a data que já leu

		return [now.length, now.modified.getTime()];
	} catch (err) {
		return [0, 0];
	}
}

// O arquivo está como na marca (tamanho e data)? a rede pode arredondar a data: até 2 s vale como a mesma
function padUnchangedSince(file, length, time) {
	if (!time || !file.exists) return false;

	var now = padFileMark(file);

	return now[0] == length && Math.abs(now[1] - time) <= 2000;
}

function padSlash(path) {
	return String(path).replace(/\\/g, '/');
}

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

// Acesso a rede / arquivos do After Effects ('Allow Scripts to Write Files and Access Network').
function netAccess() {
	return app.preferences.getPrefAsLong('Main Pref Section', 'Pref_SCRIPTING_FILE_NETWORK_SECURITY') == 1;
}

function padRequireNetwork(code) {
	if (!netAccess()) throw new Error('#' + code + ' - sem acesso a rede... habilite "Allow Scripts to Write Files and Access Network" nas preferências');
}
