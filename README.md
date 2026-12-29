# Lote

[Usar no navegador](https://sandr01.github.io/baixar-excel/)

Arraste uma planilha XLSX, XLSM ou CSV de até 10 MB, escolha a coluna, confira os endereços e clique em **Baixar ZIP**. Para testar sem planilha, use **Experimentar com um exemplo**.

## Funcionamento

- Python no navegador lê abas visíveis, URLs HTTP(S), hiperlinks e fórmulas HYPERLINK com URL literal. Uma URL por célula. Não executa macros. Limite de 60 MB para o conteúdo descompactado da planilha.
- Repetições da mesma URL são removidas em cada coluna. A referência da célula identifica cada arquivo no ZIP.
- Até três requisições simultâneas, 60 segundos por arquivo e 150 MB de conteúdo por lote. Divida lotes grandes em aparelhos com pouca memória.
- A planilha permanece no navegador. Cada site solicitado recebe a requisição do usuário. Confira os domínios e use apenas planilhas de confiança.
- Links HTTP, sites que exigem login e servidores sem permissão CORS podem falhar. Os itens com erro ficam selecionados para nova tentativa, abertura manual ou exportação em TXT para um gerenciador de downloads. O TXT pode conter links privados.
- A seleção é temporária. Não há cadastro nem histórico persistente.

## Executar localmente

Na pasta do projeto execute `python -m http.server 8000 --bind 127.0.0.1` e acesse http://127.0.0.1:8000/.

O site é estático e inclui os arquivos de execução do [Pyodide 0.27.7](https://github.com/pyodide/pyodide) e [fflate 0.8.2](https://github.com/101arrowz/fflate) em vendor. A leitura roda em um Web Worker. A hospedagem precisa servir arquivos .wasm como application/wasm.

