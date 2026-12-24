/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> coletar (botão Coletar da gaveta Projeto da barra e aba COLETAR da configuração)
---------------------------------------------------------------

Copia os arquivos usados no projeto para a pasta do projeto (a do .aep), numa árvore de pastas por
tipo, e troca os caminhos dos itens para as cópias. Sequências de imagens são copiadas inteiras (os
quadros do trecho usado), cada uma na própria subpasta.

A árvore de pastas e as grafias ficam em estrutura.jsx.

*/

/*

---------------------------------------------------------------
> coletar
---------------------------------------------------------------

*/

// O que esta coleta já fez: { destinos: { a pasta do tipo na árvore: onde ela é no disco }, pastas: { a origem: onde ela ficou }, trabalho: a sequência no meio, comparando: a
// comparação no meio ({ key, dest, src (as marcas de quando começou), at, whole }), diferentes: { cópia>origem: as marcas
// dos que já se viu que não são o mesmo }, mudou: { a origem: quantas vezes uma comparação dela recomeçou } }. a origem é o caminho
// exato, não a chave: num disco que diferencia, logo.png e LOGO.png são dois arquivos
function padColetarMemoria() {
	return { destinos: {}, pastas: {}, trabalho: null, comparando: null, diferentes: {}, mudou: {} };
}

// As cópias que o padeiro fez ou já comparou desde que o After abriu: { a cópia: [origem, marca dela, marca da origem] }.
// com as duas marcas (tamanho e data) como estavam, coletar de novo não lê os arquivos.
// o que isto não pega, e fica aceito (a versão de antes já confiava no tamanho e na data): o arquivo trocado por outro do
// mesmo tamanho com a data preservada (o Finder copiando do backup). só lendo tudo, toda vez, daria para saber
var PAD_COPIAS_MAX = 50000;
// a origem mexida há menos do que isto não é lembrada: um render refeito em seguida pode ficar com a mesma data. 2 s é a
// resolução pior (exFAT; o HFS+ e parte dos servidores, 1 s), com folga para o relógio do servidor
var PAD_COPIA_NOVA_MS = 5000;
var padCopias = padCopias || { n: 0, lista: {} };

// markDest, markSrc: as marcas de quando a cópia foi feita ou comparada. a da origem é a de ANTES de ler, conferida depois
// (tirada só no fim, a de um render que passou por cima no meio ficaria ligada à cópia do velho)
function padColetarLembrar(dest, src, markDest, markSrc) {
	if (!markDest[1] || !markSrc[1] || new Date().getTime() - markSrc[1] < PAD_COPIA_NOVA_MS) return;
	if (padCopias.n >= PAD_COPIAS_MAX) padCopias = { n: 0, lista: {} };

	var d = padSlash(dest.fsName);

	if (!padCopias.lista.hasOwnProperty(d)) padCopias.n++;
	padCopias.lista[d] = [padSlash(src.fsName)].concat(markDest, markSrc);
}

// quantas vezes a comparação de um arquivo recomeça porque ele mudou entre dois passos; depois disso, vale como diferente
// (vai para a cópia, que diz se ele ainda está sendo gravado)
var PAD_COMPARAR_DE_NOVO = 2;

// 'dest' é a cópia de 'src', ou o próprio? memo: o que esta coleta já fez; until: até quando ler (0: até o fim). um vídeo
// de vários GB é comparado em partes, um pedaço por passo. → true | false | null (falta: chame de novo)
function padColetarMesmo(dest, src, memo, until) {
	var mapa = padMapaDeDrives();
	var d = padSlash(dest.fsName);
	var s = padSlash(src.fsName);

	if (d === s || (PAD_CAMINHOS.chave(d, mapa) == PAD_CAMINHOS.chave(s, mapa) && !padSaoDois(d, s))) return true;

	var seen = padCopias.lista.hasOwnProperty(d) ? padCopias.lista[d] : null;
	var markDest = padFileMark(dest);
	var markSrc = padFileMark(src);

	if (seen && seen[0] === s && padMesmaMarca(markDest, [seen[1], seen[2]]) && padMesmaMarca(markSrc, [seen[3], seen[4]])) return true;

	var key = d + '>' + s;
	var known = memo.diferentes[key];
	var work = memo.comparando;

	if (known && padMesmaMarca(known[0], markDest) && padMesmaMarca(known[1], markSrc)) return false;
	if (work && work.key === key && !(padMesmaMarca(work.dest, markDest) && padMesmaMarca(work.src, markSrc))) {
		memo.mudou[s] = (memo.mudou[s] || 0) + 1;
		work = null;
	}
	memo.comparando = null;
	if (memo.mudou[s] > PAD_COMPARAR_DE_NOVO) return false;
	if (!work || work.key !== key) work = { key: key, dest: markDest, src: markSrc, at: 0, whole: false };

	var same = padSameFile(dest, src, true, [markDest, markSrc], work, until);

	if (same === null) {
		memo.comparando = work;

		return null;
	}
	if (!same) {
		memo.diferentes[key] = [markDest, markSrc];

		return false;
	}
	// a origem mudou enquanto era lida (um render passando por cima): o que foi comparado não vale mais
	if (!padMesmaMarca(markSrc, padFileMark(src))) return false;

	padColetarLembrar(dest, src, markDest, markSrc);

	return true;
}

// Copia a sequência do item para a subpasta dela, em passos: 'until' é até quando trabalhar (sem ele, até o fim). a
// subpasta é a do nome da sequência ou, se lá já há um quadro de mesmo nome que não é o mesmo arquivo (outra sequência
// com o mesmo nome) ou quadros que esta não tem (o item os ganharia), a livre (_2, _3...).
// → null (falta: chame de novo) | { ok, frames, gravando, motivo }
function padCopySequence(item, folderPath, memo, until) {
	var work = memo.trabalho;

	if (!work || work.id != item.id || work.folderPath != folderPath || work.seq.first.fsName != item.file.fsName) {
		work = { id: item.id, folderPath: folderPath, seq: padSequenceFrames(item), n: 0, path: '', at: 0, copying: false };
		work.key = padSlash(item.file.fsName) + '>' + folderPath;
		padSequencePlace(work, memo.pastas[work.key]);
	}
	memo.trabalho = null;

	var files = work.seq.files;
	var tried = false; // cada passo anda pelo menos um quadro

	while (!work.copying) {
		if (work.at >= files.length || !work.exists) {
			// um quadro que não cabe no Windows deixa a sequência inteira onde está
			for (var f = 0; f < files.length; f++) {
				var longo = padLongoDemais(work.path + '/' + padDecodedName(files[f]));

				if (longo) return { ok: false, motivo: longo };
			}

			work.copying = true;
			work.at = 0;
			break;
		}
		if (tried && until && new Date().getTime() > until) {
			memo.trabalho = work;

			return null;
		}

		var there = padLiteralFile(work.path + '/' + padDecodedName(files[work.at]));

		tried = true;
		if (!there.exists) {
			work.at++;
			continue;
		}

		var equal = padColetarMesmo(there, files[work.at], memo, until);

		if (equal === null) {
			memo.trabalho = work;

			return null;
		}
		if (equal) work.same[work.at++] = true;
		else padSequencePlace(work, '');
	}

	var folder = padCreateFolder(new Folder(padLiteralPath(work.path)));

	for (; work.at < files.length; work.at++) {
		if (tried && until && new Date().getTime() > until) {
			memo.trabalho = work;

			return null;
		}

		tried = true;
		if (work.same[work.at]) continue; // já comparado

		var src = files[work.at];
		var dest = padLiteralFile(folder.fsName + '/' + padDecodedName(src));

		if (dest.exists) {
			var again = padColetarMesmo(dest, src, memo, until);

			if (again) continue;
			if (again === false) return { ok: false };
			memo.trabalho = work;

			return null;
		}

		var copy = padCopiarInteiro(src, dest);

		if (!copy.ok) return copy;

		padColetarLembrar(dest, src, copy.dest, copy.src);
	}

	var newFirst = padLiteralFile(folder.fsName + '/' + padDecodedName(work.seq.first));

	if (!files.length || !newFirst.exists) return { ok: false };

	memo.pastas[work.key] = work.path;
	padReplaceSequence(item, newFirst);

	return { ok: true, frames: files.length };
}

// A próxima subpasta a tentar para a sequência: a lembrada, a do nome dela, _2, _3…
function padSequencePlace(work, remembered) {
	if (remembered) work.path = remembered;
	else {
		work.n++;
		work.path = work.folderPath + '/' + work.seq.base + (work.n > 1 ? '_' + work.n : '');
	}
	work.at = 0;
	work.same = {}; // { o quadro já comparado: true }
	work.exists = padListedFolder(padLiteralPath(work.path));
	if (work.exists && padSobraQuadro(work)) padSequencePlace(work, '');
}

// A subpasta tem um quadro desta sequência (o mesmo começo e a mesma extensão) que ela não tem? o After leria também
function padSobraQuadro(work) {
	var m = /^(.*?)(\d+)(\.[^.]+)$/.exec(padDecodedName(work.seq.first));
	var re = new RegExp('^' + padRegExpEscape(m[1]) + '\\d+' + padRegExpEscape(m[3]) + '$', 'i');
	var names = padNomesNaPasta(work.path) || [];
	var own = {};
	var i;

	for (i = 0; i < work.seq.files.length; i++) own[padDecodedName(work.seq.files[i]).toLowerCase()] = true;
	for (i = 0; i < names.length; i++) {
		if (re.test(names[i]) && !own[names[i].toLowerCase()]) return true;
	}

	return false;
}

// As pastas de cada tipo na árvore do coletar ({ videos: 'caminho', … }; null: o tipo fica fora).
function padColetarPaths(settings) {
	var paths = {};

	for (var i = 0; i < PAD_COLETAR_CONTENTS.length; i++) paths[PAD_COLETAR_CONTENTS[i]] = padColetarFolderPath(settings, PAD_COLETAR_CONTENTS[i]);

	return paths;
}

// Os itens que o coletar vai copiar (fora da pasta do projeto, com o tipo na árvore) e os que faltam.
// → { ids, missing: [nome] }
function padColetarQueue(root, paths) {
	var mapa = padMapaDeDrives();
	var rootKey = PAD_CAMINHOS.chave(root.fsName, mapa); // L:\… e \\servidor\…, VFX e VFX-1: a mesma pasta
	var out = { ids: [], missing: [] };

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem) || !item.file) continue; // sólidos e placeholders não têm arquivo

		if (!item.file.exists) {
			out.missing.push(item.name);
			continue;
		}

		if (paths[padColetarKind(item)] == null) continue; // tipo fora da árvore: não é coletado
		if (PAD_CAMINHOS.chave(item.file.fsName, mapa).indexOf(rootKey) == 0) continue; // já está na pasta do projeto

		out.ids.push(item.id);
	}

	return out;
}

// Deixa na lista só os itens pedidos (os que a janela está mostrando); sem o pedido, todos
function padColetarSo(queue, ids) {
	if (!ids) return;

	var only = [];

	for (var i = 0; i < queue.ids.length; i++) {
		for (var k = 0; k < ids.length; k++) {
			if (ids[k] == queue.ids[i]) {
				only.push(queue.ids[i]);
				break;
			}
		}
	}

	queue.ids = only;
}

// O nome do item na lista dos que não foram coletados, com o motivo: a origem não parou de mudar, ou o copy.motivo
function padColetarPulado(item, copy) {
	if (copy.motivo) return item.name + ' (' + copy.motivo + ')';

	return item.name + (copy.gravando ? ' (o arquivo ainda está sendo gravado: espere o render terminar e colete de novo)' : '');
}

// A pasta do tipo no disco: achada uma vez por coleta (padColetarResolve lista cada pasta do caminho) e, a cada arquivo, só
// conferida. se saiu do lugar no meio (outra pessoa trocou o nome dela), é achada de novo
function padColetarDestino(root, relPath, memo) {
	if (!memo.destinos) memo.destinos = {}; // a coleta começada pelo host de antes

	var key = padSlash(root) + '>' + relPath;
	var known = memo.destinos[key];

	if (!known || !new Folder(padLiteralPath(known)).exists) memo.destinos[key] = known = padColetarResolve(root, relPath, false);

	return known;
}

// Copia um item para a pasta do tipo dele e troca o caminho no projeto. soma em res. until: até quando trabalhar (a
// sequência e a comparação de um arquivo grande param no meio; a cópia de um arquivo é um passo só). → false se falta terminar
function padColetarItem(item, root, paths, res, memo, until) {
	var kind = padColetarKind(item);
	var folderPath = padColetarDestino(root.fsName, paths[kind], memo);

	try {
		if (kind == 'sequencias') {
			var seq = padCopySequence(item, folderPath, memo, until);

			if (!seq) return false;

			if (!seq.ok) {
				res.skipped.push(padColetarPulado(item, seq));
				return true;
			}

			res.sequences++;
			res.frames += seq.frames;
			return true;
		}

		var folder = padEnsureFolder(folderPath);
		var from = padSlash(item.file.fsName) + '>' + folder.fsName;
		var dest = memo.pastas[from] ? padLiteralFile(memo.pastas[from]) : null; // outro item do mesmo arquivo

		var mesmo = function (there, src) {
			return padColetarMesmo(there, src, memo, until);
		};
		var same = dest && dest.exists ? mesmo(dest, item.file) : false;

		if (same === false) dest = padFreeFile(folder.fsName, padDecodedName(item.file), item.file, mesmo);
		if (same === null || !dest) return false;

		if (!dest.exists) {
			var longo = padLongoDemais(dest.fsName);
			var copy = longo ? { ok: false, motivo: longo } : padCopiarInteiro(item.file, dest);

			if (!copy.ok) {
				res.skipped.push(padColetarPulado(item, copy));
				return true;
			}
			padColetarLembrar(dest, item.file, copy.dest, copy.src);
		}

		memo.pastas[from] = dest.fsName;
		item.replace(dest);
		res.files++;
	} catch (err) {
		res.skipped.push(item.name + ' (' + err.message + ')');
	}

	return true;
}

// A pasta do projeto gravada nos dados do padeiro (padeiro:pasta), se ela existe; senão ''. mount: monta o share se
// preciso (só no coletar, um clique); sem ele, só confere o que já está montado (a bolinha da barra roda sozinha, de
// tempos em tempos: montar ali abriria o diálogo do macOS e travaria o After)
function padColetarMetaRoot(mount) {
	try {
		var pasta = padMetaRead().pasta;

		if (!pasta) return '';

		var folder = padFolderFromText(mount ? padMountedPath(padPath(pasta)) : padResolvedPath(padPath(pasta)));

		return folder.exists ? folder.fsName : '';
	} catch (err) {
		return '';
	}
}

// há para onde coletar: o .aep salvo ou a pasta do projeto nos dados (a barra apaga o botão sem isso)
function padColetarReady() {
	return !!app.project.file || padColetarMetaRoot() != '';
}

// A pasta onde coletar (a escolhida ou a raiz do projeto) e a configuração, já conferidas.
function padColetarTarget(a) {
	if (app.project.numItems == 0) throw new Error('#PAD_050 - o projeto está vazio.');

	var settings = padLerSecao('coletar');
	var file = app.project.file;
	var target = '';

	// if/else em vez de ternário encadeado (o ExtendScript agrupa 'a ? b : c ? d : e' do jeito errado)
	if (a && a.path) target = padPathOnDisk(padPath(a.path));
	else if (file) target = padColetarRoot(file, settings);
	else target = padColetarMetaRoot(true); // sem arquivo (ex: o projeto antigo convertido): a pasta gravada nos dados

	if (!target) throw new Error('#PAD_095 - inicie ou salve o projeto antes de coletar (os arquivos vão para a pasta dele).');

	var hasType = false;

	for (var i = 0; i < settings.folders.length; i++) {
		if (settings.folders[i].contents.length) hasType = true;
	}

	if (!hasType) throw new Error('#PAD_094 - coletar: nenhum tipo na árvore (configuração > coletar).');

	return { target: target, settings: settings };
}

// Depois de copiar: as fontes, a estrutura, salvar (sempre) e os avisos. → os números para o painel
function padColetarFinish(target, settings, res) {
	var file = app.project.file;
	var paths = padColetarPaths(settings);
	var fontFails = [];

	padGroup('coletar fontes', function () {
		if (paths.fontes != null) res.fonts = fontCopyTo(padColetarResolve(new Folder(padLiteralPath(target)).fsName, paths.fontes, false), fontFails);
		padColetarStructure(target, settings); // coletar as fontes apaga a pasta delas se não houver nenhuma
	});

	// projeto sem arquivo, coletado numa pasta escolhida: salva lá (na pasta do .aep da estrutura)
	var sub = padColetarFolderPath(settings, 'projeto');

	// sem arquivo e já existe um .aep com esse nome na pasta (o original do projeto convertido): não salva por cima;
	// os arquivos ficam coletados e o projeto continua sem salvar (O PROJETISTA salva com outro nome)
	var saved = true;
	var warnings = padColetarWarnings(res.skipped, res.missing, fontFails);
	// sem salvar, os arquivos estão coletados, e o resumo diz que o projeto não foi salvo
	var save = function (to) {
		padEditorsNote();

		try {
			if (to) app.project.save(to);
			else app.project.save();
		} catch (err) {
			saved = false;
			warnings.unshift('#PAD_168 - coletar: os arquivos foram copiados, mas o After não salvou o projeto (' + err.message + '). veja se o arquivo está em uso ou sem permissão e salve o projeto antes de fechar.');
		}
	};

	if (file) save(null);
	else {
		var dest = padLiteralFile(new Folder(padLiteralPath(target)).fsName + (sub ? '/' + sub : '') + '/' + (PAD_TOKENS_DO_CAMINHO.nomeDoAep(padXmpGet('title')) || 'projeto') + '.aep');

		if (dest.exists) saved = false;
		else save(dest);
	}

	return {
		folder: padDisplayPath(new Folder(padLiteralPath(target)).fsName),
		files: res.files,
		sequences: res.sequences,
		frames: res.frames,
		fonts: res.fonts != '',
		saved: saved,
		warnings: warnings
	};
}

// Os avisos do fim do coletar (o painel mostra em amarelo: o resto foi coletado), nunca um alert: os itens que não
// puderam ser copiados, os arquivos ausentes e as fontes sem arquivo, cada um com os primeiros nomes e 'e mais N'
function padColetarWarnings(skipped, missing, fontFails) {
	var list = [];

	if (skipped.length == 1) list.push('#PAD_093 - 1 item não pôde ser coletado: ' + padListaCurta(skipped) + '.');
	else if (skipped.length) list.push('#PAD_093 - ' + skipped.length + ' itens não puderam ser coletados: ' + padListaCurta(skipped) + '.');

	if (missing.length == 1) list.push('#PAD_093 - 1 arquivo ausente (não coletado): ' + padListaCurta(missing) + '.');
	else if (missing.length) list.push('#PAD_093 - ' + missing.length + ' arquivos ausentes (não coletados): ' + padListaCurta(missing) + '.');

	if (fontFails.length) list.push('#PAD_034 - estas fontes não puderam ser copiadas: ' + padListaCurta(fontFails) + '.');

	return list;
}

// Coleta tudo numa chamada (o painel aberto antes dos passos; as janelas usam coletarBegin, Step e End). a: { path, ids (opcional: só esses itens, os que a janela está
// mostrando) } → o resumo do padColetarFinish (os avisos das libs vão nas notas da chamada)
PADX.coletarProject = function (a) {
	var t = padColetarTarget(a);

	var root = padEnsureFolder(t.target);
	var paths = padColetarPaths(t.settings);
	var queue = padColetarQueue(root, paths);

	padColetarSo(queue, a && a.ids);

	var res = { files: 0, sequences: 0, frames: 0, skipped: [], missing: queue.missing, fonts: '' };

	padGroup('coletar arquivos', function () {
		padColetarStructure(t.target, t.settings);

		var memo = padColetarMemoria();

		for (var i = 0; i < queue.ids.length; i++) padColetarItem(app.project.itemByID(queue.ids[i]), root, paths, res, memo, 0);
	});

	return padColetarFinish(t.target, t.settings, res);
};

// Coleta em partes, para a barra contar (O CATADOR): começar → copiar de lote em lote → terminar. com outro projeto
// aberto no meio, o passo e o fim recusam (#PAD_160): o que já foi copiado fica na pasta do projeto. a barra e O CATADOR
// podem coletar ao mesmo tempo: cada coleta tem o seu número (padFluxoNovo)
function padColetarFluxo(coleta) {
	return padFluxoDe(coleta, 'coletar', 'e colete de novo (o que já foi copiado é aproveitado).'); // { target, guarda, memo }
}

// coletarBegin: a: { path, ids (opcional: só esses itens) } → { coleta (o número dela), target, ids, missing }
PADX.coletarBegin = function (a) {
	var t = padColetarTarget(a);
	var root = padEnsureFolder(t.target);

	padColetarStructure(t.target, t.settings);

	var queue = padColetarQueue(root, padColetarPaths(t.settings));

	padColetarSo(queue, a && a.ids);

	return { coleta: padFluxoNovo({ target: t.target, memo: padColetarMemoria() }), target: t.target, ids: queue.ids, missing: queue.missing };
};

// coletarStep: a: { coleta, ids, ms } → { files, sequences, frames, skipped, missing, resta }
// ms: quanto tempo trabalhar antes de devolver a vez ao After; resta: os ids que faltam, para o passo seguinte (a
// sequência no meio continua de onde parou). sem ms, faz todos. missing: os que estavam no lugar no começo e sumiram
PADX.coletarStep = function (a) {
	var run = padColetarFluxo(a.coleta);
	var mapa = padMapaDeDrives();
	var settings = padLerSecao('coletar');
	var root = padEnsureFolder(run.target);
	var rootKey = PAD_CAMINHOS.chave(root.fsName, mapa);
	var paths = padColetarPaths(settings);
	var res = { files: 0, sequences: 0, frames: 0, skipped: [], missing: [], resta: [] };
	var until = a.ms ? new Date().getTime() + a.ms : 0;
	var ids = a.ids || [];

	padGroup('coletar arquivos', function () {
		for (var i = 0; i < ids.length; i++) {
			var item = app.project.itemByID(ids[i]);
			var done = true;

			if (i > 0 && until && new Date().getTime() > until) done = false;
			else if (!item || !item.file) done = true; // o designer apagou o item no meio
			else if (!item.file.exists) res.missing.push(item.name);
			else if (PAD_CAMINHOS.chave(item.file.fsName, mapa).indexOf(rootKey) != 0) done = padColetarItem(item, root, paths, res, run.memo, until); // dentro dela: outra janela já coletou

			if (!done) {
				res.resta = ids.slice(i);
				return;
			}
		}
	});

	return res;
};

// coletarEnd: a: { coleta, files, sequences, frames, skipped, missing } → o resumo do padColetarFinish
PADX.coletarEnd = function (a) {
	var run = padColetarFluxo(a.coleta);

	padFluxoFim(a.coleta);

	var settings = padLerSecao('coletar');

	return padColetarFinish(run.target, settings, { files: a.files || 0, sequences: a.sequences || 0, frames: a.frames || 0, skipped: a.skipped || [], missing: a.missing || [], fonts: '' });
};

/*

---------------------------------------------------------------
> estado do coletar (a bolinha da barra)
---------------------------------------------------------------

*/

// Os arquivos do projeto fora das pastas de projetos (configuração > TIPOS DE PROJETO; VFX-1 … vale como VFX). leve: só
// os caminhos dos itens. → { state: '' (sem arquivos) | 'ok' (tudo nas pastas) | 'out' (algum fora), total,
//   'local' (quantos fora), names, kinds: quantos fora de cada tipo ({ imagens: 1, audio: 1 }) }
// a conta passa por todas as mídias do projeto: só é refeita quando o projeto é salvo (ou aberto outro). force:
// refaz (ao abrir a barra e depois do coletar)
var PAD_COLETAR_STATUS = { key: '', at: 0, res: null };

PADX.coletarStatus = function (a) {
	var file0 = app.project.file;
	var time = file0 ? padDataDoProjeto(file0) : 0;
	var key = time ? file0.fsName + '|' + time : 'novo';
	var now = new Date().getTime();
	var cache = PAD_COLETAR_STATUS;

	if ((a && a.force) || !cache.res || cache.key != key) {
		cache.res = padColetarStatusNow();
		cache.key = key;
		cache.at = now;
	}

	cache.res.ready = padColetarReady(); // conferido sempre (barato): o projeto sem arquivo pode ganhar a pasta nos dados

	return cache.res;
};

function padColetarStatusNow() {
	var total = 0;
	var local = 0;
	var names = [];
	var kinds = {};
	var roots = padProjectsRoots();

	// o mapa de drives (as letras de rede no Windows) já vem da configuração (padApplyConfig, a cada chamada)

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem) || !item.mainSource || !(item.mainSource instanceof FileSource)) continue;

		var file = item.mainSource.file;

		if (!file) continue;

		total++;

		if (!padInProjects(file.fsName, roots)) {
			local++;
			if (names.length < 3) names.push(padDecodedName(file));

			var kind = 'videos';

			try {
				kind = padColetarKind(item);
			} catch (err) { }

			kinds[kind] = (kinds[kind] || 0) + 1;
		}
	}

	return { state: total ? (local ? 'out' : 'ok') : '', total: total, local: local, names: names, kinds: kinds };
}

/*

---------------------------------------------------------------
> janela do coletar (o clique direito no coletar)
---------------------------------------------------------------

*/

// O que o sistema diz que está montado, para a regra do lugar do arquivo (regras/caminhos.js: daRede): os volumes da
// rede montados no Mac (o mount) e as letras mapeadas para a rede no Windows (o net use). sem a resposta do sistema,
// a lista fica de fora (a regra decide pelo mapa)
function padMontados() {
	var c = {};

	var said = '';

	try {
		said = String(system.callSystem(appOs == 'Mac' ? '/sbin/mount' : 'cmd.exe /c net use') || '');
	} catch (err) { }

	if (!/\S/.test(said)) return c; // o sistema não respondeu

	if (appOs == 'Mac') c.volumes = PAD_CAMINHOS.volumesDaRede(said);
	else c.letras = PAD_CAMINHOS.letrasDaRede(said);

	return c;
}

// A última leitura inteira do coletarList: a chave, quando foi e quanto vale (ms), e os volumes dos arquivos, { o volume: existia? }
var PAD_COLETAR_LIDA = { chave: '', desde: 0, vale: 0, volumes: {} };

function padColetarListaVale(chave) {
	var lida = PAD_COLETAR_LIDA;

	if (lida.chave !== chave || !padAindaVale(lida.desde, lida.vale)) return false;

	// o volume que saiu ou voltou muda todos os arquivos dele: uma pergunta por volume
	for (var v in lida.volumes) {
		if (lida.volumes.hasOwnProperty(v) && padVolumeNoAr(v) !== lida.volumes[v]) return false;
	}

	return true;
}

function padVolumeNoAr(volume) {
	return padSemInsistir('volume|' + volume, function () {
		return new Folder(padLiteralPath(volume)).exists;
	});
}

// O volume do arquivo (/Volumes/X, //servidor/share, L:/) entra em 'volumes', com se está no ar. → o servidor dele não
// respondeu? (perguntar por cada arquivo dele demoraria o mesmo)
function padVolumeSemResposta(path, volumes) {
	var m = /^(\/Volumes\/[^\/]+|\/\/[^\/]+\/[^\/]+|[A-Za-z]:\/)/.exec(padSlash(path));

	if (!m) return false;
	if (!volumes.hasOwnProperty(m[1])) volumes[m[1]] = padVolumeNoAr(m[1]);

	return !volumes[m[1]] && PAD_RESPOSTAS_LENTAS.hasOwnProperty('volume|' + m[1]);
}

// As mídias do projeto e o estado de cada uma, para a janela do coletar:
//   'ok'     já na pasta do projeto       'local'  fora da pasta do projeto, neste computador (regras/caminhos.js)
//   net      na rede, fora da pasta do projeto      missing  o arquivo não existe
//   skip     tipo fora da árvore do coletar (configuração > coletar): não é coletado
// → { chave, project, root, migrated, dests, items: [{ id, name, file, kind, state, layers, frames }] }
// a: { chave } a da última resposta, mandada pelo relógio da janela: com o projeto, a configuração e os volumes dos arquivos
// como estavam, volta só { igual: true }, sem perguntar à rede por arquivo nenhum. o arquivo que entrou ou saiu da pasta por
// fora do After aparece na leitura inteira: sem a chave (abrir, foco, depois de uma ação) ou quando a de antes vence
PADX.coletarList = function (a) {
	var projeto = padRevisaoDoProjeto();
	var chave = projeto ? JSON.stringify([projeto, PAD_CONFIG_CACHE.path, PAD_CONFIG_CACHE.stamp]) : '';
	var start = new Date().getTime();

	if (chave && a && a.chave === chave && padColetarListaVale(chave)) return { igual: true };

	var mapa = padMapaDeDrives();
	var settings = padLerSecao('coletar');
	var file = app.project.file;
	var root = file ? padColetarRoot(file, settings) : '';
	var rootKey = root ? PAD_CAMINHOS.chave(new Folder(padLiteralPath(root)).fsName, mapa) : '';
	var items = [];
	var volumes = {};
	var montados = padMontados();

	for (var i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem)) continue;

		var path = padFootagePath(item);
		var lost = !path && padFootageLost(item);

		if (lost) path = item.name; // sem caminho guardado: só o nome
		if (!path) continue; // sólidos não têm arquivo

		var missing = padVolumeSemResposta(path, volumes) || padFootageMissing(item);
		var kind = missing ? padPathKind(item, path) : padColetarKind(item);
		var state;

		if (missing) state = 'missing';
		else if (rootKey && PAD_CAMINHOS.chave(path, mapa).indexOf(rootKey) == 0) state = 'ok';
		else if (padColetarFolderPath(settings, kind) == null) state = 'skip';
		else if (PAD_CAMINHOS.foraDaRede(path, mapa, montados)) state = 'local';
		else state = 'net';

		var layers = 0;

		try {
			layers = item.usedIn.length;
		} catch (err) { }

		items.push({ id: item.id, name: item.name, file: lost ? '' : path, kind: kind, state: state, layers: layers });
	}

	// dests: a pasta da estrutura que recebe cada tipo ({ imagens: '02_ARQUIVOS/IMAGENS' …}), para a janela dizer para
	// onde o coletar leva cada arquivo
	var dests = {};
	var kinds = ['videos', 'sequencias', 'imagens', 'audio', 'dados'];

	for (var k = 0; k < kinds.length; k++) {
		var dest = padColetarFolderPath(settings, kinds[k]);

		if (dest != null) dests[kinds[k]] = dest;
	}

	// migrated: a pasta tem o registro de uma migração (migrate.jsx): dá para desfazer
	var migrated = !!root && !padVolumeSemResposta(root, volumes) && padMigrationHasLog(new Folder(padLiteralPath(root)).fsName);
	var now = new Date().getTime();

	// vale 1 min; se ler demorou (muitos arquivos, a rede lenta), 20 vezes o que levou, até 5 min
	PAD_COLETAR_LIDA = { chave: chave, desde: now, vale: Math.max(60000, Math.min((now - start) * 20, 300000)), volumes: volumes };

	return { chave: chave, project: file ? padDecodedName(file) : '', root: root ? padDisplayPath(root) : '', items: items, dests: dests, migrated: migrated };
};

// Os lugares onde o arquivo que falta pode estar hoje, do mais provável para o menos (regras/caminhos.js: a letra
// pelo mapa de drives, o compartilhamento do Windows que virou o volume no Mac — /Volumes/imagem/drive_k/… é
// /Volumes/VFX/imagem/drive_k/… —, os compartilhamentos do mapa e os volumes montados), no formato deste sistema.
// → [{ path, como }], sem repetir
function padReligarPlaces(path) {
	var list = PAD_CAMINHOS.candidatos(path, padMapaDeDrives(), padMountedVolumes());
	var out = [];
	var seen = {};

	for (var i = 0; i < list.length; i++) {
		var p = padPath(padNoVolumeSuffix(list[i].caminho)) || list[i].caminho;
		var key = String(p).toLowerCase();

		if (seen[key]) continue;

		seen[key] = true;
		out.push({ path: p, como: list[i].como });
	}

	return out;
}

// O caminho guardado foi codificado (encodeURI)? só com caracteres de URI, e sem um código que nenhuma codificação faz:
// as letras, os números e o - . _ ~ ficam como são ('x%41.png' é um nome, não o 'xA.png')
function padCaminhoCodificado(path) {
	return padLiteralPath(path) != String(path) && !/[^\x21-\x7e]|%(3\d|[46][1-9a-f]|[57][\da]|2[de]|5f|7e)/i.test(path);
}

// O arquivo num dos lugares: ao pé da letra ou, com o caminho guardado codificado, decodificado. com a pasta ao pé da letra
// no disco, não: o arquivo é que sumiu dela. → o File que existe, ou null
function padReligarFile(path, codificado) {
	var file = padLiteralFile(path);

	if (file.exists) return file;
	if (!codificado) return null;

	var above = String(path).replace(/[\\\/][^\\\/]*$/, '');

	if (padLiteralPath(above) != above && new Folder(padLiteralPath(above)).exists) return null;
	file = new File(path);

	return file.exists ? file : null;
}

// Onde o arquivo que falta está agora: o primeiro dos lugares de hoje que existe (no volume que tem o caminho:
// VFX, VFX-1 … VFX-5) e, no macOS, montando o share quando nenhum volume tem (só os lugares tirados do caminho e do
// mapa de drives, uma vez por share: 'tried').
// → o File que existe, ou null
function padReligarCandidate(path, tried) {
	var places = padReligarPlaces(path);
	var codificado = padCaminhoCodificado(path);
	var file;
	var i;

	for (i = 0; i < places.length; i++) {
		file = padReligarFile(places[i].path, codificado);
		if (file) return file;
	}

	if (appOs != 'Mac') return null;

	for (i = 0; i < places.length; i++) {
		if (places[i].como != 'direto' && places[i].como != 'mapa') continue;

		var share = String(places[i].path).match(/^\/Volumes\/[^\/]+\/[^\/]+/);

		if (!share || tried[share[0]]) continue;

		tried[share[0]] = true;
		file = padReligarFile(padMountedPath(places[i].path), codificado);
		if (file) return file;
	}

	return null;
}

/* ---------------------------------------------------------------
   a busca dos arquivos faltando: pelo nome, em algumas pastas e alguns níveis para dentro
   --------------------------------------------------------------- */

var PAD_RELIGAR_MS = 9000; // o tempo máximo da busca (a rede pode ser lenta): passou, devolve o que achou
var PAD_RELIGAR_FILES = 40000; // e o máximo de arquivos lidos

// Os arquivos de 'folder', até 'depth' níveis para dentro, no índice { nome em minúsculas: [caminhos] }. pula as
// pastas que não interessam (autosave, OLD…) e as escondidas. state: { byName, files, until, partial, seen }
// As pastas onde o projeto renderiza: a de output gravada no projeto e as dos outputs da fila de render (as que
// existem, sem repetir). → [Folder]
function padReligarOutputs() {
	var mapa = padMapaDeDrives();
	var list = [];
	var seen = {};
	var add = function (path) {
		if (!path) return;

		var folder = padFolderFromText(path);
		var key = PAD_CAMINHOS.chave(folder.fsName, mapa);

		if (seen[key] || !folder.exists) return;

		seen[key] = true;
		list.push(folder);
	};

	try {
		var output = padMetaRead().output;

		if (output) add(padMountedPath(padPath(output)));
	} catch (err) { }

	try {
		for (var i = 1; i <= app.project.renderQueue.numItems; i++) {
			var item = app.project.renderQueue.item(i);

			for (var m = 1; m <= item.numOutputModules; m++) {
				try {
					if (item.outputModule(m).file) add(item.outputModule(m).file.parent.fsName);
				} catch (err) { }
			}
		}
	} catch (err) { }

	return list;
}

function padReligarScan(folder, depth, state) {
	var mapa = padMapaDeDrives();
	var key = PAD_CAMINHOS.chave(folder.fsName, mapa);

	if (state.seen[key]) return;
	state.seen[key] = true;

	var list = [];

	try {
		list = folder.getFiles() || [];
	} catch (err) { }

	for (var i = 0; i < list.length; i++) {
		if (state.files >= PAD_RELIGAR_FILES || new Date().getTime() > state.until) {
			state.partial = true;
			return;
		}

		var name = padDecodedName(list[i]);

		if (name.charAt(0) == '.') continue;

		// na rede, uma pasta pode vir como File: sem extensão, confere pelo caminho
		var isFolder = list[i] instanceof Folder || (!/\.[A-Za-z0-9]{1,5}$/.test(name) && new Folder(padLiteralPath(list[i].fsName)).exists);

		if (isFolder) {
			if (depth > 0 && !PAD_PASTA_LIXO.ehLixo(name)) padReligarScan(new Folder(padLiteralPath(list[i].fsName)), depth - 1, state);
			continue;
		}

		var low = name.toLowerCase();

		if (!state.byName[low]) state.byName[low] = [];
		state.byName[low].push(list[i].fsName);
		state.files++;
	}
}

// A pasta mais próxima do caminho antigo que ainda existe (subindo até 6 níveis), sem chegar na raiz de um volume
// ou perto dela (vasculhar o servidor inteiro não dá). → Folder ou null
function padReligarAncestor(path) {
	var places = padReligarPlaces(path);

	for (var i = 0; i < places.length; i++) {
		var near = padReligarAncestorOf(places[i].path);

		if (near) return near;
	}

	return null;
}

function padReligarAncestorOf(path) {
	var clean = String(path).replace(/\\/g, '/');
	var parts = clean.split('/');
	// as partes do volume: /Volumes/VFX (3, com a vazia do começo), //servidor/share (4), L: (1); a busca fica pelo
	// menos 2 pastas para dentro dele
	var base = 1;

	if (/^\/Volumes\//.test(clean)) base = 3;
	else if (/^\/\//.test(clean)) base = 4;

	for (var up = 1; up <= 6 && parts.length - up >= base + 2; up++) {
		var folder = padFolderFromText(parts.slice(0, parts.length - up).join('/'));

		if (folder.exists) return folder;
	}

	return null;
}

// Quantas pastas do fim dos dois caminhos são as mesmas (…/02 ARQUIVOS/IMAGENS = …/02_ARQUIVOS/IMAGENS).
function padReligarAlike(a, b) {
	var x = String(a).replace(/\\/g, '/').split('/');
	var y = String(b).replace(/\\/g, '/').split('/');
	var n = 0;

	x.pop();
	y.pop();

	while (x.length && y.length && padFolderAlike(x.pop(), y.pop())) n++;

	return n;
}

// O melhor candidato da lista para o caminho antigo: o que tem mais pastas iguais no fim do caminho; no empate,
// o caminho mais curto. → { path, more (quantos outros com o mesmo nome) } ou null
function padReligarBest(list, old) {
	if (!list || !list.length) return null;

	var best = list[0];
	var score = padReligarAlike(best, old);

	for (var i = 1; i < list.length; i++) {
		var s = padReligarAlike(list[i], old);

		if (s > score || (s == score && list[i].length < best.length)) {
			best = list[i];
			score = s;
		}
	}

	return { path: best, more: list.length - 1 };
}

// Procura os arquivos faltando, sem mexer no projeto: primeiro no volume certo (outro sufixo, share não montado);
// depois pelo nome, na pasta do projeto (5 níveis para dentro) e na pasta mais próxima do caminho antigo que ainda
// existe (3 níveis). a: { ids } (opcional: só esses)
// → { busca (o número dela, para o coletarReligar), found: [{ id, name, from, to, how: 'volume' | 'busca', more }], still: [{ id, name }], partial }
PADX.coletarReligarFind = function (a) {
	var only = {};
	var tried = {};
	var missing = [];
	var res = { busca: padFluxoNovo({}), found: [], still: [], partial: false };
	var i;

	for (i = 0; a && a.ids && i < a.ids.length; i++) only[a.ids[i]] = true;

	for (i = 1; i <= app.project.numItems; i++) {
		var item = app.project.item(i);

		if (!(item instanceof FootageItem) || (a && a.ids && !only[item.id]) || !padFootageMissing(item)) continue;

		var path = padFootagePath(item);
		var lost = !path && padFootageLost(item);

		// sem caminho guardado (placeholder): a busca é só pelo nome do item, nas pastas do projeto
		if (lost) {
			missing.push({ id: item.id, name: item.name, path: item.name, lost: true });
			continue;
		}
		if (!path) continue;

		var file = padReligarCandidate(path, tried);

		if (file) res.found.push({ id: item.id, name: item.name, from: padDisplayPath(path), to: file.fsName, how: 'volume', more: 0 });
		else missing.push({ id: item.id, name: item.name, path: path });
	}

	if (!missing.length) return res;

	var state = { byName: {}, files: 0, until: new Date().getTime() + PAD_RELIGAR_MS, partial: false, seen: {} };
	var projectFile = app.project.file;

	if (projectFile) padReligarScan(new Folder(padLiteralPath(padColetarRoot(projectFile, padLerSecao('coletar')))), 5, state);

	// a pasta de output do projeto e as pastas dos outputs da fila de render: o que foi renderizado e voltou para o
	// projeto (um lettering, um pré-render) costuma estar lá
	var outs = padReligarOutputs();

	for (i = 0; i < outs.length && !state.partial; i++) padReligarScan(outs[i], 3, state);

	for (i = 0; i < missing.length && !state.partial; i++) {
		var near = missing[i].lost ? null : padReligarAncestor(missing[i].path);

		if (near) padReligarScan(near, 3, state);
	}

	for (i = 0; i < missing.length; i++) {
		var fileName = String(missing[i].path).replace(/\\/g, '/').replace(/^.*\//, '').toLowerCase();
		var best = padReligarBest(state.byName[fileName], missing[i].path);

		if (best) res.found.push({ id: missing[i].id, name: missing[i].name, from: padDisplayPath(missing[i].path), to: best.path, how: 'busca', more: best.more });
		else res.still.push({ id: missing[i].id, name: missing[i].name });
	}

	res.partial = state.partial;

	return res;
};

// Resolve os arquivos faltando que estão num volume não montado ou com outro sufixo (VFX-1 …): cata o
// caminho certo e religa (desfaz com um Ctrl+Z). a: { busca (o número do coletarReligarFind), ids (opcional: só esses) }, to: { id: caminho } (opcional:
// o lugar novo de cada um, achado pelo coletarReligarFind) → { religados, still: [nome] }
PADX.coletarReligar = function (a) {
	padFluxoDe(a.busca, 'religar', 'e procure de novo.');
	padFluxoFim(a.busca);

	var only = {};
	var tried = {};
	var res = { religados: 0, still: [] };

	for (var i = 0; a && a.ids && i < a.ids.length; i++) only[a.ids[i]] = true;

	padUndoBegin('PADEIRO - religar arquivos');

	try {
		var feito = padReligar(function (item) {
			if ((a && a.ids && !only[item.id]) || !padFootageMissing(item)) return null;

			var path = padFootagePath(item);
			var lost = !path && padFootageLost(item);
			var file = null;

			if (!path && !lost) return null;

			// o lugar achado pela busca (confere de novo: a pasta pode ter mudado desde então)
			if (a && a.to && a.to[item.id]) {
				file = padLiteralFile(a.to[item.id]);
				if (!file.exists) file = null;
			}

			if (!file && !lost) file = padReligarCandidate(path, tried);
			if (!file) res.still.push(item.name);

			return file;
		});

		res.religados = feito.religados;
		res.still = res.still.concat(feito.falhas);
	} finally {
		padUndoEnd();
	}

	return res;
};

// Mostra o item no painel Project (seleciona só ele). a: { id }
PADX.coletarReveal = function (a) {
	var item = app.project.itemByID(a.id);

	if (!item) return false;

	for (var i = 1; i <= app.project.numItems; i++) {
		try {
			if (app.project.item(i).selected) app.project.item(i).selected = false;
		} catch (err) { }
	}

	item.selected = true;

	return true;
};
