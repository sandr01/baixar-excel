importScripts("vendor/pyodide.js");
const runtime = Promise.all([loadPyodide({indexURL:new URL("vendor/",location.href).href}),fetch("leitor.py?v=4").then(r=>r.text())]);
onmessage = async ({data})=>{
  try {
    const [py,src] = await runtime;
    py.runPython(src);
    py.globals.set("entrada",new Uint8Array(data.buffer));
    py.globals.set("csv_mode",data.csv);
    postMessage(JSON.parse(py.runPython("ler(bytes(entrada.to_py()), csv_mode)")));
  } catch(e) { console.error(e); postMessage(null); }
};
