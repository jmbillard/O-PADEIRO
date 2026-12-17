// O PADEIRO: o botao Copiar output (O CONTINUISTA), no macOS. Poe a imagem (PNG) e o texto (UTF-8) no mesmo item da
// area de transferencia: quem cola escolhe o que aceita (a imagem no Teams, o texto num campo que so aceita texto).
// O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
//   osascript -l JavaScript copiar-mac.js <png> <txt>
// JXA: um metodo do Objective-C sem argumentos e chamado como propriedade (pb.clearContents).
ObjC.import('AppKit');

function run(argv) {
	if (argv.length < 2) throw new Error('uso: copiar-mac.js <png> <txt>');

	var png = $.NSData.dataWithContentsOfFile(argv[0]);
	var txt = $.NSString.stringWithContentsOfFileEncodingError(argv[1], $.NSUTF8StringEncoding, null);

	if (!png || png.isNil()) throw new Error('a imagem nao foi lida: ' + argv[0]);

	var pb = $.NSPasteboard.generalPasteboard;
	var img = $.NSImage.alloc.initWithData(png);

	pb.clearContents;
	pb.setDataForType(png, $.NSPasteboardTypePNG);
	// o TIFF tambem: os apps mais antigos so leem a imagem por ele
	if (img && !img.isNil()) pb.setDataForType(img.TIFFRepresentation, $.NSPasteboardTypeTIFF);
	if (txt && !txt.isNil()) pb.setStringForType(txt, $.NSPasteboardTypeString);

	return 'ok';
}
