/*

---------------------------------------------------------------
> REGRA — o último render (o botão Copiar output, O CONTINUÍSTA)
---------------------------------------------------------------

O botão Copiar output da barra copia para a área de transferência uma imagem do render (a janela do Finder, em lista,
ou a do Explorer, em Detalhes: a do sistema de quem clica) e o texto com os caminhos do Mac e do Windows (os caminhos
completos vão só no texto: a imagem termina na barra de caminho do Finder ou na de status do Explorer), para colar no
Teams, no Trello ou num e-mail. Esta regra decide qual item da fila é o último render e monta o que vai na imagem e no
texto. Não vai ao disco nem desenha: o host lê a fila e os caminhos; o painel lê o tamanho e a data de cada arquivo
(Node) e desenha num <canvas> (client/js/copiar-output.js).

  escolher(itens) → { indice, feito } ou null (nenhum item com arquivo do render)
    itens: os itens da fila, na ordem da fila: [{ status: 'DONE' | 'QUEUED' | …, arquivos: quantos com arquivo }]
    o último render: de baixo para cima, o primeiro item com status DONE (o After renderiza de cima para baixo: o mais
    embaixo dos prontos é o mais recente). Sem nenhum pronto (a fila ainda não rodou, ou foi pelo Media Encoder), o
    último item com arquivo do render, como o botão Pastas faz (feito: false)

  lote(itens, minutos, teto) → { indices, feito, fora } ou null: o último lote de renders da fila (o After não diz aos
    scripts quais itens estão selecionados no Render Queue). itens: como no escolher, mais comeco e fim (ms: startTime e
    startTime + elapsedSeconds; null quando não se sabe)
    o lote: os itens DONE com arquivo, do fim mais recente para trás, enquanto a pausa entre um render e o próximo não
    passa de 'minutos' (5). A pausa vai do fim de um ao começo do seguinte: um render longo não separa o lote, e a hora do
    clique não conta. Sem o começo (ou com ele depois do fim), vale o fim. Com renders sobrepostos, o começo é o mais
    antigo dos que já entraram. O render que falhou ou foi interrompido (ERR_STOPPED, USER_STOPPED) e o DONE sem arquivo
    não entram nem contam no teto, mas o tempo deles é de fila andando, não de pausa: só com o começo e o fim. indices: na ordem da fila. Teto de arquivos (60, as linhas da imagem: 30 comps com o
    render final e o preview): passando, entram os mais recentes (o mais recente sempre entra) e fora diz quantos itens
    ficaram de fora. Sem nenhum DONE com fim, o escolher (um item só, como antes)
    caminhos (opcional, em cada item): as chaves dos arquivos do item (PAD_CAMINHOS.chave). O mesmo arquivo renderizado
    de novo (o render substituído, num item novo da fila) vale uma vez só, o do render mais recente: o item mais antigo
    cujos arquivos já vieram todos de um mais recente sai do lote sem contar no fora, e só os arquivos novos contam no teto

  semHora(itens, indices) → quantos itens prontos ficaram de fora do lote (indices) porque não se sabe a hora deles. itens:
    como no lote, mais semHora: true no DONE sem fim cujo arquivo existe ou não deu para conferir (o apagado não conta). O
    que só tem arquivos que o lote já traz (o render substituído) também não conta

  unicos(arquivos) → os arquivos sem repetir o caminho: de cada chave, o do render mais recente (o maior fim; no empate
    ou sem o fim, o mais embaixo na fila), na ordem que vieram. arquivos: [{ chave, fim, item, … }] (sem chave, o caminho)

  timecode(segundos, fps) → '00:00:30:00' (sem drop frame: os quadros pela taxa arredondada)
  numero(n, casas) → '29,97' (vírgula; sem os zeros do fim)
  tamanho(bytes, sistema) → '827,4 MB' (Mac: o Finder conta de 1000 em 1000; Win: o Explorer, de 1024 em 1024, em KB)
  dataHora(ms) → '27/11/2026, 14:32'
  resolucao(largura, altura) → '1920 × 1080'
  tipo(arquivo) → 'MOV · ProRes 422 HQ' (a extensão e o preset de render do output module)

  colunas(arquivo, sistema) → { nome, tamanho, criado, duracao, resolucao, fps, tipo } (os textos de uma linha; o texto
    usa todos, a imagem só os de COLUNAS: sem o tamanho, a resolução e o fps)
    arquivo: { nome, mac, win, segundos, fps, largura, altura, preset, bytes, criado (ms), quadros }
    quadros: numa sequência de imagens, quantos quadros (vai no texto: '120 quadros')

  medidas(comp, rq, om) → { largura, altura, fps } do arquivo: a comp ({ largura, altura, fps }) pelos Render Settings
    do item (rq: os getSettings do item, { texto: STRING, numero: NUMBER }: Resolution Half / Third / Quarter, ou o
    fator { x, y }; "Use this frame rate") e pelo output module (om: os getSettings em NUMBER: Crop e Resize). O que
    não vier (ou vier fora do formato) fica o da comp

  sequencia(nome) → { prefixo, digitos, sufixo } ou null: o nome do arquivo de uma sequência de imagens, como o After
    escreve, com o marcador dos quadros (CHAMADA_[#####].png → 'CHAMADA_', 5, '.png')
  quadroDaSequencia(seq, nome) → true quando o nome é um quadro dela (CHAMADA_00012.png; sem caixa, com 5 dígitos ou mais)
  nomeDoQuadro(seq, n) → 'CHAMADA_00012.png' (o quadro de número n)
  juntarQuadros(quadros) → { existe, bytes, criado, quadros }: a linha da sequência (o tamanho somado, a data do
    primeiro quadro, pelo nome). quadros: [{ nome, bytes, criado }]; nenhum → existe: false
  status(arquivos, sistema) → '2 itens    2 itens selecionados · 846,0 MB' (a barra de status do Explorer)
  texto(arquivos, sistema) → o texto que vai junto da imagem (para quem cola onde só aceita texto): um bloco por arquivo,
    nome / dados / 'Mac:' e o caminho / 'Windows:' e o caminho, os blocos separados por uma linha em branco. O caminho
    vazio (o render num disco deste computador: o outro sistema não chega nele) não entra, nem o rótulo dele

  caber(texto, largura, medir, onde) → o texto que cabe na largura, com '…' ('meio': no meio, guardando a extensão,
    como o Finder; 'fim': no fim). medir(texto) → a largura dele
  pastas(caminho) → os nomes das pastas do caminho do arquivo, do volume (ou do compartilhamento) até a pasta dele
  barra(nomes, largura, medir, extra) → [{ nome, reticencias }]: a barra de caminho do Finder ou o endereço do Explorer.
    extra: a largura fixa de cada item (o ícone, a seta). Não cabendo, as pastas do meio viram '…', da segunda para a
    penúltima; a primeira e a última ficam sempre (a última encolhe com '…' se nem assim couber)

  geometria(sistema, linhas) → { largura, altura, ...as faixas da janela, colunas }
    a largura é fixa: 800 pontos (1600 px a 2x). As colunas da imagem: Nome, Criado em (Data de criação) e Duração;
    o tamanho, o tipo, a resolução e o fps vão só no texto
    os números da imagem, em pontos (o canvas desenha a 2x): Mac → titulo 40 · cabecalho 24 · linhas · barra 25;
    Win → abas 34 · endereco 40 · cabecalho 24 · linhas · status 24. Cada faixa: { y, h }

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (PAD_ULTIMO_RENDER: escolher,
em PADX.ultimoRender, host/barra.jsx), o painel por <script> (a barra) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var LARGURA = 800; // fixa: 1600 px a 2x
	var LINHA = 24; // a altura de uma linha da lista (Finder e Explorer)

	// as colunas da lista, as mesmas nos dois sistemas: x e largura em pontos; alinhar: 'esq' | 'dir'
	// sem o tamanho, o tipo, a resolução e o fps (vão só no texto). Criado em e Duração com a largura justa do que
	// mostram ('27/11/2026, 14:32', '00:00:30:00'); o Nome leva o resto dos 800 (12 de margem de cada lado). O nome
	// mais longo que isso encolhe com '…' no meio
	var COLUNAS = [
		{ chave: 'nome', x: 12, w: 544, alinhar: 'esq' },
		{ chave: 'criado', x: 556, w: 132, alinhar: 'esq' },
		{ chave: 'duracao', x: 688, w: 100, alinhar: 'dir' }
	];

	// os títulos das colunas, como cada sistema escreve
	var TITULOS = {
		Mac: { nome: 'Nome', criado: 'Criado em', duracao: 'Duração' },
		Win: { nome: 'Nome', criado: 'Data de criação', duracao: 'Duração' }
	};

	function dois(n) {
		return n < 10 ? '0' + n : String(n);
	}

	function sistemaDe(s) {
		return s == 'Win' ? 'Win' : 'Mac';
	}

	// ---------------------------------------------------------------------------------------------------------
	// o último render
	// ---------------------------------------------------------------------------------------------------------

	function escolher(itens) {
		var i;

		for (i = itens.length - 1; i >= 0; i--) {
			if (itens[i] && itens[i].status == 'DONE' && itens[i].arquivos > 0) return { indice: i, feito: true };
		}
		for (i = itens.length - 1; i >= 0; i--) {
			if (itens[i] && itens[i].arquivos > 0) return { indice: i, feito: false };
		}

		return null;
	}

	var MINUTOS = 5; // a maior pausa dentro do lote: do fim de um render ao começo do próximo
	var TETO = 60; // os arquivos do lote (as linhas da imagem): 30 comps com o render final e o preview

	function lote(itens, minutos, teto) {
		var pausa = (Number(minutos) > 0 ? Number(minutos) : MINUTOS) * 60000;
		var maximo = Number(teto) > 0 ? Number(teto) : TETO;
		var feitos = [];
		var prontos = 0;
		var i;

		for (i = 0; i < itens.length; i++) {
			var it = itens[i];

			if (!it || it.fim == null || isNaN(Number(it.fim))) continue;
			if (it.status == 'DONE' && it.arquivos > 0) prontos++;
			else if (!soTempo(it)) continue;
			feitos.push({ indice: i, comeco: comecoDe(it), fim: Number(it.fim), arquivos: it.arquivos, caminhos: it.caminhos || null, soTempo: soTempo(it) });
		}

		if (!prontos) {
			var um = escolher(itens);

			if (!um) return null;

			return { indices: [um.indice], feito: um.feito, fora: 0 };
		}

		// do mais recente para o mais antigo (no empate, o mais embaixo na fila primeiro)
		feitos.sort(function (a, b) {
			if (b.fim != a.fim) return b.fim - a.fim;

			return b.indice - a.indice;
		});

		// o que falhou depois do último pronto não conta
		while (feitos[0].soTempo) feitos.shift();

		// a primeira pausa maior encerra o lote. o render substituído também conta: a fila estava andando
		var dentro = [];
		var limite = feitos[0].comeco; // o começo mais antigo dos que entraram (renders sobrepostos)

		for (i = 0; i < feitos.length && feitos[i].fim >= limite - pausa; i++) {
			if (!feitos[i].soTempo) dentro.push(feitos[i]);
			if (feitos[i].comeco < limite) limite = feitos[i].comeco;
		}

		// até o teto de arquivos. o arquivo que um render mais recente já trouxe não conta de novo: o item só com repetidos sai
		var escolhidos = [];
		var vistos = {};
		var soma = 0;
		var fora = 0;
		var cheio = false;

		for (i = 0; i < dentro.length; i++) {
			var novos = novosCaminhos(dentro[i].caminhos, vistos);
			var conta = novos ? novos.length : dentro[i].arquivos;

			if (novos && !novos.length) continue;
			if (cheio || (escolhidos.length && soma + conta > maximo)) {
				cheio = true;
				fora++;
				continue;
			}
			escolhidos.push(dentro[i].indice);
			soma += conta;
			if (novos) {
				for (var k = 0; k < novos.length; k++) vistos[novos[k]] = true;
			}
		}

		escolhidos.sort(function (a, b) {
			return a - b;
		});

		return { indices: escolhidos, feito: true, fora: fora };
	}

	function semHora(itens, indices) {
		var vistos = {};
		var doLote = {};
		var conta = 0;
		var i;

		for (i = 0; i < indices.length; i++) {
			var trouxe = novosCaminhos(itens[indices[i]].caminhos, vistos) || [];

			doLote[indices[i]] = true;
			for (var k = 0; k < trouxe.length; k++) vistos[trouxe[k]] = true;
		}
		for (i = 0; i < itens.length; i++) {
			var it = itens[i];

			if (!it || !it.semHora || doLote[i] || it.status != 'DONE' || !(it.arquivos > 0)) continue;

			var novos = novosCaminhos(it.caminhos, vistos);

			if (!novos || novos.length) conta++;
		}

		return conta;
	}

	// a fila andou, mas sem arquivo para copiar: falhou, foi interrompido, ou ficou pronto sem arquivo. sem o começo não se
	// sabe quanto tempo levou
	function soTempo(it) {
		var parou = it.status == 'ERR_STOPPED' || it.status == 'USER_STOPPED' || (it.status == 'DONE' && !(it.arquivos > 0));
		var c = Number(it.comeco);

		return parou && c > 0 && c <= Number(it.fim);
	}

	// o começo do render, ou o fim quando não se sabe (ou não faz sentido: depois do fim)
	function comecoDe(it) {
		var c = it.comeco == null || it.comeco === '' ? NaN : Number(it.comeco);

		return c > 0 && c <= Number(it.fim) ? c : Number(it.fim);
	}

	// as chaves do item que ainda não vieram (sem repetir dentro do item); null: o item não diz os caminhos
	function novosCaminhos(caminhos, vistos) {
		if (!caminhos || !caminhos.length) return null;

		var out = [];
		var aqui = {};

		for (var i = 0; i < caminhos.length; i++) {
			var c = String(caminhos[i]);

			if (vistos.hasOwnProperty(c) || aqui.hasOwnProperty(c)) continue;
			aqui[c] = true;
			out.push(c);
		}

		return out;
	}

	// o mais recente de dois arquivos com o mesmo caminho: o maior fim; no empate (ou sem o fim), o mais embaixo na fila
	function maisRecente(a, b) {
		var fa = a.fim == null || isNaN(Number(a.fim)) ? -Infinity : Number(a.fim);
		var fb = b.fim == null || isNaN(Number(b.fim)) ? -Infinity : Number(b.fim);

		if (fa != fb) return fa > fb;

		return (Number(a.item) || 0) >= (Number(b.item) || 0);
	}

	function unicos(arquivos) {
		var lista = arquivos || [];
		var fica = {};
		var i;

		for (i = 0; i < lista.length; i++) {
			var c = String(lista[i].chave || lista[i].caminho || '');

			if (!fica.hasOwnProperty(c) || maisRecente(lista[i], lista[fica[c]])) fica[c] = i;
		}

		var out = [];

		for (i = 0; i < lista.length; i++) {
			if (fica[String(lista[i].chave || lista[i].caminho || '')] === i) out.push(lista[i]);
		}

		return out;
	}

	// ---------------------------------------------------------------------------------------------------------
	// os textos
	// ---------------------------------------------------------------------------------------------------------

	function numero(n, casas) {
		var x = Number(n);

		if (isNaN(x)) return '';

		var s = x.toFixed(casas == null ? 2 : casas);

		if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');

		return s.replace('.', ',');
	}

	function timecode(segundos, fps) {
		var taxa = Math.round(Number(fps) || 0);

		if (!(taxa > 0)) taxa = 30;

		var quadros = Math.round((Number(segundos) || 0) * (Number(fps) || taxa));
		var q = quadros % taxa;
		var s = Math.floor(quadros / taxa);

		return dois(Math.floor(s / 3600)) + ':' + dois(Math.floor(s / 60) % 60) + ':' + dois(s % 60) + ':' + dois(q);
	}

	function tamanho(bytes, sistema) {
		var b = Number(bytes);

		if (isNaN(b) || b < 0) return '';

		if (sistemaDe(sistema) == 'Win') {
			// o Explorer: KB (de 1024), com o número inteiro; MB e GB com uma casa
			if (b < 1024 * 1024) return numero(Math.max(1, Math.ceil(b / 1024)), 0) + ' KB';
			if (b < 1024 * 1024 * 1024) return numero(b / (1024 * 1024), 1).replace(/^(\d+)$/, '$1,0') + ' MB';

			return numero(b / (1024 * 1024 * 1024), 1).replace(/^(\d+)$/, '$1,0') + ' GB';
		}

		// o Finder: de 1000 em 1000
		if (b < 1000) return b + ' bytes';
		if (b < 1000 * 1000) return numero(b / 1000, 0) + ' KB';
		if (b < 1000 * 1000 * 1000) return numero(b / (1000 * 1000), 1).replace(/^(\d+)$/, '$1,0') + ' MB';

		return numero(b / (1000 * 1000 * 1000), 2) + ' GB';
	}

	function dataHora(ms) {
		if (ms == null || isNaN(Number(ms))) return '';

		var d = new Date(Number(ms));

		return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear() + ', ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
	}

	function resolucao(largura, altura) {
		if (!largura || !altura) return '';

		return largura + ' × ' + altura;
	}

	function extensao(nome) {
		var m = /\.([^.\/\\]+)$/.exec(String(nome || ''));

		return m ? m[1].toUpperCase() : '';
	}

	function tipo(arquivo) {
		var ext = extensao(arquivo.nome);
		var preset = String(arquivo.preset || '').replace(/^\s+|\s+$/g, '');

		if (ext && preset) return ext + ' · ' + preset;

		return ext || preset;
	}

	function colunas(arquivo, sistema) {
		return {
			nome: String(arquivo.nome || ''),
			tamanho: tamanho(arquivo.bytes, sistema),
			criado: dataHora(arquivo.criado),
			duracao: arquivo.segundos == null ? '' : timecode(arquivo.segundos, arquivo.fps),
			resolucao: resolucao(arquivo.largura, arquivo.altura),
			fps: arquivo.fps ? numero(arquivo.fps, 3) : '',
			tipo: tipo(arquivo)
		};
	}

	function status(arquivos, sistema) {
		var n = arquivos.length;
		var bytes = 0;

		for (var i = 0; i < n; i++) bytes += Number(arquivos[i].bytes) || 0;

		var itens = n == 1 ? '1 item' : n + ' itens';
		var selecionados = n == 1 ? '1 item selecionado' : n + ' itens selecionados';

		return itens + '    ' + selecionados + ' · ' + tamanho(bytes, sistema);
	}

	// a linha de dados do texto: o tamanho, o formato, a resolução, o fps, a duração e quando foi criado
	function dados(arquivo, sistema) {
		var c = colunas(arquivo, sistema);
		var ext = extensao(arquivo.nome);
		var quadros = arquivo.quadros ? arquivo.quadros + (arquivo.quadros == 1 ? ' quadro' : ' quadros') : '';
		var partes = [tamanho(arquivo.bytes, sistema), quadros, ext, arquivo.preset, c.resolucao, c.fps ? c.fps + ' fps' : '', c.duracao, c.criado ? 'criado em ' + c.criado : ''];
		var out = [];

		for (var i = 0; i < partes.length; i++) {
			var p = String(partes[i] || '').replace(/^\s+|\s+$/g, '');

			if (p) out.push(p);
		}

		return out.join(' · ');
	}

	function texto(arquivos, sistema) {
		var blocos = [];

		for (var i = 0; i < arquivos.length; i++) {
			var a = arquivos[i];

			var linhas = [a.nome, dados(a, sistema)];

			if (a.mac) linhas.push('', 'Mac:', a.mac);
			if (a.win) linhas.push('', 'Windows:', a.win);
			blocos.push(linhas.join('\n'));
		}

		return blocos.join('\n\n');
	}

	// ---------------------------------------------------------------------------------------------------------
	// as medidas do arquivo (a comp pelos Render Settings e pelo output module)
	// ---------------------------------------------------------------------------------------------------------

	var FATORES = { full: 1, half: 2, third: 3, quarter: 4 };

	function positivo(v) {
		var n = parseFloat(v);

		return n > 0 ? n : 0;
	}

	function ligado(v) {
		return v === true || v === 1 || v === '1' || /^(true|on|sim)$/i.test(String(v));
	}

	// o fator da Resolution do item: 'Half' → { x: 2, y: 2 }; o fator em número ({ x, y }); fora disso, null
	function fator(rq) {
		var t = rq && rq.texto ? rq.texto['Resolution'] : null;
		var n = rq && rq.numero ? rq.numero['Resolution'] : null;
		var nome = String(t == null ? '' : t).replace(/^\s+|\s+$/g, '').toLowerCase();

		if (FATORES.hasOwnProperty(nome)) return { x: FATORES[nome], y: FATORES[nome] };
		if (n && typeof n == 'object' && positivo(n.x) && positivo(n.y)) return { x: positivo(n.x), y: positivo(n.y) };
		if (positivo(n) && !(n instanceof Object)) return { x: positivo(n), y: positivo(n) };

		return null;
	}

	function medidas(comp, rq, om) {
		var c = comp || {};
		var largura = Number(c.largura) || 0;
		var altura = Number(c.altura) || 0;
		var fps = Number(c.fps) || 0;
		var f = fator(rq);
		var o = om || {};
		var i;

		// os Render Settings: a resolução (o After arredonda para cima) e a taxa do render
		if (f) {
			largura = Math.ceil(largura / f.x);
			altura = Math.ceil(altura / f.y);
		}

		var t = (rq && rq.texto) || {};
		var n = (rq && rq.numero) || {};
		var propria = positivo(t['Use this frame rate']) || positivo(n['Use this frame rate']);
		var escolha = t['Frame Rate'] != null ? String(t['Frame Rate']) : '';

		if (propria && (/this/i.test(escolha) || (escolha === '' && ligado(n['Frame Rate'])))) fps = propria;

		// o output module: o recorte (Crop) e depois o tamanho final (Resize)
		if (ligado(o['Crop'])) {
			var lados = [o['Crop Left'], o['Crop Right'], o['Crop Top'], o['Crop Bottom']];
			var px = [];

			for (i = 0; i < 4; i++) px.push(Number(lados[i]) || 0);
			largura = Math.max(1, largura - px[0] - px[1]);
			altura = Math.max(1, altura - px[2] - px[3]);
		}
		if (ligado(o['Resize']) && o['Resize to'] && positivo(o['Resize to'].x) && positivo(o['Resize to'].y)) {
			largura = Math.round(positivo(o['Resize to'].x));
			altura = Math.round(positivo(o['Resize to'].y));
		}

		return { largura: largura, altura: altura, fps: fps };
	}

	// ---------------------------------------------------------------------------------------------------------
	// a sequência de imagens (o output module com o marcador dos quadros no nome)
	// ---------------------------------------------------------------------------------------------------------

	function sequencia(nome) {
		var m = /^(.*)\[(#+)\]([^\[\]]*)$/.exec(String(nome || ''));

		return m ? { prefixo: m[1], digitos: m[2].length, sufixo: m[3] } : null;
	}

	function quadroDaSequencia(seq, nome) {
		var n = String(nome || '');
		var p = seq.prefixo.toLowerCase();
		var x = seq.sufixo.toLowerCase();
		var l = n.toLowerCase();

		if (l.length < p.length + seq.digitos + x.length) return false;
		if (l.substring(0, p.length) != p || l.substring(l.length - x.length) != x) return false;

		return /^\d+$/.test(n.substring(p.length, n.length - x.length)) && n.length - x.length - p.length >= seq.digitos;
	}

	function nomeDoQuadro(seq, n) {
		var s = String(n);

		while (s.length < seq.digitos) s = '0' + s;

		return seq.prefixo + s + seq.sufixo;
	}

	function juntarQuadros(quadros) {
		var lista = quadros || [];
		var bytes = 0;
		var primeiro = null;

		for (var i = 0; i < lista.length; i++) {
			bytes += Number(lista[i].bytes) || 0;
			if (!primeiro || String(lista[i].nome) < String(primeiro.nome)) primeiro = lista[i];
		}

		if (!primeiro) return { existe: false, bytes: 0, criado: null, quadros: 0 };

		return { existe: true, bytes: bytes, criado: primeiro.criado, quadros: lista.length };
	}

	// ---------------------------------------------------------------------------------------------------------
	// o que cabe (a imagem: nenhum texto passa da célula)
	// ---------------------------------------------------------------------------------------------------------

	function caber(t, largura, medir, onde) {
		var s = String(t == null ? '' : t);

		if (medir(s) <= largura) return s;

		if (onde == 'meio') {
			// guarda a extensão e o fim do nome (o que muda entre as versões): corta do meio para fora
			var esq = Math.ceil(s.length / 2);
			var dir = s.length - esq;

			while (esq + dir > 1) {
				if (esq >= dir) esq--;
				else dir--;

				var c = s.substring(0, esq) + '…' + s.substring(s.length - dir);

				if (medir(c) <= largura) return c;
			}

			return '…';
		}

		for (var n = s.length - 1; n > 0; n--) {
			var f = s.substring(0, n).replace(/\s+$/, '') + '…';

			if (medir(f) <= largura) return f;
		}

		return '…';
	}

	function pastas(caminho) {
		var s = String(caminho || '').replace(/\\/g, '/');
		var nomes = [];
		var partes = s.split('/');

		for (var i = 0; i < partes.length; i++) {
			if (partes[i] !== '') nomes.push(partes[i]);
		}

		nomes.pop(); // o arquivo

		// /Volumes/X/… → X/…; \\servidor\share\… → share/… (o servidor fica de fora, como no « do Explorer)
		if (/^\/Volumes\//i.test(s)) nomes.shift();
		else if (/^\/\//.test(s)) nomes.shift();

		return nomes;
	}

	function barra(nomes, largura, medir, extra) {
		var itens = [];
		var i;

		for (i = 0; i < nomes.length; i++) itens.push({ nome: nomes[i], reticencias: false });

		function total() {
			var soma = 0;

			for (var k = 0; k < itens.length; k++) soma += extra + medir(itens[k].reticencias ? '…' : itens[k].nome);

			return soma;
		}

		// as do meio viram '…', da segunda para a penúltima
		for (i = 1; i < itens.length - 1 && total() > largura; i++) itens[i].reticencias = true;

		// nem assim: a última encolhe
		if (itens.length && total() > largura) {
			var ultima = itens[itens.length - 1];
			var sobra = largura - (total() - extra - medir(ultima.nome)) - extra;

			ultima.nome = caber(ultima.nome, Math.max(0, sobra), medir, 'fim');
		}

		return itens;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a geometria da imagem
	// ---------------------------------------------------------------------------------------------------------

	function geometria(sistema, linhas) {
		var s = sistemaDe(sistema);
		var n = Math.max(1, Number(linhas) || 1);
		var g = { sistema: s, largura: LARGURA, linha: LINHA, colunas: [], titulos: TITULOS[s] };
		var y = 0;

		function faixa(nome, h) {
			g[nome] = { y: y, h: h };
			y += h;
		}

		if (s == 'Win') {
			faixa('abas', 34);
			faixa('endereco', 40);
		} else {
			faixa('titulo', 40);
		}

		faixa('cabecalho', 24);
		// a lista: 4 de respiro em cima e embaixo; cada linha de arquivo, 24
		faixa('lista', 4 + n * LINHA + 4);
		g.linhas = [];
		for (var i = 0; i < n; i++) g.linhas.push({ y: g.lista.y + 4 + i * LINHA, h: LINHA });

		if (s == 'Win') faixa('status', 24);
		else faixa('barra', 25);

		for (var c = 0; c < COLUNAS.length; c++) {
			g.colunas.push({ chave: COLUNAS[c].chave, x: COLUNAS[c].x, w: COLUNAS[c].w, alinhar: COLUNAS[c].alinhar });
		}

		g.altura = y;

		return g;
	}

	var api = {
		escolher: escolher,
		lote: lote,
		unicos: unicos,
		semHora: semHora,
		MINUTOS: MINUTOS,
		TETO: TETO,
		timecode: timecode,
		numero: numero,
		tamanho: tamanho,
		medidas: medidas,
		sequencia: sequencia,
		quadroDaSequencia: quadroDaSequencia,
		nomeDoQuadro: nomeDoQuadro,
		juntarQuadros: juntarQuadros,
		dataHora: dataHora,
		resolucao: resolucao,
		tipo: tipo,
		colunas: colunas,
		status: status,
		texto: texto,
		caber: caber,
		pastas: pastas,
		barra: barra,
		geometria: geometria
	};

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_ULTIMO_RENDER = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
