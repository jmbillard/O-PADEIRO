/* eslint-disable no-empty */
/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
/*

---------------------------------------------------------------
> 🔤 fontes: listar, coletar e instalar
---------------------------------------------------------------

*/

var FONT_FILE_EXTENSIONS = ['.ttf', '.otf'];

// Fontes usadas nos layers de texto de todas as comps, incluindo as que aparecem só em
// keyframes de texto. Retorna [{ name, location }] sem repetições (pelo nome da fonte).
function getProjectFonts() {
	var fonts = [];
	var seen = {};
	var compArray = getComps();

	function addFont(textDoc) {
		var fontName = textDoc.font;

		if (!fontName || seen[fontName]) return;

		seen[fontName] = true;
		fonts.push({ name: fontName, location: textDoc.fontLocation ? decodeURI(textDoc.fontLocation) : '' });
	}

	for (var c = 0; c < compArray.length; c++) {
		var comp = compArray[c];

		for (var l = 1; l <= comp.numLayers; l++) {
			var aLayer = comp.layer(l);

			if (!(aLayer instanceof TextLayer)) continue;

			try {
				var doc = aLayer.property('ADBE Text Properties').property('ADBE Text Document');

				addFont(doc.value);

				for (var k = 1; k <= doc.numKeys; k++) {
					addFont(doc.keyValue(k));
				}
			} catch (err) { }
		}
	}

	return fonts;
}

// Nome do arquivo copiado. As fontes do Adobe Fonts ficam em arquivos ocultos e numerados
// ('.../CoreSync/plugins/livetype/.r/.34534.otf'): nesse caso (ou sem extensão de fonte), o arquivo leva
// o nome PostScript da fonte e a extensão do formato de verdade (lido no começo do arquivo).
function fontCopyName(file, postScriptName) {
	var name = padDecodedName(file);
	var path = file.fsName.replace(/\\/g, '/');

	if (!/^\./.test(name) && !/\/CoreSync\/plugins\/livetype\//i.test(path) && /\.(ttf|otf|ttc|otc)$/i.test(name)) return name;

	return String(postScriptName || 'fonte').replace(/[\\\/:*?"<>|]+/g, '_') + fontFileExtension(file);
}

// '.otf' (CFF: começa com 'OTTO'), '.ttc' (coleção: 'ttcf') ou '.ttf' (TrueType).
function fontFileExtension(file) {
	var magic = '';

	try {
		file.encoding = 'BINARY';
		file.open('r');
		magic = file.read(4);
		file.close();
	} catch (err) {
		try {
			file.close();
		} catch (e) { }
	}

	if (magic === 'OTTO') return '.otf';
	if (magic === 'ttcf') return '.ttc';

	return '.ttf';
}

// Copia os arquivos das fontes usadas no projeto para 'savePath'.
// Retorna o caminho da pasta, ou '' se nenhuma fonte pôde ser copiada. fails (opcional): recebe os nomes das fontes
// que não puderam ser copiadas (o coletar avisa junto dos outros); sem ele, vira um aviso ao painel (padAviso)
function fontCopyTo(savePath, fails) {
	var saveFolder = padFolderFromText(savePath);
	var fonts = getProjectFonts();
	var copiedFiles = {};
	var failArray = [];

	if (!saveFolder.exists) saveFolder = padEnsureFolder(savePath); // na rede: com os planos B e C do padeiro

	for (var f = 0; f < fonts.length; f++) {
		var fontSrcFile = new File(fonts[f].location);

		// fontes sem arquivo no computador (ex: Adobe Fonts) não podem ser copiadas
		if (!fonts[f].location || !fontSrcFile.exists) {
			failArray.push(fonts[f].name);
			continue;
		}

		// estilos diferentes podem vir do mesmo arquivo
		if (copiedFiles[fontSrcFile.fsName]) continue;

		var fontFileName = fontCopyName(fontSrcFile, fonts[f].name);

		if (fontSrcFile.copy(new File(padLiteralPath(saveFolder.fsName + '/' + fontFileName)))) {
			copiedFiles[fontSrcFile.fsName] = true;
		} else {
			failArray.push(fonts[f].name);
		}
	}

	if (failArray.length > 0) {
		if (fails) {
			for (var k = 0; k < failArray.length; k++) fails.push(failArray[k]);
		} else padAviso('#PAD_034 - estas fontes não puderam ser copiadas: ' + padListaCurta(failArray) + '.');
	}

	if (saveFolder.getFiles().length == 0) {
		saveFolder.remove();
		return '';
	}

	return padPathOnDisk(savePath);
}

// Arquivos de fonte (.ttf / .otf) de uma pasta e das subpastas.
function getFontFiles(folder, fileArray) {
	var items = folder.getFiles();

	for (var i = 0; i < items.length; i++) {
		if (items[i] instanceof Folder) {
			getFontFiles(items[i], fileArray);
		} else if (FONT_FILE_EXTENSIONS.indexOf(getFileExt(items[i].displayName)) >= 0) {
			fileArray.push(items[i]);
		}
	}

	return fileArray;
}

// Instala as fontes de uma pasta (e subpastas) no sistema do usuário, sem janelas: o painel mostra
// o resultado. Retorna { total, installed, already, errors: [nomes], others: [nomes], unconfirmed: [nomes] } (unconfirmed: no Windows, as
// enviadas que não apareceram na pasta de fontes do sistema).
function installFonts(fontsPath) {
	return installFontFiles(padFolderFontFiles(fontsPath));
}

function installFontFiles(fontFiles) {
	return appOs == 'Win' ? installWinFonts(fontFiles) : installMacFonts(fontFiles);
}

// Os arquivos de fonte de uma pasta (e das subpastas); lança sem a pasta ou sem nenhum
function padFolderFontFiles(fontsPath) {
	var srcFolder = padFolderFromText(fontsPath);

	if (!srcFolder.exists) throw new Error('#PAD_006 - a pasta de fontes não foi localizada...');

	var fontFiles = getFontFiles(srcFolder, []);

	if (fontFiles.length == 0) throw new Error('#PAD_035 - nenhum arquivo .ttf ou .otf na pasta de fontes.');

	return fontFiles;
}

// Resumo da instalação em uma linha (aviso da barra).
function installFontsMessage(res) {
	var msg = 'fontes instaladas: ' + res.installed;

	if (res.already > 0) msg += ' · já instaladas: ' + res.already;
	if (res.errors.length > 0) msg += ' · não foi possível instalar: ' + res.errors.join(', ');
	if (res.others.length > 0) msg += ' · ' + padFontesOutras(res.others);
	if (res.unconfirmed.length > 0) msg += ' · enviadas, sem confirmação do Windows: ' + padListaCurta(res.unconfirmed, 3) + ' (confira na pasta Fontes)';

	return msg;
}

// O aviso das que não foram instaladas porque outra, diferente, já tem o nome delas
function padFontesOutras(names) {
	return 'não instaladas, há outra diferente com o mesmo nome de arquivo: ' + padListaCurta(names, 3);
}

// Pastas onde o sistema guarda as fontes instaladas.
function padSystemFontFolders() {
	if (appOs == 'Win') {
		var folders = [Folder.decode($.getenv('WINDIR') || 'C:/Windows') + '/Fonts'];
		var local = $.getenv('LOCALAPPDATA');

		if (local) folders.push(Folder.decode(local) + '/Microsoft/Windows/Fonts');

		return folders;
	}

	return ['~/Library/Fonts', '/Library/Fonts', '/System/Library/Fonts', '/System/Library/Fonts/Supplemental', '/Network/Library/Fonts'];
}

// O arquivo de fonte já está numa das pastas de fontes do sistema? → 'igual' (o mesmo nome e o mesmo tamanho), 'outra' (o
// nome é de outro arquivo: o Bold.ttf de outra família, ou outra versão) ou '' (não está). o Windows guarda a segunda de
// mesmo nome com um número (Bold_0.ttf), e o padeiro faz o mesmo no Mac (Bold_2.ttf, na pasta do usuário)
function padFontFileInSystem(file) {
	var win = appOs == 'Win';
	var folders = win ? padSystemFontFolders() : ['~/Library/Fonts'];
	var name = file.displayName;
	var there = padFontsWithName(name);

	for (var i = 0; i < there.length; i++) {
		if (padSameFontSize(there[i], file)) return 'igual';
	}

	// no Windows, o número só vem com outra de mesmo nome lá; no Mac, a outra pode ter saído depois
	if (!there.length && win) return '';

	for (var n = win ? 0 : 2; n < 10; n++) {
		for (var f = 0; f < folders.length; f++) {
			var numbered = new File(folders[f] + '/' + padLiteralPath(padNumberedName(name, n)));

			if (numbered.exists && padSameFontSize(numbered, file)) return 'igual';
		}
	}

	return there.length ? 'outra' : '';
}

// As que o Windows já recebeu nesta sessão do After com o nome de outra instalada: { 'bold.ttf|tamanho': true }. não vão de
// novo: ele recusou, ou trocou e outra voltou para o lugar (duas Bold.ttf ficariam se trocando)
var PAD_FONTES_REPETIDAS = PAD_FONTES_REPETIDAS || {};

function padFontKeyOfFile(file) {
	return file.displayName.toLowerCase() + '|' + file.length;
}

// Separa o que instalar: { send: [{ file, places }], already, others, kept, repeated }
//   a de mesmo nome que outra já instalada só vai se for a fonte que falta no projeto: a versão antiga do projeto não
//   entra ao lado da nova do sistema. places: onde está a de antes. a que não vai fica em others (não foi instalada)
//   duas de mesmo nome desta vez vão as duas, se forem fontes diferentes (o nome PostScript); outra versão, em others
//   kept: a que já foi nesta sessão (PAD_FONTES_REPETIDAS); repeated: a mesma fonte na pasta de dois templates
function padFontsToSend(fontFiles) {
	var out = { send: [], already: 0, others: [], kept: [], repeated: [] };
	var seen = {};
	var names = {}; // { 'bold.ttf': [File] }: as que vão
	var missing = null;

	for (var i = 0; i < fontFiles.length; i++) {
		var file = fontFiles[i];
		var key = padFontKeyOfFile(file);
		var name = file.displayName.toLowerCase();

		if (seen[key]) {
			out.repeated.push(key);
			continue;
		}

		var there = padFontFileInSystem(file);

		if (there == 'igual') {
			out.already++;
			continue;
		}

		var skip = false;

		if (there == 'outra') {
			missing = missing || padMissingFonts();
			skip = !padFontIsMissing(file, missing);
		}
		if (!skip && names[name]) skip = padSameFontNames(file, names[name]);
		if (skip) {
			out.others.push(file.displayName);
			continue;
		}

		seen[key] = true;

		if (there == 'outra' && PAD_FONTES_REPETIDAS[key]) {
			out.kept.push(file);
			continue;
		}

		names[name] = (names[name] || []).concat(file);
		out.send.push({ file: file, places: there == 'outra' ? padFontsWithName(file.displayName) : null });
	}

	return out;
}

// O arquivo tem um nome PostScript de uma das outras? (a mesma fonte, noutra versão)
function padSameFontNames(file, others) {
	var names = {};

	for (var o = 0; o < others.length; o++) {
		var list = padPostScriptNames(others[o]);

		for (var i = 0; i < list.length; i++) names[list[i].toLowerCase()] = true;
	}

	return padFontIsMissing(file, names);
}

// Os nomes PostScript (em minúsculas) das fontes que faltam no projeto aberto; vazio no After sem essa lista (antes do 2024)
function padMissingFonts() {
	var names = {};

	try {
		var used = app.project.usedFonts || [];

		for (var i = 0; i < used.length; i++) {
			if (used[i].font && used[i].font.isSubstitute) names[String(used[i].font.postScriptName).toLowerCase()] = true;
		}
	} catch (err) { }

	return names;
}

function padFontIsMissing(file, missing) {
	var any = false;

	for (var m in missing) {
		if (missing.hasOwnProperty(m)) any = true;
	}
	if (!any) return false;

	var names = padPostScriptNames(file);

	for (var i = 0; i < names.length; i++) {
		if (missing.hasOwnProperty(names[i].toLowerCase())) return true;
	}

	return false;
}

// Os nomes PostScript de dentro de um .ttf ou .otf (a tabela 'name', nameID 6), como o postScriptNames do fontbank.js;
// vazio se não deu para ler
function padPostScriptNames(file) {
	var names = [];
	var u16 = function (text, at) {
		return (text.charCodeAt(at) & 255) * 256 + (text.charCodeAt(at + 1) & 255);
	};
	var u32 = function (text, at) {
		return u16(text, at) * 65536 + u16(text, at + 2);
	};

	try {
		file.encoding = 'BINARY';
		if (!file.open('r')) return names;

		var tables = Math.min(u16(file.read(12), 4), 64); // um arquivo que não é fonte não faz ler 1 MB
		var dir = file.read(16 * tables);

		for (var t = 0; t < tables; t++) {
			if (dir.substr(16 * t, 4) != 'name') continue;

			file.seek(u32(dir, 16 * t + 8), 0);

			var table = file.read(u32(dir, 16 * t + 12));
			var count = u16(table, 2);
			var strings = u16(table, 4);

			for (var r = 0; r < count; r++) {
				var rec = 6 + 12 * r;

				if (u16(table, rec + 6) != 6) continue;

				// o nome é só ASCII: o UTF-16 vem com um zero antes de cada letra
				names.push(table.substr(strings + u16(table, rec + 10), u16(table, rec + 8)).split(String.fromCharCode(0)).join(''));
			}
		}
	} catch (err) { }

	try {
		file.close();
	} catch (err2) { }

	return names;
}

// O mesmo tamanho? sem dar para ler um dos dois, vale o nome
function padSameFontSize(a, b) {
	return !(a.length > 0 && b.length > 0) || a.length == b.length;
}

// 'Bold.ttf', 2 → 'Bold_2.ttf'
function padNumberedName(name, n) {
	return name.replace(/(\.[^.]*)?$/, '_' + n + '$1');
}

// Um texto dentro das aspas simples de uma string do PowerShell: a aspa dobra. ele aceita também as tipográficas
// (‘ ’ ‚ ‛) no lugar da reta: um D’ÁVILA no caminho fecharia a string
function padPowerShellText(text) {
	return String(text).replace(/(['\u2018\u2019\u201A\u201B])/g, '$1$1');
}

// Windows: instala pela pasta especial de fontes (Shell.Application), que registra a fonte para o usuário.
// O comando vai num arquivo .ps1 temporário: na linha do cmd ele estoura o limite de tamanho
// quando há muitas fontes. A que já está instalada não vai de novo (o Windows pode abrir uma janela perguntando, atrás do
// After). O PowerShell não diz se deu certo: só conta como instalada a que apareceu numa pasta de fontes do sistema; a
// que não apareceu vai em 'unconfirmed' (bloqueada pela empresa, ou o Windows gravou com outro nome). A que falta no
// projeto e tem o nome de outra já instalada vai uma vez por sessão; se o Windows trocar a de antes por ela, um aviso diz.
function installWinFonts(fontFiles) {
	var ps = [
		"Write-Host '------------- O PADEIRO -------------' -ForegroundColor white -BackgroundColor DarkRed",
		'$fonts = (New-Object -ComObject Shell.Application).Namespace(0x14)'
	];
	var plan = padFontsToSend(fontFiles);
	var res = { total: fontFiles.length, installed: 0, already: plan.already, errors: [], others: plan.others, unconfirmed: [] };
	var sent = [];
	var others = [];

	for (var i = 0; i < plan.send.length; i++) {
		var file = plan.send[i].file;

		sent.push(file);
		if (plan.send[i].places) {
			others.push(plan.send[i]);
			PAD_FONTES_REPETIDAS[padFontKeyOfFile(file)] = true;
		}
		ps.push("Write-Host '> instalando " + padPowerShellText(file.displayName) + "...'");
		// 4 = sem janela de progresso, 16 = 'sim para todos' (fonte já instalada)
		ps.push("$fonts.CopyHere('" + padPowerShellText(file.fsName) + "', 0x14)");
	}

	if (!sent.length) return padCountFonts(res, plan, plan.kept);

	var scriptFile = new File(tempPath + '/install_fonts.ps1');

	scriptFile.encoding = 'UTF-8';
	padGravarTexto(scriptFile, '\uFEFF' + ps.join('\r\n')); // lança: sem o script, nada seria instalado

	system.callSystem('cmd.exe /c powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + scriptFile.fsName + '"');

	try {
		scriptFile.remove();
	} catch (err) { }

	var refused = padFontsNotInSystem(sent, 2000);

	res.installed = sent.length - refused.length;
	padCountFonts(res, plan, plan.kept.concat(refused));

	var swapped = [];

	// a de antes agora tem o tamanho da enviada: o Windows trocou, em vez de guardar a enviada ao lado
	for (var o = 0; o < others.length; o++) {
		for (var p = 0; p < others[o].places.length; p++) {
			var place = new File(padLiteralPath(others[o].places[p].fsName));

			if (place.exists && padSameFontSize(place, others[o].file)) {
				swapped.push(others[o].file.displayName);
				break;
			}
		}
	}

	if (swapped.length) padAviso('o Windows trocou a fonte que já estava instalada com o mesmo nome de arquivo: ' + padListaCurta(swapped, 3) + ' (confira na pasta Fontes)');

	return res;
}

// Fecha a conta: os nomes das sem confirmação, e a repetida (noutro template) já instalada só se a primeira entrou
function padCountFonts(res, plan, refused) {
	var out = {};

	for (var i = 0; i < refused.length; i++) {
		res.unconfirmed.push(refused[i].displayName);
		out[padFontKeyOfFile(refused[i])] = true;
	}
	for (var r = 0; r < plan.repeated.length; r++) {
		if (!out[plan.repeated[r]]) res.already++;
	}

	return res;
}

// Dos arquivos, os que não estão nas pastas de fontes do sistema (o Windows pode levar um instante para gravar:
// espera até ms, ao todo).
function padFontsNotInSystem(files, ms) {
	var limit = new Date().getTime() + ms;
	var missing = files;

	while (true) {
		var still = [];

		for (var i = 0; i < missing.length; i++) {
			if (padFontFileInSystem(missing[i]) != 'igual') still.push(missing[i]);
		}

		missing = still;

		if (!missing.length || new Date().getTime() >= limit) break;

		$.sleep(250);
	}

	return missing;
}

// Onde há um arquivo com este nome nas pastas de fontes do sistema: [File]
function padFontsWithName(name) {
	var folders = padSystemFontFolders();
	var out = [];

	for (var i = 0; i < folders.length; i++) {
		var there = new File(folders[i] + '/' + padLiteralPath(name));

		if (there.exists) out.push(there);
	}

	return out;
}

// macOS: copia para ~/Library/Fonts (pasta do usuário, sem pedir senha). A que falta no projeto e tem o nome de outra já
// instalada entra ao lado, com um número (Bold_2.ttf): a de antes fica.
function installMacFonts(fontFiles) {
	var destFolder = new Folder('~/Library/Fonts');

	if (!destFolder.exists) destFolder.create();

	var installed = 0;
	var plan = padFontsToSend(fontFiles);
	var failed = [];
	var errors = [];
	var copied = [];

	for (var i = 0; i < plan.send.length; i++) {
		var file = plan.send[i].file;
		var destFile = new File(destFolder.fsName + '/' + padLiteralPath(file.displayName));

		for (var n = 2; destFile.exists && n < 10; n++) destFile = new File(destFolder.fsName + '/' + padLiteralPath(padNumberedName(file.displayName, n)));

		if (!destFile.exists && file.copy(destFile)) {
			installed++;
			copied.push(destFile.fsName);
		} else {
			failed.push(file);
			errors.push(file.displayName);
		}
	}

	// registra as copiadas no sistema na hora (como o Catálogo de Fontes): o macOS avisa os apps abertos e o After
	// Effects passa a enxergar a fonte sem reiniciar. (antes: 'atsutil databases -removeUser' e 'atsutil server
	// -shutdown', que apagavam o cache de fontes do usuário e só voltavam ao normal reiniciando ou relogando)
	if (copied.length) padRegisterMacFonts(copied);

	var res = padCountFonts({ total: fontFiles.length, installed: installed, already: plan.already, errors: errors, others: plan.others, unconfirmed: [] }, plan, failed);

	res.unconfirmed = []; // o 'unconfirmed' é do Windows; aqui a que falhou vai em 'errors'

	return res;
}

// macOS: CTFontManagerRegisterFontsForURL (CoreText) por um JavaScript for Automation (osascript), escopo 2: o do
// usuário, que fica. Já registrada (o macOS também registra sozinho o que entra em ~/Library/Fonts): sem efeito.
function padRegisterMacFonts(paths) {
	var lines = ['ObjC.import("CoreText");', 'ObjC.import("Foundation");', 'var paths = ['];

	for (var i = 0; i < paths.length; i++) {
		lines.push('\t"' + String(paths[i]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"' + (i < paths.length - 1 ? ',' : ''));
	}

	lines.push('];');
	lines.push('paths.forEach(function (p) {');
	lines.push('\ttry { $.CTFontManagerRegisterFontsForURL($.NSURL.fileURLWithPath(p), 2, null); } catch (e) { }');
	lines.push('});');

	var scriptFile = new File(tempPath + '/register_fonts.js');

	try {
		scriptFile.encoding = 'UTF-8';
		padGravarTexto(scriptFile, lines.join('\n'));
		system.callSystem('osascript -l JavaScript "' + scriptFile.fsName + '"');
	} catch (err) { }

	try {
		scriptFile.remove();
	} catch (err) { }
}

// Depois de instalar: o After Effects confere as pastas de fontes dele (2024.6 ou mais novo) e as camadas com uma
// fonte substituída (faltando ao abrir o projeto) passam para a fonte de verdade, se ela já aparece (o texto
// redesenha na hora). → { supported, replaced, missing: [nomes PostScript ainda substituídos] }
function padFontsSync() {
	if (!app.fonts || !app.project || app.project.usedFonts === undefined) return { supported: false, replaced: 0, missing: [] };

	try {
		if (app.fonts.pollForAndPushNonSystemFontFoldersChanges) app.fonts.pollForAndPushNonSystemFontFoldersChanges();
	} catch (err) { }

	var used = app.project.usedFonts;
	var swaps = [];
	var missing = [];
	var replaced = 0;
	var seen = {};

	for (var u = 0; u < used.length; u++) {
		var font = used[u].font;

		if (!font || !font.isSubstitute || seen[font.postScriptName]) continue;

		seen[font.postScriptName] = true;

		var real = padRealFont(font.postScriptName);

		if (real) swaps.push({ from: font, to: real });
		else missing.push(String(font.postScriptName));
	}

	if (swaps.length) {
		padUndoBegin('PADEIRO - fontes instaladas');

		try {
			for (var s = 0; s < swaps.length; s++) {
				try {
					app.project.replaceFont(swaps[s].from, swaps[s].to);
					replaced++;
				} catch (err) {
					missing.push(String(swaps[s].from.postScriptName));
				}
			}
		} finally {
			padUndoEnd();
		}
	}

	return { supported: true, replaced: replaced, missing: missing };
}

// A fonte instalada (não a substituta) com esse nome PostScript, ou null.
function padRealFont(postScriptName) {
	var list = [];

	try {
		list = app.fonts.getFontsByPostScriptName(postScriptName) || [];
	} catch (err) { }

	for (var i = 0; i < list.length; i++) {
		if (list[i] && !list[i].isSubstitute) return list[i];
	}

	return null;
}
