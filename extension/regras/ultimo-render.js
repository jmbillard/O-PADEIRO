/*

---------------------------------------------------------------
> REGRA — o último render (o botão Copiar render, O CONTINUÍSTA)
---------------------------------------------------------------

O botão Copiar render da barra copia para a área de transferência uma imagem do render (a janela do Finder, em lista,
ou a do Explorer, em Detalhes: a do sistema de quem clica) e o texto com os caminhos do Mac e do Windows, para colar no
Teams, no Trello ou num e-mail. Esta regra decide qual item da fila é o último render e monta o que vai na imagem e no
texto. Não vai ao disco nem desenha: o host lê a fila e os caminhos; o painel lê o tamanho e a data de cada arquivo
(Node) e desenha num <canvas> (client/js/copiar-render.js).

  escolher(itens) → { indice, feito } ou null (nenhum item com arquivo de saída)
    itens: os itens da fila, na ordem da fila: [{ status: 'DONE' | 'QUEUED' | …, arquivos: quantos com arquivo }]
    o último render: de baixo para cima, o primeiro item com status DONE (o After renderiza de cima para baixo: o mais
    embaixo dos prontos é o mais recente). Sem nenhum pronto (a fila ainda não rodou, ou foi pelo Media Encoder), o
    último item com arquivo de saída, como o botão Pastas faz (feito: false)

  timecode(segundos, fps) → '00:00:30:00' (sem drop frame: os quadros pela taxa arredondada)
  numero(n, casas) → '29,97' (vírgula; sem os zeros do fim)
  tamanho(bytes, sistema) → '827,4 MB' (Mac: o Finder conta de 1000 em 1000; Win: o Explorer, de 1024 em 1024, em KB)
  dataHora(ms) → '27/11/2026, 14:32'
  resolucao(largura, altura) → '1920 × 1080'
  tipo(arquivo) → 'MOV · ProRes 422 HQ' (a extensão e o preset de render do output module)

  colunas(arquivo, sistema) → { nome, tamanho, criado, duracao, resolucao, fps, tipo } (os textos de uma linha)
    arquivo: { nome, mac, win, segundos, fps, largura, altura, preset, bytes, criado (ms) }
  status(arquivos, sistema) → '2 itens    2 itens selecionados · 846,0 MB' (a barra de status do Explorer)
  texto(arquivos, sistema) → o texto que vai junto da imagem (para quem cola onde só aceita texto): um bloco por arquivo,
    nome / dados / 'Mac:' e o caminho / 'Windows:' e o caminho, os blocos separados por uma linha em branco

  caber(texto, largura, medir, onde) → o texto que cabe na largura, com '…' ('meio': no meio, guardando a extensão,
    como o Finder; 'fim': no fim). medir(texto) → a largura dele
  quebrar(caminho, largura, recuo, medir) → as linhas do caminho: quebra só depois de uma barra (/ ou \), nunca no meio
    de um nome; da segunda em diante, a linha tem 'recuo' a menos. Um nome sozinho maior que a linha é cortado com '…'
  pastas(caminho) → os nomes das pastas do caminho do arquivo, do volume (ou do compartilhamento) até a pasta dele
  barra(nomes, largura, medir, extra) → [{ nome, reticencias }]: a barra de caminho do Finder ou o endereço do Explorer.
    extra: a largura fixa de cada item (o ícone, a seta). Não cabendo, as pastas do meio viram '…', da segunda para a
    penúltima; a primeira e a última ficam sempre (a última encolhe com '…' se nem assim couber)

  geometria(sistema, linhas, linhasDosCaminhos) → { largura, altura, ...as faixas da janela, colunas, caminhos }
    os números da imagem, em pontos (o canvas desenha a 2x): Mac → titulo 40 · cabecalho 24 · linhas · barra 25 ·
    caminhos; Win → abas 34 · endereco 40 · cabecalho 24 · linhas · status 24 · caminhos. Cada faixa: { y, h }

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (PAD_ULTIMO_RENDER: escolher,
em PADX.ultimoRender, api.jsx), o painel por <script> (a barra) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var LARGURA = 1000;
	var LINHA = 24; // a altura de uma linha da lista (Finder e Explorer)
	var LINHA_DO_CAMINHO = 17;
	var RESPIRO_DOS_CAMINHOS = 6;

	// as colunas da lista, as mesmas nos dois sistemas: x e largura em pontos; alinhar: 'esq' | 'dir'
	var COLUNAS = [
		{ chave: 'nome', x: 12, w: 348, alinhar: 'esq' },
		{ chave: 'tamanho', x: 360, w: 88, alinhar: 'dir' },
		{ chave: 'criado', x: 448, w: 130, alinhar: 'esq' },
		{ chave: 'duracao', x: 578, w: 106, alinhar: 'dir' },
		{ chave: 'resolucao', x: 684, w: 96, alinhar: 'dir' },
		{ chave: 'fps', x: 780, w: 54, alinhar: 'dir' },
		{ chave: 'tipo', x: 834, w: 154, alinhar: 'esq' }
	];

	// os títulos das colunas, como cada sistema escreve
	var TITULOS = {
		Mac: { nome: 'Nome', tamanho: 'Tamanho', criado: 'Criado em', duracao: 'Duração', resolucao: 'Resolução', fps: 'fps', tipo: 'Tipo' },
		Win: { nome: 'Nome', tamanho: 'Tamanho', criado: 'Data de criação', duracao: 'Duração', resolucao: 'Resolução', fps: 'fps', tipo: 'Tipo' }
	};

	// a coluna dos caminhos: o rótulo (Mac, Windows) à esquerda, os caminhos a partir de x
	var CAMINHOS = { rotulo: 14, x: 78, direita: 14, recuo: 14 };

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
		var partes = [c.tamanho, ext, arquivo.preset, c.resolucao, c.fps ? c.fps + ' fps' : '', c.duracao, c.criado ? 'criado em ' + c.criado : ''];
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

			blocos.push([a.nome, dados(a, sistema), '', 'Mac:', a.mac, '', 'Windows:', a.win].join('\n'));
		}

		return blocos.join('\n\n');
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

	// os pedaços do caminho, cada um com a barra do fim: '/Volumes/', 'EDIT/', 'arquivo.mov'
	function pedacos(caminho) {
		var s = String(caminho || '');
		var out = [];
		var atual = '';

		for (var i = 0; i < s.length; i++) {
			var ch = s.charAt(i);

			atual += ch;
			// as barras seguidas do começo (\\servidor, //servidor) ficam juntas no primeiro pedaço
			if ((ch == '/' || ch == '\\') && s.charAt(i + 1) != '/' && s.charAt(i + 1) != '\\') {
				out.push(atual);
				atual = '';
			}
		}
		if (atual) out.push(atual);

		return out;
	}

	function quebrar(caminho, largura, recuo, medir) {
		var partes = pedacos(caminho);
		var linhas = [];
		var atual = '';

		for (var i = 0; i < partes.length; i++) {
			var cabe = linhas.length ? largura - recuo : largura;

			if (atual && medir(atual + partes[i]) > cabe) {
				linhas.push(atual);
				atual = '';
				cabe = largura - recuo;
			}

			atual += partes[i];

			// um nome sozinho maior que a linha: corta com '…' (a última linha guarda o fim, com a extensão)
			if (medir(atual) > cabe) atual = caber(atual, cabe, medir, 'meio');
		}
		if (atual || !linhas.length) linhas.push(atual);

		return linhas;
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

	function geometria(sistema, linhas, linhasDosCaminhos) {
		var s = sistemaDe(sistema);
		var n = Math.max(1, Number(linhas) || 1);
		var m = Math.max(1, Number(linhasDosCaminhos) || 1);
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

		faixa('caminhos', RESPIRO_DOS_CAMINHOS * 2 + m * LINHA_DO_CAMINHO);
		g.caminhos.linha = LINHA_DO_CAMINHO;
		g.caminhos.topo = g.caminhos.y + RESPIRO_DOS_CAMINHOS;
		g.caminhos.rotulo = CAMINHOS.rotulo;
		g.caminhos.x = CAMINHOS.x;
		g.caminhos.recuo = CAMINHOS.recuo;
		g.caminhos.largura = LARGURA - CAMINHOS.x - CAMINHOS.direita;

		for (var c = 0; c < COLUNAS.length; c++) {
			g.colunas.push({ chave: COLUNAS[c].chave, x: COLUNAS[c].x, w: COLUNAS[c].w, alinhar: COLUNAS[c].alinhar });
		}

		g.altura = y;

		return g;
	}

	var api = {
		escolher: escolher,
		timecode: timecode,
		numero: numero,
		tamanho: tamanho,
		dataHora: dataHora,
		resolucao: resolucao,
		tipo: tipo,
		colunas: colunas,
		status: status,
		texto: texto,
		caber: caber,
		quebrar: quebrar,
		pastas: pastas,
		barra: barra,
		geometria: geometria
	};

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_ULTIMO_RENDER = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
