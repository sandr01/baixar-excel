import csv
import io
import json
import posixpath
import re
import zipfile
import xml.etree.ElementTree as ET

def xml(book, path):
    raw = book.read(path)
    if b'<!DOCTYPE' in raw.upper():
        raise ValueError("XML inválido")
    return ET.fromstring(raw)

def rels(book, path):
    folder, name = posixpath.split(path)
    key = posixpath.join(folder, "_rels", name + ".rels")
    if key not in book.namelist():
        return {}
    return {r.get("Id"): r.get("Target", "") for r in xml(book, key)}

def texto(node):
    return "".join(t.text or "" for t in node.iterfind(".//{*}t"))

def coluna(i):
    col = ""
    while i:
        i, r = divmod(i-1, 26)
        col = chr(65+r) + col
    return col

def ler(data, is_csv):
    abas = {}
    def incluir(aba, celula, conteudo, alvo=""):
        ref = re.fullmatch(r'([A-Z]+)([0-9]+)', celula)
        if not ref or not (conteudo or alvo):
            return
        col, linha = ref.groups()
        tabela = abas.setdefault(aba, {"dados": {}, "links": {}})
        tabela["dados"].setdefault(linha, {})[col] = conteudo or alvo
        valor = (alvo or conteudo).strip()
        formula = re.match(r'^=?(?:HYPERLINK|HIPERLINK)\s*\(\s*"([^"]+)"\s*[,;)]', valor, re.I)
        if formula:
            valor = formula[1]
        if re.fullmatch(r'https?://[^\s]+', valor, re.I):
            tabela["links"].setdefault(col, {})[linha] = valor
    if is_csv:
        try:
            s = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            s = data.decode("cp1252")
        try:
            dialect = csv.Sniffer().sniff(s[:4096], delimiters=",;\t")
        except csv.Error:
            dialect = csv.excel
        for i, row in enumerate(csv.reader(io.StringIO(s), dialect), 1):
            for j, value in enumerate(row, 1):
                incluir("CSV", coluna(j)+str(i), value)
    else:
        with zipfile.ZipFile(io.BytesIO(data)) as book:
            if sum(x.file_size for x in book.infolist()) > 60000000:
                raise ValueError("Planilha muito grande")
            strings = []
            if "xl/sharedStrings.xml" in book.namelist():
                strings = [texto(n) for n in xml(book, "xl/sharedStrings.xml")]
            path = "xl/workbook.xml"
            sheets = rels(book, path)
            def rid(n):
                return next((v for k,v in n.items() if k.endswith("}id")), "")
            for sheet in xml(book, path).iterfind(".//{*}sheet"):
                if sheet.get("state", "visible") != "visible":
                    continue
                part = posixpath.normpath(posixpath.join("xl", sheets[rid(sheet)])).lstrip("/")
                root = xml(book, part)
                targets = rels(book, part)
                links = {h.get("ref","").split(":")[0]: targets[rid(h)]
                         for h in root.iterfind(".//{*}hyperlink") if rid(h) in targets}
                for c in root.iterfind(".//{*}c"):
                    ref = c.get("r", "")
                    value = c.findtext("{*}v", "")
                    if c.get("t") == "s":
                        value = strings[int(value)]
                    elif c.get("t") == "inlineStr":
                        value = texto(c)
                    formula = c.findtext("{*}f") or ""
                    target = links.pop(ref, "") or (formula if re.match(r'^(?:HYPERLINK|HIPERLINK)\s*\(', formula, re.I) else "")
                    incluir(sheet.get("name"), ref, value or ("="+formula if formula else ""), target)
                for ref, url in links.items():
                    incluir(sheet.get("name"), ref, url)
    return json.dumps(abas, ensure_ascii=False)

