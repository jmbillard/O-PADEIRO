/*

---------------------------------------------------------------
> versão do .aep — o lado do painel (Node)
---------------------------------------------------------------

Um .aep de uma versão mais nova do After Effects não abre nem importa numa versão mais velha. A versão fica num
byte do cabeçalho RIFX (posição 33: 0x5B é o AE 20 (2020), 0x60 o AE 25 (2025), um a mais por versão): aqui o
arquivo é copiado com esse byte trocado para a versão que está rodando, e o After Effects abre a cópia. O resto do
arquivo fica igual, então efeitos ou recursos que só existem na versão nova podem faltar ou dar aviso ao abrir.
(o mesmo que o AEP-Downgrader e o AESHIFT fazem, GPL-3.0)

  PAD_AEPVERSION.available()                 → há Node (no navegador de teste, não)
  PAD_AEPVERSION.read(path)                  → { major } (a versão do arquivo)
  PAD_AEPVERSION.outPath(path, major, dest)  → o caminho da cópia (a pasta, ou a temporária, com o nome e o sufixo _AE<versão>)
  PAD_AEPVERSION.convert(path, major, dest, substituir)  → Promise { path, from, to, converted } (dest: a pasta da cópia;
                                               sem ela, a pasta temporária. arquivo da mesma versão ou mais velho
                                               não é copiado: path é o original). vale para .aep e .aet: a cópia
                                               fica com a mesma extensão e o sufixo _AE<versão>; já existindo, só
                                               é substituída com substituir = true (senão a gravação falha com EEXIST). O VERSIONADOR usa o mesmo para salvar o projeto aberto
                                               em versões mais velhas (a partir do AE 20)

*/

(function () {
	'use strict';

	var fs = PAD_NODE.fs;
	var nodePath = PAD_NODE.path;
	var os = PAD_NODE.os;

	var OFFSET = 33;
	var BASE = 0x5b; // AE 20
	var FIRST = 20;

	function available() {
		return !!fs;
	}

	function headerOf(path) {
		var fd = fs.openSync(path, 'r');
		var head = Buffer.alloc(OFFSET + 1);

		try {
			fs.readSync(fd, head, 0, head.length, 0);
		} finally {
			fs.closeSync(fd);
		}

		if (head.toString('latin1', 0, 4) !== 'RIFX') throw new Error('#PAD_100 - versão: ' + nodePath.basename(path) + ' não é um projeto do After Effects (.aep / .aet).');

		return head;
	}

	function read(path) {
		var major = headerOf(path)[OFFSET] - BASE + FIRST;

		if (major < FIRST || major > 60) throw new Error('#PAD_100 - versão: não deu para ler a versão de ' + nodePath.basename(path) + '.');

		return { major: major };
	}

	// onde a cópia da versão fica: a pasta (ou a temporária) com o nome do projeto sem o sufixo de uma conversão anterior
	function outPath(path, major, dest) {
		var ext = (nodePath.extname(path) || '.aep').toLowerCase();
		var name = nodePath.basename(path, nodePath.extname(path)).replace(/_AE\d+$/i, '');

		return nodePath.join(dest || nodePath.join(os.tmpdir(), 'padeiro-aep'), name + '_AE' + major + ext);
	}

	async function convert(path, major, dest, substituir) {
		var from = read(path).major;

		if (from <= major) return { path: path, from: from, to: from, converted: false };

		var out = outPath(path, major, dest);

		await fs.promises.mkdir(nodePath.dirname(out), { recursive: true });

		var data = await fs.promises.readFile(path);

		data[OFFSET] = BASE + major - FIRST;
		var tmp = out + '.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + '.tmp'; // um nome por gravação: o resto de uma anterior não se liga à cópia

		await fs.promises.writeFile(tmp, data);

		if (substituir || !dest) {
			try {
				await fs.promises.rename(tmp, out);
			} catch (err) {
				await fs.promises.unlink(tmp).catch(function () { });
				throw err;
			}
		} else {
			// sem substituir: a cópia só entra se o nome está livre (EEXIST), mesmo que apareça agora, de outra pessoa
			try {
				try {
					await fs.promises.link(tmp, out);
				} catch (err) {
					if (err && err.code === 'EEXIST') throw err;
					await fs.promises.copyFile(tmp, out, fs.constants.COPYFILE_EXCL); // a rede sem link
				}
			} finally {
				await fs.promises.unlink(tmp).catch(function () { });
			}
		}

		return { path: out, from: from, to: major, converted: true };
	}

	window.PAD_AEPVERSION = { available: available, read: read, convert: convert, outPath: outPath, FIRST: FIRST };
})();
