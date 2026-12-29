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

*/

var PAD_AAF_FOLGA = 0.002; // a taxa da mídia e a do AAF são a mesma, arredondada? (59,94 e 60: 0,1%)
var PAD_AAF_MAX = 10800; // o After não faz comp nem placeholder com mais de 3 horas

// a: { path (o .aaf), name, aaf (o modelo do js/aaf.js) }
// → { name, comps, clipes, faltam, recusadas, embutidas (as mídias que viraram placeholder, e por quê), cortadas (comps) }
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
	var res = { name: folder.name, comps: aaf.comps.length, clipes: 0, faltam: 0, recusadas: 0, embutidas: 0, cortadas: 0 };
	var memo = { folder: folder, pasta: pasta, pastas: {}, volumes: {}, tried: {}, itens: {} };
	var midias = [];
	var i;

	for (i = 0; i < aaf.midias.length; i++) midias.push(padAafMidia(aaf.midias[i], memo));
	for (i = 0; i < aaf.comps.length; i++) aaf.comps[i].fps = padAafFps(aaf.comps[i], midias);

	padAafUsos(aaf, midias);

	for (i = 0; i < midias.length; i++) {
		if (midias[i].item) continue;

		midias[i].item = padAafPlaceholder(midias[i], folder);
		if (midias[i].recusada) res.recusadas++;
		else if (aaf.midias[i].embutida) res.embutidas++;
		else res.faltam++;
	}

	for (i = 0; i < aaf.comps.length; i++) padAafComp(aaf.comps[i], midias, folder, res);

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

// A mídia do modelo no projeto: { modelo, item (null: vira placeholder), fonte (qual dos arquivos dela), recusada, placeholder }
function padAafMidia(modelo, memo) {
	var m = { modelo: modelo, item: null, fonte: 0, recusada: false, placeholder: false, menor: null, maior: 0, fps: 0, largura: 0, altura: 0 };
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
	m.placeholder = true;

	return m;
}

// O arquivo no lugar que o AAF diz, no formato deste sistema: o caminho como está, pelo mapa de drives ou num dos lugares do
// religar d'O CATADOR (coletar.jsx). a pergunta é por pasta, uma vez só: cem clipes de uma pasta que saiu do ar custam uma
// ida à rede. → o File que existe, ou null
function padAafNoLugar(caminho, memo) {
	var dir = String(caminho).replace(/\/[^\/]*$/, '');
	var nome = padAafNome(caminho);
	var key = dir.toLowerCase();

	if (dir == caminho) return null;

	if (!memo.pastas[key]) {
		memo.pastas[key] = padAafPastas(dir, memo);

		// no Mac, o compartilhamento que não está montado: o religar monta
		if (!memo.pastas[key].length && appOs == 'Mac') {
			var montado = padReligarCandidate(caminho, memo.tried);

			if (montado) {
				memo.pastas[key].push(montado.parent.fsName);
				memo.volumes = {};
			}
		}
	}

	for (var i = 0; i < memo.pastas[key].length; i++) {
		var file = padLiteralFile(memo.pastas[key][i] + '/' + nome);

		if (file.exists) return file;
	}

	return null;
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
	var file = padLiteralFile(memo.pasta.fsName + '/' + padAafNome(caminho));

	return file.exists ? file : null;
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

function padAafPlaceholder(m, folder) {
	var fps = Math.min(99, m.fps || 30);
	var duracao = Math.min(PAD_AAF_MAX, Math.max(m.maior - (m.base || 0), m.modelo.duracao, 1 / fps));
	var item = app.project.importPlaceholder(m.modelo.nome || 'mídia', m.modelo.largura || m.largura || 1920, m.modelo.altura || m.altura || 1080, fps, duracao);

	item.parentFolder = folder;

	return item;
}

/* ---------------------------------------------------------------
   os tempos
   --------------------------------------------------------------- */

function padAafMesmaTaxa(a, b) {
	return Math.abs(a - b) / b < PAD_AAF_FOLGA;
}

// A taxa do vídeo do item; 0 na imagem parada, no som e no placeholder
function padAafTaxaDoItem(m) {
	return m.item && !m.placeholder && m.item.hasVideo && !padAafParada(m) ? m.item.frameRate : 0;
}

function padAafParada(m) {
	return !m.placeholder && m.item.hasVideo && (m.item.mainSource.isStill || !(m.item.duration > 0));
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

// Onde o clipe começa dentro da mídia, em segundos: os quadros do AAF na taxa de verdade. a taxa da comp que o AAF arredondou
// (60, que é 59,94) arredondou todos os tempos dele, também os do som, que vêm em amostras: sem a mesma correção, o som e a
// imagem do mesmo arquivo sairiam de sincronia
function padAafEntrada(clipe, m, comp) {
	if (padAafParada(m)) return 0;

	var entrada = clipe.entradas[m.fonte] || clipe.entradas[0];
	var taxa = entrada.taxa[0] / entrada.taxa[1];
	var daMidia = padAafTaxaDoItem(m);

	if (daMidia && padAafMesmaTaxa(daMidia, taxa)) taxa = daMidia;
	else taxa = taxa * comp.fps / (comp.taxa[0] / comp.taxa[1]);

	return entrada.quadros / taxa - (m.base || 0);
}

// O que o placeholder de cada mídia que falta precisa: o tamanho, a taxa e a duração, pelos clipes que a usam
function padAafUsos(aaf, midias) {
	for (var i = 0; i < aaf.comps.length; i++) {
		var comp = aaf.comps[i];
		var tamanho = padAafTamanho(comp, midias);

		padAafClipes(comp, function (clipe, tipo) {
			var m = midias[clipe.midia];

			if (!m.placeholder) return;

			var entrada = padAafEntrada(clipe, m, comp);

			if (m.menor === null || entrada < m.menor) m.menor = entrada;
			m.maior = Math.max(m.maior, entrada + clipe.duracao / comp.fps);
			m.largura = m.largura || tamanho.largura;
			m.altura = m.altura || tamanho.altura;

			if (m.fps && (m.video || tipo != 'video')) return;

			var taxa = clipe.entradas[0].taxa[0] / clipe.entradas[0].taxa[1];

			m.video = tipo == 'video';
			m.fps = m.video && taxa >= 1 && taxa <= 99 && !padAafMesmaTaxa(comp.fps, taxa) ? taxa : comp.fps;
		});
	}

	for (i = 0; i < midias.length; i++) {
		// a entrada pelo timecode da fita (10 h) não cabe num placeholder: ele começa no primeiro trecho usado
		if (midias[i].placeholder && midias[i].maior > PAD_AAF_MAX) midias[i].base = midias[i].menor;
	}
}

/* ---------------------------------------------------------------
   a comp
   --------------------------------------------------------------- */

// O tamanho da comp: o do AAF; sem ele, o da mídia; sem os dois, 1920x1080
function padAafTamanho(comp, midias) {
	var t = { largura: comp.largura, altura: comp.altura };

	if (t.largura && t.altura) return t;

	t = { largura: 0, altura: 0 };

	padAafClipes(comp, function (clipe, tipo) {
		var item = midias[clipe.midia].placeholder ? null : midias[clipe.midia].item;

		if (tipo == 'video' && !t.largura && item && item.width) t = { largura: item.width, altura: item.height };
	});

	return t.largura ? t : { largura: 1920, altura: 1080 };
}

function padAafComp(modelo, midias, folder, res) {
	var tamanho = padAafTamanho(modelo, midias);
	var fps = modelo.fps;
	var duracao = Math.max(1, modelo.duracao) / fps;
	var i;

	if (duracao > PAD_AAF_MAX) {
		duracao = PAD_AAF_MAX;
		res.cortadas++;
	}

	var comp = folder.items.addComp(modelo.nome || folder.name, tamanho.largura, tamanho.altura, 1, duracao, fps);

	padAafTimecode(comp, modelo.timecode, fps);

	// cada layer entra em cima dos outros: primeiro o som, da última faixa para a primeira; depois o vídeo, de baixo para cima
	for (i = modelo.audio.length - 1; i >= 0; i--) padAafFaixa(comp, modelo, modelo.audio[i], midias, 'audio', false, res);
	for (i = 0; i < modelo.video.length; i++) padAafFaixa(comp, modelo, modelo.video[i], midias, 'video', modelo.audio.length > 0, res);
}

function padAafTimecode(comp, timecode, fps) {
	if (!timecode || !timecode.fps) return;

	try {
		comp.dropFrame = timecode.drop;
	} catch (err) { }

	// o número do quadro é na taxa inteira (30), e o tempo dele, na de verdade (29,97)
	try {
		comp.displayStartTime = timecode.inicio / (timecode.fps * fps / Math.round(fps));
	} catch (err) { }
}

// mudo: o som do vídeo vem das faixas de áudio (sem nenhuma, o da própria mídia fica)
function padAafFaixa(comp, modelo, clipes, midias, tipo, mudo, res) {
	var fps = modelo.fps;

	for (var i = 0; i < clipes.length; i++) {
		var clipe = clipes[i];
		var m = midias[clipe.midia];
		var inicio = clipe.inicio / fps;

		if (inicio >= comp.duration) continue; // passou das 3 horas

		var layer = comp.layers.add(m.item);

		if (clipe.nome) layer.name = clipe.nome;
		layer.startTime = inicio - padAafEntrada(clipe, m, modelo);
		layer.inPoint = inicio;
		layer.outPoint = inicio + clipe.duracao / fps;
		if (tipo == 'audio' && layer.hasVideo) layer.enabled = false;
		if (tipo == 'video' && mudo && layer.hasAudio) layer.audioEnabled = false;
		res.clipes++;
	}
}
