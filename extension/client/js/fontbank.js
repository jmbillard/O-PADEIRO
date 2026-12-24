/*

---------------------------------------------------------------
> banco de fontes — o lado do painel (Node)
---------------------------------------------------------------

O host diz quais fontes o projeto usa (PADX.fontsProject); aqui, pelo Node do painel (sem travar o After
Effects), cada fonte é conferida e copiada para os dois lugares: o banco (a pasta da configuração > FONTES)
e a pasta de fontes do projeto (02_ARQUIVOS/FONTS, com a grafia que existir: 02ARQUIVOS/FONT).

A fonte que falta é procurada no banco (pelo nome PostScript) e na pasta de arquivos do projeto (02ARQUIVOS e
subpastas, até 4 níveis): lá o arquivo tem o nome que for ('Supra W03 BoldRoundedItalic.ttf' para
SupraW03-BoldRoundedItalic), e vale o nome PostScript de dentro dele (a tabela 'name') ou o nome do arquivo sem espaços,
hífens e caixa (regras/fontes-do-projeto.js).

No banco, cada fonte fica pelo nome PostScript: '<nome>.<ext>' na pasta do banco e o registro dela,
'_registro/<nome>.json', numa subpasta à parte (família, estilo e as versões: arquivo, md5, tamanho, data, quem
enviou, de que máquina e projeto): quem mexe no banco pelo Finder vê só as fontes. Os registros de antes, ao lado
das fontes, continuam valendo e vão para a subpasta no próximo envio daquela fonte. Um arquivo diferente com o mesmo nome
(outra versão) vai ao lado, com a data no nome ('<nome>@20261106-1402.otf'); a mais recente é a que instala.
As cópias usam um nome temporário e são renomeadas no fim: ninguém vê um arquivo pela metade.

Estado de cada fonte (check):
  ok       instalada, no banco e na pasta do projeto
  up       instalada, mas falta no banco ou na pasta do projeto (o envio cuida)
  install  não está neste computador, mas está na pasta de arquivos do projeto ou no banco (o resolver instala:
           installFile, de installFrom 'projeto' ou 'banco')
  nofile   não está neste computador, nem na pasta do projeto nem no banco (trocar por outra)

  PAD_FONTBANK.available()           → há Node (no navegador de teste, não)
  PAD_FONTBANK.check(info)           → Promise { fonts: [fonte + { state, inBank, inProject, bankFile, projectFile,
                                       installFile, installFrom, bankError }], bankOk, bankError, projectFonts }.
                                       bankError: o registro da fonte (ou o banco inteiro) que não deu para ler
  PAD_FONTBANK.upload(info, fonte)   → Promise (copia para o que faltar)
  PAD_FONTBANK.bankFonts(bank)       → Promise [{ name, family, style, file }] (as fontes do banco, para a troca)
  PAD_FONTBANK.postScriptNames(buf)  → [nomes PostScript de dentro do arquivo] (todas as de um .ttc)

*/

(function () {
	'use strict';

	var fs = PAD_NODE.fs;
	var nodePath = PAD_NODE.path;
	var os = PAD_NODE.os;
	var crypto = PAD_NODE.crypto;

	var FONT_EXT = ['otf', 'ttf', 'ttc', 'otc', 'dfont'];
	var md5Cache = {}; // caminho → { key: mtime|tamanho, md5 }

	function available() {
		return !!fs;
	}

	function expand(p) {
		return String(p || '').replace(/^~(?=[\\\/]|$)/, os ? os.homedir() : '~');
	}

	// o nome PostScript vira nome de arquivo (normalmente já é seguro)
	function keyOf(name) {
		return String(name).replace(/[\\\/:*?"<>|\s]+/g, '_');
	}

	function p(fn) {
		return new Promise(function (resolve, reject) {
			fn(function (err, value) {
				if (err) reject(err);
				else resolve(value);
			});
		});
	}

	// não existe, e não "não deu para ler" (a rede fora)
	function isMissing(err) {
		return err.code === 'ENOENT' || err.code === 'ENOTDIR';
	}

	function stat(file) {
		return p(function (cb) {
			fs.stat(file, cb);
		}).catch(function () {
			return null;
		});
	}

	// null: não existe ou está pela metade. o que não deu para ler rejeita: tomado por vazio, o registro da equipe
	// seria gravado de novo sem as versões (e as trocas) que já tem
	function readJson(file) {
		return p(function (cb) {
			fs.readFile(file, 'utf8', cb);
		}).then(function (text) {
			try {
				return JSON.parse(text);
			} catch (err) {
				return null;
			}
		}, function (err) {
			if (isMissing(err)) return null;
			throw err;
		});
	}

	// grava com nome temporário e renomeia (ninguém lê o arquivo pela metade)
	function writeJson(file, data) {
		var part = file + '.' + process.pid + '.part';

		return p(function (cb) {
			fs.writeFile(part, JSON.stringify(data, null, '\t'), 'utf8', cb);
		}).then(function () {
			return p(function (cb) {
				fs.rename(part, file, cb);
			});
		});
	}

	// ler, juntar e gravar um registro, um computador por vez (dois ao mesmo tempo: o último gravaria por cima da versão do
	// outro). a vez é um arquivo ao lado, que só um consegue criar, com o identificador de quem a pegou. só sai a de quem caiu:
	// a mesma durante VEZ_MS inteiros (até 15 s, se cada ida à rede demora). sem conseguir a vez, segue como antes: o envio
	// nunca fica preso. lote: o objeto do envio, com quanto ele já esperou e se a vez não se lê nem se cria (só leitura): o
	// teto e a espera inútil são de todas as fontes juntas
	var VEZ_MS = 5000;
	var VEZ_MAX_MS = 30000;

	async function naVez(file, lote, fn) {
		var turn = file + '.vez';
		var me = process.pid + '-' + Date.now() + '-' + Math.random();
		var take = function (id) {
			return p(function (cb) {
				fs.writeFile(turn, id, { flag: 'wx' }, cb);
			}).then(function () {
				return '';
			}, function (err) {
				return err.code || 'ERRO';
			});
		};
		var read = function (path) {
			return p(function (cb) {
				fs.readFile(path, 'utf8', cb);
			}).catch(function () {
				return null;
			});
		};
		var remove = function (path) {
			return p(function (cb) {
				fs.unlink(path, cb);
			}).catch(function () { });
		};
		// tira a vez de quem caiu: o rename é de um só. a que outro acabou de pegar volta, se o lugar ainda está vago; a que não
		// se leu fica ao lado
		var expel = async function (owner) {
			var side = turn + '-' + me;
			var text = await p(function (cb) {
				fs.rename(turn, side, cb);
			}).then(function () {
				return read(side);
			}, function () {
				return null;
			});

			if (text === null) return;
			if (text !== owner) await take(text);
			await remove(side);
		};
		var start = Date.now();
		var code = await take(me);
		var limit = Math.min(15000, Math.max(VEZ_MS, (Date.now() - start) * 15));
		var spent = lote.espera || 0;
		var owner = null;
		var since = Date.now();

		start = since;
		// EPERM e EBUSY: no Windows, o arquivo da vez ainda está saindo (ou a pasta é só leitura)
		while (/^(EEXIST|EPERM|EBUSY)$/.test(code) && spent + Date.now() - start < VEZ_MAX_MS) {
			var now = code === 'EEXIST' ? await read(turn) : null;

			if (now === null && lote.semVez) break;
			if (now !== owner) {
				owner = now;
				since = Date.now();
			} else if (owner === null && Date.now() - since >= VEZ_MS) {
				lote.semVez = true;
				break;
			} else if (owner !== null && Date.now() - since >= limit) {
				await expel(owner);
				since = Date.now();
			}
			await new Promise(function (resolve) {
				setTimeout(resolve, 100 + Math.random() * 100);
			});
			code = await take(me);
		}
		lote.espera = spent + Date.now() - start;

		try {
			return await fn();
		} finally {
			if (!code && (await read(turn)) === me) await remove(turn);
		}
	}

	function copy(src, dest) {
		var part = dest + '.' + process.pid + '.part';

		return p(function (cb) {
			fs.copyFile(src, part, cb);
		}).then(function () {
			return p(function (cb) {
				fs.rename(part, dest, cb);
			});
		}).catch(function (err) {
			fs.unlink(part, function () { });
			throw err;
		});
	}

	// copia para o primeiro dos nomes que ainda não existe na pasta (nunca grava por cima: outra pessoa pode ter
	// mandado outra versão com o mesmo nome agora mesmo). o link não troca o arquivo que existe; a rede que não aceita
	// link confere antes de renomear. → o nome usado
	function copyNew(src, dir, names) {
		var part = nodePath.join(dir, names[0] + '.' + process.pid + '.part');
		var place = function (i) {
			if (i >= names.length) {
				var err = new Error('já existe: ' + names[names.length - 1]);

				err.code = 'EEXIST';
				throw err;
			}

			var dest = nodePath.join(dir, names[i]);

			if (fs.existsSync(dest)) return place(i + 1);

			return p(function (cb) {
				fs.link(part, dest, cb);
			}).then(function () {
				fs.unlink(part, function () { });

				return names[i];
			}, function (err) {
				if (err.code === 'EEXIST') return place(i + 1);

				return p(function (cb) {
					if (fs.existsSync(dest)) return cb(null, false);
					fs.rename(part, dest, function (e) {
						cb(e, true);
					});
				}).then(function (moved) {
					return moved ? names[i] : place(i + 1);
				});
			});
		};

		return p(function (cb) {
			fs.copyFile(src, part, cb);
		}).then(function () {
			return place(0);
		}).catch(function (err) {
			fs.unlink(part, function () { });
			throw err;
		});
	}

	function mkdirs(dir) {
		return p(function (cb) {
			fs.mkdir(dir, { recursive: true }, function (err) {
				cb(err && err.code !== 'EEXIST' ? err : null);
			});
		}).catch(function (err) {
			// a rede recusou criar a pasta: ela nasce neste computador e é levada para lá (como no host)
			return stageDir(dir).then(function (ok) {
				if (!ok) throw err;
			});
		});
	}

	// cria na pasta temporária as pastas que faltam e leva a primeira delas (com as de dentro) para a pasta de cima
	// que já existe: move; se não der, copia. → true se a pasta passou a existir. os programas recebem o caminho como
	// argumento (execFile), nunca numa linha de comando montada em texto: o nome da pasta não vira comando
	function stageDir(dir) {
		var path = nodePath;
		var parts = [];
		var above = path.resolve(dir);

		while (!fs.existsSync(above) && path.dirname(above) !== above && parts.length < 30) {
			parts.unshift(path.basename(above));
			above = path.dirname(above);
		}
		// nunca uma pasta solta em /Volumes (esconderia o volume) nem na raiz de um servidor
		if (!parts.length || !fs.existsSync(above) || /^\/Volumes\/?$/.test(above) || /^\\\\[^\\]+\\?$/.test(above)) return Promise.resolve(false);

		var stage = path.join(os.tmpdir(), 'pad_pastas_' + Date.now());
		var from = path.join(stage, parts[0]);
		var to = path.join(above, parts[0]);
		var win = process.platform === 'win32';
		var run = function (program, args) {
			return PAD_NODE.exec(program, args).catch(function () { });
		};

		return p(function (cb) {
			fs.mkdir(path.join.apply(path, [stage].concat(parts)), { recursive: true }, cb);
		}).then(function () {
			// no Windows, o robocopy move (e, se não der, copia) a pasta com as de dentro; no Mac, o mv e, se não der, o cp
			return win ? run('robocopy', [from, to, '/E', '/MOVE']) : run('/bin/mv', ['-n', from, to]);
		}).then(function () {
			if (win || fs.existsSync(to)) return null;

			return run('/bin/cp', ['-R', from, above + path.sep]);
		}).then(function () {
			return win ? p(function (cb) {
				fs.rmdir(stage, { recursive: true }, cb);
			}).catch(function () { }) : run('/bin/rm', ['-rf', stage]);
		}).then(function () {
			return fs.existsSync(dir);
		}).catch(function () {
			return false;
		});
	}

	function md5(file) {
		return stat(file).then(function (st) {
			if (!st) return '';

			var key = st.mtimeMs + '|' + st.size;
			var hit = md5Cache[file];

			if (hit && hit.key === key) return hit.md5;

			return p(function (cb) {
				fs.readFile(file, cb);
			}).then(function (buf) {
				var sum = crypto.createHash('md5').update(buf).digest('hex');

				md5Cache[file] = { key: key, md5: sum, size: st.size };

				return sum;
			});
		});
	}

	// a extensão do arquivo; sem uma de fonte (as do Adobe Fonts são ocultas e numeradas), lida no começo dele
	function extOf(file) {
		var ext = (nodePath.extname(file).slice(1) || '').toLowerCase();

		if (FONT_EXT.indexOf(ext) >= 0 && nodePath.basename(file).charAt(0) !== '.') return Promise.resolve(ext);

		return p(function (cb) {
			fs.open(file, 'r', cb);
		}).then(function (fd) {
			var buf = Buffer.alloc(4);

			fs.readSync(fd, buf, 0, 4, 0);
			fs.closeSync(fd);

			var tag = buf.toString('latin1');

			if (tag === 'OTTO') return 'otf';
			if (tag === 'ttcf') return 'ttc';

			return 'ttf';
		}).catch(function () {
			return FONT_EXT.indexOf(ext) >= 0 ? ext : 'ttf';
		});
	}

	// o nome na pasta do projeto: o do arquivo ou, num arquivo oculto (Adobe Fonts), o nome PostScript
	function projectName(font, ext) {
		var base = nodePath.basename(font.location);

		return base.charAt(0) === '.' || FONT_EXT.indexOf((nodePath.extname(base).slice(1) || '').toLowerCase()) < 0 ? keyOf(font.name) + '.' + ext : base;
	}

	// o registro de cada fonte, na subpasta _registro (o de antes, ao lado da fonte, ainda é lido)
	var REGISTRY = '_registro';

	function entryFile(bank, name) {
		return nodePath.join(bank, REGISTRY, keyOf(name) + '.json');
	}

	function legacyEntryFile(bank, name) {
		return nodePath.join(bank, keyOf(name) + '.json');
	}

	async function readEntry(bank, name) {
		return (await readJson(entryFile(bank, name))) || readJson(legacyEntryFile(bank, name));
	}

	// a versão que instala: a mais recente que existir
	function newestFile(bank, entry) {
		var versions = entry && entry.versions ? entry.versions.slice().reverse() : [];

		for (var i = 0; i < versions.length; i++) {
			var file = nodePath.join(bank, versions[i].file);

			if (fs.existsSync(file)) return file;
		}

		return '';
	}

	/* ---------------------------------------------------------------
	   a pasta de arquivos do projeto: onde está a de fontes (com a grafia que existir) e as fontes que faltam
	   --------------------------------------------------------------- */

	var SCAN_DEPTH = 4; // 02ARQUIVOS/FONT/FONTS/x.ttf: 3
	var SCAN_MAX_DIRS = 300; // a pasta de arquivos grande (IMAGENS, VIDEOS…) não segura a janela
	var SCAN_TTL = 60000; // a barra e a janela conferem de tempos em tempos: a pasta é relida a cada minuto
	var placeCache = {};
	var scanCache = {};
	var namesCache = {}; // caminho → { key: mtime|tamanho, names }

	function rules() {
		return (typeof window !== 'undefined' && window.PAD_FONTES_DO_PROJETO) || null;
	}

	function listDirs(dir) {
		try {
			return fs.readdirSync(dir, { withFileTypes: true }).filter(function (d) {
				return d.isDirectory() && d.name.charAt(0) !== '.';
			}).map(function (d) {
				return d.name;
			});
		} catch (err) {
			return [];
		}
	}

	// → { fontes, arquivos }: a pasta de fontes com a grafia que existir e a pasta de arquivos (onde se procura)
	function projectPlace(info) {
		var R = rules();
		var roots = (info.projectRoots || []).map(expand);
		var fallback = { fontes: expand(info.projectFonts), arquivos: '' };

		if (!R || !roots.length || !info.projectFontsSub) return fallback;

		var key = roots.join('|') + '|' + info.projectFontsSub;
		var hit = placeCache[key];

		if (hit && Date.now() - hit.time < SCAN_TTL) return hit.place;

		var place = R.ondeProcurar(roots, info.projectFontsSub, listDirs);

		if (!place.fontes) place = fallback;
		placeCache[key] = { time: Date.now(), place: place };

		return place;
	}

	// os nomes PostScript de dentro do arquivo (a tabela 'name', nameID 6), de cada fonte dele (.ttc: várias)
	function postScriptNames(buf) {
		var out = [];

		try {
			var offsets = [0];

			if (buf.toString('latin1', 0, 4) === 'ttcf') {
				offsets = [];
				for (var f = 0, n = Math.min(buf.readUInt32BE(8), 64); f < n; f++) offsets.push(buf.readUInt32BE(12 + 4 * f));
			}

			offsets.forEach(function (off) {
				var tables = buf.readUInt16BE(off + 4);

				for (var t = 0; t < tables; t++) {
					var rec = off + 12 + 16 * t;

					if (buf.toString('latin1', rec, rec + 4) !== 'name') continue;

					var table = buf.readUInt32BE(rec + 8);
					var count = buf.readUInt16BE(table + 2);
					var strings = table + buf.readUInt16BE(table + 4);

					for (var r = 0; r < count; r++) {
						var nr = table + 6 + 12 * r;
						var platform = buf.readUInt16BE(nr);

						if (buf.readUInt16BE(nr + 6) !== 6) continue;

						var len = buf.readUInt16BE(nr + 8);
						var start = strings + buf.readUInt16BE(nr + 10);
						var raw = buf.slice(start, start + len);
						var name = '';

						if (platform === 0 || platform === 3) {
							var le = Buffer.from(raw);

							le.swap16(); // UTF-16 big-endian
							name = le.toString('utf16le');
						} else {
							name = raw.toString('latin1');
						}

						name = name.replace(/\u0000/g, '').trim();
						if (name && out.indexOf(name) < 0) out.push(name);
					}
				}
			});
		} catch (err) { } // arquivo cortado ou de outro formato (.dfont): vale o nome do arquivo

		return out;
	}

	function fontNamesOf(file, st) {
		var key = st.mtimeMs + '|' + st.size;
		var hit = namesCache[file];

		if (hit && hit.key === key) return Promise.resolve(hit.names);
		if (st.size > 64 * 1024 * 1024) return Promise.resolve([]);

		return p(function (cb) {
			fs.readFile(file, cb);
		}).then(function (buf) {
			var names = postScriptNames(buf);

			namesCache[file] = { key: key, names: names };

			return names;
		}).catch(function () {
			return [];
		});
	}

	// as fontes da pasta de arquivos do projeto e das subpastas: chave do nome → { file, size }. pelo nome PostScript
	// de dentro do arquivo e pelo nome do arquivo (o de dentro vale mais)
	async function projectFontIndex(dir) {
		var R = rules();
		var hit = scanCache[dir];

		if (hit && Date.now() - hit.time < SCAN_TTL) return hit.index;

		var index = {};
		var byFile = {};
		var queue = [{ dir: dir, depth: 0 }];
		var seen = 0;

		while (queue.length && seen < SCAN_MAX_DIRS) {
			var cur = queue.shift();
			var entries = await p(function (cb) {
				fs.readdir(cur.dir, { withFileTypes: true }, cb);
			}).catch(function (err) {
				// a rede não respondeu: o índice pela metade não é guardado (a fonte pareceria não estar no projeto)
				if (!isMissing(err) && err.code !== 'EACCES' && err.code !== 'EPERM') throw err;

				return [];
			});

			seen++;

			for (var i = 0; i < entries.length; i++) {
				var d = entries[i];
				var full = nodePath.join(cur.dir, d.name);

				if (d.name.charAt(0) === '.') continue;
				if (d.isDirectory()) {
					if (cur.depth < SCAN_DEPTH) queue.push({ dir: full, depth: cur.depth + 1 });
				} else if (R.ehArquivoDeFonte(d.name)) {
					var st = await stat(full);

					if (!st) continue;

					var fileKey = R.chaveDoArquivo(d.name);

					if (!byFile[fileKey]) byFile[fileKey] = { file: full, size: st.size };
					(await fontNamesOf(full, st)).forEach(function (name) {
						var k = R.chaveDaFonte(name);

						if (!index[k]) index[k] = { file: full, size: st.size };
					});
				}
			}
		}

		Object.keys(byFile).forEach(function (k) {
			if (!index[k]) index[k] = byFile[k];
		});
		scanCache[dir] = { time: Date.now(), index: index };

		return index;
	}

	async function check(info) {
		var bank = expand(info.bank);
		var place = projectPlace(info);
		var projectFonts = place.fontes;
		var bankOk = !!(bank && (await stat(bank)));
		var out = [];
		var R = rules();
		var index = null;
		// a pasta de arquivos do projeto é lida só quando precisa (e no máximo uma vez por minuto)
		var projectIndex = async function () {
			if (!index) index = place.arquivos && R ? await projectFontIndex(place.arquivos) : {};

			return index;
		};

		var read = 0;
		var unread = [];
		var bankError = '';

		for (var i = 0; i < info.fonts.length; i++) {
			var font = Object.assign({}, info.fonts[i]);
			var entry = null;

			// um registro que não abre, com o banco respondendo, é só daquela fonte (font.bankError): as outras seguem, e o
			// upload, que lê de novo, não grava por cima dele. a rede fora é um erro só, do banco inteiro (bankError): ele não é
			// mais lido, e a cópia para a pasta do projeto segue
			if (bankOk) {
				try {
					entry = await readEntry(bank, font.name);
					read++;
				} catch (err) {
					font.bankError = err.message;
					unread.push(err);
					if (err.code === 'ETIMEDOUT' || !(await stat(bank))) {
						bankError = err.message;
						bankOk = false;
					}
				}
			}

			font.bankFile = entry ? newestFile(bank, entry) : '';
			font.inBank = false;
			font.inProject = !projectFonts;

			if (font.location && !font.missing) {
				var sum = await md5(font.location);
				var ext = await extOf(font.location);

				font.md5 = sum;
				font.ext = ext;
				font.inBank = !!(entry && (entry.versions || []).some(function (v) {
					return v.md5 === sum;
				}));
				if (projectFonts) {
					// na pasta do projeto: o mesmo arquivo (pelo tamanho); outra versão é trocada pela que o projeto usa
					var there = await stat(nodePath.join(projectFonts, projectName(font, ext)));

					font.inProject = !!(there && md5Cache[font.location] && there.size === md5Cache[font.location].size);

					// noutra subpasta da pasta de arquivos (02ARQUIVOS/FONT/FONTS), com outro nome: o mesmo arquivo não é copiado de novo
					if (!font.inProject && md5Cache[font.location]) {
						var other = (await projectIndex())[R ? R.chaveDaFonte(font.name) : ''];

						font.inProject = !!(other && other.size === md5Cache[font.location].size);
					}
				}
				// só conta o que falta num destino ligado (a configuração: copiar para o banco, para a pasta do projeto)
				font.state = (bank && info.copyToBank !== false && !font.inBank) || (info.copyToProject !== false && !font.inProject) ? 'up' : 'ok';
			} else {
				// falta: primeiro a da pasta de arquivos do projeto (a versão que veio com ele), depois a do banco
				var found = R ? (await projectIndex())[R.chaveDaFonte(font.name)] : null;

				font.projectFile = found ? found.file : '';
				font.installFile = font.projectFile || font.bankFile;
				font.installFrom = '';
				if (font.bankFile) font.installFrom = 'banco';
				if (font.projectFile) font.installFrom = 'projeto';
				font.state = font.installFile ? 'install' : 'nofile';
			}

			out.push(font);
		}
		if (unread.length > 1 && !read) { // nenhum abriu: é o banco
			bankError = unread[0].message;
			bankOk = false;
		}

		return { fonts: out, bankOk: bankOk, bankError: bankError, bank: bank, projectFonts: projectFonts };
	}

	function stamp(d) {
		var two = function (n) {
			return (n < 10 ? '0' : '') + n;
		};

		return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' + two(d.getHours()) + two(d.getMinutes());
	}

	// copia a fonte para o banco (versão nova se o nome já existir com outro arquivo) e para a pasta do projeto
	async function upload(info, font, checked) {
		var bank = checked.bank;
		var projectFonts = checked.projectFonts;

		if (!font.location) return;

		if (projectFonts && info.copyToProject !== false && !font.inProject) {
			await mkdirs(projectFonts);

			await copy(font.location, nodePath.join(projectFonts, projectName(font, font.ext)));
		}

		if (checked.bankError) return; // o banco não deu para ler: quem conferiu diz, uma vez

		// o banco ainda não existe (o padrão, BANCO DE FONTES ao lado da extensão, na primeira vez): é criado no primeiro
		// envio, só se a pasta de cima existe (a rede está lá; nunca uma pasta solta num volume desmontado)
		if (bank && info.copyToBank !== false && !checked.bankOk && !font.inBank && fs.existsSync(nodePath.dirname(bank))) {
			try {
				await mkdirs(bank);
				checked.bankOk = fs.existsSync(bank);
			} catch (err) { }
		}

		if (bank && info.copyToBank !== false && checked.bankOk && !font.inBank) {
			var file = entryFile(bank, font.name);
			var entry = (await readEntry(bank, font.name)) || { name: font.name, family: font.family, style: font.style, versions: [] };
			var has = function (e) {
				return (e.versions || []).some(function (v) {
					return v.md5 === font.md5;
				});
			};

			if (has(entry)) return; // outra janela (ou outra pessoa) já mandou esta
			var now = new Date();
			var dated = keyOf(font.name) + '@' + stamp(now);
			var names = [dated + '.' + font.ext];

			for (var n = 2; n <= 9; n++) names.push(dated + '-' + n + '.' + font.ext);
			if (!entry.versions.length) names.unshift(keyOf(font.name) + '.' + font.ext);

			var name = await copyNew(font.location, bank, names);

			await mkdirs(nodePath.join(bank, REGISTRY));
			await naVez(file, checked, async function () {
				// relê antes de gravar (outra pessoa pode ter enviado outra versão no meio)
				entry = (await readEntry(bank, font.name)) || entry;
				if (has(entry)) {
					fs.unlink(nodePath.join(bank, name), function () { }); // a mesma chegou antes: a cópia sobra
					return;
				}
				entry.family = font.family || entry.family;
				entry.style = font.style || entry.style;
				entry.versions = (entry.versions || []).concat([{ file: name, md5: font.md5, size: (md5Cache[font.location] || {}).size || 0, date: now.toISOString(), user: info.sigla, machine: info.machine, project: info.project }]);
				await writeJson(file, entry);
				// o registro de antes, ao lado da fonte, sai (agora ele está na subpasta)
				fs.unlink(legacyEntryFile(bank, font.name), function () { });
			});
		}
	}

	// as fontes do banco (para a troca): uma por nome, a versão mais recente
	// as fontes do banco (para a troca): uma por nome, a versão mais recente. a lista fica guardada neste computador
	// (localStorage) com a data da pasta do banco: só é relida quando o banco muda (fonte nova ou versão nova); a
	// leitura relê os .json em lotes, não um por vez (com milhares de fontes numa rede lenta faz diferença)
	var BANK_CACHE = 'pad.fontbank.list';

	async function bankFonts(bankPath) {
		var bank = expand(bankPath);
		var info = await stat(bank);

		if (!info) return [];

		var reg = await stat(nodePath.join(bank, REGISTRY));
		var mark = bank + '|' + info.mtimeMs + '|' + (reg ? reg.mtimeMs : 0);
		var cached = null;

		try {
			cached = JSON.parse(localStorage.getItem(BANK_CACHE) || 'null');
		} catch (err) { }

		if (cached && cached.mark === mark && cached.list) return cached.list;

		var list = function (dir) {
			return p(function (cb) {
				fs.readdir(dir, cb);
			}).catch(function (err) {
				if (!isMissing(err)) throw err; // a lista vazia ficaria guardada

				return [];
			}).then(function (names) {
				return names.filter(function (n) {
					return /\.json$/i.test(n) && n.charAt(0) !== '_' && !/\.part$/i.test(n);
				});
			});
		};
		// os da subpasta e os de antes, ao lado das fontes (o mesmo nome conta uma vez)
		var inRegistry = await list(nodePath.join(bank, REGISTRY));
		var legacy = (await list(bank)).filter(function (n) {
			return inRegistry.indexOf(n) < 0;
		});
		var files = inRegistry.map(function (n) {
			return nodePath.join(REGISTRY, n);
		}).concat(legacy);
		var out = [];

		for (var i = 0; i < files.length; i += 24) {
			var entries = await Promise.all(files.slice(i, i + 24).map(function (n) {
				return readJson(nodePath.join(bank, n));
			}));

			entries.forEach(function (entry) {
				if (entry && entry.name) out.push({ name: entry.name, family: entry.family || '', style: entry.style || '', file: newestFile(bank, entry) });
			});
		}

		try {
			localStorage.setItem(BANK_CACHE, JSON.stringify({ mark: mark, list: out }));
		} catch (err) { } // muito grande para o localStorage: fica sem guardar (lê de novo na próxima)

		return out;
	}

	// as trocas que a equipe já fez (fonte que faltava → a que entrou no lugar), para a sugestão
	function swapsFile(bank) {
		return nodePath.join(expand(bank), REGISTRY, '_trocas.json');
	}

	function readSwaps(bank) {
		if (!bank) return Promise.resolve({});

		return readJson(swapsFile(bank)).then(function (d) {
			return d || readJson(nodePath.join(expand(bank), '_trocas.json')); // o de antes, ao lado das fontes
		}).then(function (d) {
			return d || {};
		});
	}

	async function rememberSwaps(bank, swaps) {
		if (!bank || !swaps.length) return;

		try {
			await mkdirs(nodePath.join(expand(bank), REGISTRY));
			await naVez(swapsFile(bank), {}, async function () {
				var data = await readSwaps(bank);

				swaps.forEach(function (s) {
					data[s.from] = s.to;
				});
				await writeJson(swapsFile(bank), data);
			});
			fs.unlink(nodePath.join(expand(bank), '_trocas.json'), function () { });
		} catch (err) { }
	}

	window.PAD_FONTBANK = {
		available: available,
		check: check,
		upload: upload,
		bankFonts: bankFonts,
		postScriptNames: postScriptNames,
		readSwaps: readSwaps,
		rememberSwaps: rememberSwaps
	};
})();
