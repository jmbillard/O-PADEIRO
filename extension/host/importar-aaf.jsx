/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> importar um AAF (ferramenta importar da barra)
---------------------------------------------------------------

O After Effects não importa mais o AAF: quem lê o arquivo é o painel (js/aaf.js, pelo Node), e aqui o modelo dele vira
projeto, numa pasta com o nome do AAF: as mídias (cada arquivo uma vez só) e uma comp por composição, com um layer por
clipe. A mídia que não foi achada, ou que o After não abre, entra como placeholder, com o nome e a duração dela, para a
pessoa trocar depois (Substituir metragem).

Os tempos vêm em quadros, com a taxa ao lado. O Premiere escreve 60 onde a sequência é 59,94: a taxa que vale é a da
mídia, e o quadro continua o mesmo.

Um clipe ruim nunca derruba a importação: o que passa do fim da mídia (ou das 3 horas) é cortado, e o que começa fora dela vai
para um placeholder.

*/

var PAD_AAF_FOLGA = 0.002; // a taxa da mídia e a do AAF são a mesma, arredondada? (59,94 e 60: 0,1%)
var PAD_AAF_MAX = 10800; // o After não faz comp nem placeholder com mais de 3 horas

// a: { path (o .aaf), name, aaf (o modelo do js/aaf.js) }
// → { name, comps, clipes, faltam, recusadas, embutidas (as mídias que viraram placeholder, e por quê), semMidia (os trechos que
// não existem na mídia achada: vão para um placeholder), cortados (os que passam do fim dela), cortadas (as comps com mais de 3
// horas), meiaTaxa (as comps com mais de 99 quadros por segundo) }
PADX.importAaf = function (a) {
	return padGroup('importar AAF', function () {
		var folder = app.project.items.addFolder(a.name);

		try {
			return padAafMontar(folder, a.aaf, padLiteralFile(a.path).parent);
		} catch (err) {
			var sobrou = false;

			// a pasta leva junto tudo o que entrou nela
			try {
				folder.remove();
			} catch (e) {
				sobrou = true;
			}

			throw new Error('#PAD_196 - importar AAF: a montagem parou no meio (' + err.message + '). ' + (sobrou ? 'o que entrou ficou na pasta ' + a.name + ' do projeto: apague e tente de novo.' : 'nada ficou no projeto.'));
		}
	});
};

function padAafMontar(folder, aaf, pasta) {
	var res = { name: folder.name, comps: aaf.comps.length, clipes: 0, faltam: 0, recusadas: 0, embutidas: 0, semMidia: 0, cortados: 0, cortadas: 0, meiaTaxa: 0 };
	var memo = { folder: folder, pasta: pasta, formas: aaf.formas || {}, pastas: {}, volumes: {}, tried: {}, itens: {} };
	var midias = [];
	var i;

	for (i = 0; i < aaf.midias.length; i++) {
		var m = padAafMidia(aaf.midias[i], memo);

		midias.push(m);
		if (m.item) continue;
		if (m.recusada) res.recusadas++;
		else if (m.modelo.embutida) res.embutidas++;
		else res.faltam++;
	}

	for (i = 0; i < aaf.comps.length; i++) padAafPlano(aaf.comps[i], midias, res);
	for (i = 0; i < midias.length; i++) padAafPlaceholders(midias[i], folder);
	for (i = 0; i < aaf.comps.length; i++) padAafComp(aaf.comps[i], folder, res);

	return res;
}

// cada clipe das faixas (video e audio, da de baixo para a de cima) de uma comp do modelo: fn(clipe, o tipo)
function padAafClipes(comp, fn) {
	var tipos = ['video', 'audio'];

	for (var t = 0; t < tipos.length; t++) {
		var faixas = comp[tipos[t]];

		for (var f = 0; f < faixas.length; f++) {
			for (var c = 0; c < faixas[f].length; c++) fn(faixas[f][c], tipos[t]);
		}
	}
}

/* ---------------------------------------------------------------
   as mídias
   --------------------------------------------------------------- */

// A mídia do modelo no projeto: { modelo, item (null: vira placeholder), fonte (qual dos arquivos dela), recusada, trechos (os que
// vão para um placeholder) }
function padAafMidia(modelo, memo) {
	var m = { modelo: modelo, item: null, fonte: 0, recusada: false, trechos: [] };
	var lugares = [padAafNoLugar, padAafAoLado];

	for (var l = 0; l < lugares.length; l++) {
		for (var f = 0; f < modelo.fontes.length; f++) {
			var caminhos = modelo.fontes[f].caminhos;

			for (var c = 0; c < caminhos.length; c++) {
				var file = lugares[l](caminhos[c], memo);

				if (!file) continue;

				m.item = padAafImportar(file, memo);
				m.fonte = f;
				if (m.item) return m;
				m.recusada = true;
			}
		}
	}

	m.fonte = 0;

	return m;
}

// O arquivo no lugar que o AAF diz, no formato deste sistema: o caminho como está, pelo mapa de drives ou num dos lugares do
// religar d'O CATADOR (coletar.jsx). a pergunta é por pasta, uma vez só: cem clipes de uma pasta que saiu do ar custam uma
// ida à rede. → o File que existe, ou null
function padAafNoLugar(caminho, memo) {
	var formas = padAafFormas(caminho, memo);

	if (padAafDir(caminho) == caminho) return null;

	for (var d = 0; d < formas.length; d++) {
		var pastas = padAafPastasDe(formas[d], d == 0, formas.length > 1, memo);

		for (var i = 0; i < pastas.length; i++) {
			var file = padAafNaPasta(pastas[i], formas);

			if (file) return file;
		}
	}

	return null;
}

// O caminho e os outros jeitos de escrever o acento dele: o Mac separa o acento da letra, e o disco pode ter o outro jeito
function padAafFormas(caminho, memo) {
	return [caminho].concat(memo.formas.hasOwnProperty(caminho) ? memo.formas[caminho] : []);
}

// O arquivo na pasta, com o nome num dos jeitos; null sem ele
function padAafNaPasta(pasta, formas) {
	for (var n = 0; n < formas.length; n++) {
		var file = padLiteralFile(pasta + '/' + padAafNome(formas[n]));

		if (file.exists) return file;
	}

	return null;
}

function padAafPastasDe(caminho, montar, comAcento, memo) {
	var key = padAafDir(caminho).toLowerCase();

	if (memo.pastas.hasOwnProperty(key)) return memo.pastas[key];

	var pastas = padAafPastas(padAafDir(caminho), memo);

	memo.pastas[key] = pastas;

	// no Mac, o compartilhamento que não está montado: o religar monta
	if (!pastas.length && montar && appOs == 'Mac') {
		var montado = padReligarCandidate(caminho, memo.tried);

		if (montado) pastas.push(montado.parent.fsName);
		if (montado || comAcento) memo.volumes = {}; // o que não estava no ar pode estar agora
	}

	return pastas;
}

function padAafPastas(dir, memo) {
	var lugares = [dir, padPath(dir)];
	var places = padReligarPlaces(dir + '/x');
	var out = [];
	var seen = {};
	var i;

	for (i = 0; i < places.length; i++) lugares.push(String(places[i].path).replace(/\/[^\/]*$/, ''));

	for (i = 0; i < lugares.length; i++) {
		var p = lugares[i];

		if (!p || seen[p.toLowerCase()]) continue;

		seen[p.toLowerCase()] = true;
		if (padAafVolume(p, memo) && new Folder(padLiteralPath(p)).exists) out.push(p);
	}

	return out;
}

// o volume do caminho (/Volumes/X, //servidor/share, L:/) está no ar? uma pergunta por volume
function padAafVolume(path, memo) {
	var m = /^(\/Volumes\/[^\/]+|\/\/[^\/]+\/[^\/]+|[A-Za-z]:\/)/.exec(padSlash(path));

	if (!m) return true;
	if (!memo.volumes.hasOwnProperty(m[1])) memo.volumes[m[1]] = new Folder(padLiteralPath(m[1])).exists;

	return memo.volumes[m[1]];
}

// O arquivo de mesmo nome na pasta do .aaf
function padAafAoLado(caminho, memo) {
	return padAafNaPasta(memo.pasta.fsName, padAafFormas(caminho, memo));
}

function padAafDir(caminho) {
	return String(caminho).replace(/\/[^\/]*$/, '');
}

function padAafNome(caminho) {
	return String(caminho).replace(/^.*\//, '');
}

// → o item do projeto, ou null se o After não abre o arquivo. o mesmo arquivo, uma vez só
function padAafImportar(file, memo) {
	var key = 'f' + padChaveDoLugar(file.fsName);

	if (memo.itens.hasOwnProperty(key)) return memo.itens[key];

	var item = null;

	app.beginSuppressDialogs();

	try {
		var options = new ImportOptions(file);

		// como mídia: um projeto do After ou do Premiere citado no AAF não entra
		if (options.canImportAs(ImportAsType.FOOTAGE)) {
			options.importAs = ImportAsType.FOOTAGE;
			item = app.project.importFile(options);
		}
	} catch (err) {
		item = null;
	} finally {
		app.endSuppressDialogs(false);
	}

	if (item) item.parentFolder = memo.folder;
	memo.itens[key] = item;

	return item;
}

// Os placeholders de uma mídia, para os trechos que não têm onde: um só, do começo dela, quando tudo cabe em 3 horas; senão (a
// entrada pelo timecode da fita, 10 h), um a cada 3 horas, começando no primeiro trecho usado
function padAafPlaceholders(m, folder) {
	if (!m.trechos.length) return;

	var trechos = m.trechos.sort(function (a, b) { return a.entrada - b.entrada; });
	var maior = 0;
	var i;

	for (i = 0; i < trechos.length; i++) maior = Math.max(maior, trechos[i].entrada + trechos[i].duracao);

	var inteiro = trechos[0].entrada >= 0 && maior <= PAD_AAF_MAX;
	var grupo = null;
	var grupos = [];

	for (i = 0; i < trechos.length; i++) {
		var t = trechos[i];

		if (!grupo || (!inteiro && t.entrada + t.duracao - grupo.base > PAD_AAF_MAX)) {
			grupo = { base: inteiro ? 0 : t.entrada, duracao: inteiro ? m.modelo.duracao : 0, trechos: [] };
			grupos.push(grupo);
		}
		grupo.duracao = Math.max(grupo.duracao, t.entrada + t.duracao - grupo.base);
		grupo.trechos.push(t);
	}

	for (i = 0; i < grupos.length; i++) {
		var item = padAafPlaceholder(m, grupos[i], folder);

		for (var j = 0; j < grupos[i].trechos.length; j++) {
			grupos[i].trechos[j].item = item;
			grupos[i].trechos[j].entrada -= grupos[i].base;
		}
	}
}

function padAafPlaceholder(m, grupo, folder) {
	var t = grupo.trechos[0];

	for (var i = 0; i < grupo.trechos.length && t.tipo != 'video'; i++) t = grupo.trechos[i];

	var taxa = t.clipe.entradas[0].taxa[0] / t.clipe.entradas[0].taxa[1];

	if (t.tipo != 'video' || taxa > 1000 || padAafMesmaTaxa(t.comp.fps, taxa)) taxa = t.comp.fps;

	var fps = padAafTaxaDoAfter(taxa);
	var tamanho = padAafTamanhoDaMidia(m) || t.comp.tamanho;
	var item = app.project.importPlaceholder(m.modelo.nome || 'mídia', tamanho.largura, tamanho.altura, fps, Math.min(PAD_AAF_MAX, Math.max(grupo.duracao, 1 / fps)));

	item.parentFolder = folder;

	return item;
}

/* ---------------------------------------------------------------
   os tempos
   --------------------------------------------------------------- */

function padAafMesmaTaxa(a, b) {
	return Math.abs(a - b) / b < PAD_AAF_FOLGA;
}

// A taxa que o After aceita (1 a 99): a metade até caber, que põe os cortes nos mesmos lugares, ou num quadro vizinho
function padAafTaxaDoAfter(fps) {
	while (fps > 99) fps = fps / 2;
	while (fps < 1) fps = fps * 2;

	return fps;
}

// A taxa do vídeo do item; 0 na imagem parada, no som e sem a mídia
function padAafTaxaDoItem(m) {
	return m.item && m.item.hasVideo && !padAafParada(m) ? m.item.frameRate : 0;
}

function padAafParada(m) {
	return !!m.item && m.item.hasVideo && (m.item.mainSource.isStill || !(m.item.duration > 0));
}

// A taxa da comp: a da mídia, quando a do AAF é ela arredondada. a que já é exata (30000/1001) fica
function padAafFps(comp, midias) {
	var fps = comp.taxa[0] / comp.taxa[1];
	var daMidia = 0;

	if (Math.abs(fps * 1.001 - Math.round(fps * 1.001)) < 0.000001) return fps;

	padAafClipes(comp, function (clipe, tipo) {
		var taxa = padAafTaxaDoItem(midias[clipe.midia]);

		if (!daMidia && tipo == 'video' && taxa && padAafMesmaTaxa(taxa, fps)) daMidia = taxa;
	});

	return daMidia || fps;
}

// Uma entrada do clipe em segundos: os quadros do AAF na taxa de verdade. a taxa da comp que o AAF arredondou (60, que é 59,94)
// arredondou todos os tempos dele, também os do som, que vêm em amostras: sem a mesma correção, o som e a imagem do mesmo arquivo
// sairiam de sincronia
function padAafSegundos(entrada, m, comp) {
	var taxa = entrada.taxa[0] / entrada.taxa[1];
	var daMidia = padAafTaxaDoItem(m);

	if (daMidia && padAafMesmaTaxa(daMidia, taxa)) taxa = daMidia;
	else taxa = taxa * comp.fps / (comp.taxa[0] / comp.taxa[1]);

	return entrada.quadros / taxa;
}

// O que cada clipe da comp vira, antes de criar qualquer coisa: { clipe, tipo, comp, item, inicio, duracao, entrada } (segundos),
// em comp.plano: { video: [[…]], audio: [[…]] }, com as mesmas faixas. o item null vem do placeholder da mídia
function padAafPlano(comp, midias, res) {
	comp.fps = padAafFps(comp, midias);
	comp.tamanho = padAafTamanho(comp, midias);
	comp.segundos = Math.max(1, comp.duracao) / comp.fps;

	if (comp.segundos > PAD_AAF_MAX) {
		comp.segundos = PAD_AAF_MAX;
		res.cortadas++;
	}

	comp.plano = { video: [], audio: [] };

	for (var tipo in comp.plano) {
		if (!comp.plano.hasOwnProperty(tipo)) continue;

		for (var f = 0; f < comp[tipo].length; f++) {
			var faixa = [];

			for (var c = 0; c < comp[tipo][f].length; c++) {
				var trecho = padAafTrecho(comp[tipo][f][c], tipo, comp, midias, res);

				if (trecho) faixa.push(trecho);
			}
			comp.plano[tipo].push(faixa);
		}
	}
}

function padAafTrecho(clipe, tipo, comp, midias, res) {
	var m = midias[clipe.midia];
	var entrada = clipe.entradas[m.fonte] || clipe.entradas[0];
	var t = { clipe: clipe, tipo: tipo, comp: comp, midia: m, item: m.item, inicio: clipe.inicio / comp.fps, duracao: clipe.duracao / comp.fps, entrada: 0 };

	if (t.inicio >= comp.segundos) return null; // passou das 3 horas
	t.duracao = Math.min(t.duracao, comp.segundos - t.inicio);

	if (padAafParada(m)) return t;

	t.entrada = padAafSegundos(entrada, m, comp);

	if (!m.item) {
		m.trechos.push(t);

		return t;
	}

	// a entrada que não cabe no arquivo achado pode ser o timecode da fita: vale a do arquivo de cima da cadeia, sem ele
	var folga = 1 / comp.fps;
	var opcoes = [t.entrada];
	var cabe = false;

	for (var i = 0; entrada.antes && i < entrada.antes.length; i++) opcoes.push(padAafSegundos(entrada.antes[i], m, comp));

	for (i = 0; i < opcoes.length && !cabe; i++) {
		cabe = opcoes[i] >= 0 && opcoes[i] < m.item.duration - folga / 2 && t.inicio - opcoes[i] >= -PAD_AAF_MAX;
		if (cabe) t.entrada = opcoes[i];
	}

	if (!cabe) {
		res.semMidia++;
		t.item = null;
		m.trechos.push(t);

		return t;
	}

	var sobra = t.entrada + t.duracao - m.item.duration;

	if (sobra > 0) t.duracao -= sobra;
	if (sobra > folga * 1.001) res.cortados++;

	return t;
}

/* ---------------------------------------------------------------
   a comp
   --------------------------------------------------------------- */

// O tamanho da mídia em pixel quadrado: o do AAF ou, sem ele, o do arquivo; null sem os dois, ou com um que o After não aceita
function padAafTamanhoDaMidia(m) {
	var largura = m.modelo.largura;
	var altura = m.modelo.altura;

	if (!(largura && altura) && m.item && m.item.width) {
		largura = Math.round(m.item.width * (m.item.pixelAspect || 1));
		altura = m.item.height;
	}

	return largura >= 4 && altura >= 4 && largura <= 30000 && altura <= 30000 ? { largura: largura, altura: altura } : null;
}

// O tamanho da comp: o que cobre mais quadros nas faixas de vídeo (o logo de um segundo não decide); sem nenhum, 1920x1080
function padAafTamanho(comp, midias) {
	var quadros = {};
	var melhor = null;

	padAafClipes(comp, function (clipe, tipo) {
		var t = tipo == 'video' ? padAafTamanhoDaMidia(midias[clipe.midia]) : null;

		if (!t) return;

		var key = t.largura + 'x' + t.altura;

		if (!quadros.hasOwnProperty(key)) quadros[key] = { tamanho: t, total: 0 };
		quadros[key].total += clipe.duracao;
	});

	for (var k in quadros) {
		if (quadros.hasOwnProperty(k) && (!melhor || quadros[k].total > melhor.total)) melhor = quadros[k];
	}

	return melhor ? melhor.tamanho : { largura: 1920, altura: 1080 };
}

function padAafComp(modelo, folder, res) {
	var fps = padAafTaxaDoAfter(modelo.fps);
	var video = modelo.plano.video;
	var audio = modelo.plano.audio;
	var i;

	if (fps < modelo.fps) res.meiaTaxa++;

	var comp = folder.items.addComp(modelo.nome || folder.name, modelo.tamanho.largura, modelo.tamanho.altura, 1, Math.max(modelo.segundos, 1 / fps), fps);

	padAafTimecode(comp, modelo.timecode, modelo.fps);

	// cada layer entra em cima dos outros: primeiro o som, da última faixa para a primeira; depois o vídeo, de baixo para cima
	for (i = audio.length - 1; i >= 0; i--) padAafFaixa(comp, audio[i], false, folder, res);
	for (i = 0; i < video.length; i++) padAafFaixa(comp, video[i], audio.length > 0, folder, res);
}

function padAafTimecode(comp, timecode, fps) {
	if (!timecode || !timecode.fps) return;

	try {
		comp.dropFrame = timecode.drop;
	} catch (err) { }

	// o número do quadro é na taxa inteira (30), e o tempo dele, na de verdade (29,97)
	try {
		comp.displayStartTime = timecode.inicio / (timecode.fps * fps / Math.max(1, Math.round(fps)));
	} catch (err) { }
}

// mudo: o som do vídeo vem das faixas de áudio (sem nenhuma, o da própria mídia fica)
function padAafFaixa(comp, trechos, mudo, folder, res) {
	for (var i = 0; i < trechos.length; i++) {
		var t = trechos[i];

		try {
			padAafLayer(comp, t, mudo);
		} catch (err) {
			// o After recusou este clipe: o placeholder no lugar. se nem ele entra, o problema não é o clipe
			t.item = null;
			t.midia.trechos = [t];
			padAafPlaceholders(t.midia, folder);
			padAafLayer(comp, t, mudo);
			res.semMidia++;
		}
		res.clipes++;
	}
}

function padAafLayer(comp, t, mudo) {
	var layer = comp.layers.add(t.item);

	try {
		if (t.clipe.nome) layer.name = t.clipe.nome;
		layer.startTime = t.inicio - t.entrada;
		layer.inPoint = t.inicio;
		layer.outPoint = t.inicio + t.duracao;
		if (t.tipo == 'audio' && layer.hasVideo) layer.enabled = false;
	} catch (err) {
		layer.remove();
		throw err;
	}

	if (t.tipo != 'video' || !mudo) return;

	// também no placeholder, que ainda não tem som: a mídia que entrar no lugar pode ter
	try {
		layer.audioEnabled = false;
	} catch (err) { }
}
