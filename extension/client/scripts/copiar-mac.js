// O PADEIRO: o botao Copiar output (O CONTINUISTA), no macOS. Poe na area de transferencia SO o texto (UTF-8: os
// dados e os caminhos do Mac e do Windows; o clique esquerdo) ou SO a imagem (PNG e TIFF; o clique direito): com os
// dois juntos, o app de chat escolhia o texto e a imagem nao aparecia.
// O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
//   osascript -l JavaScript copiar-mac.js texto <txt>
//   osascript -l JavaScript copiar-mac.js imagem <png>
// JXA: um metodo do Objective-C sem argumentos e chamado como propriedade (pb.clearContents).
ObjC.import('AppKit');

function run(argv) {
	var modo = argv[0];
	var arquivo = argv[1];

	if (argv.length < 2 || (modo != 'texto' && modo != 'imagem')) throw new Error('uso: copiar-mac.js texto <txt> | imagem <png>');

	var pb = $.NSPasteboard.generalPasteboard;

	if (modo == 'texto') {
		var txt = $.NSString.stringWithContentsOfFileEncodingError(arquivo, $.NSUTF8StringEncoding, null);

		if (!txt || txt.isNil()) throw new Error('o texto nao foi lido: ' + arquivo);

		pb.clearContents;
		pb.setStringForType(txt, $.NSPasteboardTypeString);

		return 'ok';
	}

	var png = $.NSData.dataWithContentsOfFile(arquivo);

	if (!png || png.isNil()) throw new Error('a imagem nao foi lida: ' + arquivo);

	var img = $.NSImage.alloc.initWithData(png);

	pb.clearContents;
	pb.setDataForType(png, $.NSPasteboardTypePNG);
	// o TIFF tambem: os apps mais antigos so leem a imagem por ele
	if (img && !img.isNil()) pb.setDataForType(img.TIFFRepresentation, $.NSPasteboardTypeTIFF);

	return 'ok';
}
