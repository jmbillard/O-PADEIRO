# O PADEIRO: o botao Copiar output (O CONTINUISTA), no Windows. Poe na area de transferencia SO o texto (Unicode: os
# dados e os caminhos do Mac e do Windows; o clique esquerdo) ou SO a imagem (bitmap e PNG; o clique direito): com os
# dois juntos, o app de chat escolhia o texto e a imagem nao aparecia.
# O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
#   powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File copiar-win.ps1 texto <txt>
#   powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass -File copiar-win.ps1 imagem <png>
# Sem param(): os argumentos chegam em $args, e o script decide. O painel de antes (aberto antes da atualizacao, sem
# recarregar) chama com <png> <txt>, sem o modo: o modo sai entao da extensao (.txt: texto; .png: imagem); com os
# dois, vai a imagem e o texto juntos, como antes. Fora disso, o erro diz o que recebeu.
# Sem acentos neste arquivo: o PowerShell 5 le o .ps1 sem BOM como ANSI.

$ErrorActionPreference = 'Stop'

$recebidos = @($args | ForEach-Object { [string]$_ })
$txt = ''
$png = ''

if ($recebidos.Count -ge 1 -and ($recebidos[0] -eq 'texto' -or $recebidos[0] -eq 'imagem')) {
	if ($recebidos.Count -ge 2) {
		if ($recebidos[0] -eq 'texto') { $txt = $recebidos[1] } else { $png = $recebidos[1] }
	}
} else {
	foreach ($a in $recebidos) {
		$ext = [System.IO.Path]::GetExtension($a).ToLowerInvariant()
		if ($ext -eq '.txt') { $txt = $a } elseif ($ext -eq '.png') { $png = $a }
	}
}

if (-not $txt -and -not $png) {
	$lista = ($recebidos | ForEach-Object { '"' + $_ + '"' }) -join ', '
	throw ('uso: copiar-win.ps1 texto <txt> | imagem <png> (recebeu ' + $recebidos.Count + ' argumento(s): ' + $lista + ')')
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$dados = New-Object System.Windows.Forms.DataObject
$img = $null
$stream = $null

if ($png) {
	$bytes = [System.IO.File]::ReadAllBytes($png)
	# o bitmap lido da memoria (o FromFile deixaria o arquivo preso)
	$stream = New-Object System.IO.MemoryStream(, $bytes)
	$img = New-Object System.Drawing.Bitmap($stream)
	$dados.SetImage($img)
	# o PNG com a transparencia e a nitidez: o Teams, o Word e o navegador preferem este
	$dados.SetData('PNG', $false, (New-Object System.IO.MemoryStream(, $bytes)))
}

if ($txt) {
	$texto = [System.IO.File]::ReadAllText($txt, [System.Text.Encoding]::UTF8)
	$dados.SetText($texto, [System.Windows.Forms.TextDataFormat]::UnicodeText)
}

# true: o conteudo fica na area de transferencia depois que o PowerShell fecha
[System.Windows.Forms.Clipboard]::SetDataObject($dados, $true)

if ($img) { $img.Dispose() }
if ($stream) { $stream.Dispose() }
Write-Output 'ok'
