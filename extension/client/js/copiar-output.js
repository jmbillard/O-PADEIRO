/*

---------------------------------------------------------------
> copiar o render — a imagem e a área de transferência (O CONTINUÍSTA)
---------------------------------------------------------------

O lado do painel do botão Copiar output: lê no disco o tamanho e a data de cada arquivo (Node), desenha a imagem do
render num <canvas> (a janela do Finder, em lista, ou a do Explorer, em Detalhes, no tema claro, com 800 pontos, a 2x) e põe a imagem
e o texto juntos na área de transferência do sistema. Os caminhos completos do Mac e do Windows vão só no texto: a imagem
termina na barra de caminho do Finder ou na de status do Explorer. O que vai na imagem e no texto (as colunas, os
caminhos, o que cabe, a geometria) vem da regra regras/ultimo-render.js (PAD_ULTIMO_RENDER).

  PAD_COPIAR_OUTPUT.available()           → há Node (no navegador de teste, não)
  PAD_COPIAR_OUTPUT.disco(caminhos)       → Promise [{ existe, bytes, criado (ms), quadros, erro }], na ordem dos caminhos.
                                            erro: o código do que não deu para ler (EACCES, EIO…; ETIMEDOUT: o
                                            volume não respondeu), que não é o mesmo que não existir; os outros
                                            são lidos do mesmo jeito. termina sempre que o disco lê tudo ou
                                            se cala (15 s sem ler nada): enquanto ele lê, não há prazo
                                            a sequência de imagens (CHAMADA_[#####].png): os quadros da pasta, numa
                                            linha só (o tamanho somado, a data do primeiro; quadros: quantos)
                                            disco(caminhos, andamento): preenche o objeto enquanto lê: prontos
                                            (por caminho), quadros e deQuadros (os lidos e o total das sequências já
                                            listadas) e cancelar() (para de ler; a Promise termina na hora)
  PAD_COPIAR_OUTPUT.desenhar(sistema, arquivos) → o <canvas> (1600 de largura; a altura pelo número de arquivos)
  PAD_COPIAR_OUTPUT.copiarTexto(texto)   → Promise 'sistema' | 'navegador' | 'baixado' (o clique esquerdo: só o texto)
  PAD_COPIAR_OUTPUT.copiarImagem(canvas) → Promise 'sistema' | 'navegador' | 'baixado' (o clique direito: só a imagem)

Um de cada vez: com a imagem e o texto no mesmo item, o app de chat escolhia o texto e a imagem não aparecia.
A área de transferência: o navigator.clipboard não serve no painel do After (NotAllowedError). O texto (UTF-8) ou a
imagem (PNG) vai para a pasta temporária e o script do sistema põe na área de transferência: no Mac,
client/scripts/copiar-mac.js (JXA, osascript); no Windows, client/scripts/copiar-win.ps1 (PowerShell), com o modo
('texto' ou 'imagem') e o arquivo. Os scripts são copiados antes para a pasta temporária (o código fica na rede) e
chamados pelo execFile, com o modo e o caminho como argumentos (nunca uma linha de comando montada em texto).
No navegador de teste, sem Node: o navigator.clipboard (o texto ou a imagem); sem ele, o .txt ou o .png é baixado.

*/

(function () {
	'use strict';

	var R = window.PAD_ULTIMO_RENDER;
	var fs = PAD_NODE.fs;
	var nodePath = PAD_NODE.path;
	var os = PAD_NODE.os;

	var ESCALA = 2;
	var ARQUIVO = 'padeiro-ultimo-render';

	function available() {
		return PAD_NODE.available();
	}

	/* =========================================================
	   o disco: o tamanho e a data de cada arquivo
	   ========================================================= */

	// o disco pelo PAD_NODE (stat e readdir: no modo de teste, o disco de mentira). a leitura presa num volume que caiu pode
	// nunca voltar (o prazo do bridge.js é só o de quem espera a vaga): o relógio daqui fecha o volume que fica MUDO batidas
	// sem ler nada. o que faltava ler nele sai como ETIMEDOUT, e a resposta atrasada não vale mais. só o que foi lido conta
	// como resposta: 30 pastas que demoram para dar erro não somam 30 esperas. sem teto: a sequência longa que anda vai até o fim
	// as sequências de um volume vão uma de cada vez, e a pasta com várias é listada uma vez só: 30 juntas punham milhares
	// de quadros na espera da vaga da rede, que desiste em 60 s, e as outras leituras do painel esperavam atrás
	var BATIDA = 3000; // ms: em batidas, e não numa espera só, o painel que ficou parado (o computador dormiu) não fecha tudo
	var MUDO = 5; // 15 s sem ler nada

	function disco(caminhos, andamento) {
		var volumes = {};
		var abertos = 0;
		var relogio = null;

		andamento = andamento || {};
		andamento.prontos = [];
		andamento.quadros = andamento.deQuadros = 0;
		andamento.cancelar = function () {
			Object.keys(volumes).forEach(function (nome) {
				volumes[nome].fechar();
			});
		};

		function bate() {
			Object.keys(volumes).forEach(function (nome) {
				var v = volumes[nome];

				if (!v.fechado && ++v.silencio >= MUDO) v.fechar();
			});
			relogio = abertos ? setTimeout(bate, BATIDA) : null;
		}

		function volume(nome) {
			if (volumes[nome]) return volumes[nome];

			var v = volumes[nome] = { fechado: false, silencio: 0, faltam: 0, vez: Promise.resolve(), pastas: {} };

			// pronto: tudo dele foi lido, e o relógio não espera mais por ele. fechar: o que falta não vem
			v.pronto = function () {
				if (v.fechado) return;
				v.fechado = true;
				abertos--;
			};
			v.fim = new Promise(function (resolve) {
				v.fechar = function () {
					v.pronto();
					resolve(ilegivel({ code: 'ETIMEDOUT' }));
				};
			});
			// uma leitura do volume (faz: → Promise): fechado, não começa outra
			v.ler = function (faz) {
				if (v.fechado) return Promise.reject(new Error('fechado'));

				return faz().then(function (res) {
					v.silencio = 0;

					return res;
				});
			};
			// os quadros por vez: os volumes dividem as mesmas vagas, e o que só espera a vez pareceria mudo
			v.quadros = function () {
				return Math.max(2, Math.floor(16 / abertos));
			};
			abertos++;

			return v;
		}

		var lidos = Promise.all(caminhos.map(function (caminho, i) {
			var seq = R.sequencia(nomeDe(caminho));
			var v = volume(volumeDe(caminho));
			var lido;

			v.faltam++;

			if (seq) {
				var pasta = caminho.replace(/[\\\/][^\\\/]*$/, '');

				lido = v.vez = v.vez.then(function () {
					if (!v.pastas[pasta]) {
						v.pastas[pasta] = v.ler(function () {
							return PAD_NODE.readdir(pasta, true);
						});
					}

					return v.pastas[pasta];
				}).then(function (nomes) {
					return lerSequencia(pasta, seq, nomes, v, andamento);
				}).catch(ilegivel);
			} else {
				lido = lerArquivo(caminho, v).catch(ilegivel);
			}

			return Promise.race([lido.then(function (res) {
				if (!--v.faltam) v.pronto();

				return res;
			}), v.fim]).then(function (res) {
				andamento.prontos[i] = true;

				return res;
			});
		}));

		if (abertos) relogio = setTimeout(bate, BATIDA);

		return lidos.then(function (res) {
			clearTimeout(relogio);

			return res;
		});
	}

	// só o código: a mensagem do sistema não cabe no aviso
	function ilegivel(err) {
		return { existe: false, bytes: 0, criado: null, erro: String((err && err.code) || 'erro') };
	}

	// \\servidor\volume, /Volumes/VOLUME ou C:
	function volumeDe(caminho) {
		var m = /^([\\\/]{2}[^\\\/]+[\\\/][^\\\/]+|\/Volumes\/[^\/]+|[A-Za-z]:)/i.exec(caminho);

		return m ? m[1].toLowerCase() : '';
	}

	// o nome do arquivo no caminho (com / ou \)
	function nomeDe(caminho) {
		return String(caminho).split(/[\\\/]/).pop();
	}

	function lerArquivo(caminho, v) {
		return v.ler(function () {
			return PAD_NODE.stat(caminho, true);
		}).then(function (st) {
			if (!st || !st.isFile) return { existe: false, bytes: 0, criado: null };

			// a data de criação: o birthtime (no compartilhamento de rede às vezes vem zerado: a da modificação)
			return { existe: true, bytes: st.size, criado: st.birthtimeMs > 0 ? st.birthtimeMs : st.mtimeMs, nome: nomeDe(caminho) };
		});
	}

	// os quadros da sequência na pasta (o nome com os dígitos no lugar do marcador), lidos aos poucos: uma sequência
	// longa tem milhares de quadros na rede. poucos por vez: a rede lê 2 juntos, e quem espera a vaga desiste em 60 s
	function lerSequencia(pasta, seq, nomes, v, andamento) {
		var meus = (nomes || []).filter(function (n) {
			return R.quadroDaSequencia(seq, n);
		});
		var lidos = [];
		var i = 0;

		andamento.deQuadros += meus.length;

		function lote() {
			var parte = meus.slice(i, i + v.quadros());

			i += parte.length;
			if (!parte.length) return R.juntarQuadros(lidos);

			return Promise.all(parte.map(function (n) {
				return lerArquivo(pasta + '/' + n, v);
			})).then(function (res) {
				andamento.quadros += res.length;
				res.forEach(function (r) {
					if (r.existe) lidos.push(r);
				});

				return lote();
			});
		}

		return lote();
	}

	/* =========================================================
	   a imagem: as cores e as fontes de cada sistema (tema claro)
	   são as do Finder e do Explorer, não as do tema do padeiro:
	   a imagem mostra a janela do sistema
	   ========================================================= */

	var ESTILO = {
		Mac: {
			fonte: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif',
			fundo: '#ffffff',
			barra: '#f6f6f6',
			linha: '#e3e3e3',
			texto: '#1d1d1f',
			apagado: '#6e6e73',
			escolhido: '#dce6fb',
			pasta: '#5aa9f4',
			pastaEscura: '#3d8fe0',
			volume: '#9a9aa0',
			botao: '#e6e6e8',
			icone: '#6e6e73',
			semaforo: ['#ff5f57', '#febc2e', '#28c840']
		},
		Win: {
			fonte: '"Segoe UI Variable Text", "Segoe UI", Tahoma, Arial, sans-serif',
			fundo: '#ffffff',
			barra: '#f3f3f3',
			linha: '#e5e5e5',
			texto: '#1a1a1a',
			apagado: '#5f5f5f',
			escolhido: '#cce4f7',
			pasta: '#f8c645',
			pastaEscura: '#e0a91c',
			caixa: '#f9f9f9',
			icone: '#3b3b3b',
			video: '#7b5cd6',
			pc: '#3a8ee6'
		}
	};

	function fonte(e, tamanho, peso) {
		return (peso || 400) + ' ' + tamanho + 'px ' + e.fonte;
	}

	function retangulo(ctx, x, y, w, h, r) {
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.lineTo(x + w - r, y);
		ctx.arcTo(x + w, y, x + w, y + r, r);
		ctx.lineTo(x + w, y + h - r);
		ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
		ctx.lineTo(x + r, y + h);
		ctx.arcTo(x, y + h, x, y + h - r, r);
		ctx.lineTo(x, y + r);
		ctx.arcTo(x, y, x + r, y, r);
		ctx.closePath();
	}

	function linhaH(ctx, cor, x1, x2, y) {
		ctx.fillStyle = cor;
		ctx.fillRect(x1, y, x2 - x1, 1);
	}

	function traco(ctx, cor, largura) {
		ctx.strokeStyle = cor;
		ctx.lineWidth = largura || 1.4;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
	}

	// o texto que cabe na largura (a regra corta; o canvas mede)
	function escrever(ctx, t, x, y, largura, alinhar, onde) {
		var medir = function (s) {
			return ctx.measureText(s).width;
		};
		var s = R.caber(t, largura, medir, onde || 'fim');

		ctx.textAlign = alinhar === 'dir' ? 'right' : 'left';
		ctx.fillText(s, alinhar === 'dir' ? x + largura : x, y);
		ctx.textAlign = 'left';

		return medir(s);
	}

	// as pastas do meio que viraram '…', seguidas, ficam num '…' só (como o Explorer e o Finder mostram)
	function juntarReticencias(itens) {
		return itens.filter(function (it, i) {
			return !(it.reticencias && i && itens[i - 1].reticencias);
		});
	}

	/* ---------------------------------------------------------
	   ícones próprios, no estilo dos sistemas (sem logo nenhum)
	   --------------------------------------------------------- */

	// a folha do vídeo: a folha com a dobra e, embaixo, a faixa de filme com o play
	function iconeDoVideo(ctx, e, sistema, x, y) {
		ctx.save();
		ctx.beginPath();
		ctx.moveTo(x + 1, y);
		ctx.lineTo(x + 9, y);
		ctx.lineTo(x + 13, y + 4);
		ctx.lineTo(x + 13, y + 16);
		ctx.lineTo(x + 1, y + 16);
		ctx.closePath();
		ctx.fillStyle = '#ffffff';
		ctx.fill();
		traco(ctx, sistema === 'Win' ? '#9a9a9a' : '#8e8e93', 1);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(x + 9, y);
		ctx.lineTo(x + 9, y + 4);
		ctx.lineTo(x + 13, y + 4);
		ctx.stroke();

		// a faixa de filme (Mac: escura; Windows: o roxo dos vídeos)
		var fx = x + 3;
		var fy = y + 7;

		ctx.fillStyle = sistema === 'Win' ? e.video : '#2c2c2e';
		retangulo(ctx, fx, fy, 8, 6.5, 1.2);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.beginPath();
		ctx.moveTo(fx + 3, fy + 1.6);
		ctx.lineTo(fx + 5.8, fy + 3.25);
		ctx.lineTo(fx + 3, fy + 4.9);
		ctx.closePath();
		ctx.fill();
		ctx.restore();
	}

	function iconeDaPasta(ctx, e, x, y, w, h) {
		ctx.save();
		ctx.fillStyle = e.pastaEscura;
		retangulo(ctx, x, y, w * 0.45, h * 0.4, 1.2);
		ctx.fill();
		ctx.fillStyle = e.pasta;
		retangulo(ctx, x, y + h * 0.18, w, h * 0.82, 1.5);
		ctx.fill();
		ctx.restore();
	}

	function iconeDoVolume(ctx, e, x, y) {
		ctx.save();
		ctx.fillStyle = e.volume;
		retangulo(ctx, x, y + 3, 14, 6, 1.5);
		ctx.fill();
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(x + 10, y + 5.5, 2, 1);
		ctx.restore();
	}

	function chevron(ctx, cor, x, y, lado) {
		ctx.save();
		traco(ctx, cor, 1.3);
		ctx.beginPath();
		if (lado === 'baixo') {
			ctx.moveTo(x - 3.5, y - 1.5);
			ctx.lineTo(x, y + 2);
			ctx.lineTo(x + 3.5, y - 1.5);
		} else if (lado === 'esq') {
			ctx.moveTo(x + 2, y - 4);
			ctx.lineTo(x - 2, y);
			ctx.lineTo(x + 2, y + 4);
		} else {
			ctx.moveTo(x - 2, y - 4);
			ctx.lineTo(x + 2, y);
			ctx.lineTo(x - 2, y + 4);
		}
		ctx.stroke();
		ctx.restore();
	}

	function seta(ctx, cor, x, y, sentido) {
		ctx.save();
		traco(ctx, cor, 1.3);
		ctx.translate(x, y);
		ctx.rotate({ esq: 0, dir: Math.PI, cima: Math.PI / 2 }[sentido]);
		ctx.beginPath();
		ctx.moveTo(6, 0);
		ctx.lineTo(-6, 0);
		ctx.moveTo(-1.5, -4.5);
		ctx.lineTo(-6, 0);
		ctx.lineTo(-1.5, 4.5);
		ctx.stroke();
		ctx.restore();
	}

	/* ---------------------------------------------------------
	   as faixas de cima de cada janela
	   --------------------------------------------------------- */

	function topoDoMac(ctx, e, g, titulo) {
		var t = g.titulo;

		ctx.fillStyle = e.barra;
		ctx.fillRect(0, t.y, g.largura, t.h);
		linhaH(ctx, e.linha, 0, g.largura, t.y + t.h - 1);

		// os três botões da janela
		e.semaforo.forEach(function (cor, i) {
			ctx.beginPath();
			ctx.arc(20 + i * 20, t.y + t.h / 2, 6, 0, Math.PI * 2);
			ctx.fillStyle = cor;
			ctx.fill();
		});

		chevron(ctx, e.icone, 93, t.y + t.h / 2, 'esq');
		chevron(ctx, '#b0b0b5', 121, t.y + t.h / 2, 'dir');

		ctx.fillStyle = e.texto;
		ctx.font = fonte(e, 15, 700);
		ctx.textBaseline = 'middle';
		escrever(ctx, titulo, 142, t.y + t.h / 2, g.largura - 142 - 150, 'esq');

		// os modos de ver (ícones, lista, colunas) e a busca: a lista escolhida. Desenhados como numa janela de
		// 1000, presos à direita (o translate leva à largura da imagem)
		var cy = t.y + t.h / 2;

		ctx.save();
		ctx.translate(g.largura - 1000, 0);

		ctx.fillStyle = e.botao;
		retangulo(ctx, 895, cy - 11, 29, 22, 6);
		ctx.fill();
		traco(ctx, e.icone, 1.3);
		[[871, cy - 5], [878.5, cy - 5], [871, cy + 2.5], [878.5, cy + 2.5]].forEach(function (p) {
			retangulo(ctx, p[0] - 3, p[1] - 3, 5.5, 5.5, 1);
			ctx.stroke();
		});
		[-4.5, 0, 4.5].forEach(function (d) {
			ctx.beginPath();
			ctx.moveTo(903, cy + d);
			ctx.lineTo(903.1, cy + d);
			ctx.moveTo(907, cy + d);
			ctx.lineTo(917, cy + d);
			ctx.stroke();
		});
		retangulo(ctx, 933, cy - 6.5, 15, 13, 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(938, cy - 6.5);
		ctx.lineTo(938, cy + 6.5);
		ctx.moveTo(943, cy - 6.5);
		ctx.lineTo(943, cy + 6.5);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(976, cy - 1, 5, 0, Math.PI * 2);
		ctx.moveTo(979.6, cy + 2.6);
		ctx.lineTo(983.5, cy + 6.5);
		ctx.stroke();
		ctx.restore();
	}

	function topoDoWindows(ctx, e, g, titulo, nomes) {
		var a = g.abas;
		var d = g.endereco;

		ctx.fillStyle = e.barra;
		ctx.fillRect(0, a.y, g.largura, a.h);

		// a aba, com a pasta, o nome e o ×; depois o +
		ctx.fillStyle = e.fundo;
		retangulo(ctx, 8, a.y + 6, 210, a.h - 6 + 8, 8);
		ctx.fill();
		iconeDaPasta(ctx, e, 21, a.y + 14, 14, 11);
		ctx.fillStyle = e.texto;
		ctx.font = fonte(e, 12.5);
		ctx.textBaseline = 'middle';
		escrever(ctx, titulo, 44, a.y + 20, 140, 'esq');
		traco(ctx, e.icone, 1.1);
		ctx.beginPath();
		ctx.moveTo(198, a.y + 16.5);
		ctx.lineTo(204, a.y + 22.5);
		ctx.moveTo(204, a.y + 16.5);
		ctx.lineTo(198, a.y + 22.5);
		ctx.moveTo(228, a.y + 17.5);
		ctx.lineTo(238, a.y + 17.5);
		ctx.moveTo(233, a.y + 12.5);
		ctx.lineTo(233, a.y + 22.5);
		ctx.stroke();

		// minimizar, maximizar, fechar: como numa janela de 1000, presos à direita
		ctx.save();
		ctx.translate(g.largura - 1000, 0);
		ctx.beginPath();
		ctx.moveTo(885, a.y + 17);
		ctx.lineTo(895, a.y + 17);
		ctx.stroke();
		ctx.strokeRect(929.5, a.y + 12.5, 9, 9);
		ctx.beginPath();
		ctx.moveTo(973, a.y + 12);
		ctx.lineTo(983, a.y + 22);
		ctx.moveTo(983, a.y + 12);
		ctx.lineTo(973, a.y + 22);
		ctx.stroke();
		ctx.restore();

		// a faixa do endereço: voltar, avançar, subir, atualizar; o endereço e a busca
		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, d.y, g.largura, d.h);
		linhaH(ctx, e.linha, 0, g.largura, d.y + d.h - 1);

		var cy = d.y + d.h / 2;

		seta(ctx, e.icone, 19, cy, 'esq');
		seta(ctx, '#a8a8a8', 47, cy, 'dir');
		seta(ctx, e.icone, 75, cy, 'cima');
		ctx.save();
		traco(ctx, e.icone, 1.3);
		ctx.beginPath();
		ctx.arc(103, cy, 5.5, -Math.PI * 0.35, Math.PI * 1.45);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(107.5, cy - 7.5);
		ctx.lineTo(107.8, cy - 3);
		ctx.lineTo(103.4, cy - 3.2);
		ctx.stroke();
		ctx.restore();

		// o Pesquisar preso à direita; o endereço com o resto (13 entre os dois)
		var busca = 110;
		var xBusca = g.largura - 12.5 - busca;
		var endereco = xBusca - 13 - 122.5;

		ctx.fillStyle = e.caixa;
		retangulo(ctx, 122.5, d.y + 6.5, endereco, d.h - 13, 4);
		ctx.fill();
		ctx.strokeStyle = e.linha;
		ctx.lineWidth = 1;
		ctx.stroke();

		retangulo(ctx, xBusca, d.y + 6.5, busca, d.h - 13, 4);
		ctx.fillStyle = e.caixa;
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#8a8a8a';
		ctx.font = fonte(e, 12.5);
		ctx.fillText('Pesquisar', xBusca + 10.5, cy);

		// o computador e o « (o servidor fica escondido), e as pastas
		ctx.fillStyle = e.pc;
		ctx.fillRect(135, cy - 6, 12, 8);
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(136.5, cy - 4.5, 9, 5);
		ctx.fillStyle = e.pc;
		ctx.fillRect(140, cy + 2, 2, 3);
		ctx.fillRect(137, cy + 5, 8, 1.3);

		ctx.fillStyle = e.apagado;
		ctx.font = fonte(e, 13);
		ctx.fillText('«', 154, cy - 1);
		chevron(ctx, e.apagado, 170, cy, 'dir');

		ctx.font = fonte(e, 13);
		var medir = function (s) {
			return ctx.measureText(s).width;
		};
		// as pastas: do 179 até o fim da caixa do endereço, com o respiro
		var itens = juntarReticencias(R.barra(nomes, 122.5 + endereco - 179 - 14, medir, 24));
		var x = 179;

		itens.forEach(function (it, i) {
			ctx.fillStyle = e.texto;
			ctx.fillText(it.reticencias ? '…' : it.nome, x, cy);
			x += medir(it.reticencias ? '…' : it.nome);
			if (i < itens.length - 1) chevron(ctx, e.apagado, x + 12, cy, 'dir');
			x += 24;
		});
	}

	/* ---------------------------------------------------------
	   o cabeçalho, as linhas e o rodapé (barra de caminho / status)
	   --------------------------------------------------------- */

	function cabecalho(ctx, e, g) {
		var c = g.cabecalho;
		var cy = c.y + c.h / 2;

		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, c.y, g.largura, c.h);
		linhaH(ctx, e.linha, g.sistema === 'Mac' ? 6 : 0, g.sistema === 'Mac' ? g.largura - 6 : g.largura, c.y + c.h - 1);

		ctx.font = fonte(e, 12.5, g.sistema === 'Mac' ? 600 : 400);
		ctx.fillStyle = g.sistema === 'Mac' ? e.texto : e.apagado;
		ctx.textBaseline = 'middle';

		g.colunas.forEach(function (col, i) {
			var pad = 8;

			// o separador entre as colunas
			if (i) {
				ctx.fillStyle = e.linha;
				ctx.fillRect(col.x, c.y + 4, 1, c.h - 8);
			}
			ctx.fillStyle = g.sistema === 'Mac' ? e.texto : e.apagado;
			// o nome: o espaço da seta de ordenar (Mac) no fim
			escrever(ctx, g.titulos[col.chave], col.x + pad + (i ? 0 : 2), cy, col.w - pad * 2 - (i ? 0 : 20), col.alinhar);
		});

		// o Finder mostra por onde a lista está ordenada (o nome)
		if (g.sistema === 'Mac') chevron(ctx, e.icone, g.colunas[0].x + g.colunas[0].w - 16, cy, 'baixo');
	}

	function linhas(ctx, e, g, arquivos) {
		var l = g.lista;
		var primeira = g.linhas[0];
		var ultima = g.linhas[g.linhas.length - 1];

		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, l.y, g.largura, l.h);

		// todas escolhidas: o fundo suave, num bloco só
		ctx.fillStyle = e.escolhido;
		if (g.sistema === 'Mac') retangulo(ctx, 6, primeira.y, g.largura - 12, ultima.y + ultima.h - primeira.y, 6);
		else retangulo(ctx, 6, primeira.y, g.largura - 12, ultima.y + ultima.h - primeira.y, 0.01);
		ctx.fill();

		ctx.font = fonte(e, 13);
		ctx.textBaseline = 'middle';

		arquivos.forEach(function (a, i) {
			var linha = g.linhas[i];
			var cy = linha.y + linha.h / 2;
			var col = R.colunas(a, g.sistema);

			g.colunas.forEach(function (c, k) {
				var pad = 8;

				if (!k) {
					iconeDoVideo(ctx, e, g.sistema, c.x + 6, cy - 8);
					ctx.fillStyle = e.texto;
					escrever(ctx, col.nome, c.x + 26, cy, c.w - 26 - pad, 'esq', 'meio');
					return;
				}

				ctx.fillStyle = e.apagado;
				escrever(ctx, col[c.chave], c.x + pad, cy, c.w - pad * 2, c.alinhar);
			});
		});
	}

	function barraDoMac(ctx, e, g, nomes) {
		var b = g.barra;
		var cy = b.y + b.h / 2;
		var medir = function (s) {
			return ctx.measureText(s).width;
		};

		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, b.y, g.largura, b.h);
		linhaH(ctx, e.linha, 0, g.largura, b.y);

		ctx.font = fonte(e, 12);
		ctx.textBaseline = 'middle';

		var itens = juntarReticencias(R.barra(nomes, g.largura - 24, medir, 38));
		var x = 12;

		itens.forEach(function (it, i) {
			if (i) iconeDaPasta(ctx, e, x, cy - 5.5, 14, 11);
			else iconeDoVolume(ctx, e, x, cy - 6);
			x += 20;
			ctx.fillStyle = e.apagado;
			ctx.fillText(it.reticencias ? '…' : it.nome, x, cy);
			x += medir(it.reticencias ? '…' : it.nome);
			if (i < itens.length - 1) chevron(ctx, e.apagado, x + 8, cy, 'dir');
			x += 18;
		});
	}

	function statusDoWindows(ctx, e, g, arquivos) {
		var s = g.status;

		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, s.y, g.largura, s.h);
		linhaH(ctx, e.linha, 0, g.largura, s.y);
		ctx.font = fonte(e, 12);
		ctx.textBaseline = 'middle';
		ctx.fillStyle = e.apagado;

		var partes = R.status(arquivos, 'Win').split('    ');

		ctx.fillText(partes[0], 14, s.y + s.h / 2);
		ctx.fillText(partes[1], 14 + ctx.measureText(partes[0]).width + 22, s.y + s.h / 2);
	}

	function desenhar(sistema, arquivos) {
		var s = sistema === 'Win' ? 'Win' : 'Mac';
		var e = ESTILO[s];
		var canvas = document.createElement('canvas');
		var ctx = canvas.getContext('2d');
		var g = R.geometria(s, arquivos.length);
		var nomes = R.pastas(s === 'Win' ? arquivos[0].win : arquivos[0].mac);
		var titulo = nomes.length ? nomes[nomes.length - 1] : '';

		canvas.width = g.largura * ESCALA;
		canvas.height = g.altura * ESCALA;
		ctx.scale(ESCALA, ESCALA);
		ctx.fillStyle = e.fundo;
		ctx.fillRect(0, 0, g.largura, g.altura);

		if (s === 'Win') topoDoWindows(ctx, e, g, titulo, nomes);
		else topoDoMac(ctx, e, g, titulo);

		cabecalho(ctx, e, g);
		linhas(ctx, e, g, arquivos);

		if (s === 'Win') statusDoWindows(ctx, e, g, arquivos);
		else barraDoMac(ctx, e, g, nomes);

		return canvas;
	}

	/* =========================================================
	   a área de transferência
	   ========================================================= */

	// a pasta 'client' desta página (o código vive na rede), como o Node entende
	function pastaDoPainel() {
		var path = decodeURIComponent(location.pathname).replace(/\/[^\/]*$/, '');

		if (location.host) return '//' + location.host + path; // Windows: \\servidor\share
		if (/^\/[A-Za-z]:\//.test(path)) return path.slice(1); // Windows: C:/...

		return path;
	}

	function primeiraLinha(texto) {
		return String(texto || '').split(/\r?\n/).map(function (l) {
			return l.trim();
		}).filter(Boolean)[0] || '';
	}

	function rodar(programa, args) {
		return PAD_NODE.exec(programa, args, { timeout: 20000 }).then(function (r) {
			return r.stdout;
		}, function (err) {
			// a primeira linha não vazia: o motivo (o PowerShell põe embaixo o "+ FullyQualifiedErrorId…")
			throw new Error(primeiraLinha(err.stderr) || primeiraLinha(err.message || err));
		});
	}

	// modo: 'texto' | 'imagem'; arquivo: o .txt ou o .png já gravado na pasta temporária
	function copiarPeloSistema(modo, arquivo) {
		var tmp = os.tmpdir();
		var mac = process.platform === 'darwin';
		var script = mac ? 'copiar-mac.js' : 'copiar-win.ps1';
		var local = nodePath.join(tmp, 'padeiro-' + script);

		// o script vem da rede: a cópia na pasta temporária (o PowerShell e o osascript leem do disco daqui)
		fs.writeFileSync(local, fs.readFileSync(nodePath.join(pastaDoPainel(), 'scripts', script)));

		if (mac) return rodar('/usr/bin/osascript', ['-l', 'JavaScript', local, modo, arquivo]);

		var ps = nodePath.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

		return rodar(ps, ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', local, modo, arquivo]);
	}

	async function peloSistema(modo, gravar) {
		try {
			await copiarPeloSistema(modo, gravar());
		} catch (err) {
			throw new Error('#PAD_127 - não foi possível copiar para a área de transferência (' + err.message + ').');
		}

		return 'sistema';
	}

	function baixar(href, nome) {
		var a = document.createElement('a');

		a.href = href;
		a.download = nome;
		document.body.appendChild(a);
		a.click();
		a.remove();
	}

	// o clique esquerdo: só o texto (os dados e os caminhos do Mac e do Windows)
	async function copiarTexto(texto) {
		if (available()) {
			return peloSistema('texto', function () {
				var txt = nodePath.join(os.tmpdir(), ARQUIVO + '.txt');

				fs.writeFileSync(txt, texto, 'utf8');

				return txt;
			});
		}

		// o navegador de teste
		try {
			await navigator.clipboard.writeText(texto);

			return 'navegador';
		} catch (err) {
			baixar('data:text/plain;charset=utf-8,' + encodeURIComponent(texto), ARQUIVO + '.txt');

			return 'baixado';
		}
	}

	// o clique direito: só a imagem (a janela do Finder ou do Explorer)
	async function copiarImagem(canvas) {
		var dados = canvas.toDataURL('image/png');

		if (available()) {
			return peloSistema('imagem', function () {
				var png = nodePath.join(os.tmpdir(), ARQUIVO + '.png');

				fs.writeFileSync(png, Buffer.from(dados.replace(/^data:image\/png;base64,/, ''), 'base64'));

				return png;
			});
		}

		// o navegador de teste
		try {
			var blob = await new Promise(function (resolve) {
				canvas.toBlob(resolve, 'image/png');
			});

			await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);

			return 'navegador';
		} catch (err) {
			baixar(dados, ARQUIVO + '.png');

			return 'baixado';
		}
	}

	window.PAD_COPIAR_OUTPUT = { available: available, disco: disco, desenhar: desenhar, copiarTexto: copiarTexto, copiarImagem: copiarImagem };
})();
