/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> projeto (janela de projeto e aba TIPOS DE PROJETO da configuração)
---------------------------------------------------------------

A janela de projeto (O PROJETISTA) cria o projeto pela atração (abaixo) e edita os dados dele (a atração, o que é, o designer e as
pastas). Coletar os
arquivos é do botão COLETAR (coletar.jsx).

'TIPOS_DE_PROJETO' (antes 'PROJECT') no O_PADEIRO_GLOBAL_config.json (aba TIPOS DE PROJETO da configuração), a seção 'tiposDeProjeto' da tabela de seções
(regras/configuracao.js: a limpeza, os tokens e o padrão):
  tipos      → [{ name, path, output, icon }] (o nome antigo: categories): a lista "dentro de" da atração nova. os caminhos (o do
               projeto e o do output, opcional: a pasta de output proposta no projeto novo) levam tokens:
               {atracao} (sem ele, o tipo é a própria atração: MOOD MENSAL) {ano} {mes} {mes_extenso} (NOVEMBRO) {proximo_mes} (DEZEMBRO) {proximo_mes_num} (12)
               {ano_proximo_mes} (o ano do próximo mês: em dezembro, o que vem) {tipo} (o nome antigo do token ainda vale) {letra} (a primeira letra do nome sem o
               artigo: a pasta da letra dos filmes) {ano_producao} (o ano de produção do filme escolhido: NAO NAO OLHE
               (2022); sem ano, o token sai junto dos parênteses em volta). icon: um ícone do seletor (js/util.js)
Sem a seção (ou no formato antigo, com raiz e retrancas): sem tipos, e o "dentro de" vem das
atrações do índice.

*/

// Os tipos de projeto da atração nova, cada um dizendo se a pasta dela está acessível (o começo fixo do caminho,
// antes do primeiro token), e a pasta dos projetos deste computador, para quando não estiver (rede fora ou
// modo local; sem ela, a Área de Trabalho). → { tipos: [{ name, path, icon, reachable }], fallback }
PADX.projectTypes = function () {
	var list = padLerSecao('tiposDeProjeto').tipos;
	var local = padLocalMode();
	var checked = {};
	var out = [];

	for (var i = 0; i < list.length; i++) {
		var fixed = list[i].path.split('{')[0].replace(/\/[^\/]*$/, '');

		if (checked[fixed] == null) checked[fixed] = !local && fixed != '' && padFolderFromText(resolveMacVolumePath(padPath(fixed))).exists; // VFX-1… também vale

		out.push({ name: list[i].name, path: list[i].path, output: list[i].output, file: list[i].file || '', icon: list[i].icon, reachable: checked[fixed] });
	}

	return { tipos: out, fallback: padLerSecao('pastaDosProjetos') || '~/Desktop' };
};

/*
   quem editou e salvou: o padeiro não é avisado do salvar do After Effects (Ctrl+S, o salvar ao iniciar o render).
   a barra percebe em seguida que o arquivo foi salvo (projectStatus) e anota quem está usando, em memória; a
   anotação vai para o arquivo no salvamento seguinte. nos salvamentos do próprio padeiro, vai na hora.
   por dia: a anotação só muda (e o projeto só fica "modificado") no primeiro salvamento de cada pessoa no dia
*/

// Abre a pasta do projeto aberto: a da estrutura (gravada ao criar) ou a de cima da de projetos.
PADX.projectOpenFolder = function () {
	var file = app.project.file;
	var path = padMountedPath(padPath(padMetaRead().pasta)) || (file ? padColetarRoot(file, padLerSecao('coletar')) : '');

	if (!path || !padFolderFromText(path).exists) throw new Error('#PAD_091 - o projeto ainda não foi salvo.');

	openFolder(path);

	return { path: padDisplayPath(path) };
};

/*

---------------------------------------------------------------
> novo projeto pela claquete (janela de projeto, numa tela)
---------------------------------------------------------------

A claquete (ex: MAIS VOCE 30 10, TELA 9 11) acha a atração no índice da busca: pelo começo dela,
comparado com os padrões da atração ('pattern' no índice) e com o nome. A pasta da atração recebe a
estrutura do coletar (01_PROJETOS, 02_ARQUIVOS, 03_SAIDA…), aproveitando a que já existir.
  - o .aep é o nome da atração + o que é (MAIS VOCE SERVICO), em todos os tipos (filmes também: a
    pasta da letra é só o token {letra} do caminho do tipo)
No projeto ficam os dados do padeiro (padeiro:, em 'dados do projeto aberto'): a atração, o que é, o designer,
a pasta da estrutura e a de output (a do tipo ou a da atração no índice, quando ela existe ou é criada com
o projeto: sem output, não grava).

*/

// Os tokens de data num caminho de output de template ({ano}, {mes}, {mes_extenso}, {proximo_mes},
// {proximo_mes_num}, {ano_proximo_mes}) e o {atracao} (a atração do template): …/BBB/BBB {ano} vale todo ano. o
// que não é token fica como está (regras/tokens-do-caminho.js)
function padFillDateTokens(path, atracao) {
	var TOK = PAD_TOKENS_DO_CAMINHO;

	// depois dos tokens: um token vazio não deixa dois espaços (nem um espaço na ponta) no caminho de output
	return PAD_CONFIGURACAO.semEspacosAMais(TOK.preencher(path, TOK.valores(new Date(), { atracao: atracao ? TOK.nomeDoAep(atracao) : null })));
}

function padCompact(text) {
	return PAD_TOKENS_DO_CAMINHO.nomeDoAep(text).replace(/\s+/g, '');
}

// O índice da busca (a cópia guardada; baixa de novo se estiver velha e houver rede).
// As atrações do índice da busca, no formato que a janela usa:
// [{ tipo, groups: [{ name, projetos, outputs, caminhos, patterns }] }]. A cópia é a mesma do acessorista
// (psCopyToRead): baixada de novo se tiver mais de 30 s (no modo local, só a cópia).
function padIndexGroups() {
	var copy = psCopyToRead();
	var text = '';

	if (!(padLocalMode() && copy.exists) && !psCopyIsFresh(copy)) {
		try {
			text = padSearchDownload().text;
		} catch (err) { }
	}

	if (!text && copy.exists) {
		try {
			text = readFileContent(copy);
		} catch (err) { }
	}

	var data = null;

	try {
		data = JSON.parse(text);
		if (typeof data == 'string') data = JSON.parse(data); // o JSON mandado como texto
		// embrulhado pelo n8n: [{ indice: '<o JSON em texto>' }]
		if (data instanceof Array && data[0] && typeof data[0].indice == 'string') data = JSON.parse(data[0].indice);
	} catch (err) { }

	// o 'v' é um campo do JSON da equipe (o índice montado no n8n)
	if (!data || data.v != 2) throw new Error('#PAD_058 - não foi possível carregar o índice das atrações. verifique a conexão e o workflow.');

	var roots = data.roots || {};
	var full = function (path) {
		var m = /^([a-z]+):(.*)$/.exec(path || '');

		return m && roots[m[1]] ? roots[m[1]] + '/' + m[2] : path || '';
	};
	var groups = [];
	var list = data.atracoes || [];

	for (var i = 0; i < list.length; i++) {
		var a = list[i];

		if (!a || !a.name) continue;

		groups.push({
			name: a.name,
			projetos: a.proj ? [full(a.proj)] : [],
			outputs: a.out ? [full(a.out)] : [],
			caminhos: [],
			patterns: a.pattern || []
		});
	}

	return [{ tipo: { key: 'atracoes', label: 'ATRAÇÕES' }, groups: groups }];
}

// As pastas das letras dos filmes recentes no formato deste computador (o volume montado no Mac), sem ler nada
// dentro delas: quem lê é o Node do painel, sem travar o After. a: { parents: [...] } → { paths: [a pasta ou ''] }
PADX.projectFilmsParents = function (a) {
	var parents = a && a.parents instanceof Array ? a.parents : [];
	var paths = [];

	for (var i = 0; i < parents.length; i++) {
		var p = '';

		try {
			p = padResolvedPath(padPath(parents[i] || '')) || ''; // sem montar: só lista (o volume fora fica sem a pasta)
			if (p) p = padFolderFromText(p).fsName;
		} catch (err) { p = ''; }

		paths.push(p);
	}

	return { paths: paths };
};

// Os filmes recentes (o webhook dos filmes) que já têm pasta de projeto. a: { items: [{ parent, title }] } →
// { done: [bool], paths: [a pasta achada ou ''] }. parent: a pasta onde a do filme fica (a da letra, _N_); a pasta
// conta pelo título sem acento, sem pontuação e sem o ano (NAO NAO OLHE e NAO NAO OLHE (2022) são o mesmo filme).
// cada pasta de cima é lida uma vez só, pela lista dela (sem perguntar por uma pasta que ainda não existe:
// padListedFolder)
PADX.projectFilmsDone = function (a) {
	var items = a && a.items instanceof Array ? a.items : [];
	var lists = {};
	var done = [];
	var paths = [];

	for (var i = 0; i < items.length; i++) {
		var parent = padLiteralPath(padPathOnDisk(padResolvedPath(padPath(items[i].parent || '')))); // sem montar: só confere
		var key = PAD_TOKENS_DO_CAMINHO.nomeDoAep(String(items[i].title || '').replace(/\(\d{4}\)/g, ' '));
		var year = String(items[i].year || '');
		var found = '';

		if (parent && key) {
			if (!lists.hasOwnProperty(parent)) {
				var names = {};
				var folder = new Folder(parent);
				var files = padListedFolder(parent) ? folder.getFiles() || [] : [];

				for (var f = 0; f < files.length; f++) {
					if (!(files[f] instanceof Folder)) continue;

					var nm = padDecodedName(files[f]);
					var k = PAD_TOKENS_DO_CAMINHO.nomeDoAep(nm.replace(/\(\d{4}\)/g, ' '));
					var y = nm.match(/\((\d{4})\)\s*$/);

					if (!names.hasOwnProperty(k)) names[k] = [];
					names[k].push({ year: y ? y[1] : '', path: files[f].fsName });
				}

				lists[parent] = names;
			}

			// a com o mesmo ano ou, sem ela, uma antiga sem ano (a de outro ano é outro filme: um remake)
			var cands = lists[parent].hasOwnProperty(key) ? lists[parent][key] : [];

			for (var c = 0; c < cands.length && !found; c++) {
				if (year && cands[c].year == year) found = cands[c].path;
			}
			for (c = 0; c < cands.length && !found; c++) {
				if (!cands[c].year || !year) found = cands[c].path;
			}
		}

		done.push(found != '');
		paths.push(found);
	}

	return { done: done, paths: paths };
};

// Atrações cuja claquete começa com um dos padrões (ou com o nome), a mais específica primeiro.
// a: { claquete } → { claquete, matches: [{ name, tipo, path, display }] }
PADX.projectLookup = function (a) {
	if (!padCompact(a.claquete)) return { claquete: '', matches: [] };

	var index = padIndexGroups();
	var found = [];
	var seen = {};

	for (var c = 0; c < index.length; c++) {
		for (var g = 0; g < index[c].groups.length; g++) {
			var group = index[c].groups[g];
			var path = group.projetos[0] || group.caminhos[0] || '';

			if (!path) continue;

			var score = PAD_BUSCA_DA_ATRACAO.pelaClaquete(a.claquete, group.patterns.concat([group.name]));

			if (!score || seen[padCompact(group.name)]) continue;

			seen[padCompact(group.name)] = true;
			found.push({ name: group.name, tipo: index[c].tipo.label || '', path: path, display: padDisplayPath(padPath(path)), score: score });
		}
	}

	found.sort(function (x, y) {
		return y.score - x.score;
	});

	return { claquete: PAD_TOKENS_DO_CAMINHO.nomeDoAep(a.claquete), matches: found.slice(0, 6) };
};

// mount: monta o share se preciso (criar, salvar); sem ele, só confere (o plano da janela: um caminho fora dos
// volumes montados fica "não existe ainda", sem montar: o diálogo do macOS travaria o After)
function padNewProjectPlan(a, mount) {
	var settings = padLerSecao('coletar');
	var sub = padColetarFolderPath(settings, 'projeto') || '01_PROJETOS';
	// o último nível do quadro + o que é, ou o nome do tipo, ou a atração (regras/tokens-do-caminho.js)
	var fileBase = PAD_TOKENS_DO_CAMINHO.nomeDoProjeto(a);
	var root;

	if (!fileBase) throw new Error('#PAD_090 - escolha a atração.');
	root = padPathOnDisk(mount ? padMountedPath(padPath(a.path)) : padResolvedPath(padPath(a.path)));

	if (!root) throw new Error('#PAD_091 - sem pasta de destino: escolha a pasta.');

	padConferirPastaNova(root);

	// a pasta da atração já é a de projetos (…/01PROJETOS): a estrutura fica na de cima
	var rootFolder = new Folder(padLiteralPath(root)); // o caminho do disco, daqui em diante ao pé da letra
	var rootExists = padListedFolder(padLiteralPath(root));

	if (padIsProjectsFolderName(padDecodedName(rootFolder))) {
		// a de projetos pedida não existe, mas há outra com outra grafia ao lado (pediu …/PROJETOS e existe
		// …/01_PROJETOS): é essa, a que já existe (o .aep que está nela aparece no JÁ NA PASTA), ou a da estrutura da
		// pasta de cima, se nenhuma existir (nada de criar uma segunda pasta de projetos)
		if (!rootExists) {
			var top = rootFolder.parent.fsName;
			var topExists = padListedFolder(padLiteralPath(top));
			var other = topExists ? padExistingProjectsFolder(top, sub) : null;

			if (other) return { settings: settings, root: top, rootExists: true, projectsSub: '', projects: other.fsName, projectsExists: true, fileBase: fileBase };

			return { settings: settings, root: top, rootExists: topExists, projectsSub: sub, projects: top + '/' + sub, projectsExists: false, fileBase: fileBase };
		}

		return { settings: settings, root: rootFolder.parent.fsName, rootExists: true, projectsSub: '', projects: rootFolder.fsName, projectsExists: rootExists, fileBase: fileBase };
	}

	// a de projetos que já existir dentro dela (com outra grafia), sem criar nada aqui
	var projects = root + '/' + sub;
	var found = false;

	if (rootExists) {
		var existing = padExistingProjectsFolder(root, sub);

		if (existing) {
			projects = existing.fsName;
			found = true;
		}
	}

	return { settings: settings, root: root, rootExists: rootExists, projectsSub: sub, projects: projects, projectsExists: found, fileBase: fileBase };
}

// O compartilhamento (ou o volume, a letra) do caminho responde? sem ele, não se sabe o que existe lá dentro
function padLugarResponde(path) {
	var top = padSlash(path).match(/^(\/Volumes\/[^\/]+|\/\/[^\/]+\/[^\/]+|[A-Za-z]:)(?=\/|$)/);

	return !top || new Folder(padLiteralPath(/:$/.test(top[0]) ? top[0] + '/' : top[0])).exists;
}

// A pasta nova do caminho tem um nome que o Windows não aceita (regras/nome-de-pasta.js)? lança. a que já existe no disco
// vale como está, e a que não se sabe (a rede fora), também; o disco só é lido se algum nome não vale
function padConferirPastaNova(path) {
	var parts = padSlash(path).split('/');

	for (var i = 0; i < parts.length; i++) {
		var why = /^[A-Za-z]:$/.test(parts[i]) ? '' : PAD_NOME_DE_PASTA.recusa(parts[i]);

		if (why && !padListedFolder(padLiteralPath(parts.slice(0, i + 1).join('/'))) && padLugarResponde(path)) throw new Error('#PAD_193 - projeto: a pasta "' + parts[i] + '" não pode ser criada: ' + why + '. mude o nome.');
	}
}

// Antes de criar qualquer pasta: o .aep novo e a pasta de output nova (a.outputCreate) têm nome e tamanho que o Windows aceita?
// file: o .aep aberto (no lugar em que já está, vale). o disco só é lido se o destino não vale: perguntar pelo .aep antes de a
// pasta dele existir faz o Mac lembrar do "não existe" (padListedFolder)
function padConferirDestino(plan, a, file) {
	var name = plan.fileBase + '.aep';
	var path = plan.projects + '/' + name;

	var why = PAD_NOME_DE_PASTA.recusa(name) || padLongoDemais(path);

	if (why && !(file && padSamePath(file.fsName, padLiteralFile(path).fsName)) && !padLiteralFile(path).exists) {
		throw new Error('#PAD_193 - projeto: ' + name + ' não pode ser salvo: ' + why + '. mude o nome do projeto ou da pasta.');
	}

	if (a.output && a.outputCreate) padConferirPastaNova(padPathOnDisk(padMountedPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.output)))));
}

// A pasta de projetos que já existe dentro de root, em qualquer grafia (01_PROJETOS, 01 PROJETOS, PROJETOS…): pela
// lista da pasta e, se a lista não achou, pelas grafias comuns, direto pelo caminho (a sub, o nome da árvore, fica
// de fora: perguntar por ela, se não existir, faz o macOS lembrar que "não existe"). → Folder ou null
function padExistingProjectsFolder(root, sub) {
	var items = new Folder(padLiteralPath(root)).getFiles() || [];
	var found = null;

	for (var i = 0; i < items.length; i++) {
		if (padIsProjectsFolderName(padDecodedName(items[i])) && (items[i] instanceof Folder || new Folder(padLiteralPath(items[i].fsName)).exists)) found = new Folder(padLiteralPath(items[i].fsName));
	}

	return found || padProjectsVariant(root, sub);
}

// Os .aep (e .aet) da pasta e das subpastas logo dentro dela (um nível só), o último alterado primeiro:
// [{ name, ext, sub (a subpasta, '' no topo), modified (ms) }]. as pastas de autosave, logs, OLD… ficam de fora. é
// o plano B do JÁ NA PASTA: com o Node do painel, quem lê é o painel (a rede lenta não trava o After, ADR 0003)
function padAepList(folderPath, depth) {
	var out = [];

	padAepListInto(new Folder(padLiteralPath(folderPath)), '', depth || 0, out);

	return out.sort(function (a, b) {
		return b.modified - a.modified;
	});
}

function padAepListInto(folder, sub, depth, out) {
	if (!folder.exists) return;

	var items = folder.getFiles() || [];

	for (var i = 0; i < items.length; i++) {
		var name = padDecodedName(items[i]);

		if (/^\./.test(name)) continue;

		// os .aep e os .aet (ext: a lista d'O PROJETISTA mostra os dois; só o .aep do topo conta como nome repetido)
		if (items[i] instanceof File && /\.ae[pt]$/i.test(name)) {
			out.push({ name: name.replace(/\.ae[pt]$/i, ''), ext: /\.aet$/i.test(name) ? 'aet' : 'aep', sub: sub, modified: items[i].modified ? items[i].modified.getTime() : 0 });
		} else if (depth > 0 && items[i] instanceof Folder && !PAD_PASTA_LIXO.ehLixo(name)) {
			padAepListInto(items[i], name, depth - 1, out);
		}
	}
}

// As pastas criadas junto com o projeto novo: o .aep, as fontes, as imagens e os vídeos (e as sem tipo);
// áudio e dados o coletar cria quando aparecerem.
var PAD_PROJECT_KINDS = ['projeto', 'fontes', 'imagens', 'videos'];

// A estrutura de pastas de um projeto (configuração > coletar), para a árvore animada do projeto novo: cada pasta
// com a profundidade e o que ela recebe. → { folders: [{ name, depth, contents: ['projeto', 'imagens', …] }] }
/*

---------------------------------------------------------------
> pastas de um nível (ATRAÇÃO/PASTA/PASTA… e o output na janela de projeto)
---------------------------------------------------------------

As pastas dentro de uma pasta, lidas na hora, para a lista que abre a cada barra digitada. na pasta de uma atração
(e nas de baixo), a de cima da de projetos quando o caminho aponta para ela, e ficam de fora as da estrutura do
coletar (01_PROJETOS, 02_ARQUIVOS…, em qualquer grafia). plain (o output): só a pasta, sem tirar a estrutura. as de
autosave, logs, sem nome (New Folder…) e as escondidas nunca aparecem.

*/

// as pastas que entram nas listas: sem as escondidas, as de autosave, logs, sem nome… e, fora do output (plain), sem
// as da estrutura do coletar (skip) e a de projetos
function padFolderUseful(name, plain, skip) {
	if (/^\./.test(name) || PAD_PASTA_LIXO.ehLixo(name)) return false;

	return plain || !(skip[padFolderKey(name)] || padIsProjectsFolderName(name));
}

function padFolderSkip(plain) {
	var skip = {};

	if (plain) return skip;

	var settings = padLerSecao('coletar');

	for (var i = 0; i < settings.folders.length; i++) skip[padFolderKey(settings.folders[i].name)] = true;

	return skip;
}

// Os nomes de pasta que o Node do painel leu, só os que entram nas listas (sem ler nada aqui).
// a: { names, plain } → { names }
PADX.pastasUteis = function (a) {
	var names = a && a.names instanceof Array ? a.names : [];
	var skip = padFolderSkip(!!a.plain);
	var out = [];

	for (var i = 0; i < names.length; i++) {
		if (padFolderUseful(String(names[i]), !!a.plain, skip)) out.push(String(names[i]));
	}

	return { names: out };
};

// a: { path, plain, list, names } → { root, rootName, exists, folders: [{ name, path }], rootFs, listed }
// com o Node do painel (ADR 0003), duas chamadas sem ler nada aqui: list === false só converte o caminho (rootFs, a
// pasta como o sistema a vê, para o Node ler) e names (os nomes das pastas que o Node leu) monta a lista. sem o
// Node, o host lê (plano B). nunca monta: o caminho fora dos volumes montados é uma pasta que ainda não existe
PADX.projectFolders = function (a) {
	var root = padResolvedPath(padPath(a.path)); // listar nunca monta (só o que já está montado)

	if (!root) return { root: '', rootName: '', exists: false, folders: [], rootFs: '', listed: a.list !== false };

	var folder = padFolderFromText(root);

	if (!a.plain && padIsProjectsFolderName(padDecodedName(folder))) folder = folder.parent;
	if (a.list === false) return { root: padDisplayPath(folder.fsName), rootName: padDecodedName(folder), exists: null, folders: [], rootFs: folder.fsName, listed: false };

	var skip = padFolderSkip(!!a.plain);
	var folders = [];
	var i;
	var name;

	if (a.names instanceof Array) {
		for (i = 0; i < a.names.length; i++) {
			name = String(a.names[i]);
			if (padFolderUseful(name, !!a.plain, skip)) folders.push({ name: name, path: padDisplayPath(folder.fsName + '/' + name) });
		}
	} else {
		var items = folder.exists ? folder.getFiles() || [] : [];

		for (i = 0; i < items.length; i++) {
			name = padDecodedName(items[i]);

			if (!padFolderUseful(name, !!a.plain, skip)) continue;
			// o atalho de pasta vem do getFiles como File: só o nome sem extensão pergunta ao disco (como no coletar), e uma
			// pasta com milhares de arquivos não prende o After
			if (!(items[i] instanceof Folder || (!/\.[A-Za-z0-9]{1,5}$/.test(name) && new Folder(padLiteralPath(items[i].fsName)).exists))) continue;

			folders.push({ name: name, path: padDisplayPath(items[i].fsName) });
		}
	}

	folders.sort(function (x, y) {
		return x.name.toUpperCase() < y.name.toUpperCase() ? -1 : 1;
	});

	return { root: padDisplayPath(folder.fsName), rootName: padDecodedName(folder), exists: a.names instanceof Array ? true : folder.exists, folders: folders, rootFs: folder.fsName, listed: true };
};

// Os quadros da organização nova numa atração, para os exemplos da janela: as pastas 'depth' níveis abaixo da
// atração (o {ano}: qualquer ano) que têm dentro a pasta dos projetos da estrutura (01_PROJETOS), ou seja, as que o
// padeiro criou. as pastas antigas da mesma atração ficam de fora. a: { root, depth, here (a do ano de agora) }
// → { names: [nome] }. list === false (com o Node do painel, ADR 0003): só os caminhos como o sistema os vê, sem ler
// nada → { rootFs, hereFs, sub, depth, listed: false }: o Node anda pelas pastas. nunca monta
PADX.projectQuadros = function (a) {
	var mapa = padMapaDeDrives();
	var settings = padLerSecao('coletar');
	var sub = padColetarFolderPath(settings, 'projeto') || '01_PROJETOS';
	var level = [padFolderFromText(padResolvedPath(padPath(a.root)))]; // listar nunca monta
	var depth = Math.max(1, Math.min(3, a.depth || 1));

	if (a.list === false) return { rootFs: level[0].fsName, hereFs: a.here ? padFolderFromText(padResolvedPath(padPath(a.here))).fsName : '', sub: sub, depth: depth, listed: false };

	var hereKey = a.here ? PAD_CAMINHOS.chave(padFolderFromText(padResolvedPath(padPath(a.here))).fsName, mapa) : '';
	var names = [];
	var seen = {};
	var reads = 0;
	var i;
	var j;

	var folders = function (f) {
		var out = [];
		var items = [];

		if (++reads > 120) return out; // pasta enorme: para (os exemplos são um atalho, não uma lista completa)

		try {
			items = f.getFiles() || [];
		} catch (err) { }

		for (var k = 0; k < items.length; k++) {
			var n = padDecodedName(items[k]);

			if (items[k] instanceof Folder && !/^\./.test(n) && !PAD_PASTA_LIXO.ehLixo(n)) out.push(items[k]);
		}

		return out;
	};

	for (var d = 0; d < depth; d++) {
		var next = [];

		for (i = 0; i < level.length; i++) next = next.concat(folders(level[i]));
		level = next;
	}

	for (i = 0; i < level.length; i++) {
		if (PAD_CAMINHOS.chave(level[i].fsName, mapa) == hereKey) continue;

		var kids = folders(level[i]);

		for (j = 0; j < kids.length; j++) {
			var name = padDecodedName(kids[j]);
			var key = PAD_TOKENS_DO_CAMINHO.nomeDoAep(name);

			if (!key || seen[key] || !new Folder(padLiteralPath(kids[j].fsName + '/' + sub)).exists) continue;
			seen[key] = true;
			names.push(name);
		}
	}

	return { names: names };
};

PADX.projectShape = function () {
	var settings = padLerSecao('coletar');
	var list = padStructureFolders(settings, null);
	var byName = {};
	var out = [];

	for (var i = 0; i < settings.folders.length; i++) byName[settings.folders[i].name.toUpperCase()] = settings.folders[i].contents;
	for (var j = 0; j < list.length; j++) out.push({ name: list[j].name, depth: list[j].depth, contents: byName[String(list[j].name).toUpperCase()] || [] });

	return { folders: out };
};

// O que vai ser criado (a pasta, o nome do .aep, os .aep que já estão na pasta e o output). Não cria nada.
// a.list === false: o painel lê os .aep da pasta pelo Node (ADR 0003); o plano vem sem a lista (existing vazio) e
// com projectsFs, o caminho da pasta de projetos como o sistema o vê (o volume montado)
PADX.projectPlan = function (a) {
	var plan = padNewProjectPlan(a);
	var existing = plan.projectsExists && a.list !== false ? padAepList(plan.projects, 1) : [];
	var rootFolder = new Folder(padLiteralPath(plan.root));
	var exists = false;

	// o mesmo nome em outra caixa de letras também é ele (o macOS e o Windows não diferenciam)
	for (var i = 0; i < existing.length; i++) if (String(existing[i].name).toUpperCase() == String(plan.fileBase).toUpperCase() && existing[i].ext != 'aet' && !existing[i].sub) exists = true;

	var outputPath = a.output ? padResolvedPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.output))) : '';

	return {
		root: padDisplayPath(plan.root),
		rootName: padDecodedName(rootFolder),
		rootExists: plan.rootExists,
		projects: padDisplayPath(plan.projects),
		projectsName: padDecodedName(new Folder(padLiteralPath(plan.projects))),
		projectsExists: plan.projectsExists,
		projectsFs: plan.projectsExists ? new Folder(padLiteralPath(plan.projects)).fsName : '',
		listed: a.list !== false,
		fileBase: plan.fileBase,
		fileName: plan.fileBase + '.aep',
		existing: existing,
		exists: exists,
		sigla: padSigla(),
		output: outputPath ? padDisplayPath(outputPath) : ''
	};
};

// A pasta onde o navegador de pastas abre (o clique no caminho do projeto ou do output): a do caminho ou, se ela ainda
// não existe, a mais próxima que existe subindo pelo caminho (regras/pasta-mais-proxima.js). nunca monta; cada pasta
// é conferida pela lista da mãe (padListedFolder). a: { path } → { path } ('' se nada do caminho existe)
PADX.pastaMaisProxima = function (a) {
	var path = a.path ? padPathOnDisk(padResolvedPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.path)))) : '';
	var found = PAD_PASTA_MAIS_PROXIMA.achar(path, function (p) {
		return /^(\/|[A-Za-z]:\/|\/\/[^\/]+\/[^\/]+)$/.test(p) ? new Folder(p).exists : padListedFolder(padLiteralPath(p));
	});

	return { path: found ? padDisplayPath(found) : '' };
};

// A pasta do projeto que o PROMeiro tem (o caminho do Windows, com a letra ou de rede) como este computador a vê: a
// letra pelo mapa de drives e, no Mac, o volume montado. '' quando não dá para converter (no Mac, a letra fora do mapa
// de drives): O PROJETISTA fica com a pasta do índice. não confere se a pasta existe. a: { path } → { path }
PADX.localPath = function (a) {
	var path = a.path ? padPath(PAD_CONFIGURACAO.semEspacosAMais(String(a.path))) : '';
	var ok = appOs == 'Mac' ? /^\//.test(path) : /^([A-Za-z]:|\/\/|\\\\)/.test(path);

	return { path: ok ? padDisplayPath(path) : '' };
};

// Os .aep existem neste computador? (a lista dos projetos recentes d'O PROJETISTA só mostra os que existem)
// a: { paths, list } → { fs, existem, pastas }: fs, cada caminho como o sistema o vê ('' quando o volume não está
// montado aqui); list === false só converte (o Node do painel confere o disco, ADR 0003); sem isso o host confere:
// existem (o arquivo está lá) e pastas (a pasta-mãe lê: só com ela o arquivo que falta é um arquivo apagado).
// nunca monta e nunca abre nada
PADX.projectAepsExistem = function (a) {
	var paths = a.paths instanceof Array ? a.paths : [];
	var fs = [];
	var existem = [];
	var pastas = [];

	for (var i = 0; i < paths.length; i++) {
		var resolved = padResolvedPath(padPath(String(paths[i])));
		var file = resolved ? padFileFromText(resolved) : null;

		fs.push(file ? file.fsName : '');
		existem.push(!!(file && a.list !== false && file.exists));
		pastas.push(!!(file && a.list !== false && file.parent && file.parent.exists));
	}

	return { fs: fs, existem: a.list === false ? null : existem, pastas: a.list === false ? null : pastas };
};

// Abre um projeto que já está na pasta (a lista JÁ NA PASTA do projeto novo).
// a: { path, atracao, quadro, tipo, pasta, card } → { file, opened, envio }
// envio: o aviso ao n8n de todo .aep aberto pelo JÁ NA PASTA (o registro do projeto e, com o card, o designer no
// card; regras/webhook-do-projeto.js), ou null. a atração vai como o projeto aberto a gravou (padeiro:atracao, a pasta, o output); sem os
// dados do padeiro, a que a janela escolheu. o card só vai no envio, nunca no projeto (ADR 0001). sem abrir (o
// designer cancelou no "salvar o projeto aberto?" do After), nada é enviado
PADX.projectOpenFile = function (a) {
	var file = padFileFromText(padMountedPath(padPath(a.path)));

	if (!file.exists) throw new Error('#PAD_112 - o projeto não foi encontrado: ' + padDisplayPath(file.fsName));

	app.open(file);

	var opened = !!app.project.file && padSamePath(app.project.file.fsName, file.fsName);
	var envio = null;

	if (opened) {
		var m = padMetaRead();
		var has = !!m.atracao;

		envio = padEnvioDoProjeto('aberto', {
			atracao: has ? m.atracao : a.atracao,
			quadro: has ? m.quadro : a.quadro,
			tipo: a.tipo,
			card: a.card || null,
			filme: a.filme || null
		}, has && m.pasta ? padNoVolumeSuffix(m.pasta) : String(a.pasta || ''), has ? padNoVolumeSuffix(m.output) : '', padDisplayPath(file.fsName));
	}

	return { file: padDisplayPath(file.fsName), opened: opened, envio: envio };
};

// A pasta existe e aceita arquivos novos? (o After Effects só diz "File couldn't be opened for writing")
// No macOS, o After Effects precisa da permissão para os volumes de rede (sem ela, não lista nem cria pastas lá)
function padMacPrivacyHint() {
	return appOs == 'Mac' ? '. confira também Ajustes do Sistema > Privacidade e Segurança > Arquivos e Pastas > After Effects > Volumes de Rede' : '';
}

// a mensagem diz qual pasta falta (a primeira que não existe no caminho) e o que o sistema respondeu
function padCheckWritable(path) {
	var folder = padWaitFolder(path, padPastaRecusada(path) ? 0 : 3000); // já recusada: não há o que esperar

	if (folder.exists) return;

	var missing = folder;

	while (missing.parent && !missing.parent.exists) missing = missing.parent;

	// 'pedido': o caminho inteiro que o padeiro quis usar (para o diagnóstico: de onde veio o nome da pasta)
	throw new Error('#PAD_091 - não foi possível criar a pasta ' + padDecodedName(missing) + ' em ' + padDisplayPath(missing.parent ? missing.parent.fsName : path) + (padLastMkdir ? ' (' + padLastMkdir + ')' : ' (sem permissão ou rede fora?)') + padMacPrivacyHint() + '.' + padFolderPeek(missing.parent) + ' [pedido: ' + padDisplayPath(path) + ']');
}

// Para o diagnóstico: o que o After Effects e o sistema veem dentro da pasta (até 8 nomes de cada)
function padFolderPeek(folder) {
	if (!folder) return '';

	var names = [];
	var items = folder.getFiles() || [];
	var shell = '';

	for (var i = 0; i < items.length && i < 8; i++) names.push(padDecodedName(items[i]) + (items[i] instanceof Folder ? '/' : ''));

	try {
		shell = String(system.callSystem(appOs == 'Win'
			? 'cmd.exe /c dir /b "' + folder.fsName.replace(/"/g, '') + '" 2>&1'
			: 'ls -1 ' + psShellQuote(folder.fsName) + ' 2>&1 | head -8')).replace(/^\s+|\s+$/g, '').replace(/[\r\n]+/g, ', ');
	} catch (err) {
		shell = err.message;
	}

	return ' [o After Effects vê: ' + (names.join(', ') || 'nada') + ' | o sistema vê: ' + (shell || 'nada') + ']';
}

// O aviso (warnings, na resposta) de que a pasta de output nova não pôde ser criada: o projeto é salvo sem output
function padAvisoSemOutput(path) {
	return '#PAD_091 - o projeto foi salvo, mas sem output: não foi possível criar a pasta ' + path + ' (sem permissão ou rede fora?). escolha a pasta de output e salve de novo.';
}

// Cria a estrutura e salva o .aep. a: plano + { output, outputCreate, mode: '' | 'increment' }
// → { file, root, envio, warnings (só quando a pasta de output nova não pôde ser criada) }
// (o .aep que já existe: 'increment' salva como … 2; sem mode, erro. abrir o existente é o projectOpenFile)
PADX.projectCreate = function (a) {
	padLastMkdir = '';

	var plan = padNewProjectPlan(a, true);

	padConferirDestino(plan, a, null);
	padColetarStructure(plan.root, plan.settings, PAD_PROJECT_KINDS);

	var projects = plan.projectsSub ? padColetarResolve(plan.root, plan.projectsSub, true) : plan.projects;
	var base = plan.fileBase;
	var file = padLiteralFile(projects + '/' + base + '.aep');

	padCheckWritable(projects);

	if (file.exists && a.mode == 'increment') {
		for (var n = 2; file.exists && n < 1000; n++) file = padLiteralFile(projects + '/' + base + ' ' + n + '.aep');
		// sem um nome livre, não salva: o último tentado é de outro projeto
		if (file.exists) throw new Error('#PAD_092 - já existe ' + base + '.aep em ' + padDecodedName(new Folder(padLiteralPath(projects))) + ', e também do ' + base + ' 2 ao ' + (n - 1) + ': mude o "o que é".');
	} else if (file.exists) {
		throw new Error('#PAD_092 - já existe ' + base + '.aep em ' + padDecodedName(new Folder(padLiteralPath(projects))) + '.');
	}

	// a pasta de output: criada se pedido (outputCreate); vai para os metadados só a que existir (pular: não grava)
	var output = a.output ? padFolderFromText(padMountedPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.output)))) : null; // a mesma leitura da pasta do projeto

	if (output && !output.exists && a.outputCreate) output = padCreateFolder(output);

	// os dados só ficam no projeto se ele for salvo na pasta: se salvar falhar, voltam os de antes
	var packet = app.project.xmpPacket;

	padMetaWrite({
		atracao: String(a.atracao || ''),
		quadro: String(a.quadro || ''),
		oQueE: String(a.what || ''),
		designer: padSigla(),
		pasta: padDisplayPath(plan.root),
		output: output && output.exists ? padDisplayPath(output.fsName) : '',
		criado: padToday()
	}, padDecodedName(file).replace(/\.aep$/i, ''));

	try {
		try {
			app.project.save(file);
		} catch (first) {
			// a pasta recém-criada na rede pode demorar a aceitar arquivos: espera e tenta de novo
			padWaitFolder(projects, 2000);
			$.sleep(1000);
			app.project.save(file);
		}
	} catch (err) {
		app.project.xmpPacket = packet;
		throw new Error('#PAD_091 - não foi possível salvar o projeto em ' + padDisplayPath(projects) + ' (sem permissão de escrita na pasta?)' + padMacPrivacyHint() + '.');
	}

	var aep = padDisplayPath(file.fsName);
	var root = padDisplayPath(plan.root);

	// envio: o aviso ao n8n pelo webhook do projeto (a atração nova ou escolhida por um card), ou null. quem envia é o
	// painel, em segundo plano (o Node primeiro, ADR 0003): a criação não espera nem falha por ele
	var hasOutput = !!output && output.exists;
	var res = { file: aep, root: root, envio: padEnvioDoProjeto('criado', a, root, hasOutput ? padDisplayPath(output.fsName) : '', aep) };

	if (output && !hasOutput && a.outputCreate) res.warnings = [padAvisoSemOutput(padDisplayPath(output.fsName))];

	return res;
};

// O .aep está dentro da pasta gravada no projeto (padeiro:pasta)? sem pasta gravada, vale. o volume com sufixo
// (VFX-1) conta como o mesmo.
function padInRoot(file) {
	var mapa = padMapaDeDrives();
	var root = padMetaRead().pasta;

	if (!root) return true;

	var key = function (path) {
		return padDisplayPath(path).replace(/\\/g, '/').replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1').replace(/\/+$/, '').toLowerCase() + '/';
	};

	if (key(file.fsName).indexOf(key(root)) == 0) return true;

	// o mesmo lugar escrito de outro jeito (\\servidor\… x /Volumes/…, a letra do drive): a chave da rede do coletar
	try {
		var here = PAD_CAMINHOS.chave(file.fsName, mapa);

		return here.indexOf(PAD_CAMINHOS.chave(root, mapa)) == 0 || here.indexOf(PAD_CAMINHOS.chave(padPathSemDisco(root) || root, mapa)) == 0;
	} catch (err) {
		return false;
	}
}

// O estado do projeto aberto para a bolinha do botão Projetos (gaveta Projeto da barra): 'ok' (salvo com
// os dados do padeiro, na pasta dele), 'out' (com eles, mas salvo fora da pasta dele), 'missing' (sem eles: salvo
// sem a atração, ou com itens e sem arquivo) ou '' (projeto vazio). leve: só o XMP.
// state: a bolinha de Projetos. key: muda quando o projeto muda (outro projeto, ou salvo de novo): a barra
// confere as fontes só nessa hora (fontsCheck: a chave deste computador)
PADX.projectStatus = function () {
	var file = app.project.file;
	var seenPath = file ? file.fsName : '';
	var opened = seenPath != PAD_SAVE_SEEN.path; // outro projeto: a data de agora, e não a de quando ele esteve aberto antes
	var seenTime = file ? padDataDoProjeto(file, opened) : 0;
	var key = 'novo';

	if (file) key = seenTime ? file.fsName + '|' + seenTime : '';

	// o arquivo aberto foi salvo de novo desde a última conferência (o Ctrl+S, o salvar do render): anota quem salvou
	try {
		if (!opened && seenTime && PAD_SAVE_SEEN.time && seenTime != PAD_SAVE_SEEN.time) padEditorsNote();
		if (opened || seenTime) PAD_SAVE_SEEN = { path: seenPath, time: seenTime }; // sem a data (a rede), fica a de antes
	} catch (err2) { }

	var meta = padMetaRead();
	// os dados valem mesmo sem arquivo: o projeto antigo que o After converte ao abrir fica "(converted)", sem salvar
	var hasData = !!meta.atracao;
	// why: por que a bolinha está laranja, para a dica da barra (e para achar o que houve quando ela erra)
	var why = '';

	if (!hasData) {
		var fileName = '';

		try {
			fileName = file ? padDecodedName(file) : '';
		} catch (err3) { }
		why = !file ? 'o projeto ainda não foi salvo' : fileName + ' não tem a atração nos dados do padeiro' + (meta.versao ? '' : ' (nenhum dado do padeiro no arquivo)');
	}
	// out: com os dados do padeiro, mas o .aep está fora da pasta dele (ex: "salvar como" na Área de Trabalho)
	// if/else em vez de ternário encadeado: o ExtendScript agrupa 'a ? b : c ? d : e' como '(a ? b : c) ? d : e', e
	// o projeto com a atração caía sempre em 'missing' (a barra dizia "ainda sem atração" num projeto já criado)
	var state = '';

	if (hasData) {
		if (file && padInRoot(file)) state = 'ok';
		else state = 'out';
		if (!file) why = 'convertido de uma versão antiga do After e ainda não salvo';
	}
	else if (file || app.project.numItems > 0) state = 'missing';

	return { state: state, key: key, why: why, fontsCheck: padLerSecao('fontesConferir') };
};

// Qual é o projeto aberto, para a janela dizer de volta no Salvar (padProjetoLido): um número por projeto aberto, o
// mesmo enquanto ele for o mesmo (salvar ou o Salvar como não muda; abrir outro, sim). guardado entre uma avaliação do
// host e outra ('X = X || null')
var padUltimoLido = padUltimoLido || null; // { id, guarda, atracao }

function padProjetoLido() {
	var last = padUltimoLido;
	var atracao = String(padMetaRead().atracao || '');
	// o nunca salvo e vazio, que ganhou itens: o mesmo, a não ser que os itens tenham vindo com os dados de uma atração (o
	// After abriu e converteu um projeto antigo no lugar dele)
	var same = !!last && padMesmoProjeto(last.guarda) && !(last.guarda.vazio && app.project.numItems > 0 && atracao != (last.atracao || ''));
	var id = same ? last.id : Math.max(new Date().getTime(), last ? last.id + 1 : 0);

	padUltimoLido = { id: id, guarda: padGuardarProjeto(), atracao: atracao };

	return id;
}

// O projeto aberto: com os dados do padeiro (a atração) ou não.
// aberto: qual é o projeto (padProjetoLido), que a janela manda de volta no projectSave
// editores: quem já salvou [{ sigla, day }]; salvo: o último { sigla, day } ou null
// → { created, outside, atracao, quadro, oQueE, designer, siglaDoLogin, output, root, file, fileName, hasItems, sigla, aberto }
PADX.projectCurrent = function () {
	var file = app.project.file;
	var m = padMetaRead();
	var settings = padLerSecao('coletar');
	var inRoot = !!(file && m.atracao && padInRoot(file));

	return {
		created: inRoot,
		outside: !!(m.atracao && !inRoot), // com os dados, mas salvo fora da pasta dele (ex: na Área de Trabalho)
		unsaved: !file && !!m.atracao, // com os dados, mas sem arquivo: o After converteu o projeto antigo ao abrir
		atracao: m.atracao,
		quadro: m.quadro,
		oQueE: m.oQueE,
		designer: m.designer || padSigla(),
		criado: m.criado,
		editores: padEditorsList(m.editores),
		salvo: padEditorsList(m.salvo)[0] || null,
		siglaDoLogin: padSiglaDoLogin(),
		output: padNoVolumeSuffix(m.output),
		root: padNoVolumeSuffix(m.pasta) || (file ? padDisplayPath(padColetarRoot(file, settings)) : ''),
		file: file ? padDisplayPath(file.fsName) : '',
		fileName: file ? padDecodedName(file) : '',
		modified: file ? padDataDoProjeto(file) : 0, // o último salvamento do arquivo (a hora que os editores, por dia, não guardam)
		hasItems: app.project.numItems > 0,
		sigla: padSigla(),
		aberto: padProjetoLido()
	};
};

// Editor (Salvar): grava os dados e salva o .aep onde ele deve ficar: na pasta de projetos da estrutura (criada se
// faltar; as outras pastas, o coletar cria), com o nome da atração + o que é. com outro nome ou em outro lugar, salva lá (o arquivo antigo continua onde estava).
// a: { atracao, quadro, what, designer, root, output, fileBase, fileName, tipo, card, aberto } → projectCurrent +
// { moved: caminho antigo, envio, warnings }
// aberto: o projeto que a janela mostra (projectCurrent). se o designer abriu outro depois da última leitura, recusa
// (#PAD_160): os dados na tela são do outro
// envio: com o card (o Alterar ligou o projeto a um card), o aviso ao n8n para pôr o designer no card, ou null. o card
// só vai no envio, nunca nos metadados do projeto (ADR 0001); o Alterar nunca cadastra a atração (nova: false)
// warnings: só quando a pasta de output nova (outputCreate) não pôde ser criada: o projeto é salvo sem output
// fileBase: o nome de hoje, num projeto antigo fora do padrão (a atração e o o que é não mudaram)
// fileName: o nome do tipo (aba TIPOS DE PROJETO > ARQUIVO, com {o_que_e}), como no projeto novo: o tipo fixo (MOOD MENSAL)
// mantém o nome pelo padrão dele ao salvar, em vez de virar a atração + o que é
PADX.projectSave = function (a) {
	if (a.aberto && a.aberto != padProjetoLido()) throw new Error('#PAD_160 - projeto: outro projeto foi aberto no After depois que esta janela leu os dados, e nada foi mexido nele. confira os dados e salve de novo.');

	padLastMkdir = '';

	var file = app.project.file;
	var plan = padNewProjectPlan({ atracao: a.atracao, quadro: a.quadro, what: a.what, path: a.root, fileName: a.fileName }, true);

	if (a.fileBase) plan.fileBase = String(a.fileBase);
	padConferirDestino(plan, a, file);

	// só a pasta de projetos (para o .aep): as outras da estrutura o coletar cria quando precisar
	var projects = plan.projectsSub ? padColetarResolve(plan.root, plan.projectsSub, true) : padCreateFolder(new Folder(padLiteralPath(plan.projects))).fsName;
	var dest = padLiteralFile(projects + '/' + plan.fileBase + '.aep');
	var same = !!file && padSamePath(file.fsName, dest.fsName);

	padCheckWritable(projects);
	if (!same && dest.exists) throw new Error('#PAD_092 - já existe ' + plan.fileBase + '.aep em ' + padDisplayPath(projects) + (file ? '.' : ' (o original, da versão antiga do After): mude o "o que é" para salvar o convertido ao lado dele.'));

	var output = a.output != null ? (a.output ? padDisplayPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.output))) : '') : null;
	var warning = '';

	// o output que veio da atração com a subpasta nova (outputCreate): criado antes, como no projeto novo; o que não pôde
	// ser criado não vai para os dados, e o projeto é salvo do mesmo jeito
	if (a.output && a.outputCreate) {
		var folder = padFolderFromText(padMountedPath(padPath(PAD_CONFIGURACAO.semEspacosAMais(a.output))));

		if (!folder.exists) folder = padCreateFolder(folder);
		if (!folder.exists) {
			warning = padAvisoSemOutput(output);
			output = '';
		}
	}

	var packet = app.project.xmpPacket;

	padMetaWrite({
		atracao: String(a.atracao || ''),
		quadro: String(a.quadro || ''),
		oQueE: String(a.what || ''),
		designer: PAD_CONFIGURACAO.limpar('sigla', a.designer) || padSigla(),
		pasta: padDisplayPath(plan.root),
		output: output,
		criado: padMetaRead().criado || padToday()
	}, plan.fileBase);

	try {
		if (same) app.project.save();
		else app.project.save(dest);
	} catch (err) {
		app.project.xmpPacket = packet;
		throw new Error('#PAD_091 - não foi possível salvar o projeto em ' + padDisplayPath(projects) + padMacPrivacyHint() + '.');
	}

	var cur = PADX.projectCurrent();

	if (warning) cur.warnings = [warning];
	if (file && !same) cur.moved = padDisplayPath(file.fsName);
	cur.envio = a.card ? padEnvioDoProjeto('alterado', { atracao: cur.atracao, quadro: cur.quadro, tipo: a.tipo, card: a.card }, cur.root, cur.output, cur.file) : null;

	return cur;
};

