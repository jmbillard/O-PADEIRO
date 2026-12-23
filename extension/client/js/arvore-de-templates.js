/*

---------------------------------------------------------------
> a árvore de templates lida pelo Node do painel (ADR 0003)
---------------------------------------------------------------

A FORMA lia a pasta de templates pelo host, uma chamada por pasta, com o After parado em cada uma. Aqui as subpastas são
lidas pelo Node, várias ao mesmo tempo e sem travar o After, e a lista tem de sair igual à do host (PADX.listDir,
host/templates.jsx): os mesmos templates, com os mesmos nomes, uri e fsName. A uri é a chave dos fixados e dos recentes
guardados: uma letra diferente e eles somem. A ordem é uma só, daqui (byName), venha a lista do host ou do Node.

O que o ExtendScript faz com um nome (que símbolos viram %XX na uri, o acento junto ou separado do Mac, os arquivos
ocultos) muda com o sistema e não está escrito em lugar nenhum: o leitor aprende comparando. A pasta de cima
vem sempre do host (é ele que acha o volume montado); o Node lê a mesma pasta e as duas listas ensinam o jeito do host
naquele computador. Uma subpasta com algo ainda não visto (um & no nome, por exemplo) vem do host, uma vez, e ensina o que
faltava. O que o Node não lê (sem permissão, um atalho no lugar da pasta) e o que ele não consegue repetir vêm do host.
Sem o Node, tudo vem do host.

  var leitor = await PAD_ARVORE_DE_TEMPLATES.leitor(primeira, doHost, cancelada);
  await leitor(entrada)

  primeira:  a resposta do listDir da pasta da produção
  doHost:    (uri) → a resposta do listDir da subpasta (o plano B)
  cancelada: () → true quando outra leitura já começou
  leitor:    (a entrada do tipo 'folder' de uma lista) → { exists, entries }, como o listDir

*/

(function () {
	'use strict';

	var NODE_JOBS = 12; // idas ao disco ao mesmo tempo
	var EXT = /\.ae[pt]$/i;
	var FORMS = [
		function (s) { return s; },
		function (s) { return s.normalize('NFC'); },
		function (s) { return s.normalize('NFD'); }
	];

	// a ordem da lista é a mesma para o host e para o Node, e não a que cada um recebe da pasta (no Mac, na rede e no
	// Windows ela muda, e a lista trocaria de ordem conforme quem leu): a do Windows, pelo nome sem olhar a caixa
	function byName(a, b) {
		var x = nfc(a.name).toUpperCase();
		var y = nfc(b.name).toUpperCase();

		if (x === y) {
			x = a.name;
			y = b.name;
		}

		return x < y ? -1 : x > y ? 1 : 0;
	}

	function nfc(s) {
		return s.normalize('NFC');
	}

	// no máximo 'size' tarefas ao mesmo tempo
	function queue(size) {
		var free = size;
		var waiting = [];

		function next() {
			if (!free || !waiting.length) return;
			free--;
			waiting.shift()();
		}

		return function (job) {
			return new Promise(function (resolve) {
				waiting.push(resolve);
				next();
			}).then(job).finally(function () {
				free++;
				next();
			});
		};
	}

	// os valores diferentes que os candidatos dão: um só = dá para saber sem perguntar ao host
	function agree(list, value) {
		var first = value(list[0]);

		return list.every(function (f) {
			return value(f) === first;
		}) ? first : null;
	}

	// o último pedaço de um caminho, e o que vem antes
	function split(path) {
		var m = /^([\s\S]*[\\\/])([^\\\/]+)$/.exec(path);

		return m ? { dir: m[1].slice(0, -1), sep: m[1].slice(-1), name: m[2] } : null;
	}

	/* ---------- o jeito do host, aprendido ---------- */

	function newStyle() {
		return { ok: true, chars: {}, upper: null, uri: FORMS.slice(), name: FORMS.slice(), fs: FORMS.slice(), hidden: [true, false], odd: 0, proof: true };
	}

	function utf8(ch, upper) {
		var s = encodeURIComponent(ch);

		if (s === ch) s = '%' + ch.charCodeAt(0).toString(16).toUpperCase();

		return upper === false ? s.toLowerCase() : s;
	}

	var PLAIN = /[A-Za-z0-9]/;
	var ASTRAL = /[\uD800-\uDFFF]/;

	// o nome na uri, ou null se há um símbolo que ainda não se viu
	function encode(style, name) {
		var out = '';

		for (var i = 0; i < name.length; i++) {
			var ch = name.charAt(i);

			if (PLAIN.test(ch)) out += ch;
			else if (ch > '\x7f') out += utf8(ch, style.upper);
			else if (style.chars[ch] === undefined) return null;
			else out += style.chars[ch] ? ch : utf8(ch, style.upper);
		}

		return out;
	}

	// compara o nome com o pedaço da uri que o host deu → os símbolos vistos, ou null se não é o mesmo nome
	function align(name, seg) {
		var chars = {};
		var upper = null;
		var at = 0;

		for (var i = 0; i < name.length; i++) {
			var ch = name.charAt(i);

			if (seg.charAt(at) === ch && ch !== '%') {
				if (ch > '\x7f') return null; // letra com acento solta na uri: não é o que se espera do host
				chars[ch] = true;
				at++;
				continue;
			}

			var code = utf8(ch);
			var got = seg.substr(at, code.length);

			if (got.toUpperCase() !== code.toUpperCase()) return null;
			if (/[A-F]/i.test(got)) upper = got === code;
			if (ch <= '\x7f') chars[ch] = false;
			at += code.length;
		}

		return at === seg.length ? { chars: chars, upper: upper } : null;
	}

	// a lista do Node e a do host para a mesma pasta: o que elas ensinam. não dá para repetir a do host: style.ok = false.
	// as duas com itens diferentes: a pasta pode ter mudado entre uma leitura e a outra, e não ensina nada (proof: outra
	// pasta tem de bater antes de o Node montar mais alguma); a segunda vez já é o jeito do host
	function learn(style, node, dir, sep, host) {
		var pool = node.entries.slice();
		var pairs = [];
		var same = true;

		host.entries.forEach(function (h) {
			var at = pool.findIndex(function (n) {
				return n.type === h.type && nfc(n.disk) === nfc(h.name);
			});

			if (at < 0) same = false;
			else pairs.push({ h: h, n: pool.splice(at, 1)[0] });
		});

		// os que só o Node viu: a pasta lixo (o host também não mostra) ou os ocultos
		pool = pool.filter(function (n) {
			return !(n.type === 'folder' && window.PAD_PASTA_LIXO.ehLixo(nfc(n.disk)));
		});
		if (pool.length) {
			if (pool.every(function (n) { return n.disk.charAt(0) === '.'; })) style.hidden = style.hidden.filter(function (v) { return !v; });
			else same = false;
		}
		if (!same) {
			style.proof = false;
			style.ok = ++style.odd < 2;
			return;
		}
		if (pairs.length) style.proof = true;
		if (pairs.some(function (p) { return p.n.disk.charAt(0) === '.'; })) style.hidden = style.hidden.filter(function (v) { return v; });

		pairs.forEach(function (p) {
			var seg = p.h.uri.slice(p.h.uri.lastIndexOf('/') + 1);
			var seen = null;

			if (ASTRAL.test(p.n.disk)) return;
			style.uri = style.uri.filter(function (f) {
				var a = align(f(p.n.disk), seg);

				seen = seen || a;

				return !!a;
			});
			if (seen) {
				Object.keys(seen.chars).forEach(function (ch) {
					if (style.chars[ch] !== undefined && style.chars[ch] !== seen.chars[ch]) style.ok = false;
					style.chars[ch] = seen.chars[ch];
				});
				if (seen.upper !== null) style.upper = seen.upper;
			}
			style.name = style.name.filter(function (f) {
				return f(p.n.disk) === p.h.name;
			});
			if (p.h.type === 'item') style.fs = style.fs.filter(function (f) {
				return f(dir + sep + p.n.disk) === p.h.fsName;
			});
		});

		if (!style.uri.length || !style.name.length || !style.fs.length || !style.hidden.length) style.ok = false;
	}

	// a lista do host para a pasta, montada com o que o Node leu; null se falta aprender alguma coisa (ou se há dúvida)
	function build(style, node, uri, dir, sep) {
		var list = node.entries;

		if (!style.ok || !style.proof) return null;
		if (list.some(function (n) { return n.disk.charAt(0) === '.'; })) {
			if (style.hidden.length > 1) return null;
			if (!style.hidden[0]) list = list.filter(function (n) { return n.disk.charAt(0) !== '.'; });
		}

		var out = [];

		for (var i = 0; i < list.length; i++) {
			var n = list[i];

			if (ASTRAL.test(n.disk)) return null;

			var name = agree(style.name, function (f) { return f(n.disk); });
			var seg = agree(style.uri, function (f) { return encode(style, f(n.disk)); });
			var fsName = n.type === 'item' ? agree(style.fs, function (f) { return f(dir + sep + n.disk); }) : '';

			if (name === null || seg === null || fsName === null) return null;
			if (n.type === 'folder' && window.PAD_PASTA_LIXO.ehLixo(name)) continue; // autosave e logs ficam fora da lista

			if (n.type === 'folder') out.push({ type: 'folder', name: name, uri: uri + '/' + seg, dir: dir + sep + n.disk });
			else out.push({ type: 'item', name: name, uri: uri + '/' + seg, fsName: fsName, created: n.created, atracao: n.atracao });
		}

		return { exists: true, entries: out.sort(byName) };
	}

	/* ---------- a pasta, pelo Node ---------- */

	// → { entries: [{ type, disk, created, atracao }] } com as subpastas e os templates; null se o
	// Node não lê a pasta ou se há nela algo que ele não sabe o que é (um atalho, um link)
	async function readNode(fs, turn, dir, sep) {
		var items = [];

		try {
			await turn(async function () {
				items = await fs.readdir(dir, { withFileTypes: true });
			});

			var names = {};

			items.forEach(function (d) {
				names[nfc(d.name).toLowerCase()] = d.name;
			});

			var wanted = items.filter(function (d) {
				return !d.isFile() || EXT.test(d.name);
			});

			if (!wanted.every(function (d) { return d.isFile() || d.isDirectory(); })) return null;

			return {
				entries: await Promise.all(wanted.map(async function (d) {
					if (d.isDirectory()) return { type: 'folder', disk: d.name };

					var config = names[nfc(d.name.replace(/\.[0-9a-z]+$/i, '') + '_config.json').toLowerCase()];
					var st = await turn(function () {
						return fs.stat(dir + sep + d.name);
					});
					var atracao = config ? await turn(function () {
						return readAtracao(fs, dir + sep + config);
					}) : '';

					// a data de criação (os 'novos' da lista); sem ela, a última modificação
					return { type: 'item', disk: d.name, created: seconds(st.birthtimeMs || st.mtimeMs), atracao: atracao };
				}))
			};
		} catch (err) {
			return null;
		}
	}

	// a atração gravada no _config.json do template ('' sem ela ou com o arquivo quebrado), como o host
	function readAtracao(fs, file) {
		return fs.readFile(file, 'utf8').then(function (text) {
			var cfg = JSON.parse(text.replace(/^\uFEFF/, ''));

			return (cfg && cfg.atracao && String(cfg.atracao.name || '')) || '';
		}).catch(function () {
			return '';
		});
	}

	// o host e o Node arredondam a data de jeitos diferentes: só os segundos
	function seconds(ms) {
		return Math.floor((ms || 0) / 1000) * 1000;
	}

	// a pasta da produção como o disco a conhece, no volume que o host achou (VFX, VFX-1…): o path que ele devolve vem sem
	// o sufixo do volume. '' se não deu para saber
	function realFolder(first) {
		var item = first.entries.filter(function (e) {
			return e.type === 'item' && e.fsName;
		})[0];
		var path = String(first.path || '');

		if (item) return split(item.fsName) ? split(item.fsName).dir : '';

		var m = /^\/Volumes\/([^\/]+?)(?:-[1-5])?(\/[\s\S]*)?$/.exec(path);

		if (!m) return path;

		var uri = '';

		try {
			uri = nfc(decodeURIComponent(first.entries[0].uri.replace(/\/[^\/]*$/, '')));
		} catch (err) { }

		var suffix = ['', '-1', '-2', '-3', '-4', '-5'].filter(function (s) {
			var place = nfc('/' + m[1] + s + (m[2] || ''));

			return uri === place || uri === '/Volumes' + place;
		})[0];

		return suffix === undefined ? '' : '/Volumes/' + m[1] + suffix + (m[2] || '');
	}

	var styles = {}; // a pasta da produção → o jeito do host já aprendido (a mesma janela lê de novo sem perguntar)

	async function leitor(first, doHost, cancelada) {
		var fs = window.PAD_NODE && PAD_NODE.fs && PAD_NODE.fs.promises;
		var turn = queue(NODE_JOBS);
		var hostTurn = queue(1); // o host, uma pasta de cada vez
		var root = fs && first.entries.length ? realFolder(first) : '';
		var sep = root.indexOf('\\') >= 0 ? '\\' : '/';
		var style = null;

		// a lista do host para uma pasta: as datas em segundos, e a pasta do disco de cada subpasta (dir), se o Node a viu
		function fromHost(listing, node, dir) {
			listing.entries.forEach(function (e) {
				if (e.type === 'item') {
					e.created = seconds(e.created);
					return;
				}

				var seen = node && node.entries.filter(function (n) {
					return n.type === 'folder' && nfc(n.disk) === nfc(e.name);
				})[0];

				e.dir = seen ? dir + sep + seen.disk : '';
			});
			if (node && style.ok && listing.exists) learn(style, node, dir, sep, listing);
			listing.entries.sort(byName);

			return listing;
		}

		root = root.replace(/[\\\/]+$/, '');
		// o que não deu para repetir numa leitura é tentado de novo na seguinte (podia ser passageiro)
		style = styles[root] = styles[root] && styles[root].ok && !styles[root].odd ? styles[root] : newStyle();
		fromHost(first, root ? await readNode(fs, turn, root, sep) : null, root);

		var failed = null; // o erro de uma subpasta para as outras: a leitura inteira já deu errado

		function stop() {
			if (failed) throw failed;
			if (cancelada()) throw new Error('leitura cancelada');
		}

		return function (entry) {
			return read(entry).catch(function (err) {
				failed = failed || err;
				throw err;
			});
		};

		async function read(entry) {
			var node = null;

			stop();
			if (fs && style.ok && entry.dir) node = await readNode(fs, turn, entry.dir, sep);
			stop();

			var made = node && build(style, node, entry.uri, entry.dir, sep);

			if (made) return made;

			return hostTurn(async function () {
				stop();
				// enquanto esperava a vez, outra pasta pode ter ensinado o que faltava
				made = node && build(style, node, entry.uri, entry.dir, sep);
				if (made) return made;

				await new Promise(function (resolve) {
					setTimeout(resolve, 0); // deixa o painel respirar entre as chamadas
				});

				var listing;

				try {
					listing = await doHost(entry.uri);
				} catch (err) {
					failed = failed || err; // já, antes de a vez passar à próxima
					throw err;
				}

				return fromHost(listing, node, entry.dir);
			});
		}
	}

	window.PAD_ARVORE_DE_TEMPLATES = { leitor: leitor };
})();
