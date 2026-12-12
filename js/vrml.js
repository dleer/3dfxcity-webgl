// Minimal VRML97 (VRML 2.0 utf8) parser with PROTO / EXTERNPROTO instancing.
// Generic AST: node = {type, def, fields:{name:value}}.  Values: number | number[] | string |
// boolean | null | node | array of (number|string|node).  {IS:'name'} marks a PROTO field binding.
(function (G) {
  'use strict';

  // ---------------------------------------------------------------- tokenizer
  const K_PUNCT = 0, K_STR = 1, K_NUM = 2, K_ID = 3;

  function tokenize(s) {
    const kinds = [], vals = [];
    const n = s.length;
    let i = 0;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13 || c === 44) { i++; continue; } // ws and comma
      if (c === 35) { while (i < n && s.charCodeAt(i) !== 10) i++; continue; }        // # comment
      if (c === 123 || c === 125 || c === 91 || c === 93) { kinds.push(K_PUNCT); vals.push(s[i]); i++; continue; }
      if (c === 34) { // string
        let j = i + 1, out = '';
        while (j < n) {
          const d = s.charCodeAt(j);
          if (d === 92 && j + 1 < n) { out += s[j + 1]; j += 2; continue; }
          if (d === 34) break;
          out += s[j]; j++;
        }
        kinds.push(K_STR); vals.push(out); i = j + 1; continue;
      }
      let j = i;
      while (j < n) {
        const d = s.charCodeAt(j);
        if (d === 32 || d === 9 || d === 10 || d === 13 || d === 44 || d === 123 || d === 125 || d === 91 || d === 93 || d === 34 || d === 35) break;
        j++;
      }
      const w = s.substring(i, j);
      i = j;
      const f = w.charCodeAt(0);
      if ((f >= 48 && f <= 57) || f === 45 || f === 43 || f === 46) {
        const v = /^[-+]?0[xX]/.test(w) ? parseInt(w, 16) : parseFloat(w);
        if (!isNaN(v)) { kinds.push(K_NUM); vals.push(v); continue; }
      }
      kinds.push(K_ID); vals.push(w);
    }
    return { kinds, vals };
  }

  // ---------------------------------------------------------------- parser
  function newScope() { return { defs: new Map(), routes: [] }; }

  function parseDoc(text, name) {
    const tk = tokenize(text);
    const kinds = tk.kinds, vals = tk.vals;
    let p = 0;
    const N = kinds.length;
    const doc = { name, nodes: [], protos: {}, defs: null, routes: [] };

    const isP = (ch) => kinds[p] === K_PUNCT && vals[p] === ch;
    const isId = (w) => kinds[p] === K_ID && vals[p] === w;

    function parseRoute(scope) {
      p++; // ROUTE
      const a = vals[p++]; p++; // TO
      const b = vals[p++];
      const ai = a.lastIndexOf('.'), bi = b.lastIndexOf('.');
      scope.routes.push({ fromName: a.slice(0, ai), fromField: a.slice(ai + 1), toName: b.slice(0, bi), toField: b.slice(bi + 1) });
    }

    function parseNode(scope) {
      const t = vals[p];
      if (t === 'DEF') {
        p++; const name = vals[p++];
        const node = parseNode(scope);
        if (node && typeof node === 'object') { node.def = name; scope.defs.set(name, node); }
        return node;
      }
      if (t === 'USE') {
        p++; const name = vals[p++];
        return scope.defs.get(name) || { type: '__missing', fields: {}, def: name };
      }
      if (t === 'NULL') { p++; return null; }
      p++; // type name
      const node = { type: t, def: null, fields: {} };
      if (!isP('{')) throw new Error('VRML: expected { after ' + t + ' at token ' + p);
      p++;
      while (p < N && !isP('}')) {
        if (isId('ROUTE')) { parseRoute(scope); continue; }
        if (isId('PROTO') || isId('EXTERNPROTO')) { parseProtoStmt(scope); continue; }
        const fname = vals[p++];
        if (isId('IS')) { p++; node.fields[fname] = { IS: vals[p++] }; continue; }
        node.fields[fname] = parseValue(scope);
      }
      p++; // }
      return node;
    }

    function parseValue(scope) {
      const k = kinds[p];
      if (k === K_PUNCT && vals[p] === '[') {
        p++;
        const arr = [];
        while (p < N && !isP(']')) {
          const kk = kinds[p];
          if (kk === K_NUM || kk === K_STR) { arr.push(vals[p++]); }
          else if (isId('ROUTE')) parseRoute(scope);
          else if (kk === K_ID && (vals[p] === 'TRUE' || vals[p] === 'FALSE')) { arr.push(vals[p++] === 'TRUE'); }
          else arr.push(parseNode(scope));
        }
        p++;
        return arr;
      }
      if (k === K_NUM) {
        const first = vals[p++];
        if (kinds[p] !== K_NUM) return first;
        const arr = [first];
        while (p < N && kinds[p] === K_NUM) arr.push(vals[p++]);
        return arr;
      }
      if (k === K_STR) return vals[p++];
      if (k === K_ID) {
        const w = vals[p];
        if (w === 'TRUE') { p++; return true; }
        if (w === 'FALSE') { p++; return false; }
        return parseNode(scope);
      }
      throw new Error('VRML: unexpected token ' + vals[p] + ' at ' + p);
    }

    function resolveRoutes(scope) {
      const out = [];
      for (const r of scope.routes) {
        const from = scope.defs.get(r.fromName), to = scope.defs.get(r.toName);
        if (from && to) out.push({ from, fromField: r.fromField, to, toField: r.toField });
      }
      return out;
    }

    function parseProtoStmt(scope) {
      const external = vals[p] === 'EXTERNPROTO';
      p++;
      const name = vals[p++];
      const decls = [];
      p++; // [
      while (!isP(']')) {
        const kind = vals[p++], type = vals[p++], dname = vals[p++];
        const d = { kind, type, name: dname, def: undefined };
        if (!external && (kind === 'field' || kind === 'exposedField')) d.def = parseValue(newScope());
        decls.push(d);
      }
      p++; // ]
      if (external) {
        let urls = [];
        if (isP('[')) { p++; while (!isP(']')) urls.push(vals[p++]); p++; }
        else urls.push(vals[p++]);
        doc.protos[name] = { name, decls, extern: urls };
        return;
      }
      const bs = newScope();
      p++; // {
      const nodes = [];
      while (!isP('}')) {
        if (isId('ROUTE')) { parseRoute(bs); continue; }
        if (isId('PROTO') || isId('EXTERNPROTO')) { parseProtoStmt(bs); continue; }
        nodes.push(parseNode(bs));
      }
      p++; // }
      doc.protos[name] = { name, decls, body: { nodes, routes: resolveRoutes(bs) } };
    }

    const top = newScope();
    while (p < N) {
      if (isId('PROTO') || isId('EXTERNPROTO')) parseProtoStmt(top);
      else if (isId('ROUTE')) parseRoute(top);
      else if (kinds[p] === K_ID) { const n = parseNode(top); if (n) doc.nodes.push(n); }
      else p++;
    }
    doc.defs = top.defs;
    doc.routes = resolveRoutes(top);
    return doc;
  }

  // ---------------------------------------------------------------- PROTO instancing
  // Leaf node types that can be shared between proto instances when they contain no bindings.
  const STATIC_TYPES = new Set(['Shape', 'Appearance', 'Material', 'IndexedFaceSet', 'Coordinate', 'TextureCoordinate',
    'Normal', 'Color', 'ImageTexture', 'NfImageTextureEx', 'NfTexturePalette']);

  function isStatic(n) {
    if (n._st !== undefined) return n._st;
    n._st = false; // cycle guard
    let ok = STATIC_TYPES.has(n.type);
    if (ok) {
      for (const k in n.fields) {
        const v = n.fields[k];
        if (v && v.IS !== undefined) { if (k !== 'palette') { ok = false; break; } continue; }
        if (v && typeof v === 'object' && !Array.isArray(v)) { if (!isStatic(v)) { ok = false; break; } }
        else if (Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object') {
          for (const c of v) if (c && !isStatic(c)) { ok = false; break; }
          if (!ok) break;
        }
      }
    }
    n._st = ok;
    return ok;
  }

  function instantiate(proto, given) {
    const args = {};
    for (const d of proto.decls) {
      if (d.kind === 'field' || d.kind === 'exposedField') args[d.name] = given[d.name] !== undefined ? given[d.name] : d.def;
    }
    const memo = new Map();
    const bindings = [];

    function cloneVal(v) {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) {
        if (v.length && v[0] && typeof v[0] === 'object') return v.map(cloneVal);
        return v;
      }
      return cloneNode(v);
    }
    function cloneNode(n) {
      if (memo.has(n)) return memo.get(n);
      if (isStatic(n)) { memo.set(n, n); return n; }
      const c = { type: n.type, def: n.def, fields: {} };
      memo.set(n, c);
      for (const k in n.fields) {
        const v = n.fields[k];
        if (v && v.IS !== undefined) {
          bindings.push({ node: c, field: k, pf: v.IS });
          if (args[v.IS] !== undefined) c.fields[k] = args[v.IS];
        } else c.fields[k] = cloneVal(v);
      }
      return c;
    }
    const nodes = proto.body.nodes.map(cloneNode);
    const routes = proto.body.routes.map(r => ({
      from: memo.get(r.from) || r.from, fromField: r.fromField,
      to: memo.get(r.to) || r.to, toField: r.toField
    }));
    return { proto, args, nodes, routes, bindings };
  }

  G.VRML = { parseDoc, instantiate };
})(window);
