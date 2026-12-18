/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> estrutura padrão: as pastas da equipe dentro da pasta do projeto
---------------------------------------------------------------

As pastas da estrutura (configuração > coletar), as grafias do servidor (02 ARQUIVOS, 02_ARQUIVOS, a pasta lixo) e a
raiz do projeto. O coletar, a migração, a janela de projeto, o render e as fontes usam.

'COLETAR' no O_PADEIRO_GLOBAL_config.json (a seção coletar da tabela de seções, regras/configuracao.js: o padrão e
a limpeza ficam lá):
  folders        → a árvore, dentro da pasta do projeto: [{ name, parent, contents: [...] }]
                   tipos: videos, sequencias, imagens, audio, dados, fontes. tipo fora da árvore: não é coletado.
                   'projeto' marca a pasta do .aep: a janela de projeto salva ali e o coletar usa a pasta de
                   cima como a raiz da estrutura. as pastas sem tipo também são criadas (ex: 03 SAIDA)
Sem 'COLETAR' no arquivo: a estrutura padrão (01_PROJETOS, 02_ARQUIVOS, 03_SAIDA, 04_REFS, 05_EXTERNOS).

*/

// 'saidas' (os renders) e 'externos' (o que o projeto não usa) não são coletados: dizem para onde a migração leva
// cada coisa (migrate.jsx), e a pasta deles é sempre criada com a estrutura
var PAD_COLETAR_CONTENTS = ['projeto', 'videos', 'sequencias', 'imagens', 'audio', 'dados', 'fontes', 'saidas', 'externos'];

var PAD_COLETAR_ALWAYS = ['saidas', 'externos'];

// Caminho (relativo à pasta do projeto) da pasta que recebe o tipo; null = o tipo não é coletado.
function padColetarFolderPath(settings, type) {
	var byName = {};
	var def = null;
	var i;

	for (i = 0; i < settings.folders.length; i++) {
		byName[settings.folders[i].name.toUpperCase()] = settings.folders[i];
		if (settings.folders[i].contents.indexOf(type) >= 0) def = settings.folders[i];
	}

	if (!def) return null;

	var parts = [];

	for (i = 0; def && i < 30; i++) {
		parts.unshift(def.name);
		def = def.parent ? byName[def.parent.toUpperCase()] : null;
	}

	return parts.join('/');
}

// Caminho de uma pasta da árvore (relativo à raiz do projeto).
function padColetarPathOf(settings, folder) {
	var byName = {};
	var parts = [];

	for (var i = 0; i < settings.folders.length; i++) byName[settings.folders[i].name.toUpperCase()] = settings.folders[i];

	for (var n = 0; folder && n < 30; n++) {
		parts.unshift(folder.name);
		folder = folder.parent ? byName[folder.parent.toUpperCase()] : null;
	}

	return parts.join('/');
}

// Nome de pasta para comparar: sem acentos, espaços e símbolos, em maiúsculas (01PROJETOS = 01 PROJETOS).
function padFolderKey(name) {
	return String(name || '').replaceSpecialCharacters().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// O nome de pasta para comparar "de longe", como numa estrutura antiga e mais bagunçada: sem o número da frente e
// sem o plural, além do que o padFolderKey já tira (01_PROJETOS = 01PROJETO = PROJETOS; IMAGENS = 03 IMAGEM;
// VETORES = VETOR). um nome que é só número fica como está
function padFolderLoose(name) {
	var key = padFolderKey(name);
	var word = key.replace(/^\d+/, '');

	if (!word) return key;
	if (word.length > 3) {
		if (/NS$/.test(word)) word = word.replace(/NS$/, 'M'); // IMAGENS → IMAGEM
		else if (/[RZL]ES$/.test(word)) word = word.replace(/ES$/, ''); // VETORES → VETOR
		else word = word.replace(/S$/, ''); // ARQUIVOS → ARQUIVO
	}

	return word;
}

// os dois nomes são a mesma pasta: iguais (padFolderKey) ou iguais de longe (padFolderLoose)
function padFolderAlike(a, b) {
	return padFolderKey(a) == padFolderKey(b) || padFolderLoose(a) == padFolderLoose(b);
}

// Pasta que o After Effects (ou alguém) cria e não interessa nas listas: autosave, logs (e a "X.aep Logs" do After), as pastas sem nome
// (Adobe After Effects Auto-Save, Auto-Save, logs, New Folder, untitled folder 2, Nova pasta (3), Sem título…) e as
// que guardam o que saiu de uso (OLD, _old, NÃO VALE, nao_vale, NÃO USAR). e os arquivos do Windows que a rede do
// macOS às vezes lista como pasta (Thumbs.db, desktop.ini).
function padIsJunkFolder(name) {
	var n = padTrim(name);
	var key = padFolderKey(n);

	return key == 'OLD' || key == 'OLDS' || key == 'NAOVALE' || key == 'NAOUSAR' || /^(thumbs\.db|desktop\.ini)$/i.test(n) || /auto[\s._-]*save/i.test(n) || /^logs?$/i.test(n) || /\.ae[pt][\s._-]+logs?$/i.test(n) || /^(new folder|untitled( folder)?|nova pasta|(pasta )?sem t[i\u00ED]tulo)([\s._-]*\(?\d+\)?)?$/i.test(n);
}

// Pasta de projetos com outra grafia, comum no servidor: 01 PROJETOS, 01PROJETOS, 01 PROJETO, PROJETOS.
function padIsProjectsFolderName(name) {
	return /^(0?1)?PROJETOS?$/.test(padFolderKey(name));
}

// A subpasta 'name' de 'parent', aceitando uma que já exista com outra grafia (e a do .aep, com as
// variações de PROJETOS). Cria com o nome da árvore se não houver.
function padChildFolder(parent, name, isProjects) {
	var key = padFolderKey(name);

	// uma pasta com nome de pasta de projetos (PROJETOS, 01 PROJETOS…) vale como a de projetos, venha de onde vier:
	// se já existe uma com outra grafia (01_PROJETOS), é ela, e nada novo é criado ao lado
	if (padIsProjectsFolderName(name)) isProjects = true;
	var items = new Folder(parent).exists ? new Folder(parent).getFiles() || [] : [];

	for (var i = 0; i < items.length; i++) {
		var other = decodeURI(items[i].name);

		// pela lista (na rede, uma pasta pode vir como File: confere pelo caminho)
		if (padFolderKey(other) != key && !(isProjects && padIsProjectsFolderName(other))) continue;
		if (items[i] instanceof Folder || new Folder(items[i].fsName).exists) return new Folder(items[i].fsName);
	}

	// nenhuma com o mesmo nome: a que é a mesma de longe (outro número na frente, sem o plural), numa estrutura
	// antiga. com duas ou mais candidatas (ex: 02 ARQUIVOS e 05 ARQUIVO), vale a primeira na ordem alfabética
	var loose = padFolderLoose(name);
	var alike = [];

	for (var k = 0; k < items.length; k++) {
		if (padFolderLoose(decodeURI(items[k].name)) != loose) continue;
		if (items[k] instanceof Folder || new Folder(items[k].fsName).exists) alike.push(items[k]);
	}

	if (alike.length) {
		alike.sort(function (x, y) {
			var nx = decodeURI(x.name).toUpperCase();
			var ny = decodeURI(y.name).toUpperCase();

			if (nx < ny) return -1;
			if (nx > ny) return 1;

			return 0;
		});

		return new Folder(alike[0].fsName);
	}

	// a lista não achou: as grafias comuns da pasta de projetos, direto pelo caminho
	if (isProjects) {
		var found = padProjectsVariant(parent, name);

		if (found) return found;
	}

	return padEnsureFolder(new Folder(parent).fsName + '/' + name);
}

// A pasta de projetos dentro de 'parent' com outra grafia (01PROJETOS, PROJETOS…), procurada pelo caminho de cada
// uma (o nome da árvore fica de fora: se não existir, é ele que vai ser criado). → Folder ou null
function padProjectsVariant(parent, name) {
	var names = ['01PROJETOS', '01 PROJETOS', 'PROJETOS', '01 PROJETO', '01PROJETO', '1 PROJETOS', '01_PROJETOS', '01-PROJETOS'];
	var base = new Folder(parent).fsName;

	for (var i = 0; i < names.length; i++) {
		if (names[i] == name) continue;

		var f = new Folder(base + '/' + names[i]);

		if (f.exists) return f;
	}

	return null;
}

// Caminho da árvore ('02 ARQUIVOS/VIDEOS') dentro da raiz, usando as pastas que já existem (com outra grafia, outro
// número na frente ou sem o plural: padChildFolder).
function padColetarResolve(root, relPath, isProjects) {
	var folder = padEnsureFolder(root);
	var parts = String(relPath || '').split('/');

	for (var p = 0; p < parts.length; p++) {
		if (parts[p] == '') continue;
		folder = padChildFolder(folder.fsName, parts[p], isProjects && p == parts.length - 1);
	}

	return folder.fsName;
}

// Cria a estrutura inteira na raiz (as pastas sem tipo também, como a de saída), sem duplicar as que
// já existem com outra grafia.
// kinds (opcional): só as pastas desses tipos (e as sem tipo, como a de saída); as outras o coletar cria
// quando precisar.
function padColetarStructure(root, settings, kinds) {
	var list = padStructureFolders(settings, kinds);

	for (var i = 0; i < list.length; i++) padColetarResolve(root, list[i].path, list[i].projects);
}

// As pastas da estrutura, pai antes dos filhos: [{ path, name, depth, projects }].
function padStructureFolders(settings, kinds) {
	var keep = {};
	var out = [];
	var i, j;

	for (i = 0; i < settings.folders.length; i++) {
		var f = settings.folders[i];
		var ok = !kinds || f.contents.length == 0;

		for (j = 0; kinds && !ok && j < f.contents.length; j++) if (kinds.indexOf(f.contents[j]) >= 0 || PAD_COLETAR_ALWAYS.indexOf(f.contents[j]) >= 0) ok = true;
		if (!ok) continue;

		var parts = padColetarPathOf(settings, f).split('/');

		for (j = 1; j <= parts.length; j++) {
			var path = parts.slice(0, j).join('/');

			if (!keep[path]) {
				keep[path] = true;
				out.push({ path: path, name: parts[j - 1], depth: j - 1, projects: j == parts.length && f.contents.join(',').indexOf('projeto') >= 0 });
			}
		}
	}

	return out.sort(function (a, b) {
		if (a.path < b.path) return -1;
		if (a.path > b.path) return 1;
		return 0;
	});
}

// A raiz da estrutura de um .aep: a pasta de cima, se ele está na pasta do tipo 'projeto' (01 PROJETOS,
// com as grafias do servidor); senão, a pasta dele.
function padColetarRoot(file, settings) {
	var folder = file.parent;
	var sub = padColetarFolderPath(settings, 'projeto');

	if (!sub) return folder.fsName;

	var parts = sub.split('/');
	var cur = folder;

	for (var i = parts.length - 1; i >= 0; i--) {
		var name = cur ? decodeURI(cur.name) : '';
		var ok = (i == parts.length - 1 && padIsProjectsFolderName(name)) || padFolderAlike(name, parts[i]);

		if (!cur || !ok) return folder.fsName;
		cur = cur.parent;
	}

	return cur ? cur.fsName : folder.fsName;
}

// As pastas de projetos (configuração > TIPOS DE PROJETO): o começo fixo do caminho de cada tipo, antes do
// primeiro token (…/PROGRAMAS/{atracao} → …/PROGRAMAS). [] sem tipos.
function padProjectsRoots() {
	var mapa = padMapaDeDrives();
	var list = padLerSecao('tiposDeProjeto').tipos;
	var roots = [];
	var seen = {};

	for (var i = 0; i < list.length; i++) {
		var fixed = list[i].path.split('{')[0].replace(/\/[^\/]*$/, '');

		if (!fixed) continue;

		var key = PAD_CAMINHOS.chave(fixed, mapa);

		if (seen[key]) continue;

		seen[key] = true;
		roots.push(key);
	}

	return roots;
}

// O arquivo está nas pastas de projetos? sem tipos na configuração, vale estar na rede.
// O mesmo lugar (ou dentro dele), qualquer que seja a forma do caminho: \\servidor\…, //servidor/…, L:\… (o mapa de
// drives), /Volumes/VFX e /Volumes/VFX-1 a VFX-5. inside: o caminho a está dentro de b (ou é b)
function padSamePath(a, b) {
	var mapa = padMapaDeDrives();

	return !!a && !!b && PAD_CAMINHOS.chave(a, mapa) == PAD_CAMINHOS.chave(b, mapa);
}

function padInProjects(path, roots) {
	var mapa = padMapaDeDrives();

	if (!roots.length) return PAD_CAMINHOS.daRede(path, mapa);

	var key = PAD_CAMINHOS.chave(path, mapa);

	for (var i = 0; i < roots.length; i++) {
		if (key.indexOf(roots[i]) == 0) return true;
	}

	return false;
}

var PAD_MIGRATION_FALLBACK = { projeto: '01_PROJETOS', saidas: '03_SAIDA', externos: '05_EXTERNOS' };

// A pasta (relativa à raiz) que recebe o tipo; sem pasta na árvore, o padrão do tipo (ou a dos externos).
function padMigrateDest(settings, type) {
	var path = padColetarFolderPath(settings, type);

	if (path != null) return path;
	if (PAD_MIGRATION_FALLBACK[type]) return PAD_MIGRATION_FALLBACK[type];

	return padMigrateDest(settings, 'externos');
}

// A pasta é de saída (render)? pelo nome, sem números e símbolos: SAIDA, SAIDAS, OUTPUT, RENDER(S), EXPORT…
function padIsOutputFolder(name, destKey) {
	var key = padFolderKey(name);

	return key == destKey || /^\d*(SAIDAS?|OUTPUTS?|RENDERS?|EXPORTS?|EXPORTADOS?)$/.test(key);
}

function padIsFontsFolder(name) {
	return /^\d*(FONTS?|FONTES?)$/.test(padFolderKey(name));
}

function padColetarKind(item) {
	var ext = padItemExt(item);
	var data = PAD_ORGANIZE.dataExtensions || [];

	for (var i = 0; i < data.length; i++) {
		if (ext == data[i]) return 'dados';
	}

	if (padIsSequence(item)) return 'sequencias';

	try {
		if (item.mainSource.isStill) return 'imagens';
		if (item.hasAudio && !item.hasVideo) return 'audio';
	} catch (err) { }

	return 'videos';
}

var PAD_MIGRATION_LOG = '_migracao_padeiro.json';

// O tipo pelo caminho, para o arquivo que falta (sem o arquivo, item.file pode não existir).
function padPathKind(item, path) {
	try {
		if (item.file) return padColetarKind(item);
	} catch (err) { }

	var name = String(path).replace(/\\/g, '/').replace(/^.*\//, '');
	var ext = getFileExt(name);
	var data = PAD_ORGANIZE.dataExtensions || [];

	for (var i = 0; i < data.length; i++) {
		if (ext == data[i]) return 'dados';
	}

	var still = true;

	try {
		still = item.mainSource.isStill;
	} catch (err) { }

	if (PAD_IMAGE_EXT.test(name)) return !still && /\d+\.[^.]+$/.test(name) ? 'sequencias' : 'imagens';

	try {
		if (item.hasAudio && !item.hasVideo) return 'audio';
	} catch (err) { }

	return 'videos';
}

// Religa os itens de arquivo do projeto (o migrar, O ARQUIVISTA e o religar d'O CATADOR): para cada um,
// mapear(item) diz o arquivo novo (um File que existe) ou null (fica como está). a sequência de imagens troca pelo
// primeiro quadro (padReplaceSequence). → { religados, falhas: [nome do item que o After recusou] }
function padReligar(mapear) {
	var res = { religados: 0, falhas: [] };

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem)) continue;

		var file = mapear(item);

		if (!file) continue;

		try {
			if (padPathKind(item, padFootagePath(item) || file.fsName) == 'sequencias') padReplaceSequence(item, file);
			else item.replace(file);
			res.religados++;
		} catch (err) {
			res.falhas.push(item.name);
		}
	}

	return res;
}
