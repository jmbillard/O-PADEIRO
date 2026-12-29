/*

---------------------------------------------------------------
> leitor de AAF — o lado do painel (Node)
---------------------------------------------------------------

O After Effects não importa mais o AAF (a sequência que o Premiere e o Avid exportam). Aqui o arquivo é lido e vira um modelo
simples, que o host recria no projeto (PADX.importAaf, barra.jsx). Só leitura: o .aaf não é alterado.

Duas camadas:
  1. o arquivo composto (OLE / CFB): setores de 512 ou 4096, a tabela deles (FAT, DIFAT) e os trechos pequenos (mini stream);
  2. os objetos do AAF: cada pasta do arquivo composto é um objeto, com a classe no clsid e as propriedades num arquivo
     'properties' (as referências fortes são as pastas de dentro).

  PAD_AAF.available()       → há Node (no navegador de teste, não)
  PAD_AAF.read(path)        → { comps, midias, formas, fora }
     comps   [{ nome, taxa: [n, d], duracao, timecode: { inicio, fps, drop } | null, video: [[clipe]], audio: [[clipe]] }]
              (a primeira faixa é a de baixo; os tempos em quadros da comp)
     clipe   { nome, midia (o índice em midias), inicio, duracao, entradas: [{ quadros, taxa: [n, d], antes }] } (uma entrada por
              fonte da mídia, na mesma ordem: onde o clipe começa dentro daquele arquivo. antes, se houver: as entradas nos
              arquivos de cima da cadeia, do mais perto para o mais longe, sem o start da fita)
     midias  [{ nome, embutida, largura, altura (em pixel quadrado; 0 sem descritor), duracao (segundos; 0 sem ela),
              fontes: [{ caminhos }] }]: a primeira fonte é o arquivo que a edição usava; as outras, os arquivos de que ele saiu
              (a importação ou a transcodificação do Avid)
     formas  { caminho: [os outros jeitos de escrever o acento dele: junto (NFC) e separado (NFD)] } (só dos que têm; o
              ExtendScript não tem o normalize)
     fora    { efeitos, transicoes, velocidades, titulos, som, ilegiveis (clipes) }: quantos de cada ficaram de fora
  PAD_AAF.caminho(url)      → o caminho de um Locator ('file://servidor/pasta/a%20b.mov' → '//servidor/pasta/a b.mov'), sem trocar
                              de sistema: quem faz isso é o host (regras/caminhos.js)

Um clipe é seguido da composição até o arquivo (CompositionMob → MasterMob → SourceMob), somando a entrada de cada nível e
convertendo a taxa de uma faixa para a da outra. A transição sobrepõe os dois vizinhos: vira um corte no ponto de corte dela.

*/

(function () {
	'use strict';

	var fs = PAD_NODE.fs;

	var NONE = 0xfffffffa; // daqui para cima, o número do setor é uma marca (fim, livre, tabela)
	var BLOCK = 1 << 20; // o arquivo é lido em pedaços de 1 MB: na rede, cada leitura custa uma ida
	var MAX_BLOCKS = 64;
	var MAX_VISITS = 500000; // segmentos percorridos: daí para cima, o arquivo não é uma sequência de verdade
	var MAX_DEPTH = 100;

	function fail(text) {
		return new Error('#PAD_196 - importar AAF: ' + text);
	}

	function damaged(what) {
		return fail('o arquivo está incompleto ou danificado (' + what + '). exporte o AAF de novo.');
	}

	/* =========================================================
	   1. O arquivo composto (OLE / CFB)
	   ========================================================= */

	function openCompound(path) {
		var fd = fs.openSync(path, 'r');

		try {
			return compound(fd, fs.fstatSync(fd).size);
		} catch (err) {
			fs.closeSync(fd);
			throw err;
		}
	}

	function compound(fd, fileSize) {
		var blocks = new Map();

		function block(n) {
			var b = blocks.get(n);

			if (b) return b;

			var want = Math.min(BLOCK, fileSize - n * BLOCK);
			var got = 0;

			b = Buffer.alloc(want);
			while (got < want) {
				var r = fs.readSync(fd, b, got, want - got, n * BLOCK + got);

				if (!r) throw damaged('a leitura parou no meio');
				got += r;
			}
			if (blocks.size >= MAX_BLOCKS) blocks.delete(blocks.keys().next().value);
			blocks.set(n, b);

			return b;
		}

		function bytes(pos, size) {
			if (pos < 0 || pos + size > fileSize) throw damaged('faltam dados no fim');

			var out = Buffer.alloc(size);
			var done = 0;

			while (done < size) {
				var n = Math.floor((pos + done) / BLOCK);

				done += block(n).copy(out, done, pos + done - n * BLOCK);
			}

			return out;
		}

		var head = fileSize >= 512 ? bytes(0, 512) : Buffer.alloc(0);

		if (head.toString('hex', 0, 8) !== 'd0cf11e0a1b11ae1') throw fail('o arquivo não é um AAF.');

		var size = 1 << head.readUInt16LE(30);
		var miniSize = 1 << head.readUInt16LE(32);
		var miniLimit = head.readUInt32LE(56);

		if (head.readUInt16LE(28) !== 0xfffe || (size !== 512 && size !== 4096) || miniSize !== 64) throw damaged('cabeçalho');

		var total = Math.ceil(fileSize / size); // nenhuma corrente tem mais setores do que o arquivo

		// used: quantos bytes dele valem (o último setor do arquivo pode vir cortado, se o que falta não é usado)
		function sector(id, used) {
			return bytes((id + 1) * size, used || size);
		}

		// a tabela dos setores: os 109 primeiros pedaços dela no cabeçalho, os outros na corrente da DIFAT
		var tables = [];
		var id;
		var i;

		for (i = 0; i < 109; i++) {
			id = head.readUInt32LE(76 + i * 4);
			if (id < NONE) tables.push(id);
		}

		var next = head.readUInt32LE(68);

		for (var turns = 0; next < NONE; turns++) {
			if (turns > total) throw damaged('tabela em círculo');

			var more = sector(next);

			for (i = 0; i < size / 4 - 1; i++) {
				id = more.readUInt32LE(i * 4);
				if (id < NONE) tables.push(id);
			}
			next = more.readUInt32LE(size - 4);
		}
		if (tables.length > total) throw damaged('tabela maior que o arquivo');

		var fat = Buffer.concat(tables.map(function (t) { return sector(t); }));

		function follow(table, start) {
			var out = [];
			var limit = table.length / 4;

			for (var at = start; at < NONE; at = table.readUInt32LE(at * 4)) {
				if (at >= limit || out.length > limit) throw damaged('corrente de setores');
				out.push(at);
			}

			return out;
		}

		// o conteúdo da corrente que começa em 'start'; length: o tamanho (sem ele, os setores inteiros)
		function chain(start, length) {
			var ids = follow(fat, start);
			var want = length === undefined ? ids.length * size : length;

			if (want > ids.length * size) throw damaged('trecho cortado');

			var parts = [];

			for (var k = 0; k * size < want; k++) parts.push(sector(ids[k], Math.min(size, want - k * size)));

			return Buffer.concat(parts);
		}

		var entries = chain(head.readUInt32LE(48));
		var miniFat = head.readUInt32LE(60) < NONE ? chain(head.readUInt32LE(60)) : Buffer.alloc(0);
		var count = Math.floor(entries.length / 128);
		var miniStream = null;

		// uma pasta (type 1 ou 5) ou um arquivo (type 2) de dentro
		function entry(n) {
			if (n >= count) throw damaged('índice das pastas');

			var at = n * 128;

			return {
				id: n,
				name: entries.toString('utf16le', at, at + Math.max(0, Math.min(64, entries.readUInt16LE(at + 64)) - 2)),
				type: entries[at + 66],
				left: entries.readUInt32LE(at + 68),
				right: entries.readUInt32LE(at + 72),
				child: entries.readUInt32LE(at + 76),
				classId: entries.toString('hex', at + 80, at + 96),
				start: entries.readUInt32LE(at + 116),
				// na versão de 512, a parte de cima do tamanho não vale
				size: entries.readUInt32LE(at + 120) + (size === 512 ? 0 : entries.readUInt32LE(at + 124) * 4294967296)
			};
		}

		function children(dir) {
			var out = new Map();
			var pile = [dir.child];
			var seen = new Set();

			while (pile.length) {
				var n = pile.pop();

				if (n >= NONE) continue;
				if (seen.has(n)) throw damaged('pastas em círculo');
				seen.add(n);

				var e = entry(n);

				out.set(e.name, e);
				pile.push(e.left, e.right);
			}

			return out;
		}

		function stream(e) {
			if (!e.size) return Buffer.alloc(0);
			if (e.size > fileSize) throw damaged('trecho maior que o arquivo');
			if (e.size >= miniLimit) return chain(e.start, e.size);

			if (!miniStream) {
				var root = entry(0);

				miniStream = chain(root.start, root.size);
			}

			var ids = follow(miniFat, e.start);
			var out = Buffer.alloc(e.size);

			if (e.size > ids.length * miniSize) throw damaged('trecho cortado');
			for (var k = 0; k * miniSize < e.size; k++) {
				var from = ids[k] * miniSize;
				var used = Math.min(miniSize, e.size - k * miniSize);

				if (from + used > miniStream.length) throw damaged('trecho cortado');
				miniStream.copy(out, k * miniSize, from, from + used);
			}

			return out;
		}

		return {
			root: entry(0),
			children: children,
			stream: stream,
			close: function () {
				fs.closeSync(fd);
			}
		};
	}

	/* =========================================================
	   2. Os objetos do AAF
	   ========================================================= */

	// o GUID como fica no arquivo (os três primeiros campos com os bytes invertidos), em hexadecimal
	function guid(text) {
		var p = text.split('-');
		var flip = function (h) { return h.match(/../g).reverse().join(''); };

		return flip(p[0]) + flip(p[1]) + flip(p[2]) + p[3] + p[4];
	}

	var CLASSES = {};

	[
		['0500', 'EssenceGroup'], ['0a00', 'OperationGroup'], ['0b00', 'NestedScope'], ['0c00', 'Pulldown'], ['0e00', 'Selector'],
		['0f00', 'Sequence'], ['1100', 'SourceClip'], ['1400', 'Timecode'], ['1700', 'Transition'], ['3500', 'CompositionMob'],
		['3600', 'MasterMob'], ['3700', 'SourceMob']
	].forEach(function (c) {
		CLASSES[guid('0d010101-0101-' + c[0] + '-060e-2b3402060101')] = c[1];
	});

	var KINDS = {};

	['01030202-0100-0000-060e-2b3404010101', '6f3c8ce1-6cef-11d2-807d-006008143e6f', '05cba732-1daa-11d3-80ad-006008143e6f'].forEach(function (g) { KINDS[guid(g)] = 'video'; });
	['01030202-0200-0000-060e-2b3404010101', '78e1ebe1-6cef-11d2-807d-006008143e6f'].forEach(function (g) { KINDS[guid(g)] = 'audio'; });

	var TOP_LEVEL = guid('0d010102-0101-0700-060e-2b3404010101');

	// as propriedades que o leitor usa (o número delas é fixo no AAF)
	var P = {
		HEADER: 0x0002, CONTENT: 0x3b03, DICTIONARY: 0x3b04, MOBS: 0x1901, ESSENCE: 0x1902, ESSENCE_MOB: 0x2701,
		OPERATIONS: 0x2603, DEF_ID: 0x1b01, TIME_WARP: 0x1e02,
		MOB_ID: 0x4401, MOB_NAME: 0x4402, SLOTS: 0x4403, USAGE: 0x4408, DESCRIPTOR: 0x4701,
		SLOT_ID: 0x4801, SEGMENT: 0x4803, TRACK_NUMBER: 0x4804, EDIT_RATE: 0x4b01, ORIGIN: 0x4b02,
		KIND: 0x0201, LENGTH: 0x0202, COMPONENTS: 0x1001, SOURCE_ID: 0x1101, SOURCE_SLOT: 0x1102, START: 0x1201,
		SCOPE_SLOTS: 0x0c01, SELECTED: 0x0f01, CHOICES: 0x0501, STILL: 0x0502, PULLDOWN_INPUT: 0x0d01,
		OPERATION: 0x0b01, INPUTS: 0x0b02, CUT_POINT: 0x1802, TC_START: 0x1501, TC_FPS: 0x1502, TC_DROP: 0x1503,
		LOCATOR: 0x2f01, URL: 0x4001, TEXT_PATH: 0x4101, SAMPLE_RATE: 0x3001, FILE_LENGTH: 0x3002, FILE_DESCRIPTORS: 0x3f01,
		STORED_H: 0x3202, STORED_W: 0x3203, SAMPLED_H: 0x3204, SAMPLED_W: 0x3205, DISPLAY_H: 0x3208, DISPLAY_W: 0x3209, LAYOUT: 0x320c, ASPECT: 0x320e
	};

	var STRONG = 0x22;
	var STRONG_VECTOR = 0x32;
	var STRONG_SET = 0x3a;

	function text16(data) {
		return data.toString('utf16le').replace(/\0[\s\S]*$/, '');
	}

	function objects(file) {
		var known = new Map();

		function open(dir) {
			var o = known.get(dir.id);

			if (o) return o;

			var inside = file.children(dir);
			var props = new Map();
			var from = inside.get('properties');

			if (from) {
				var data = file.stream(from);

				if (data.length < 4) throw damaged('propriedades');
				if (data[0] !== 0x4c) throw fail('o arquivo é de um sistema antigo (big-endian), que o padeiro não lê.');

				var n = data.readUInt16LE(2);
				var at = 4 + n * 6;

				if (at > data.length) throw damaged('propriedades');
				for (var i = 0; i < n; i++) {
					var size = data.readUInt16LE(4 + i * 6 + 4);

					if (at + size > data.length) throw damaged('propriedades');
					props.set(data.readUInt16LE(4 + i * 6), { form: data.readUInt16LE(4 + i * 6 + 2), data: data.slice(at, at + size) });
					at += size;
				}
			}

			o = make(dir, inside, props);
			known.set(dir.id, o);

			return o;
		}

		function make(dir, inside, props) {
			function data(pid, size) {
				var p = props.get(pid);

				return p && p.data.length >= size ? p.data : null;
			}

			return {
				id: dir.id,
				type: CLASSES[dir.classId] || '',
				has: function (pid) { return props.has(pid); },
				int: function (pid, or) {
					var d = data(pid, 1);

					if (!d) return or;
					if (d.length >= 8) return d.readInt32LE(4) * 4294967296 + d.readUInt32LE(0);
					if (d.length >= 4) return d.readInt32LE(0);

					return d.length >= 2 ? d.readUInt16LE(0) : d[0];
				},
				// [n, d]; null sem a propriedade ou com uma taxa impossível
				rate: function (pid) {
					var d = data(pid, 8);
					var r = d && [d.readInt32LE(0), d.readInt32LE(4)];

					return r && r[0] > 0 && r[1] > 0 ? r : null;
				},
				text: function (pid) {
					var d = data(pid, 2);

					return d ? text16(d) : '';
				},
				hex: function (pid) {
					var d = data(pid, 1);

					return d ? d.toString('hex') : '';
				},
				// a referência fraca: a identificação do alvo é o fim dela
				weak: function (pid) {
					var d = data(pid, 5);

					return d ? d.toString('hex', 5, 5 + d[4]) : '';
				},
				one: function (pid) {
					var p = props.get(pid);

					if (!p || p.form !== STRONG) return null;

					var target = inside.get(text16(p.data));

					if (!target) throw damaged('objeto que falta');

					return open(target);
				},
				many: function (pid) {
					var p = props.get(pid);

					if (!p) return [];
					if (p.form !== STRONG_VECTOR && p.form !== STRONG_SET) return [];

					var name = text16(p.data);
					var index = inside.get(name + ' index');

					if (!index) throw damaged('lista que falta');

					var list = file.stream(index);
					var set = p.form === STRONG_SET;
					var step = set && list.length >= 15 ? 8 + list[14] : 4;
					var at = set ? 15 : 12;
					var n = list.length >= 4 ? list.readUInt32LE(0) : 0;
					var out = [];

					if (at + n * step > Math.max(list.length, at)) throw damaged('lista cortada');
					for (var i = 0; i < n; i++) {
						var target = inside.get(name + '{' + list.readUInt32LE(at + i * step).toString(16) + '}');

						if (!target) throw damaged('objeto que falta');
						out.push(open(target));
					}

					return out;
				}
			};
		}

		return open(file.root);
	}

	/* =========================================================
	   3. O caminho do Locator
	   ========================================================= */

	// %XX em UTF-8 e, no que não é UTF-8, em Latin-1. o % solto fica
	function unescapeUrl(text) {
		return text.replace(/(%[0-9a-f]{2})+/gi, function (run) {
			try {
				return decodeURIComponent(run);
			} catch (err) {
				return Buffer.from(run.replace(/%/g, ''), 'hex').toString('latin1');
			}
		});
	}

	function caminho(url) {
		var raw = String(url || '').trim();
		var isUrl = /^file:/i.test(raw);

		if (!raw || (!isUrl && /^[a-z][a-z0-9+.-]+:\/\//i.test(raw))) return ''; // http://…: não é um arquivo

		// só o texto, sem o new URL: o Premiere não codifica o # nem o ?, que cortariam o caminho
		var p = (isUrl ? unescapeUrl(raw.replace(/^file:/i, '')) : raw).replace(/\\/g, '/');

		if (isUrl) p = p.replace(/^\/\/localhost(?=\/)/i, '');
		if (/^\/*[?.]\/UNC\//i.test(p)) return p.replace(/^\/*[?.]\/UNC\/+/i, '//'); // o caminho longo do Windows: //?/UNC/servidor/…
		p = p.replace(/^\/*[?.]\/(?=[a-z]:)/i, '');
		p = p.replace(/^\/+([a-z])[:|](?=\/)/i, '$1:'); // file:///C:/… e file:///C|/…
		if (/^[a-z]:\//i.test(p)) return p;
		if (isUrl) p = p.replace(/^\/{3}(?!\/)/, '/').replace(/^\/{4,}/, '//'); // file:///Volumes/… e file:////servidor/…

		return p.replace(/^\/Macintosh HD(?=\/)/i, ''); // o Avid antigo no Mac diz o nome do disco
	}

	/* =========================================================
	   4. O modelo
	   ========================================================= */

	// 'n' na taxa 'from' → na taxa 'to'; o que ficou a um fio de um número inteiro é o inteiro
	function convert(n, from, to) {
		return tidy(from[0] === to[0] && from[1] === to[1] ? n : n * (to[0] * from[1]) / (to[1] * from[0]));
	}

	function tidy(n) {
		return Math.abs(n - Math.round(n)) < 1e-6 ? Math.round(n) : n;
	}

	function kindOf(o) {
		return KINDS[o.weak(P.KIND)] || '';
	}

	function lengthOf(o) {
		var n = o.int(P.LENGTH, -1);

		return n < 0 ? Infinity : n;
	}

	function build(root) {
		var header = root.one(P.HEADER);
		var content = header && header.one(P.CONTENT);

		if (!content) throw fail('o arquivo não é um AAF.');

		var mobs = new Map();
		var embedded = new Set();
		var warps = null;
		var fora = { efeitos: 0, transicoes: 0, velocidades: 0, titulos: 0, som: 0, ilegiveis: 0 };
		var circular = 'o arquivo tem uma sequência que aponta para ela mesma.';
		var midias = [];
		var midiaByKey = new Map();
		var visits = 0;

		content.many(P.MOBS).forEach(function (m) { mobs.set(m.hex(P.MOB_ID), m); });
		content.many(P.ESSENCE).forEach(function (e) { embedded.add(e.hex(P.ESSENCE_MOB)); });

		// a operação muda o tempo do clipe? (o AAF diz na definição dela)
		function isTimeWarp(op) {
			if (!warps) {
				var dictionary = header.one(P.DICTIONARY);

				warps = new Set();
				(dictionary ? dictionary.many(P.OPERATIONS) : []).forEach(function (d) {
					if (d.int(P.TIME_WARP, 0)) warps.add(d.hex(P.DEF_ID));
				});
			}

			return warps.has(op.weak(P.OPERATION));
		}

		function slotOf(mob, id, kind) {
			var slots = mob.many(P.SLOTS).filter(function (s) { return s.has(P.SEGMENT); });

			return slots.find(function (s) { return s.int(P.SLOT_ID, -1) === id; }) || slots.find(function (s) { return kind && kindOf(s.one(P.SEGMENT)) === kind; }) || null;
		}

		// ----- do clipe até o arquivo -----

		function sizeOf(d) {
			var w = d.int(P.DISPLAY_W, 0) || d.int(P.SAMPLED_W, 0) || d.int(P.STORED_W, 0);
			var h = d.int(P.DISPLAY_H, 0) || d.int(P.SAMPLED_H, 0) || d.int(P.STORED_H, 0);

			if (!(w > 0 && h > 0)) return null;
			if (d.int(P.LAYOUT, 0) === 1) h *= 2; // os dois campos guardados separados: a altura é a de um campo só

			// o anamórfico (1440x1080 em 16:9, o 720x486) na largura que se vê. só nos tamanhos em que ele existe: há quem escreva
			// 16:9 em qualquer mídia, também na vertical e no 4096x2160
			var aspect = d.rate(P.ASPECT);
			var pixel = aspect ? (h * aspect[0]) / aspect[1] / w : 1;

			return { w: w < 1920 && Math.abs(pixel - 1) > 0.01 && pixel > 0.8 && pixel < 1.6 ? Math.round(w * pixel) : w, h: h };
		}

		function describe(mob) {
			var d = mob.one(P.DESCRIPTOR);
			var out = { caminhos: [], w: 0, h: 0, duracao: 0 };

			if (!d) return out;

			[d].concat(d.many(P.FILE_DESCRIPTORS)).forEach(function (one) {
				var size = sizeOf(one);
				var rate = one.rate(P.SAMPLE_RATE);

				if (size && !out.w) {
					out.w = size.w;
					out.h = size.h;
				}
				if (rate && !out.duracao) out.duracao = Math.max(0, one.int(P.FILE_LENGTH, 0)) * rate[1] / rate[0];
				one.many(P.LOCATOR).forEach(function (l) {
					var text = l.text(P.TEXT_PATH);
					var p = caminho(l.text(P.URL) || (/[\\\/]/.test(text) ? text : ''));

					if (p && out.caminhos.indexOf(p) < 0) out.caminhos.push(p);
				});
			});

			return out;
		}

		// o clipe dentro de um segmento de SourceMob, com o ponto em que 'pos' cai dentro dele
		function clipAt(seg, pos, depth) {
			if (!seg || depth > MAX_DEPTH) return null;
			if (seg.type === 'SourceClip') return { clip: seg, pos: pos };
			if (seg.type === 'Pulldown') return clipAt(seg.one(P.PULLDOWN_INPUT), pos, depth + 1);
			if (seg.type === 'Selector') return clipAt(seg.one(P.SELECTED), pos, depth + 1);
			if (seg.type === 'OperationGroup') return clipAt(seg.many(P.INPUTS)[0], pos, depth + 1);
			if (seg.type !== 'Sequence') return null;

			var found = placed(seg).filter(function (c) { return pos >= c.from && pos < c.to; })[0];

			return found ? clipAt(found.seg, pos - found.start, depth + 1) : null;
		}

		// os arquivos por trás de um clipe: o SourceMob em que ele cai e os de que esse saiu
		function sourcesOf(mob, slotId, pos, rate, kind) {
			var out = [];
			var seen = new Set();

			while (mob && mob.type === 'SourceMob') {
				if (seen.has(mob.id)) break; // aponta para ela mesma: valem os arquivos até aqui
				seen.add(mob.id);

				var slot = slotOf(mob, slotId, kind);
				var own = (slot && slot.rate(P.EDIT_RATE)) || rate;
				var at = convert(pos, rate, own) + (slot ? slot.int(P.ORIGIN, 0) : 0);
				var d = describe(mob);

				out.push({ mob: mob, desc: d, quadros: at, taxa: own, embutida: embedded.has(mob.hex(P.MOB_ID)) });

				var deeper = slot ? clipAt(slot.one(P.SEGMENT), at, 0) : null;

				if (!deeper) break;
				pos = deeper.pos + deeper.clip.int(P.START, 0);
				rate = own;
				slotId = deeper.clip.int(P.SOURCE_SLOT, 0);
				mob = mobs.get(deeper.clip.hex(P.SOURCE_ID));
			}

			return out;
		}

		function midiaOf(name, sources, mobId) {
			var withPath = sources.filter(function (s) { return s.desc.caminhos.length; });
			var fontes = withPath.length ? withPath : sources.slice(0, 1);
			var key = withPath.length ? 'c' + withPath.map(function (s) { return s.desc.caminhos.join('|').toLowerCase(); }).join('||') : 'm' + (sources.length ? sources[0].mob.hex(P.MOB_ID) : mobId);
			var index = midiaByKey.get(key);

			if (index === undefined) {
				index = midias.length;
				midiaByKey.set(key, index);
				midias.push({
					nome: withPath.length ? withPath[0].desc.caminhos[0].replace(/^.*\//, '') : name,
					embutida: false, largura: 0, altura: 0, duracao: 0,
					fontes: fontes.map(function (s) { return { caminhos: s.desc.caminhos }; })
				});
			}

			var m = midias[index];

			sources.forEach(function (s) {
				if (s.embutida) m.embutida = true;
				if (!m.largura && s.desc.w) {
					m.largura = s.desc.w;
					m.altura = s.desc.h;
				}
			});
			if (fontes.length) m.duracao = Math.max(m.duracao, fontes[0].desc.duracao);

			return {
				index: index,
				entradas: fontes.map(function (s) {
					var out = { quadros: s.quadros, taxa: s.taxa };
					var above = sources.slice(0, sources.indexOf(s)).reverse().filter(function (o) { return convert(o.quadros, o.taxa, s.taxa) !== s.quadros; });

					if (above.length) out.antes = above.map(function (o) { return { quadros: o.quadros, taxa: o.taxa }; });

					return out;
				})
			};
		}

		// ----- da composição até os clipes -----

		// os componentes de uma sequência, com o começo de cada um e o trecho que aparece: { seg, start, from, to }. a transição
		// sobrepõe os vizinhos (o seguinte começa antes do fim do anterior), e o corte fica no ponto dela
		function placed(sequence) {
			var out = [];
			var t = 0;
			var cut = null;

			sequence.many(P.COMPONENTS).forEach(function (c, i, all) {
				var len = lengthOf(c);

				// sem duração, só o último pode ir até o fim: os outros saem, e os seguintes continuam no lugar
				if (len === Infinity && i < all.length - 1 && c.type !== 'Transition') {
					fora.ilegiveis++;
					len = 0;
				}

				if (c.type === 'Transition') {
					t -= len === Infinity ? 0 : len;
					cut = t + Math.max(0, c.int(P.CUT_POINT, 0));

					var before = out[out.length - 1];

					if (before) before.to = Math.min(before.to, cut);
					out.transitions = (out.transitions || []).concat(cut);

					return;
				}

				out.push({ seg: c, start: t, from: cut === null ? t : Math.max(t, cut), to: t + len });
				cut = null;
				t += len;
			});

			return out;
		}

		// o trecho [from, from + len) do segmento, na comp a partir de 'at'. ctx: { rate (a do slot), comp (a da comp), kind, name,
		// mobId, active (os mobs por que passou), out }
		function walk(seg, from, len, at, ctx, depth) {
			if (!seg || !(len > 0)) return;
			if (depth > MAX_DEPTH || ++visits > MAX_VISITS) throw fail('a sequência é aninhada demais, ou grande demais, para o padeiro ler.');

			if (seg.type === 'SourceClip') return walkClip(seg, from, len, at, ctx, depth);

			if (seg.type === 'Sequence') {
				var list = placed(seg);

				(list.transitions || []).forEach(function (cut) {
					if (cut >= from && cut <= from + len) fora.transicoes++;
				});
				list.forEach(function (c) {
					var a = Math.max(from, c.from);
					var b = Math.min(from + len, c.to);

					if (b > a) walk(c.seg, a - c.start, b - a, at + convert(a - from, ctx.rate, ctx.comp), ctx, depth + 1);
				});

				return;
			}

			// as camadas de dentro, da de baixo para a de cima. quem aponta para outra delas (ScopeReference) não repete o clipe
			if (seg.type === 'NestedScope') {
				seg.many(P.SCOPE_SLOTS).forEach(function (s) { walk(s, from, len, at, ctx, depth + 1); });

				return;
			}
			if (seg.type === 'Selector') return walk(seg.one(P.SELECTED), from, len, at, ctx, depth + 1);
			if (seg.type === 'EssenceGroup') return walk(seg.many(P.CHOICES)[0] || seg.one(P.STILL), from, len, at, ctx, depth + 1);
			if (seg.type === 'Pulldown') return walk(seg.one(P.PULLDOWN_INPUT), from, len, at, ctx, depth + 1);
			if (seg.type === 'OperationGroup') walkEffect(seg, from, len, at, ctx, depth);
		}

		// o efeito fica de fora; o clipe em que ele está, não: a primeira entrada que tem um
		function walkEffect(op, from, len, at, ctx, depth) {
			var inputs = op.many(P.INPUTS);
			var before = ctx.out.length;

			if (ctx.kind === 'audio') fora.som++;
			else if (!inputs.length) fora.titulos++;
			else if (isTimeWarp(op) || (inputs[0].type === 'SourceClip' && Math.abs(lengthOf(inputs[0]) - lengthOf(op)) > 0)) fora.velocidades++;
			else fora.efeitos++;

			for (var i = 0; i < inputs.length && ctx.out.length === before; i++) walk(inputs[i], from, len, at, ctx, depth + 1);
		}

		function walkClip(clip, from, len, at, ctx, depth) {
			var id = clip.hex(P.SOURCE_ID);

			if (!/[1-9a-f]/.test(id)) return; // sem mídia: o fim da cadeia

			var mob = mobs.get(id);
			var slotId = clip.int(P.SOURCE_SLOT, 0);
			var pos = from + clip.int(P.START, 0);
			var name = (mob && mob.text(P.MOB_NAME)) || ctx.name;

			if (mob && mob.type !== 'SourceMob') {
				var slot = slotOf(mob, slotId, ctx.kind);

				// a sequência dentro dela mesma: o clipe fica de fora, e o resto entra
				if (ctx.active.indexOf(mob.id) >= 0) {
					fora.ilegiveis++;

					return;
				}

				if (slot) {
					var rate = slot.rate(P.EDIT_RATE) || ctx.rate;
					var before = ctx.out.length;
					var inner = Object.assign({}, ctx, { rate: rate, name: mob.type === 'MasterMob' ? ctx.name || name : '', active: ctx.active.concat(mob.id) });

					walk(slot.one(P.SEGMENT), convert(pos, ctx.rate, rate) + slot.int(P.ORIGIN, 0), convert(len, ctx.rate, rate), at, inner, depth + 1);
					if (ctx.out.length > before || mob.type === 'CompositionMob') return;
				}
				mob = null; // o MasterMob sem o arquivo: o clipe entra mesmo assim, sem a mídia
			}

			var sources = sourcesOf(mob, slotId, pos, ctx.rate, ctx.kind);

			// sem a duração do clipe, até o fim da mídia
			if (len > 1e12) len = sources.length ? Math.floor((sources[0].desc.duracao * ctx.rate[0]) / ctx.rate[1]) - pos : 0;
			if (!(len > 0)) {
				fora.ilegiveis++;

				return;
			}

			var midia = midiaOf(ctx.name || name, sources, id);

			ctx.out.push({
				nome: ctx.name || name, midia: midia.index, inicio: tidy(at), duracao: convert(len, ctx.rate, ctx.comp),
				entradas: midia.entradas.length ? midia.entradas : [{ quadros: pos, taxa: ctx.rate }]
			});
		}

		// as faixas de um slot da composição: o NestedScope tem uma em cada camada (o Premiere põe todas as de vídeo num slot só)
		function tracksOf(slot, kind, comp, mob) {
			var seg = slot.one(P.SEGMENT);
			var rate = slot.rate(P.EDIT_RATE) || comp;
			var origin = slot.int(P.ORIGIN, 0);

			return (seg.type === 'NestedScope' ? seg.many(P.SCOPE_SLOTS) : [seg]).map(function (s) {
				var ctx = { rate: rate, comp: comp, kind: kind, name: '', active: [mob.id], out: [] };

				walk(s, origin, s.type === 'Sequence' || lengthOf(s) === Infinity ? Number.MAX_SAFE_INTEGER : lengthOf(s), 0, ctx, 0);

				return ctx.out;
			});
		}

		function compOf(mob) {
			var slots = mob.many(P.SLOTS).filter(function (s) { return s.has(P.SEGMENT) && s.rate(P.EDIT_RATE); });
			var of = function (kind) {
				var list = slots.filter(function (s) { return kindOf(s.one(P.SEGMENT)) === kind; });
				var numbers = list.map(function (s) { return s.int(P.TRACK_NUMBER, 0); });

				// o número da faixa (V1, V2…) dá a ordem, quando todas têm um e nenhum repete
				if (numbers.every(Boolean) && new Set(numbers).size === list.length) list.sort(function (a, b) { return a.int(P.TRACK_NUMBER, 0) - b.int(P.TRACK_NUMBER, 0); });

				return list;
			};
			var video = of('video');
			var audio = of('audio');
			var tc = slots.filter(function (s) { return s.one(P.SEGMENT).type === 'Timecode'; })[0];
			var main = video[0] || tc || audio[0];

			if (!main) return null;

			// só som: a taxa do timecode ou, sem ele, 30. a do som (48000) não é a de uma comp
			var rate = video.length ? main.rate(P.EDIT_RATE) : [30, 1];

			if (!video.length && tc) {
				var tcFps = tc.one(P.SEGMENT).int(P.TC_FPS, 0);

				rate = tc.rate(P.EDIT_RATE);
				if (rate[0] / rate[1] > 1000) rate = tcFps > 0 && tcFps <= 1000 ? [tcFps, 1] : [30, 1];
			}

			var tracks = function (list, kind) {
				return list.reduce(function (all, s) { return all.concat(tracksOf(s, kind, rate, mob)); }, []).filter(function (t) { return t.length; });
			};
			var comp = { nome: mob.text(P.MOB_NAME), taxa: rate, duracao: 0, timecode: null, video: tracks(video, 'video'), audio: tracks(audio, 'audio') };

			sameSound(comp);
			comp.video.concat(comp.audio).forEach(function (t) {
				t.forEach(function (c) { comp.duracao = Math.max(comp.duracao, Math.ceil(tidy(c.inicio + c.duracao))); });
			});
			video.concat(audio).forEach(function (s) {
				var len = lengthOf(s.one(P.SEGMENT));

				if (len !== Infinity) comp.duracao = Math.max(comp.duracao, Math.ceil(convert(len, s.rate(P.EDIT_RATE), rate)));
			});
			if (tc) comp.timecode = { inicio: tc.one(P.SEGMENT).int(P.TC_START, 0) + tc.int(P.ORIGIN, 0), fps: tc.one(P.SEGMENT).int(P.TC_FPS, 0), drop: !!tc.one(P.SEGMENT).int(P.TC_DROP, 0) };

			return comp;
		}

		// o AAF tem uma faixa por canal, e o After põe os canais do arquivo num layer só: o mesmo trecho do mesmo arquivo, no mesmo
		// lugar, entra uma vez (duas tocariam em dobro)
		function sameSound(comp) {
			var seen = new Set();

			comp.audio = comp.audio.map(function (t) {
				return t.filter(function (c) {
					var key = [c.midia, c.inicio, c.duracao, convert(c.entradas[0].quadros, c.entradas[0].taxa, [1000000, 1])].join('|');

					if (seen.has(key)) return false;
					seen.add(key);

					return true;
				});
			}).filter(function (t) { return t.length; });
		}

		// as composições de topo: as que o arquivo marca ou, sem a marca, as que nenhuma outra usa
		var all = Array.from(mobs.values()).filter(function (m) { return m.type === 'CompositionMob'; });
		var top = all.filter(function (m) { return m.hex(P.USAGE) === TOP_LEVEL; });

		if (!top.length) {
			var used = usedBy(all);

			top = all.filter(function (m) { return !used.has(m.hex(P.MOB_ID)); });
			if (!top.length && all.length) throw fail(circular);
		}

		var comps = top.map(compOf).filter(Boolean);

		if (!comps.length) throw fail('o arquivo não tem nenhuma sequência, só mídia. exporte o AAF da sequência.');

		if (!midias.length && fora.ilegiveis) throw fail(circular);

		return { comps: comps, midias: midias, formas: formsOf(midias), fora: fora };
	}

	function formsOf(midias) {
		var out = {};

		midias.forEach(function (m) {
			m.fontes.forEach(function (f) {
				f.caminhos.forEach(function (c) {
					var others = [c.normalize('NFC'), c.normalize('NFD')].filter(function (v) { return v !== c; });

					if (others.length) out[c] = others;
				});
			});
		});

		return out;
	}

	// os mobs citados por algum clipe das composições
	function usedBy(comps) {
		var used = new Set();
		var seen = new Set();
		var pile = [];

		comps.forEach(function (m) {
			m.many(P.SLOTS).forEach(function (s) { pile.push(s.one(P.SEGMENT)); });
		});

		while (pile.length) {
			var seg = pile.pop();

			if (!seg || seen.has(seg.id)) continue;
			seen.add(seg.id);
			if (seg.type === 'SourceClip') used.add(seg.hex(P.SOURCE_ID));
			pile = pile.concat(seg.many(P.COMPONENTS), seg.many(P.SCOPE_SLOTS), seg.many(P.INPUTS), seg.many(P.CHOICES), [seg.one(P.SELECTED), seg.one(P.PULLDOWN_INPUT)]);
		}

		return used;
	}

	function available() {
		return !!fs;
	}

	function read(path) {
		var file = null;

		try {
			file = openCompound(path);

			return build(objects(file));
		} catch (err) {
			if (/^#PAD_/.test(err.message)) throw err;
			if (err instanceof RangeError) throw damaged('um número fora do lugar');
			throw fail('não deu para ler o arquivo' + (err.code ? ' (' + err.code + ')' : '') + '.');
		} finally {
			if (file) file.close();
		}
	}

	window.PAD_AAF = { available: available, read: read, caminho: caminho };
})();
