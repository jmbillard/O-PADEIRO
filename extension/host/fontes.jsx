/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> banco de fontes
---------------------------------------------------------------

Uma pasta na rede (configuração > FONTES) com as fontes dos projetos abertos. Quem copia é o painel da
barra (o Node, sem travar o After Effects): o host só diz quais fontes o projeto usa, onde estão os arquivos
e onde fica a pasta de fontes do projeto; instala as que faltam (do banco) e troca uma fonte por outra no
projeto inteiro.

'FONTS' no O_PADEIRO_GLOBAL_config.json (a seção bancoDeFontes da tabela de seções): { bank: '<pasta>', copyToBank: true, copyToProject: true }.
sem 'bank', o banco é a pasta BANCO DE FONTES no mesmo nível da pasta 'extension' na rede (ao lado do código do padeiro
e da configuração). deste computador (configuração > DESTE COMPUTADOR):
fontsUpload (a seção fontesNoBanco; false: as fontes deste computador não vão para o banco) e fontsCheck (a
fontesConferir; false: a barra só confere as fontes no clique em Fontes).

Requer o After Effects 2024 (24.0) ou mais novo (Project.usedFonts, replaceFont e app.fonts).

*/

// O banco padrão: a pasta BANCO DE FONTES ao lado da pasta 'extension' na rede (a do código que está rodando).
var PAD_FONT_BANK_NAME = 'BANCO DE FONTES';

function padDefaultFontBank() {
	try {
		return PAD_CONFIGURACAO.caminho(new Folder(PADX_HOST_PATH).parent.parent.fsName + '/' + PAD_FONT_BANK_NAME);
	} catch (err) {
		return '';
	}
}

// → { bank (o da configuração, '' = o padrão), copyToBank, copyToProject, defaultBank } (a seção bancoDeFontes da tabela de seções)
function padReadFonts() {
	var out = padLerSecao('bancoDeFontes');

	out.defaultBank = padDefaultFontBank();

	return out;
}

// A pasta do banco em uso: a da configuração ou, sem ela, a padrão.
function padFontBankPath(cfg) {
	return cfg.bank || cfg.defaultBank || '';
}

function padFontsSupported() {
	try {
		return !!(app.project && app.project.usedFonts !== undefined && app.fonts);
	} catch (err) {
		return false;
	}
}

// Onde ficam as fontes do projeto: a raiz da estrutura (a gravada no projeto ou a de cima da pasta de projetos) e o
// caminho da pasta de fontes nela (o do coletar, 02_ARQUIVOS/FONTS). → { roots: [a raiz e as duas de cima], sub } ou
// null sem o projeto salvo. mount: pode montar o share (só depois de um clique). não lê pastas
function padProjectFontsPlace(mount) {
	var file = app.project.file;
	var settings = padLerSecao('coletar');
	var sub = padColetarFolderPath(settings, 'fontes');
	var m = padMetaRead();
	var root = '';

	if (m.pasta) root = mount ? padMountedPath(padPath(m.pasta)) : padResolvedPath(padPath(m.pasta));
	else if (file) root = padColetarRoot(file, settings);

	if (!root || !sub) return null;

	var folder = padFolderFromText(root);
	var roots = [folder.fsName];
	var up = folder.parent;

	// o .aep fora da pasta de projetos (01PROJETOS/2026/x.aep): a raiz vira a pasta dele, e a de arquivos fica acima
	for (var i = 0; i < 2 && up && up.parent; i++) {
		roots.push(up.fsName);
		up = up.parent;
	}

	return { roots: roots, sub: sub };
}

// A pasta de fontes da estrutura do projeto (o coletar junta lá). '' sem o projeto salvo.
//   mount false (a barra, de tempos em tempos): o caminho da estrutura, sem ler pastas (ADR 0003: o Node do painel
//     acha a grafia que existe, PAD_FONTBANK.check);
//   mount true (um clique: instalar as fontes do projeto): pode montar o share e acha a pasta com a grafia que existir
//     (02ARQUIVOS/FONT no lugar de 02_ARQUIVOS/FONTS), regras/fontes-do-projeto.js
function padProjectFontsFolder(mount) {
	var place = padProjectFontsPlace(mount);

	if (!place) return '';
	if (!mount) return new Folder(padLiteralPath(place.roots[0] + '/' + place.sub)).fsName;

	var found = PAD_FONTES_DO_PROJETO.ondeProcurar(place.roots, place.sub, function (path) {
		var folder = new Folder(padLiteralPath(path));
		var items = folder.exists ? folder.getFiles() || [] : [];
		var names = [];

		for (var i = 0; i < items.length; i++) {
			if (items[i] instanceof Folder) names.push(padDecodedName(items[i]));
		}

		return names;
	});

	return found.fontes ? new Folder(padLiteralPath(found.fontes)).fsName : '';
}

// O que muda a resposta do fontsProject: a revisão do projeto (o After conta cada edição), o arquivo, o primeiro item (dois
// projetos nunca salvos podem ter a mesma revisão) e a configuração. '' onde o After não diz a revisão: a leitura é sempre inteira
function padFontsKey(cfg) {
	var revision;
	var first = '';

	try {
		revision = app.project.revision;
		if (app.project.numItems) first = app.project.item(1).id + ' ' + app.project.item(1).name;
	} catch (err) { }

	if (typeof revision != 'number' || isNaN(revision)) return '';

	return JSON.stringify([revision, app.project.numItems, first, app.project.file ? app.project.file.fsName : '', cfg, padLerSecao('fontesNoBanco'), padSigla()]);
}

// As fontes usadas no projeto aberto e onde ficam as pastas. leve o bastante para a barra chamar de tempos
// em tempos. → { supported, fonts: [{ name, family, style, location, missing, layers }], bank, copyToBank,
//   copyToProject, uploadDesteComputador, projectFonts, projectRoots, projectFontsSub, project, sigla, machine }
//   (projectRoots e projectFontsSub: onde o Node do painel procura a pasta de fontes com outra grafia e as fontes que
//   faltam na pasta de arquivos do projeto)
//
// a: { chave } a da última resposta, mandada pelo relógio d'O TIPÓGRAFO: se nada mudou, volta só { igual: true }, sem passar
// pelas camadas (usedFonts varre o projeto inteiro) nem pela rede. sem a chave, a leitura inteira
PADX.fontsProject = function (a) {
	var cfg = padReadFonts();
	var chave = padFontsKey(cfg);

	if (chave && a && a.chave === chave) return { igual: true };

	var out = {
		chave: chave,
		supported: padFontsSupported(),
		fonts: [],
		bank: padFontBankPath(cfg) ? padResolvedPath(padPath(padFontBankPath(cfg))) : '', // a barra lê de tempos em tempos: nunca monta
		bankDisplay: padFontBankPath(cfg),
		copyToBank: cfg.copyToBank,
		copyToProject: cfg.copyToProject,
		uploadDesteComputador: padLerSecao('fontesNoBanco'), // configuração > FONTES, neste computador
		projectFonts: '',
		projectRoots: [],
		projectFontsSub: '',
		project: app.project.file ? padDecodedName(app.project.file) : '',
		sigla: padSigla(),
		machine: system.machineName,
		os: appOs
	};

	if (!out.supported) return out;

	try {
		var place = padProjectFontsPlace(false);

		if (place) {
			out.projectFonts = new Folder(padLiteralPath(place.roots[0] + '/' + place.sub)).fsName;
			out.projectRoots = place.roots;
			out.projectFontsSub = place.sub;
		}
	} catch (err) { }

	var used = app.project.usedFonts;

	for (var i = 0; i < used.length; i++) {
		var font = used[i].font;

		if (!font) continue;

		var location = '';

		try {
			location = font.location ? String(font.location) : '';
		} catch (err) { }

		out.fonts.push({
			name: String(font.postScriptName),
			family: String(font.familyName || ''),
			style: String(font.styleName || ''),
			location: location && new File(location).exists ? location : '',
			missing: !!font.isSubstitute,
			layers: used[i].usedAt ? used[i].usedAt.length : 0
		});
	}

	return out;
};

// As fontes instaladas neste computador (para a troca): [{ name, family, style }]. pesado com muitas fontes:
// o painel guarda a lista e só pede de novo quando o total muda.
PADX.fontsInstalled = function (a) {
	if (!padFontsSupported()) return { count: 0, fonts: [] };

	var count = padInstalledFontCount();

	if (a && a.count === count) return { count: count, same: true };

	var fonts = [];

	padEachInstalledFont(function (font) {
		fonts.push({ name: String(font.postScriptName), family: String(font.familyName || ''), style: String(font.styleName || '') });
	});

	return { count: count, fonts: fonts };
};

// O total de fontes que o After Effects conhece (as substitutas também): muda quando uma fonte entra ou sai
function padInstalledFontCount() {
	var groups = app.fonts.allFonts;
	var count = 0;

	for (var g = 0; g < groups.length; g++) count += groups[g].length;

	return count;
}

// Cada fonte instalada que o After Effects conhece (sem as substitutas). Antes da versão 24 (sem app.fonts), nenhuma.
function padEachInstalledFont(fn) {
	var groups;

	try {
		groups = app.fonts.allFonts;
	} catch (err) {
		return;
	}

	for (var g = 0; g < groups.length; g++) {
		for (var f = 0; f < groups[g].length; f++) {
			var font = groups[g][f];
			var substitute = true;

			try {
				substitute = font.isSubstitute;
			} catch (err) { }

			if (!substitute) fn(font);
		}
	}
}

// Instalar fontes: uma entrada para os quatro jeitos (Windows ou macOS, sem janelas; as já instaladas ficam como estão).
// a.from:
//   'files'         → os arquivos de a.files (do banco de fontes ou da pasta de arquivos do projeto)
//                     → { installed, already, errors, unconfirmed } (unconfirmed: no Windows, as enviadas que não
//                     apareceram na pasta de fontes do sistema)
//   'projectFolder' → a pasta de fontes do projeto (02_ARQUIVOS/FONTS, ou a grafia que existir) e as subpastas: poucas
//                     e perto, a primeira tentativa do resolver → o de 'files', com none (none: sem a
//                     pasta ou sem fontes nela; não é erro)
//   'template'      → a pasta FONTS do template a.uri, e confere de novo → o do templateFonts (o que não instalou vai nas notas
//                     da chamada)
//   'project'       → as fontes coletadas do projeto ou, sem elas, as da pasta FONTS de cada template que o preencheu
//                     (padeiro:templates) → null (o resumo vai nas notas da chamada)
PADX.fontsInstall = function (a) {
	var from = a && a.from;

	if (from == 'files') return padInstallFontFiles(padExistingFiles(a.files));
	if (from == 'projectFolder') return padInstallProjectFolderFonts();
	if (from == 'template') return padInstallTemplateFonts(a.uri);
	if (from == 'project') return padInstallProjectFonts();

	throw new Error('#PAD_043 - método desconhecido: fontsInstall (' + from + ')');
};

// Os arquivos de fonte no sistema deste computador → { installed, already, errors, unconfirmed }
function padInstallFontFiles(files) {
	if (!files.length) throw new Error('#PAD_074 - banco de fontes: nenhum arquivo para instalar (o banco está acessível?).');

	var res = installFontFiles(files);

	if (res.others.length) padAviso('fontes ' + padFontesOutras(res.others) + '.');

	return { installed: res.installed, already: res.already, errors: res.errors, others: res.others, unconfirmed: res.unconfirmed };
}

function padExistingFiles(paths) {
	var files = [];

	for (var i = 0; i < (paths || []).length; i++) {
		var file = new File(padLiteralPath(paths[i])); // o caminho do Node, como está no disco

		if (file.exists) files.push(file);
	}

	return files;
}

function padInstallProjectFolderFonts() {
	var path = padProjectFontsFolder(true);
	var folder = path ? new Folder(padLiteralPath(path)) : null;
	var files = folder && folder.exists ? getFontFiles(folder, []) : [];

	if (!files.length) return { installed: 0, already: 0, errors: [], others: [], unconfirmed: [], none: true };

	var res = padInstallFontFiles(files);

	res.none = false;

	return res;
}

// Depois de instalar: o After Effects enxerga as fontes novas e as camadas com fonte substituída passam para a de
// verdade (fonts lib.js). o painel chama de segundo em segundo até não faltar nada. → { supported, replaced, missing }
PADX.fontsSync = function () {
	return padFontsSync();
};

// Troca fontes no projeto inteiro (desfaz com um Ctrl+Z). a: { swaps: [{ from, to }] } (nomes PostScript)
// → { done: [{ from, to }], failed: [{ from, to, reason }] }
PADX.fontsReplace = function (a) {
	if (!padFontsSupported()) throw new Error('#PAD_073 - trocar fontes precisa do After Effects 2024 ou mais novo.');

	var used = app.project.usedFonts;
	var done = [];
	var failed = [];

	padUndoBegin('PADEIRO - trocar fontes');

	try {
		for (var s = 0; s < (a.swaps || []).length; s++) {
			var swap = a.swaps[s];
			var from = null;
			var to = app.fonts.getFontsByPostScriptName(swap.to);

			for (var u = 0; u < used.length; u++) if (used[u].font && used[u].font.postScriptName == swap.from) from = used[u].font;

			if (!from) {
				failed.push({ from: swap.from, to: swap.to, reason: 'não está mais no projeto' });
				continue;
			}

			if (!to || !to.length || to[0].isSubstitute) {
				failed.push({ from: swap.from, to: swap.to, reason: 'a fonte nova ainda não está instalada' });
				continue;
			}

			try {
				app.project.replaceFont(from, to[0]);
				done.push({ from: swap.from, to: swap.to });
			} catch (err) {
				failed.push({ from: swap.from, to: swap.to, reason: err.message });
			}
		}
	} finally {
		padUndoEnd();
	}

	return { done: done, failed: failed };
};

/*

---------------------------------------------------------------
> fontes do template
---------------------------------------------------------------

O criador de templates copia as fontes do projeto para '<pasta do template>/FONTS'. Antes de importar,
o painel confere quais desses arquivos não estão instalados: sem isso o After Effects abre a janela
"Resolve Fonts" e troca as fontes pela padrão.

*/

// Nomes (em minúsculas) dos arquivos de fonte instalados: pastas do sistema e, no After Effects 24+,
// o arquivo de cada fonte que o próprio After Effects conhece (inclui gerenciadores de fontes).
function padInstalledFontFiles() {
	var names = {};
	var folders = padSystemFontFolders();

	for (var f = 0; f < folders.length; f++) {
		var folder = new Folder(folders[f]);

		if (!folder.exists) continue;

		var files = folder.getFiles();

		for (var i = 0; i < files.length; i++) {
			if (files[i] instanceof File) names[padDecodedName(files[i]).toLowerCase()] = true;
		}
	}

	padEachInstalledFont(function (font) {
		var location = '';

		try {
			location = font.location;
		} catch (err) { }

		if (location) names[padDecodedName(new File(location)).toLowerCase()] = true;

		// o Adobe Fonts guarda os arquivos com nomes embaralhados, numa pasta escondida: vale o nome da fonte
		// (PostScript, e a família + o estilo), que é como o arquivo do template costuma se chamar
		try {
			names['#' + padFontKey(font.postScriptName)] = true;
			names['#' + padFontKey(font.familyName + font.styleName)] = true;
		} catch (err) { }
	});

	return names;
}

// O nome de uma fonte para comparar: só letras e números, em minúsculas (MyriadPro-Regular → myriadproregular)
function padFontKey(name) {
	return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// A fonte do arquivo está instalada? pelo nome do arquivo (pastas do sistema) ou, sem ele, pelo nome da fonte:
// o arquivo do template (MyriadPro-Regular.otf) com a fonte do Adobe Fonts ativa (MyriadPro-Regular)
function padFontFileInstalled(installed, fileName) {
	if (installed[fileName.toLowerCase()]) return true;

	var base = padFontKey(fileName.replace(/\.[^.]+$/, ''));

	return !!base && !!installed['#' + base];
}

function padTemplateFontsFolder(uri) {
	return new Folder(padLiteralPath(new File(uri).parent.fsName + '/FONTS'));
}

// Fontes da pasta FONTS do template que não estão instaladas. a: { uri }
PADX.templateFonts = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var folder = padTemplateFontsFolder(a.uri);

	if (!folder.exists) return { hasFolder: false, total: 0, missing: [] };

	var files = getFontFiles(folder, []);
	var installed = padInstalledFontFiles();
	var missing = [];

	for (var i = 0; i < files.length; i++) {
		var name = padDecodedName(files[i]);

		if (!padFontFileInstalled(installed, name)) missing.push(name);
	}

	return { hasFolder: true, total: files.length, missing: missing };
};

function padInstallTemplateFonts(uri) {
	var folder = padTemplateFontsFolder(uri);

	if (!folder.exists) throw new Error('#PAD_006 - a pasta de fontes não foi localizada...');

	var res = installFonts(folder.fsName); // Windows ou macOS, sem janelas

	if (res.errors.length) padAviso('não foi possível instalar: ' + res.errors.join(', '));
	if (res.others.length) padAviso('fontes ' + padFontesOutras(res.others) + '.');

	return PADX.templateFonts({ uri: uri });
}

function padInstallProjectFonts() {
	padRequireNetwork('PAD_004');

	var m = padMetaRead();
	var settings = padLerSecao('coletar');
	var file = app.project.file;
	var folders = [];
	// sem ternário encadeado (o ExtendScript agrupa errado: com a pasta gravada, caía na conta pelo arquivo)
	var root = '';

	if (m.pasta) root = padMountedPath(padPath(m.pasta));
	else if (file) root = padColetarRoot(file, settings);
	var sub = padColetarFolderPath(settings, 'fontes');
	var list = padTemplatesList(m.templates);

	if (root && sub) {
		var collected = padFolderFromText(root + '/' + sub);

		if (collected.exists && getFontFiles(collected, []).length) folders.push(collected.fsName);
	}

	var own = folders.length > 0;

	for (var i = 0; !own && i < list.length; i++) {
		var tpl = padFolderFromText(padPath(list[i].path) + '/FONTS');

		if (tpl.exists) folders.push(tpl.fsName);
	}

	if (!folders.length && !list.length) throw new Error('#PAD_005 - esse projeto não tem fontes coletadas nem foi preenchido pelo padeiro...');
	if (!folders.length) throw new Error('#PAD_006 - a pasta de fontes não foi localizada...');

	var files = [];
	var failed = null;

	// uma pasta sem fontes não impede as outras. todas de uma vez: no Windows, um PowerShell e uma espera só
	for (var f = 0; f < folders.length; f++) {
		try {
			files = files.concat(padFolderFontFiles(folders[f]));
		} catch (err) {
			failed = failed || err;
		}
	}

	if (!files.length) throw failed;

	padAviso(installFontsMessage(installFontFiles(files)));

	return null; // Windows ou macOS, sem janelas
}

// Copia as fontes usadas no projeto para '<pasta>/FONTS' e abre a pasta. a: { path }
PADX.copyFonts = function (a) {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	var fontsPath = fontCopyTo(padPath(a.path) + '/FONTS');

	if (fontsPath != '') openFolder(fontsPath);

	return { path: fontsPath };
};
