/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> templates: a lista, as informações, a config e a importação
---------------------------------------------------------------

A pasta de templates de cada produção (lida pasta a pasta, listDir), os fixados e os recentes, o preview e a
config de um template ('_config.json'), a montagem do volume da rede e a importação do template (duplo clique).

*/

// Extensões de template permitidas
var PADX_TEMPLATE_EXT = ['.aep', '.aet'];

// Config do template: o que está no arquivo + o que falta, do padrão.
function padReadTemplateConfig(configFile) {
	var data = JSON.parse(readFileContent(configFile));

	for (var o in defaultTemplateConfigObj) {
		if (data.hasOwnProperty(o)) continue;

		data[o] = defaultTemplateConfigObj[o];
	}

	return data;
}

// Arquivos auxiliares do template (mesma base do nome do projeto).
function padTemplateFiles(projectFile) {
	var base = projectFile.path + '/' + deleteFileExt(projectFile.displayName);

	return {
		preview: new File(base + '_preview.png'),
		// vídeo de preview (opcional): '_preview.webm' ou '_preview.mp4'; sem vídeo, vale o png
		videos: [new File(base + '_preview.webm'), new File(base + '_preview.mp4')],
		config: new File(base + '_config.json'),
		script: new File(base + '_script.js')
	};
}

// Fixados e recentes dos templates: preferência de cada máquina, num arquivo da pasta temp deste computador
// ({ "<produção>": { favorites: [uri], recents: [uri], renderPresets: { uri: preset } } }), com o
// último preset de render usado em cada um. A lista de produções é que é compartilhada.
function padTemplateListsFile() {
	return new File(tempPath + '/template_lists.json');
}

function padReadTemplateLists() {
	var file = padTemplateListsFile();

	if (!file.exists) return {};

	try {
		var data = JSON.parse(readFileContent(file));

		return data && typeof data == 'object' ? data : {};
	} catch (err) {
		return {};
	}
}

// a: { production }
PADX.templateLists = function (a) {
	var item = padReadTemplateLists()[a.production] || {};

	return { favorites: item.favorites || [], recents: item.recents || [], renderPresets: item.renderPresets || {} };
};

// a: { production, favorites, recents, renderPresets }
PADX.saveTemplateLists = function (a) {
	var all = padReadTemplateLists();

	all[a.production] = { favorites: a.favorites || [], recents: a.recents || [], renderPresets: a.renderPresets || {} };
	saveTextFile(JSON.stringify(all, null, '\t'), padTemplateListsFile().fsName);

	return { ok: true };
};

// Cópia da última árvore de templates lida de cada produção (pasta temp deste computador): a janela de templates
// mostra a lista na hora ao abrir e relê a pasta em segundo plano. A árvore vai e volta como texto
// (JSON feito pelo painel), sem passar pelo JSON do ExtendScript, que é lento com listas grandes.
function padTreeCacheFile(production) {
	var folder = new Folder(tempPath + '/template_trees');

	if (!folder.exists) folder.create();

	return new File(folder.fsName + '/' + String(production).replace(/[\\\/:*?"<>|]+/g, '_') + '.json');
}

// a: { production } → { text } ('' sem cópia)
PADX.templateTreeCache = function (a) {
	var file = padTreeCacheFile(a.production);

	return { text: file.exists ? readFileContent(file) : '' };
};

// a: { production, text }
PADX.saveTemplateTreeCache = function (a) {
	saveTextFile(String(a.text || ''), padTreeCacheFile(a.production).fsName);

	return { ok: true };
};

PADX.openFolder = function (a) {
	var folder = new Folder(padMountedPath(padPath(a.path))); // no volume montado (VFX-1…); monta o share se preciso

	if (!folder.exists) throw new Error('#PAD_009 - pasta não encontrada: ' + folder.fsName);

	openFolder(folder.fsName);

	return true;
};

// A atração gravada no '_config.json' do template ('' sem config ou sem atração): o Preencher templates da janela
// PROMeiro filtra a lista por ela (#65)
function padTemplateAtracao(projectFile) {
	var config = padTemplateFiles(projectFile).config;

	if (!config.exists) return '';

	try {
		var cfg = JSON.parse(readFileContent(config));

		return (cfg.atracao && String(cfg.atracao.name || '')) || '';
	} catch (err) {
		return '';
	}
}

// Lista UMA pasta (sem descer nas subpastas), na ordem do sistema: { exists, path, name, entries }.
// O painel percorre a árvore pasta a pasta, em chamadas curtas, para o After Effects não ficar
// ocupado por muito tempo de uma vez (o painel continua animando e mostra o andamento).
// a: { path } (caminho de uma produção, normalizado aqui) ou { uri } (subpasta já listada)
PADX.listDir = function (a) {
	var path = a.uri ? a.uri : padPath(a.path);
	var folder = new Folder(path);

	if (!folder.exists) return { exists: false, path: padDisplayPath(path), name: '', entries: [] };

	var items = folder.getFiles();
	var entries = [];

	for (var i = 0; i < items.length; i++) {
		var name = items[i].displayName;

		if (items[i] instanceof Folder) {
			if (padIsJunkFolder(name)) continue; // autosave e logs ficam fora da lista

			entries.push({ type: 'folder', name: name, uri: items[i].absoluteURI });
		} else if (PADX_TEMPLATE_EXT.indexOf(getFileExt(name)) >= 0) {
			// a data de criação (os 'novos' da lista: os dos últimos 15 dias); sem ela, a última modificação
			var created = 0;

			try {
				created = (items[i].created || items[i].modified).getTime();
			} catch (err) { }

			entries.push({ type: 'item', name: name, uri: items[i].absoluteURI, fsName: items[i].fsName, created: created, atracao: padTemplateAtracao(items[i]) });
		}
	}

	return { exists: true, path: padDisplayPath(path), name: folder.displayName, entries: entries };
};

// A pasta de templates está num volume da rede que dá para montar? (macOS: /Volumes/<share>/…). a: { path }
// → { mountable, volume }
PADX.mountInfo = function (a) {
	var path = padPath(a.path) || String(a.path || '');
	var m = /^\/Volumes\/([^\/]+?)(?:-[1-5])?\//.exec(path);

	return { mountable: appOs == 'Mac' && !!m, volume: m ? m[1] : '' };
};

// Os servidores que uma ação vai precisar montar (os caminhos em /Volumes fora dos volumes montados), sem montar nem
// testar nada: o painel testa eles pelo Node (sem travar o After) e avisa os que não responderam (servidorFora).
// no modo local (ligado à mão) e no Windows, nenhum. a: { paths } → { servidores: [{ servidor, share }] }
PADX.servidoresParaMontar = function (a) {
	var paths = a && a.paths instanceof Array ? a.paths : [];
	var out = [];
	var seen = {};

	if (appOs != 'Mac' || padLocalForced()) return { servidores: out };

	for (var i = 0; i < paths.length; i++) {
		var path = padPath(paths[i]) || String(paths[i] || '');
		var where = psServidorDoCaminho(path, '', '');

		if (!where || seen[psServidorKey(where.server)] || psMountedSharePath(where.server, where.share)) continue;

		seen[psServidorKey(where.server)] = true;
		out.push({ servidor: where.server, share: where.share });
	}

	return { servidores: out };
};

// O painel testou os servidores pelo Node: os que não responderam não são montados (nem testados de novo pelo host)
// por uns minutos; os que responderam, montam sem o teste do host. a: { servidores: [fora], ok: [responderam] }
PADX.servidorFora = function (a) {
	var fora = a && a.servidores instanceof Array ? a.servidores : [];
	var ok = a && a.ok instanceof Array ? a.ok : [];
	var i;

	for (i = 0; i < fora.length; i++) psMarcarServidor(fora[i], false);
	for (i = 0; i < ok.length; i++) psMarcarServidor(ok[i], true);

	return { ok: true };
};

// Monta o share da pasta (quem abre a janela de templates pediu: é um clique). a: { path } → { mounted }
PADX.mountPath = function (a) {
	var path = padMountedPath(padPath(a.path) || String(a.path || ''));

	return { mounted: new Folder(path).exists };
};

// Preview, configuração e dicas de um template.
PADX.templateInfo = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var files = padTemplateFiles(projectFile);
	var info = {
		uri: projectFile.absoluteURI,
		name: deleteFileExt(projectFile.displayName),
		folder: Folder.decode(projectFile.parent.fsName),
		preview: files.preview.exists ? files.preview.fsName : null,
		video: null,
		hasConfig: files.config.exists,
		hasScript: files.script.exists,
		hasInputLayers: false,
		defaults: defaultTemplateConfigObj,
		config: null,
		configError: null
	};

	for (var v = 0; v < files.videos.length; v++) {
		if (files.videos[v].exists) {
			info.video = files.videos[v].fsName;
			break;
		}
	}

	if (files.config.exists) {
		try {
			info.config = padReadTemplateConfig(files.config);
			info.hasInputLayers = info.config.inputLayers != null;
		} catch (err) {
			info.configError = '#PAD_017 - esse template não tem um arquivo de configuração válido!';
		}
	}

	return info;
};

// Caminho no formato do sistema atual (rede Windows / macOS), como o criador de templates grava.
PADX.normalizePath = function (a) {
	return { path: padNoVolumeSuffix(padPath(a.path)) };
};

// Grava o '_config.json' do template (cria o arquivo se ele ainda não existir).
// a: { uri, config }
PADX.saveTemplateConfig = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var cfg = a.config;
	var erros = PAD_CONFIG_DO_TEMPLATE.validar(cfg);

	if (erros.length) throw new Error('#PAD_044 - ' + erros[0].texto);
	for (var cp = 0; cp < cfg.outputPath.length; cp++) cfg.outputPath[cp] = PAD_CONFIGURACAO.semEspacosAMais(cfg.outputPath[cp]); // sem espaços a mais
	if (cfg.inputFx == null) delete cfg.inputFx; // o efeito de variações é opcional

	var configFile = padTemplateFiles(projectFile).config;

	try {
		saveTextFile(JSON.stringify(cfg, null, '\t'), configFile.fsName);

		// confere o que foi gravado
		JSON.parse(readFileContent(new File(configFile.fsName)));
	} catch (err) {
		throw new Error('#PAD_045 - não foi possível gravar o arquivo de configuração: ' + err.message);
	}

	return { path: configFile.fsName };
};

// Importa o projeto do template. 'quiet': a pessoa já sabe das fontes faltando, então a janela
// "Resolve Fonts" (e outros avisos da importação) não aparece.
function padImportProject(projectFile, quiet) {
	if (quiet) app.beginSuppressDialogs();

	try {
		app.project.importFile(new ImportOptions(projectFile));
	} finally {
		if (quiet) app.endSuppressDialogs(false);
	}
}

// Importa o template para o projeto (duplo clique na lista) e organiza só o que entrou, como o preenchimento: as
// pastas e os itens que já estavam no projeto ficam como estavam. a: { uri, quiet }
PADX.importTemplate = function (a) {
	var projectFile = new File(a.uri);

	if (!projectFile.exists) throw new Error('#PAD_018 - arquivo do template não encontrado');

	var snapshot = padProjectSnapshot();

	padGroup('Importar Template', function () {
		padImportProject(projectFile, a.quiet);
		padOrganizeNewItems(snapshot);

		padRegisterTemplateUse({ name: decodeURI(projectFile.parent.name), path: decodeURI(projectFile.path) });
	});

	return { name: projectFile.displayName };
};

// Organiza só os itens que entraram no projeto depois de 'snapshot': cada um vai para a pasta configurada (criada se
// faltar); as pastas e os itens que já estavam ficam como estavam. Saem só as pastas novas que ficaram vazias (a do
// .aep importado e as de dentro dele). O botão Organizar continua organizando tudo (organizeProject).
function padOrganizeNewItems(snapshot) {
	var items = padNewItems(snapshot);
	var only = {};

	for (var i = 0; i < items.length; i++) {
		if (!(items[i] instanceof FolderItem)) only[items[i].id] = true;
	}

	populateProjectFolders(only);

	var removed = true;

	while (removed) {
		removed = false;

		for (var f = app.project.numItems; f >= 1; f--) {
			var folder = app.project.item(f);

			if (folder instanceof FolderItem && folder.numItems == 0 && !snapshot.ids[folder.id]) {
				folder.remove();
				removed = true;
			}
		}
	}
}
