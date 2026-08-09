// node_modules/fflate/esm/index.mjs
import { createRequire } from "module";
var require2 = createRequire("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i2 = 0; i2 < 31; ++i2) {
    b[i2] = start += 1 << eb[i2 - 1];
  }
  var r = new i32(b[30]);
  for (var i2 = 1; i2 < 30; ++i2) {
    for (var j = b[i2]; j < b[i2 + 1]; ++j) {
      r[j] = j - b[i2] << 5 | i2;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = (function(cd, mb, r) {
  var s = cd.length;
  var i2 = 0;
  var l = new u16(mb);
  for (; i2 < s; ++i2) {
    if (cd[i2])
      ++l[cd[i2] - 1];
  }
  var le = new u16(mb);
  for (i2 = 1; i2 < mb; ++i2) {
    le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        var sv = i2 << 4 | cd[i2];
        var r_1 = mb - cd[i2];
        var v = le[cd[i2] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i2 = 0; i2 < s; ++i2) {
      if (cd[i2]) {
        co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
      }
    }
  }
  return co;
});
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i2 = 1; i2 < a.length; ++i2) {
    if (a[i2] > m)
      m = a[i2];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i2 = 0; i2 < hcLen; ++i2) {
          clt[clim[i2]] = bits(dat, pos + i2 * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i2 = 0; i2 < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i2++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i2 - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i2++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add2 = sym - 254;
        if (sym > 264) {
          var i2 = sym - 257, b = fleb[i2];
          add2 = bits(dat, pos, (1 << b) - 1) + fl[i2];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add2;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var et = /* @__PURE__ */ new u8(0);
var b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
};
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
var dutf8 = function(d) {
  for (var r = "", i2 = 0; ; ) {
    var c = d[i2++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i2 + eb > d.length)
      return { s: r, r: slc(d, i2 - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i2++] & 63) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i2++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i2++] & 63) << 6 | d[i2++] & 63);
  }
};
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i2 = 0; i2 < dat.length; i2 += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i2, i2 + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a2 = dutf8(dat), s = _a2.s, r = _a2.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var zh = function(d, b, z) {
  var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl;
  var _a2 = z64hs(d, es, efl, z, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a2[0], su = _a2[1], off = _a2[2];
  return [b2(d, b + 10), sc, su, fn, es + efl + b2(d, b + 32), off];
};
var z64hs = function(d, b, l, z, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b + l;
  var nf = nsc + nsu + noff;
  if (z && nf) {
    for (; b + 4 < e; b += 4 + b2(d, b + 2)) {
      if (b2(d, b) == 1) {
        return [
          nsc ? b8(d, b + 4 + 8 * nsu) : sc,
          nsu ? b8(d, b + 4) : su,
          noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
          1
        ];
      }
    }
    if (z < 2)
      err(13);
  }
  return [sc, su, off, 0];
};
function unzipSync(data, opts) {
  var files = {};
  var e = data.length - 22;
  for (; b4(data, e) != 101010256; --e) {
    if (!e || data.length - e > 65558)
      err(13);
  }
  ;
  var c = b2(data, e + 8);
  if (!c)
    return {};
  var o = b4(data, e + 16);
  var z = b4(data, e - 20) == 117853008;
  if (z) {
    var ze = b4(data, e - 12);
    z = b4(data, ze) == 101075792;
    if (z) {
      c = b4(data, ze + 32);
      o = b4(data, ze + 48);
    }
  }
  var fltr = opts && opts.filter;
  for (var i2 = 0; i2 < c; ++i2) {
    var _a2 = zh(data, o, z), c_2 = _a2[0], sc = _a2[1], su = _a2[2], fn = _a2[3], no = _a2[4], off = _a2[5], b = slzh(data, off);
    o = no;
    if (!fltr || fltr({
      name: fn,
      size: sc,
      originalSize: su,
      compression: c_2
    })) {
      if (!c_2)
        files[fn] = slc(data, b, b + sc);
      else if (c_2 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_2);
    }
  }
  return files;
}

// node_modules/rvc-onnx-web/dist/pickle.js
var DTYPE_SIZES = {
  float32: 4,
  float64: 8,
  int32: 4,
  int64: 8,
  uint8: 1,
  int8: 1,
  int16: 2,
  float16: 2,
  bfloat16: 2,
  bool: 1,
  complex64: 8,
  complex128: 16,
  qint8: 1,
  quint8: 1,
  qint32: 4
};
var NUMPY_DTYPE_MAP = {
  float32: "float32",
  float64: "float64",
  float16: "float16",
  int64: "int64",
  int32: "int32",
  int16: "int16",
  int8: "int8",
  uint8: "uint8",
  bool: "bool",
  "<f4": "float32",
  "<f8": "float64",
  "<f2": "float16",
  "<i8": "int64",
  "<i4": "int32",
  "<i2": "int16",
  "<i1": "int8",
  "|u1": "uint8",
  "|b1": "bool",
  ">f4": "float32",
  ">f8": "float64"
};
var EXTENSION_REGISTRY = {
  // Standard extensions can be added here
  // code -> [module, name]
};
var PythonObject = class {
  module;
  name;
  args;
  state = null;
  kwargs = {};
  constructor(module, name, args = []) {
    this.module = module;
    this.name = name;
    this.args = args;
  }
  get fullName() {
    return `${this.module}.${this.name}`;
  }
};
var PersistentId = class {
  id;
  constructor(id) {
    this.id = id;
  }
};
var Unpickler = class {
  pos = 0;
  data;
  dataView;
  stack = [];
  memo = /* @__PURE__ */ new Map();
  markStack = [];
  storageResolver;
  buffers = [];
  bufferIndex = 0;
  protocol = 0;
  constructor(data, storageResolver, buffers = []) {
    this.data = data;
    this.dataView = new DataView(data.buffer, data.byteOffset, data.byteLength);
    this.storageResolver = storageResolver;
    this.buffers = buffers;
  }
  /**
   * Load and return the pickled object.
   */
  load() {
    while (this.pos < this.data.length) {
      const opcode = this.data[this.pos++];
      switch (opcode) {
        // =================================================================
        // Protocol markers
        // =================================================================
        case 128:
          this.protocol = this.data[this.pos++];
          break;
        case 149:
          this.pos += 8;
          break;
        case 46:
          return this.stack.pop();
        // =================================================================
        // Stack manipulation
        // =================================================================
        case 40:
          this.markStack.push(this.stack.length);
          break;
        case 48:
          this.stack.pop();
          break;
        case 49:
          this.popMark();
          break;
        case 50:
          this.stack.push(this.stack[this.stack.length - 1]);
          break;
        // =================================================================
        // Singletons
        // =================================================================
        case 78:
          this.stack.push(null);
          break;
        case 136:
          this.stack.push(true);
          break;
        case 137:
          this.stack.push(false);
          break;
        // =================================================================
        // Integers (text-based - Protocol 0)
        // =================================================================
        case 73: {
          const line = this.readLine();
          if (line === "00") {
            this.stack.push(false);
          } else if (line === "01") {
            this.stack.push(true);
          } else {
            this.stack.push(parseInt(line, 10));
          }
          break;
        }
        case 76: {
          const line = this.readLine();
          const numStr = line.endsWith("L") ? line.slice(0, -1) : line;
          this.stack.push(BigInt(numStr));
          break;
        }
        // =================================================================
        // Integers (binary)
        // =================================================================
        case 74:
          this.stack.push(this.readInt32());
          break;
        case 75:
          this.stack.push(this.data[this.pos++]);
          break;
        case 77:
          this.stack.push(this.readUint16());
          break;
        case 138: {
          const n = this.data[this.pos++];
          this.stack.push(this.readLongBytes(n));
          break;
        }
        case 139: {
          const n = this.readInt32();
          this.stack.push(this.readLongBytes(n));
          break;
        }
        // =================================================================
        // Floats
        // =================================================================
        case 70: {
          const line = this.readLine();
          this.stack.push(parseFloat(line));
          break;
        }
        case 71:
          this.stack.push(this.readFloat64BE());
          break;
        // =================================================================
        // Strings (text-based - Protocol 0)
        // =================================================================
        case 83: {
          const line = this.readLine();
          this.stack.push(this.unescapeString(line));
          break;
        }
        case 86: {
          const line = this.readLine();
          this.stack.push(this.decodeUnicodeEscape(line));
          break;
        }
        // =================================================================
        // Strings (binary)
        // =================================================================
        case 85: {
          const len = this.data[this.pos++];
          this.stack.push(this.readLatin1(len));
          break;
        }
        case 84: {
          const len = this.readInt32();
          this.stack.push(this.readLatin1(len));
          break;
        }
        case 140: {
          const len = this.data[this.pos++];
          this.stack.push(this.readUtf8(len));
          break;
        }
        case 88: {
          const len = this.readUint32();
          this.stack.push(this.readUtf8(len));
          break;
        }
        case 141: {
          const len = Number(this.readUint64());
          this.stack.push(this.readUtf8(len));
          break;
        }
        // =================================================================
        // Bytes
        // =================================================================
        case 67: {
          const len = this.data[this.pos++];
          this.stack.push(this.readBytesRaw(len));
          break;
        }
        case 66: {
          const len = this.readUint32();
          this.stack.push(this.readBytesRaw(len));
          break;
        }
        case 142: {
          const len = Number(this.readUint64());
          this.stack.push(this.readBytesRaw(len));
          break;
        }
        case 150: {
          const len = Number(this.readUint64());
          this.stack.push(this.readBytesRaw(len));
          break;
        }
        // =================================================================
        // Collections - Empty
        // =================================================================
        case 93:
          this.stack.push([]);
          break;
        case 41:
          this.stack.push([]);
          break;
        case 125:
          this.stack.push({});
          break;
        case 143:
          this.stack.push(/* @__PURE__ */ new Set());
          break;
        // =================================================================
        // Collections - Build from mark
        // =================================================================
        case 108: {
          const items = this.popMark();
          this.stack.push(items);
          break;
        }
        case 116: {
          const items = this.popMark();
          this.stack.push(items);
          break;
        }
        case 133: {
          const a = this.stack.pop();
          this.stack.push([a]);
          break;
        }
        case 134: {
          const b = this.stack.pop();
          const a = this.stack.pop();
          this.stack.push([a, b]);
          break;
        }
        case 135: {
          const c = this.stack.pop();
          const b = this.stack.pop();
          const a = this.stack.pop();
          this.stack.push([a, b, c]);
          break;
        }
        case 100: {
          const items = this.popMark();
          const dict = {};
          for (let i2 = 0; i2 < items.length; i2 += 2) {
            dict[String(items[i2])] = items[i2 + 1];
          }
          this.stack.push(dict);
          break;
        }
        case 145: {
          const items = this.popMark();
          this.stack.push(new Set(items));
          break;
        }
        // =================================================================
        // Collection mutation
        // =================================================================
        case 115: {
          const value = this.stack.pop();
          const key = this.stack.pop();
          const dict = this.stack[this.stack.length - 1];
          dict[String(key)] = value;
          break;
        }
        case 117: {
          const items = this.popMark();
          const dict = this.stack[this.stack.length - 1];
          for (let i2 = 0; i2 < items.length; i2 += 2) {
            dict[String(items[i2])] = items[i2 + 1];
          }
          break;
        }
        case 97: {
          const item = this.stack.pop();
          const list = this.stack[this.stack.length - 1];
          list.push(item);
          break;
        }
        case 101: {
          const items = this.popMark();
          const list = this.stack[this.stack.length - 1];
          list.push(...items);
          break;
        }
        case 144: {
          const items = this.popMark();
          const set = this.stack[this.stack.length - 1];
          for (const item of items) {
            set.add(item);
          }
          break;
        }
        // =================================================================
        // Object construction
        // =================================================================
        case 99: {
          const module = this.readLine();
          const name = this.readLine();
          this.stack.push(new PythonObject(module, name));
          break;
        }
        case 147: {
          const name = this.stack.pop();
          const module = this.stack.pop();
          this.stack.push(new PythonObject(module, name));
          break;
        }
        case 82: {
          const args = this.stack.pop();
          const callable = this.stack.pop();
          this.stack.push(this.reduce(callable, args));
          break;
        }
        case 129: {
          const args = this.stack.pop();
          const cls = this.stack.pop();
          this.stack.push(this.newobj(cls, args, {}));
          break;
        }
        case 146: {
          const kwargs = this.stack.pop();
          const args = this.stack.pop();
          const cls = this.stack.pop();
          this.stack.push(this.newobj(cls, args, kwargs));
          break;
        }
        case 105: {
          const module = this.readLine();
          const name = this.readLine();
          const args = this.popMark();
          this.stack.push(this.newobj(new PythonObject(module, name), args, {}));
          break;
        }
        case 111: {
          const args = this.popMark();
          const cls = args.shift();
          this.stack.push(this.newobj(cls, args, {}));
          break;
        }
        case 98: {
          const state = this.stack.pop();
          const obj = this.stack[this.stack.length - 1];
          this.applyBuild(obj, state);
          break;
        }
        // =================================================================
        // Extension registry
        // =================================================================
        case 130: {
          const code = this.data[this.pos++];
          this.stack.push(this.getExtension(code));
          break;
        }
        case 131: {
          const code = this.readUint16();
          this.stack.push(this.getExtension(code));
          break;
        }
        case 132: {
          const code = this.readInt32();
          this.stack.push(this.getExtension(code));
          break;
        }
        // =================================================================
        // Memo operations
        // =================================================================
        case 112: {
          const key = this.readLine();
          this.memo.set(key, this.stack[this.stack.length - 1]);
          break;
        }
        case 113: {
          const idx = this.data[this.pos++];
          this.memo.set(idx, this.stack[this.stack.length - 1]);
          break;
        }
        case 114: {
          const idx = this.readUint32();
          this.memo.set(idx, this.stack[this.stack.length - 1]);
          break;
        }
        case 148: {
          this.memo.set(this.memo.size, this.stack[this.stack.length - 1]);
          break;
        }
        case 103: {
          const key = this.readLine();
          this.stack.push(this.memo.get(key) ?? this.memo.get(parseInt(key, 10)));
          break;
        }
        case 104: {
          const idx = this.data[this.pos++];
          this.stack.push(this.memo.get(idx));
          break;
        }
        case 106: {
          const idx = this.readUint32();
          this.stack.push(this.memo.get(idx));
          break;
        }
        // =================================================================
        // Persistent ID (for tensor storage)
        // =================================================================
        case 80: {
          const line = this.readLine();
          this.stack.push(this.persistentLoad(line));
          break;
        }
        case 81: {
          const pid = this.stack.pop();
          this.stack.push(this.persistentLoad(pid));
          break;
        }
        // =================================================================
        // Protocol 5 buffer protocol
        // =================================================================
        case 151: {
          if (this.bufferIndex >= this.buffers.length) {
            throw new Error("No more buffers available for NEXT_BUFFER");
          }
          this.stack.push(this.buffers[this.bufferIndex++]);
          break;
        }
        case 152: {
          break;
        }
        default:
          throw new Error(`Unknown pickle opcode: 0x${opcode.toString(16)} (char: ${String.fromCharCode(opcode)}) at position ${this.pos - 1}`);
      }
    }
    throw new Error("Unexpected end of pickle data (missing STOP opcode)");
  }
  // =========================================================================
  // Object construction handlers
  // =========================================================================
  /**
   * Handle NEWOBJ/NEWOBJ_EX opcodes.
   */
  newobj(cls, args, kwargs) {
    const fullName = cls.fullName;
    if (fullName.includes("Storage")) {
      return this.createStorage(cls, args);
    }
    const obj = new PythonObject(cls.module, cls.name, args);
    obj.kwargs = kwargs;
    return obj;
  }
  /**
   * Handle BUILD opcode.
   */
  applyBuild(obj, state) {
    if (obj instanceof PythonObject) {
      obj.state = state;
    } else if (typeof obj === "object" && obj !== null && state !== null) {
      if (Array.isArray(state)) {
        const [stateDict, slotsDict] = state;
        if (stateDict && typeof stateDict === "object") {
          Object.assign(obj, stateDict);
        }
        if (slotsDict && typeof slotsDict === "object") {
          Object.assign(obj, slotsDict);
        }
      } else if (typeof state === "object") {
        Object.assign(obj, state);
      }
    }
  }
  /**
   * Create storage object from NEWOBJ.
   */
  createStorage(cls, _args) {
    const dtype = this.getDtypeFromStorageType(cls);
    return {
      data: new Float32Array(0),
      shape: [],
      dtype
    };
  }
  /**
   * Get extension from registry.
   */
  getExtension(code) {
    const entry = EXTENSION_REGISTRY[code];
    if (entry) {
      return new PythonObject(entry[0], entry[1]);
    }
    throw new Error(`Unknown extension code: ${code}`);
  }
  /**
   * Handle persistent ID loading (for tensor storage).
   */
  persistentLoad(pid) {
    if (!Array.isArray(pid) || pid[0] !== "storage") {
      return new PersistentId(pid);
    }
    const [, storageType, storageKey, , elementCount] = pid;
    const dtype = this.getDtypeFromStorageType(storageType);
    let rawData;
    try {
      rawData = this.storageResolver(storageKey);
    } catch (e) {
      console.warn(`Storage not found: ${storageKey}`);
      return {
        data: new Float32Array(0),
        shape: [],
        dtype
      };
    }
    const data = this.createTypedArray(dtype, rawData.buffer, rawData.byteOffset, elementCount);
    return {
      data,
      shape: [],
      // Shape will be set later by _rebuild_tensor_v2
      dtype
    };
  }
  /**
   * Get dtype string from PyTorch storage type.
   */
  getDtypeFromStorageType(storageType) {
    const name = storageType.name.toLowerCase();
    if (name.includes("qint8"))
      return "qint8";
    if (name.includes("quint8"))
      return "quint8";
    if (name.includes("qint32"))
      return "qint32";
    if (name.includes("complex128") || name.includes("complexdouble"))
      return "complex128";
    if (name.includes("complex64") || name.includes("complexfloat"))
      return "complex64";
    if (name.includes("bfloat16") || name.includes("bfloat"))
      return "bfloat16";
    if (name.includes("half") || name.includes("float16"))
      return "float16";
    if (name.includes("double") || name.includes("float64"))
      return "float64";
    if (name.includes("float"))
      return "float32";
    if (name.includes("long") || name.includes("int64"))
      return "int64";
    if (name.includes("int") && !name.includes("8") && !name.includes("16"))
      return "int32";
    if (name.includes("short") || name.includes("int16"))
      return "int16";
    if (name.includes("char") || name.includes("int8"))
      return "int8";
    if (name.includes("byte") || name.includes("uint8"))
      return "uint8";
    if (name.includes("bool"))
      return "bool";
    return "float32";
  }
  /**
   * Create a TypedArray from raw buffer.
   */
  createTypedArray(dtype, buffer, offset, count) {
    const byteSize = DTYPE_SIZES[dtype] || 4;
    const byteLength = count * byteSize;
    let alignedBuffer = buffer;
    let actualOffset = offset;
    if (offset % byteSize !== 0) {
      const slice2 = new Uint8Array(buffer, offset, byteLength);
      alignedBuffer = slice2.buffer.slice(slice2.byteOffset, slice2.byteOffset + slice2.byteLength);
      actualOffset = 0;
    }
    switch (dtype) {
      case "float32":
        return new Float32Array(alignedBuffer, actualOffset, count);
      case "float64": {
        const f64 = new Float64Array(alignedBuffer, actualOffset, count);
        return new Float32Array(f64);
      }
      case "float16":
        return this.convertFloat16ToFloat32(new Uint16Array(alignedBuffer, actualOffset, count));
      case "bfloat16":
        return this.convertBFloat16ToFloat32(new Uint16Array(alignedBuffer, actualOffset, count));
      case "int64":
        return new BigInt64Array(alignedBuffer, actualOffset, count);
      case "int32":
        return new Int32Array(alignedBuffer, actualOffset, count);
      case "int16":
        return new Int16Array(alignedBuffer, actualOffset, count);
      case "int8":
        return new Int8Array(alignedBuffer, actualOffset, count);
      case "uint8":
      case "bool":
      case "qint8":
      case "quint8":
        return new Uint8Array(alignedBuffer, actualOffset, count);
      case "qint32":
        return new Int32Array(alignedBuffer, actualOffset, count);
      case "complex64":
        return new Float32Array(alignedBuffer, actualOffset, count * 2);
      case "complex128": {
        const c128 = new Float64Array(alignedBuffer, actualOffset, count * 2);
        return new Float32Array(c128);
      }
      default:
        return new Float32Array(alignedBuffer, actualOffset, count);
    }
  }
  /**
   * Convert float16 to float32.
   */
  convertFloat16ToFloat32(input) {
    const output = new Float32Array(input.length);
    for (let i2 = 0; i2 < input.length; i2++) {
      const h = input[i2];
      const sign = (h & 32768) >> 15;
      const exponent = (h & 31744) >> 10;
      const fraction = h & 1023;
      let value;
      if (exponent === 0) {
        if (fraction === 0) {
          value = sign ? -0 : 0;
        } else {
          value = (sign ? -1 : 1) * Math.pow(2, -14) * (fraction / 1024);
        }
      } else if (exponent === 31) {
        value = fraction ? NaN : sign ? -Infinity : Infinity;
      } else {
        value = (sign ? -1 : 1) * Math.pow(2, exponent - 15) * (1 + fraction / 1024);
      }
      output[i2] = value;
    }
    return output;
  }
  /**
   * Convert bfloat16 to float32.
   */
  convertBFloat16ToFloat32(input) {
    const output = new Float32Array(input.length);
    const buffer = new ArrayBuffer(4);
    const u32 = new Uint32Array(buffer);
    const f32 = new Float32Array(buffer);
    for (let i2 = 0; i2 < input.length; i2++) {
      u32[0] = input[i2] << 16;
      output[i2] = f32[0];
    }
    return output;
  }
  /**
   * Handle REDUCE opcode for known PyTorch reconstructors.
   */
  reduce(callable, args) {
    const fullName = callable.fullName;
    switch (fullName) {
      // =====================================================================
      // PyTorch tensor reconstruction
      // =====================================================================
      case "torch._utils._rebuild_tensor_v2":
      case "torch._utils._rebuild_tensor_v3": {
        return this.rebuildTensorV2(args);
      }
      case "torch._utils._rebuild_parameter": {
        const [tensor, requiresGrad] = args;
        if (tensor) {
          tensor.requiresGrad = requiresGrad;
        }
        return tensor;
      }
      case "torch._utils._rebuild_qtensor": {
        return this.rebuildQTensor(args);
      }
      case "torch._utils._rebuild_sparse_tensor":
      case "torch._utils._rebuild_sparse_coo_tensor": {
        return this.rebuildSparseTensor(args);
      }
      case "torch._utils._rebuild_device_tensor_v2": {
        return this.rebuildTensorV2(args);
      }
      case "torch.storage._load_from_bytes": {
        return this.loadStorageFromBytes(args);
      }
      // =====================================================================
      // Collections
      // =====================================================================
      case "collections.OrderedDict":
      case "builtins.dict":
        return {};
      case "torch.Size":
      case "builtins.tuple":
      case "builtins.list":
        return args[0] || [];
      case "builtins.set":
        return new Set(args[0] || []);
      case "builtins.frozenset":
        return new Set(args[0] || []);
      // =====================================================================
      // Numpy
      // =====================================================================
      case "numpy.core.multiarray._reconstruct":
      case "numpy._core.multiarray._reconstruct":
        return this.rebuildNumpyArray(args);
      case "numpy.dtype":
      case "numpy.core.multiarray.dtype":
        return this.rebuildNumpyDtype(args);
      // =====================================================================
      // Codecs
      // =====================================================================
      case "_codecs.encode": {
        const [text, encoding] = args;
        if (encoding === "latin-1" || encoding === "latin1") {
          return new TextEncoder().encode(text);
        }
        return text;
      }
      // =====================================================================
      // Functools
      // =====================================================================
      case "functools.partial": {
        const [func, ...partialArgs] = args;
        return new PythonObject("functools", "partial", [func, ...partialArgs]);
      }
      // =====================================================================
      // Default: return placeholder
      // =====================================================================
      default:
        return new PythonObject(callable.module, callable.name, args);
    }
  }
  // =========================================================================
  // PyTorch-specific tensor reconstructors
  // =========================================================================
  /**
   * Rebuild tensor from _rebuild_tensor_v2 / v3.
   */
  rebuildTensorV2(args) {
    const [storage, offset, shape2, stride, requiresGrad] = args;
    if (!storage || !storage.data) {
      return null;
    }
    const flatData = storage.data;
    const numElements = shape2.reduce((a, b) => a * b, 1) || 1;
    let data = flatData;
    if (offset > 0 || numElements < flatData.length) {
      data = flatData.slice(offset, offset + numElements);
    }
    return {
      data,
      shape: shape2,
      stride,
      dtype: storage.dtype,
      requiresGrad
    };
  }
  /**
   * Rebuild quantized tensor.
   */
  rebuildQTensor(args) {
    const [storage, offset, shape2, stride, , requiresGrad] = args;
    if (!storage || !storage.data) {
      return null;
    }
    const flatData = storage.data;
    const numElements = shape2.reduce((a, b) => a * b, 1) || 1;
    let data = flatData;
    if (offset > 0 || numElements < flatData.length) {
      data = flatData.slice(offset, offset + numElements);
    }
    return {
      data,
      shape: shape2,
      stride,
      dtype: storage.dtype,
      requiresGrad
    };
  }
  /**
   * Rebuild sparse tensor (returns placeholder).
   */
  rebuildSparseTensor(args) {
    return { __type__: "sparse_tensor", args };
  }
  /**
   * Load storage from bytes (used in some checkpoints).
   */
  loadStorageFromBytes(args) {
    const [bytesData] = args;
    return {
      data: new Float32Array(bytesData.buffer, bytesData.byteOffset, bytesData.byteLength / 4),
      shape: [],
      dtype: "float32"
    };
  }
  /**
   * Rebuild numpy array (placeholder).
   */
  rebuildNumpyArray(args) {
    return { __type__: "ndarray", args };
  }
  /**
   * Rebuild numpy dtype.
   */
  rebuildNumpyDtype(args) {
    const [typeStr] = args;
    return NUMPY_DTYPE_MAP[typeStr] || "float32";
  }
  // =========================================================================
  // String helpers
  // =========================================================================
  /**
   * Unescape a Python string literal.
   */
  unescapeString(s) {
    if (s.startsWith("'") && s.endsWith("'") || s.startsWith('"') && s.endsWith('"')) {
      s = s.slice(1, -1);
    }
    return s.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "	").replace(/\\\\/g, "\\").replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  /**
   * Decode Python unicode escape sequences.
   */
  decodeUnicodeEscape(s) {
    return s.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\U([0-9a-fA-F]{8})/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "	").replace(/\\\\/g, "\\");
  }
  // =========================================================================
  // Binary reading helpers
  // =========================================================================
  readInt32() {
    const val = this.dataView.getInt32(this.pos, true);
    this.pos += 4;
    return val;
  }
  readUint16() {
    const val = this.dataView.getUint16(this.pos, true);
    this.pos += 2;
    return val;
  }
  readUint32() {
    const val = this.dataView.getUint32(this.pos, true);
    this.pos += 4;
    return val;
  }
  readUint64() {
    const val = this.dataView.getBigUint64(this.pos, true);
    this.pos += 8;
    return val;
  }
  readFloat64BE() {
    const val = this.dataView.getFloat64(this.pos, false);
    this.pos += 8;
    return val;
  }
  readLongBytes(n) {
    if (n === 0)
      return 0n;
    const bytes = this.data.slice(this.pos, this.pos + n);
    this.pos += n;
    let result = 0n;
    for (let i2 = n - 1; i2 >= 0; i2--) {
      result = result << 8n | BigInt(bytes[i2]);
    }
    if (bytes[n - 1] & 128) {
      result -= 1n << BigInt(n * 8);
    }
    return result;
  }
  readUtf8(len) {
    const bytes = this.data.slice(this.pos, this.pos + len);
    this.pos += len;
    return new TextDecoder().decode(bytes);
  }
  readLatin1(len) {
    const bytes = this.data.slice(this.pos, this.pos + len);
    this.pos += len;
    return Array.from(bytes).map((b) => String.fromCharCode(b)).join("");
  }
  readBytesRaw(len) {
    const bytes = this.data.slice(this.pos, this.pos + len);
    this.pos += len;
    return bytes;
  }
  readLine() {
    let end = this.pos;
    while (end < this.data.length && this.data[end] !== 10) {
      end++;
    }
    const line = new TextDecoder().decode(this.data.slice(this.pos, end));
    this.pos = end + 1;
    return line;
  }
  popMark() {
    const markIdx = this.markStack.pop();
    const items = this.stack.splice(markIdx);
    return items;
  }
};

// node_modules/rvc-onnx-web/dist/pth-parser.js
async function parsePth(buffer) {
  const bytes = new Uint8Array(buffer);
  const isZip = bytes[0] === 80 && bytes[1] === 75;
  if (!isZip) {
    throw new Error("Legacy pickle format not supported. Please use a PyTorch 1.6+ checkpoint.");
  }
  const unzipped = unzipSync(bytes);
  let pickleData;
  let dataPrefix = "";
  for (const [path, data] of Object.entries(unzipped)) {
    if (path.endsWith("data.pkl") || path.endsWith(".pkl")) {
      pickleData = data;
      const dir = path.substring(0, path.lastIndexOf("/") + 1);
      dataPrefix = dir + "data/";
      break;
    }
  }
  if (!pickleData) {
    throw new Error("No pickle file found in .pth archive");
  }
  const storageResolver = (key) => {
    const possiblePaths = [
      `${dataPrefix}${key}`,
      `data/${key}`,
      `archive/data/${key}`,
      key
    ];
    for (const path of possiblePaths) {
      if (unzipped[path]) {
        return unzipped[path];
      }
    }
    throw new Error(`Storage key not found: ${key}`);
  };
  const unpickler = new Unpickler(pickleData, storageResolver);
  const checkpoint = unpickler.load();
  if (!checkpoint.config || !checkpoint.weight) {
    throw new Error("Invalid checkpoint: missing 'config' or 'weight' keys. This may not be an RVC model.");
  }
  const configArray = checkpoint.config;
  const config = parseConfigArray(configArray);
  const weights = /* @__PURE__ */ new Map();
  const weightDict = checkpoint.weight;
  const getActualDtype = (data, originalDtype) => {
    if (data instanceof Float32Array)
      return "float32";
    if (data instanceof BigInt64Array)
      return "int64";
    if (data instanceof Int32Array)
      return "int32";
    if (data instanceof Uint8Array)
      return "uint8";
    if (data instanceof Float64Array)
      return "float64";
    return originalDtype || "float32";
  };
  for (const [name, storage] of Object.entries(weightDict)) {
    if (storage && storage.data) {
      weights.set(name, {
        data: storage.data,
        shape: storage.shape || [],
        dtype: getActualDtype(storage.data, storage.dtype),
        requiresGrad: storage.requiresGrad
      });
    }
  }
  const useF0 = Boolean(checkpoint.f0 ?? 1);
  const version = checkpoint.version || "v1";
  const vocoder = checkpoint.vocoder || "HiFi-GAN";
  if (weights.has("emb_g.weight")) {
    const embWeight = weights.get("emb_g.weight");
    config.spkEmbedDim = embWeight.shape[0];
  }
  return {
    config,
    weights,
    useF0,
    version,
    vocoder
  };
}
function parseConfigArray(arr) {
  return {
    specChannels: arr[0],
    segmentSize: arr[1],
    interChannels: arr[2],
    hiddenChannels: arr[3],
    filterChannels: arr[4],
    nHeads: arr[5],
    nLayers: arr[6],
    kernelSize: arr[7],
    pDropout: arr[8],
    resblock: arr[9],
    resblockKernelSizes: arr[10],
    resblockDilationSizes: arr[11],
    upsampleRates: arr[12],
    upsampleInitialChannel: arr[13],
    upsampleKernelSizes: arr[14],
    spkEmbedDim: arr[15],
    ginChannels: arr[16],
    sr: arr[17]
  };
}

// node_modules/rvc-onnx-web/dist/types.js
var OnnxDataType;
(function(OnnxDataType2) {
  OnnxDataType2[OnnxDataType2["UNDEFINED"] = 0] = "UNDEFINED";
  OnnxDataType2[OnnxDataType2["FLOAT"] = 1] = "FLOAT";
  OnnxDataType2[OnnxDataType2["UINT8"] = 2] = "UINT8";
  OnnxDataType2[OnnxDataType2["INT8"] = 3] = "INT8";
  OnnxDataType2[OnnxDataType2["UINT16"] = 4] = "UINT16";
  OnnxDataType2[OnnxDataType2["INT16"] = 5] = "INT16";
  OnnxDataType2[OnnxDataType2["INT32"] = 6] = "INT32";
  OnnxDataType2[OnnxDataType2["INT64"] = 7] = "INT64";
  OnnxDataType2[OnnxDataType2["STRING"] = 8] = "STRING";
  OnnxDataType2[OnnxDataType2["BOOL"] = 9] = "BOOL";
  OnnxDataType2[OnnxDataType2["FLOAT16"] = 10] = "FLOAT16";
  OnnxDataType2[OnnxDataType2["DOUBLE"] = 11] = "DOUBLE";
  OnnxDataType2[OnnxDataType2["UINT32"] = 12] = "UINT32";
  OnnxDataType2[OnnxDataType2["UINT64"] = 13] = "UINT64";
  OnnxDataType2[OnnxDataType2["COMPLEX64"] = 14] = "COMPLEX64";
  OnnxDataType2[OnnxDataType2["COMPLEX128"] = 15] = "COMPLEX128";
  OnnxDataType2[OnnxDataType2["BFLOAT16"] = 16] = "BFLOAT16";
})(OnnxDataType || (OnnxDataType = {}));

// node_modules/rvc-onnx-web/dist/synthesizer-builder.js
function buildSequenceMask(nodes, initializers, lengths, maxLength, outputName, addInt64Const) {
  const zeroConst = addInt64Const(uniqueName("zero"), [0], []);
  const oneConst = addInt64Const(uniqueName("one"), [1], []);
  let maxLenTensor;
  if (typeof maxLength === "number") {
    maxLenTensor = addInt64Const(uniqueName("max_len"), [maxLength], []);
  } else {
    maxLenTensor = maxLength;
  }
  const rangeVals = uniqueName("range_vals");
  nodes.push(range(zeroConst, maxLenTensor, oneConst, rangeVals));
  const unsqueezeAxes0 = addInt64Const(uniqueName("unsqueeze_axes_0"), [0], [1]);
  const rangeUnsqueezed = uniqueName("range_unsqueezed");
  nodes.push(unsqueeze(rangeVals, unsqueezeAxes0, rangeUnsqueezed));
  const unsqueezeAxes1 = addInt64Const(uniqueName("unsqueeze_axes_1"), [1], [1]);
  const lengthsUnsqueezed = uniqueName("lengths_unsqueezed");
  nodes.push(unsqueeze(lengths, unsqueezeAxes1, lengthsUnsqueezed));
  const maskBool = uniqueName("mask_bool");
  nodes.push(less(rangeUnsqueezed, lengthsUnsqueezed, maskBool));
  const maskFloat = uniqueName("mask_float");
  nodes.push(cast(maskBool, maskFloat, OnnxDataType.FLOAT));
  const unsqueezeAxesMid = addInt64Const(uniqueName("unsqueeze_axes_mid"), [1], [1]);
  nodes.push(unsqueeze(maskFloat, unsqueezeAxesMid, outputName));
  return outputName;
}
function getWeightNormKeys(weights, prefix) {
  const p = prefix.endsWith(".") ? prefix.slice(0, -1) : prefix;
  const modernG = `${p}.parametrizations.weight.original0`;
  const modernV = `${p}.parametrizations.weight.original1`;
  if (weights.has(modernG) && weights.has(modernV)) {
    return { weightG: modernG, weightV: modernV };
  }
  const legacyG = `${p}.weight_g`;
  const legacyV = `${p}.weight_v`;
  if (weights.has(legacyG) && weights.has(legacyV)) {
    return { weightG: legacyG, weightV: legacyV };
  }
  return null;
}
function hasWeightNorm(weights, prefix) {
  return getWeightNormKeys(weights, prefix) !== null;
}
function precomputeNormalizedWeight(weightG, weightV) {
  const gData = weightG.data;
  const vData = weightV.data;
  const vShape = weightV.shape;
  const outChannels = vShape[0];
  const channelSize = vData.length / outChannels;
  const result = new Float32Array(vData.length);
  for (let oc = 0; oc < outChannels; oc++) {
    const startIdx = oc * channelSize;
    let sumSq = 0;
    for (let i2 = 0; i2 < channelSize; i2++) {
      const v = vData[startIdx + i2];
      sumSq += v * v;
    }
    const norm = Math.sqrt(sumSq + 1e-12);
    const g = gData[oc];
    const scale = g / norm;
    for (let i2 = 0; i2 < channelSize; i2++) {
      result[startIdx + i2] = vData[startIdx + i2] * scale;
    }
  }
  return result;
}
function buildWeightNormReconstruction(nodes, initializers, weights, weightGKey, weightVKey, output) {
  const weightGData = weights.get(weightGKey);
  const weightVData = weights.get(weightVKey);
  if (!weightGData || !weightVData) {
    throw new Error(`Weight norm keys not found: ${weightGKey}, ${weightVKey}`);
  }
  const normalizedWeight = precomputeNormalizedWeight(weightGData, weightVData);
  initializers.push(initializer(output, {
    data: normalizedWeight,
    shape: weightVData.shape,
    dtype: "float32"
  }));
  return output;
}
function buildFusedAddTanhSigmoidMultiply(nodes, inputA, inputB, nChannels, output, addInt64Const) {
  let inAct;
  if (inputB) {
    inAct = uniqueName("in_act");
    nodes.push(add(inputA, inputB, inAct));
  } else {
    inAct = inputA;
  }
  const splitSizes = addInt64Const(uniqueName("split_sizes"), [nChannels, nChannels], [2]);
  const tanhInput = uniqueName("tanh_input");
  const sigmoidInput = uniqueName("sigmoid_input");
  nodes.push(splitWithSizes(inAct, splitSizes, [tanhInput, sigmoidInput], 1));
  const tAct = uniqueName("t_act");
  nodes.push(tanh(tanhInput, tAct));
  const sAct = uniqueName("s_act");
  nodes.push(sigmoid(sigmoidInput, sAct));
  nodes.push(mul(tAct, sAct, output));
  return output;
}
function buildWaveNet(nodes, initializers, weights, input, mask, g, prefix, hiddenChannels, kernelSize, dilationRate, nLayers, addWeight, addInt64Const) {
  let x2 = input;
  const zeroConst = uniqueName("wavenet_zero");
  initializers.push(initializer(zeroConst, {
    data: new Float32Array([0]),
    shape: [],
    dtype: "float32"
  }));
  let output = uniqueName("wavenet_output_init");
  nodes.push(mul(input, zeroConst, output));
  let gConditioned = null;
  const condLayerPrefix = `${prefix}cond_layer`;
  if (g && (weights.has(`${condLayerPrefix}.weight`) || hasWeightNorm(weights, condLayerPrefix))) {
    const wnKeys = getWeightNormKeys(weights, condLayerPrefix);
    let condWeight;
    if (wnKeys) {
      condWeight = uniqueName("cond_layer_weight");
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeys.weightG, wnKeys.weightV, condWeight);
    } else {
      condWeight = addWeight(`${condLayerPrefix}.weight`);
    }
    const condBias = weights.has(`${prefix}cond_layer.bias`) ? addWeight(`${prefix}cond_layer.bias`) : null;
    gConditioned = uniqueName("g_conditioned");
    nodes.push(conv1d(g, condWeight, condBias, gConditioned, 1));
  }
  for (let i2 = 0; i2 < nLayers; i2++) {
    const dilation = Math.pow(dilationRate, i2);
    const padding = Math.floor((kernelSize * dilation - dilation) / 2);
    const inLayerPrefix = `${prefix}in_layers.${i2}`;
    const wnKeysIn = getWeightNormKeys(weights, inLayerPrefix);
    let inWeight;
    if (wnKeysIn) {
      inWeight = uniqueName(`in_layer_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysIn.weightG, wnKeysIn.weightV, inWeight);
    } else {
      inWeight = addWeight(`${inLayerPrefix}.weight`);
    }
    const inBias = weights.has(`${prefix}in_layers.${i2}.bias`) ? addWeight(`${prefix}in_layers.${i2}.bias`) : null;
    const xIn = uniqueName(`x_in_${i2}`);
    nodes.push(conv1d(x2, inWeight, inBias, xIn, kernelSize, 1, padding, dilation));
    let gL = null;
    if (gConditioned) {
      const startIdx = i2 * 2 * hiddenChannels;
      const endIdx = (i2 + 1) * 2 * hiddenChannels;
      const startConst = addInt64Const(uniqueName(`slice_start_${i2}`), [0, startIdx, 0], [3]);
      const endConst = addInt64Const(uniqueName(`slice_end_${i2}`), [2147483647, endIdx, 2147483647], [3]);
      const axesConst = addInt64Const(uniqueName(`slice_axes_${i2}`), [0, 1, 2], [3]);
      const stepsConst = addInt64Const(uniqueName(`slice_steps_${i2}`), [1, 1, 1], [3]);
      gL = uniqueName(`g_l_${i2}`);
      nodes.push(slice(gConditioned, startConst, endConst, axesConst, stepsConst, gL));
    }
    const acts = uniqueName(`acts_${i2}`);
    buildFusedAddTanhSigmoidMultiply(nodes, xIn, gL, hiddenChannels, acts, addInt64Const);
    const isLastLayer = i2 === nLayers - 1;
    const resSkipPrefix = `${prefix}res_skip_layers.${i2}`;
    const wnKeysResSkip = getWeightNormKeys(weights, resSkipPrefix);
    let resSkipWeight;
    if (wnKeysResSkip) {
      resSkipWeight = uniqueName(`res_skip_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysResSkip.weightG, wnKeysResSkip.weightV, resSkipWeight);
    } else {
      resSkipWeight = addWeight(`${resSkipPrefix}.weight`);
    }
    const resSkipBias = weights.has(`${prefix}res_skip_layers.${i2}.bias`) ? addWeight(`${prefix}res_skip_layers.${i2}.bias`) : null;
    const resSkipActs = uniqueName(`res_skip_acts_${i2}`);
    nodes.push(conv1d(acts, resSkipWeight, resSkipBias, resSkipActs, 1));
    if (!isLastLayer) {
      const splitSizes = addInt64Const(uniqueName(`split_sizes_${i2}`), [hiddenChannels, hiddenChannels], [2]);
      const resActs = uniqueName(`res_acts_${i2}`);
      const skipActs = uniqueName(`skip_acts_${i2}`);
      nodes.push(splitWithSizes(resSkipActs, splitSizes, [resActs, skipActs], 1));
      const xPlusRes = uniqueName(`x_plus_res_${i2}`);
      nodes.push(add(x2, resActs, xPlusRes));
      const xMasked = uniqueName(`x_masked_${i2}`);
      nodes.push(mul(xPlusRes, mask, xMasked));
      x2 = xMasked;
      const newOutput = uniqueName(`output_${i2}`);
      nodes.push(add(output, skipActs, newOutput));
      output = newOutput;
    } else {
      const newOutput = uniqueName(`output_final`);
      nodes.push(add(output, resSkipActs, newOutput));
      output = newOutput;
    }
  }
  const finalOutput = uniqueName("wavenet_final");
  nodes.push(mul(output, mask, finalOutput));
  return finalOutput;
}
function buildSynthesizerGraph(checkpoint, phoneLen) {
  resetNameCounter();
  const { config, weights, useF0, version } = checkpoint;
  const hiddenDim = version === "v2" ? 768 : 256;
  const nodes = [];
  const initializers = [];
  const inputs = [];
  const outputs = [];
  const addWeight = (name) => {
    const tensor = weights.get(name);
    if (!tensor) {
      throw new Error(`Weight not found: ${name}`);
    }
    initializers.push(initializer(name, tensor));
    return name;
  };
  const addConstant = (name, data, shape2, dtype = "float32") => {
    const arr = data instanceof Float32Array ? data : new Float32Array(data);
    initializers.push(initializer(name, { data: arr, shape: shape2, dtype }));
    return name;
  };
  const addScalar = (name, value) => {
    return addConstant(name, [value], []);
  };
  const addInt64Const = (name, values, shape2) => {
    const arr = new BigInt64Array(values.map((v) => BigInt(v)));
    initializers.push(initializer(name, {
      data: arr,
      shape: shape2,
      dtype: "int64"
    }));
    return name;
  };
  const addFloatConst = (name, value) => {
    const arr = new Float32Array([value]);
    initializers.push(initializer(name, {
      data: arr,
      shape: [],
      dtype: "float32"
    }));
    return name;
  };
  inputs.push(valueInfo("phone", OnnxDataType.FLOAT, [1, "phone_len", hiddenDim]));
  inputs.push(valueInfo("phone_lengths", OnnxDataType.INT64, ["batch"]));
  if (useF0) {
    inputs.push(valueInfo("pitch", OnnxDataType.INT64, [1, "phone_len"]));
    inputs.push(valueInfo("nsff0", OnnxDataType.FLOAT, [1, "phone_len"]));
  }
  inputs.push(valueInfo("sid", OnnxDataType.INT64, ["batch"]));
  const embGWeight = addWeight("emb_g.weight");
  const gFlat = uniqueName("g_flat");
  nodes.push(gather(embGWeight, "sid", gFlat, 0));
  const unsqueezeAxes = addInt64Const("unsqueeze_axes_neg1", [-1], [1]);
  const g = uniqueName("g");
  nodes.push(unsqueeze(gFlat, unsqueezeAxes, g));
  const textEncOut = buildTextEncoder(nodes, initializers, weights, config, useF0, phoneLen, addWeight, addConstant, addInt64Const, addScalar, addFloatConst);
  const { m_p, logs_p, x_mask } = textEncOut;
  const expLogsP = uniqueName("exp_logs_p");
  nodes.push(exp(logs_p, expLogsP));
  const noise = uniqueName("noise");
  nodes.push(randomNormalLike(m_p, noise, 0, 1));
  const noiseScale = addScalar("noise_scale", 0.66666);
  const scaledNoise = uniqueName("scaled_noise");
  nodes.push(mul(noise, noiseScale, scaledNoise));
  const expNoise = uniqueName("exp_noise");
  nodes.push(mul(expLogsP, scaledNoise, expNoise));
  const zPPreMask = uniqueName("z_p_pre_mask");
  nodes.push(add(m_p, expNoise, zPPreMask));
  const zP = uniqueName("z_p");
  nodes.push(mul(zPPreMask, x_mask, zP));
  const z = buildResidualCouplingBlock(
    nodes,
    initializers,
    weights,
    config,
    zP,
    x_mask,
    g,
    true,
    // reverse
    addWeight,
    addConstant,
    addInt64Const,
    addScalar
  );
  const zMasked = uniqueName("z_masked");
  nodes.push(mul(z, x_mask, zMasked));
  const audio = buildHiFiGANDecoder(nodes, initializers, weights, config, zMasked, useF0 ? "nsff0" : null, g, useF0, addWeight, addConstant, addInt64Const, addScalar);
  outputs.push(valueInfo("audio", OnnxDataType.FLOAT, ["batch", 1, "audio_len"]));
  nodes.push(node("Identity", [audio], ["audio"]));
  const srConst = addInt64Const("sr_const", [config.sr], [1]);
  nodes.push(node("Identity", [srConst], ["sr"]));
  outputs.push(valueInfo("sr", OnnxDataType.INT64, [1]));
  return {
    name: "RVC_Synthesizer",
    nodes,
    inputs,
    outputs,
    initializers
  };
}
function buildTextEncoder(nodes, initializers, weights, config, useF0, phoneLen, addWeight, addConstant, addInt64Const, addScalar, addFloatConst) {
  const prefix = "enc_p.";
  const embPhoneWeight = addWeight(`${prefix}emb_phone.weight`);
  const embPhoneBias = addWeight(`${prefix}emb_phone.bias`);
  const phoneEmbedded = uniqueName("phone_embedded");
  nodes.push(...linearNodes("phone", embPhoneWeight, embPhoneBias, phoneEmbedded));
  let x2 = phoneEmbedded;
  if (useF0 && weights.has(`${prefix}emb_pitch.weight`)) {
    const embPitchWeight = addWeight(`${prefix}emb_pitch.weight`);
    const pitchEmbedded = uniqueName("pitch_embedded");
    nodes.push(gather(embPitchWeight, "pitch", pitchEmbedded, 0));
    const xWithPitch = uniqueName("x_with_pitch");
    nodes.push(add(x2, pitchEmbedded, xWithPitch));
    x2 = xWithPitch;
  }
  const scale = addScalar("enc_scale", Math.sqrt(config.hiddenChannels));
  const xScaled = uniqueName("x_scaled");
  nodes.push(mul(x2, scale, xScaled));
  const xActivated = uniqueName("x_activated");
  nodes.push(leakyRelu(xScaled, xActivated, 0.1));
  const xTransposed = uniqueName("x_transposed");
  nodes.push(transpose(xActivated, xTransposed, [0, 2, 1]));
  const phoneShape = uniqueName("phone_shape");
  nodes.push(shape("phone", phoneShape));
  const dimOneIdx = addInt64Const("dim_one_idx", [1], [1]);
  const phoneLenDynamic = uniqueName("phone_len_dynamic");
  nodes.push(gather(phoneShape, dimOneIdx, phoneLenDynamic, 0));
  const x_mask = uniqueName("x_mask");
  buildSequenceMask(nodes, initializers, "phone_lengths", phoneLenDynamic, x_mask, addInt64Const);
  let xMasked = uniqueName("x_masked");
  nodes.push(mul(xTransposed, x_mask, xMasked));
  xMasked = buildTransformerEncoder(nodes, initializers, weights, config, xMasked, x_mask, `${prefix}encoder.`, phoneLen, addWeight, addConstant, addInt64Const, addScalar, addFloatConst);
  const projWeight = addWeight(`${prefix}proj.weight`);
  const projBias = addWeight(`${prefix}proj.bias`);
  const stats = uniqueName("stats");
  nodes.push(conv1d(xMasked, projWeight, projBias, stats, 1));
  const statsMasked = uniqueName("stats_masked");
  nodes.push(mul(stats, x_mask, statsMasked));
  const splitSizes = addInt64Const(uniqueName("stats_split_sizes"), [config.interChannels, config.interChannels], [2]);
  const m_p = uniqueName("m_p");
  const logs_p = uniqueName("logs_p");
  nodes.push(splitWithSizes(statsMasked, splitSizes, [m_p, logs_p], 1));
  return { m_p, logs_p, x_mask };
}
function buildTransformerEncoder(nodes, initializers, weights, config, input, mask, prefix, phoneLen, addWeight, addConstant, addInt64Const, addScalar, addFloatConst) {
  let x2 = input;
  const maskUnsqueeze2Axes = addInt64Const(uniqueName("mask_unsqueeze2_axes"), [3], [1]);
  const maskUnsqueeze2 = uniqueName("mask_unsqueeze2");
  nodes.push(unsqueeze(mask, maskUnsqueeze2Axes, maskUnsqueeze2));
  const maskUnsqueezeMinus1Axes = addInt64Const(uniqueName("mask_unsqueeze_m1_axes"), [2], [1]);
  const maskUnsqueezeMinus1 = uniqueName("mask_unsqueeze_minus1");
  nodes.push(unsqueeze(mask, maskUnsqueezeMinus1Axes, maskUnsqueezeMinus1));
  const attnMask = uniqueName("attn_mask");
  nodes.push(mul(maskUnsqueeze2, maskUnsqueezeMinus1, attnMask));
  for (let i2 = 0; i2 < config.nLayers; i2++) {
    const layerPrefix = `${prefix}`;
    const attnOut = buildMultiHeadAttention(
      nodes,
      initializers,
      weights,
      config,
      x2,
      x2,
      attnMask,
      // Use 2D attention mask
      `${layerPrefix}attn_layers.${i2}.`,
      phoneLen,
      addWeight,
      addConstant,
      addInt64Const,
      addScalar,
      addFloatConst
    );
    const xResidual1 = uniqueName("x_residual1");
    nodes.push(add(x2, attnOut, xResidual1));
    const normWeight1 = addWeight(`${layerPrefix}norm_layers_1.${i2}.gamma`);
    const normBias1 = addWeight(`${layerPrefix}norm_layers_1.${i2}.beta`);
    const xNorm1 = uniqueName("x_norm1");
    const xT1 = uniqueName("x_transpose1");
    nodes.push(transpose(xResidual1, xT1, [0, 2, 1]));
    const xLN1 = uniqueName("x_ln1");
    nodes.push(layerNorm(xT1, normWeight1, normBias1, xLN1, -1, 1e-5));
    nodes.push(transpose(xLN1, xNorm1, [0, 2, 1]));
    const ffnOut = buildFFN(nodes, initializers, weights, config, xNorm1, mask, `${layerPrefix}ffn_layers.${i2}.`, addWeight, addConstant, addInt64Const, addScalar);
    const xResidual2 = uniqueName("x_residual2");
    nodes.push(add(xNorm1, ffnOut, xResidual2));
    const normWeight2 = addWeight(`${layerPrefix}norm_layers_2.${i2}.gamma`);
    const normBias2 = addWeight(`${layerPrefix}norm_layers_2.${i2}.beta`);
    const xT2 = uniqueName("x_transpose2");
    nodes.push(transpose(xResidual2, xT2, [0, 2, 1]));
    const xLN2 = uniqueName("x_ln2");
    nodes.push(layerNorm(xT2, normWeight2, normBias2, xLN2, -1, 1e-5));
    const xNorm2 = uniqueName("x_norm2");
    nodes.push(transpose(xLN2, xNorm2, [0, 2, 1]));
    x2 = xNorm2;
  }
  const xFinal = uniqueName("x_enc_final");
  nodes.push(mul(x2, mask, xFinal));
  return xFinal;
}
function buildGetRelativeEmbeddings(nodes, initializers, embeddings, windowSize, timeDim, outputName, addInt64Const, addFloatConst) {
  const oneConst = addInt64Const(uniqueName("rel_one"), [1], [1]);
  const twoConst = addInt64Const(uniqueName("rel_two"), [2], [1]);
  const zeroConst = addInt64Const(uniqueName("rel_zero"), [0], [1]);
  const windowPlus1 = addInt64Const(uniqueName("rel_window_plus_1"), [windowSize + 1], [1]);
  const lengthMinusWindowPlus1 = uniqueName("rel_len_minus_wp1");
  nodes.push(sub(timeDim, windowPlus1, lengthMinusWindowPlus1));
  const padLength = uniqueName("rel_pad_length");
  nodes.push(node("Max", [lengthMinusWindowPlus1, zeroConst], [padLength]));
  const windowPlus1MinusLength = uniqueName("rel_wp1_minus_len");
  nodes.push(sub(windowPlus1, timeDim, windowPlus1MinusLength));
  const start = uniqueName("rel_start");
  nodes.push(node("Max", [windowPlus1MinusLength, zeroConst], [start]));
  const twoTimesLength = uniqueName("rel_two_times_len");
  nodes.push(mul(twoConst, timeDim, twoTimesLength));
  const startPlusTwoLen = uniqueName("rel_start_plus_two_len");
  nodes.push(add(start, twoTimesLength, startPlusTwoLen));
  const end = uniqueName("rel_end");
  nodes.push(sub(startPlusTwoLen, oneConst, end));
  const padsShape = uniqueName("rel_pads_shape");
  nodes.push(concat([zeroConst, padLength, zeroConst, zeroConst, padLength, zeroConst], padsShape, 0));
  const padValue = addFloatConst(uniqueName("rel_pad_value"), 0);
  const paddedEmb = uniqueName("rel_emb_padded");
  nodes.push(pad(embeddings, padsShape, paddedEmb, "constant", padValue));
  const axesConst = addInt64Const(uniqueName("rel_axes"), [1], [1]);
  const stepsConst = addInt64Const(uniqueName("rel_steps"), [1], [1]);
  nodes.push(slice(paddedEmb, start, end, axesConst, stepsConst, outputName));
  return outputName;
}
function buildMatmulWithRelativeKeys(nodes, query, relEmb, outputName, addInt64Const) {
  const unsqueezeAxes = addInt64Const(uniqueName("rel_unsqueeze_axes"), [0], [1]);
  const relEmbUnsqueezed = uniqueName("rel_emb_unsqueezed");
  nodes.push(unsqueeze(relEmb, unsqueezeAxes, relEmbUnsqueezed));
  const relEmbT = uniqueName("rel_emb_transposed");
  nodes.push(transpose(relEmbUnsqueezed, relEmbT, [0, 1, 3, 2]));
  nodes.push(matmul(query, relEmbT, outputName));
  return outputName;
}
function buildMatmulWithRelativeValues(nodes, relWeights, relEmb, outputName, addInt64Const) {
  const unsqueezeAxes = addInt64Const(uniqueName("relv_unsqueeze_axes"), [0], [1]);
  const relEmbUnsqueezed = uniqueName("relv_emb_unsqueezed");
  nodes.push(unsqueeze(relEmb, unsqueezeAxes, relEmbUnsqueezed));
  nodes.push(matmul(relWeights, relEmbUnsqueezed, outputName));
  return outputName;
}
function buildRelativeToAbsolutePosition(nodes, relLogits, batchDim, headsDim, outputName, addInt64Const, addFloatConst) {
  const inputShape = uniqueName("r2a_input_shape");
  nodes.push(shape(relLogits, inputShape));
  const dim2Idx = addInt64Const(uniqueName("r2a_dim2_idx"), [2], [1]);
  const lengthDim = uniqueName("r2a_length");
  nodes.push(gather(inputShape, dim2Idx, lengthDim, 0));
  const oneConst = addInt64Const(uniqueName("r2a_one"), [1], [1]);
  const twoConst = addInt64Const(uniqueName("r2a_two"), [2], [1]);
  const lengthPlus1 = uniqueName("r2a_len_plus_1");
  nodes.push(add(lengthDim, oneConst, lengthPlus1));
  const lengthMinus1 = uniqueName("r2a_len_minus_1");
  nodes.push(sub(lengthDim, oneConst, lengthMinus1));
  const twoLen = uniqueName("r2a_two_len");
  nodes.push(mul(twoConst, lengthDim, twoLen));
  const twoLenMinus1 = uniqueName("r2a_two_len_minus_1");
  nodes.push(sub(twoLen, oneConst, twoLenMinus1));
  const flatSize = uniqueName("r2a_flat_size");
  nodes.push(mul(lengthDim, twoLen, flatSize));
  const pad1Const = addInt64Const(uniqueName("r2a_pad1"), [0, 0, 0, 0, 0, 0, 0, 1], [8]);
  const padValue1 = addFloatConst(uniqueName("r2a_pad_val1"), 0);
  const padded1 = uniqueName("r2a_padded1");
  nodes.push(pad(relLogits, pad1Const, padded1, "constant", padValue1));
  const flatShape = uniqueName("r2a_flat_shape");
  nodes.push(concat([batchDim, headsDim, flatSize], flatShape, 0));
  const flattened = uniqueName("r2a_flattened");
  nodes.push(reshape(padded1, flatShape, flattened));
  const zeroConst = addInt64Const(uniqueName("r2a_zero"), [0], [1]);
  const pad2Shape = uniqueName("r2a_pad2_shape");
  nodes.push(concat([zeroConst, zeroConst, zeroConst, zeroConst, zeroConst, lengthMinus1], pad2Shape, 0));
  const padValue2 = addFloatConst(uniqueName("r2a_pad_val2"), 0);
  const padded2 = uniqueName("r2a_padded2");
  nodes.push(pad(flattened, pad2Shape, padded2, "constant", padValue2));
  const viewShape = uniqueName("r2a_view_shape");
  nodes.push(concat([batchDim, headsDim, lengthPlus1, twoLenMinus1], viewShape, 0));
  const reshaped = uniqueName("r2a_reshaped");
  nodes.push(reshape(padded2, viewShape, reshaped));
  const startDim2 = addInt64Const(uniqueName("r2a_start_dim2"), [0], [1]);
  const axesDim2 = addInt64Const(uniqueName("r2a_axes_dim2"), [2], [1]);
  const stepsDim2 = addInt64Const(uniqueName("r2a_steps_dim2"), [1], [1]);
  const sliced1 = uniqueName("r2a_sliced1");
  nodes.push(slice(reshaped, startDim2, lengthDim, axesDim2, stepsDim2, sliced1));
  const axesDim3 = addInt64Const(uniqueName("r2a_axes_dim3"), [3], [1]);
  const stepsDim3 = addInt64Const(uniqueName("r2a_steps_dim3"), [1], [1]);
  nodes.push(slice(sliced1, lengthMinus1, twoLenMinus1, axesDim3, stepsDim3, outputName));
  return outputName;
}
function buildAbsoluteToRelativePosition(nodes, absWeights, batchDim, headsDim, outputName, addInt64Const, addFloatConst) {
  const inputShape = uniqueName("a2r_input_shape");
  nodes.push(shape(absWeights, inputShape));
  const dim2Idx = addInt64Const(uniqueName("a2r_dim2_idx"), [2], [1]);
  const lengthDim = uniqueName("a2r_length");
  nodes.push(gather(inputShape, dim2Idx, lengthDim, 0));
  const oneConst = addInt64Const(uniqueName("a2r_one"), [1], [1]);
  const twoConst = addInt64Const(uniqueName("a2r_two"), [2], [1]);
  const zeroConst = addInt64Const(uniqueName("a2r_zero"), [0], [1]);
  const lengthMinus1 = uniqueName("a2r_len_minus_1");
  nodes.push(sub(lengthDim, oneConst, lengthMinus1));
  const twoLen = uniqueName("a2r_two_len");
  nodes.push(mul(twoConst, lengthDim, twoLen));
  const lengthSquared = uniqueName("a2r_len_squared");
  nodes.push(mul(lengthDim, lengthDim, lengthSquared));
  const lenTimesLenMinus1 = uniqueName("a2r_len_times_len_minus_1");
  nodes.push(mul(lengthDim, lengthMinus1, lenTimesLenMinus1));
  const flatSize = uniqueName("a2r_flat_size");
  nodes.push(add(lengthSquared, lenTimesLenMinus1, flatSize));
  const pad1Shape = uniqueName("a2r_pad1_shape");
  nodes.push(concat([zeroConst, zeroConst, zeroConst, zeroConst, zeroConst, zeroConst, zeroConst, lengthMinus1], pad1Shape, 0));
  const padValue1 = addFloatConst(uniqueName("a2r_pad_val1"), 0);
  const padded1 = uniqueName("a2r_padded1");
  nodes.push(pad(absWeights, pad1Shape, padded1, "constant", padValue1));
  const flatShape = uniqueName("a2r_flat_shape");
  nodes.push(concat([batchDim, headsDim, flatSize], flatShape, 0));
  const flattened = uniqueName("a2r_flattened");
  nodes.push(reshape(padded1, flatShape, flattened));
  const pad2Shape = uniqueName("a2r_pad2_shape");
  nodes.push(concat([zeroConst, zeroConst, lengthDim, zeroConst, zeroConst, zeroConst], pad2Shape, 0));
  const padValue2 = addFloatConst(uniqueName("a2r_pad_val2"), 0);
  const padded2 = uniqueName("a2r_padded2");
  nodes.push(pad(flattened, pad2Shape, padded2, "constant", padValue2));
  const viewShape = uniqueName("a2r_view_shape");
  nodes.push(concat([batchDim, headsDim, lengthDim, twoLen], viewShape, 0));
  const reshaped = uniqueName("a2r_reshaped");
  nodes.push(reshape(padded2, viewShape, reshaped));
  const startDim3 = addInt64Const(uniqueName("a2r_start"), [1], [1]);
  const axesDim3 = addInt64Const(uniqueName("a2r_axes"), [3], [1]);
  const stepsDim3 = addInt64Const(uniqueName("a2r_steps"), [1], [1]);
  nodes.push(slice(reshaped, startDim3, twoLen, axesDim3, stepsDim3, outputName));
  return outputName;
}
function buildComputeRelativeScores(nodes, initializers, queryScaled, embRelK, batchDim, headsDim, windowSize, timeDim, outputName, addInt64Const, addFloatConst) {
  const relEmbK = uniqueName("rel_emb_k");
  buildGetRelativeEmbeddings(nodes, initializers, embRelK, windowSize, timeDim, relEmbK, addInt64Const, addFloatConst);
  const relLogits = uniqueName("rel_logits");
  buildMatmulWithRelativeKeys(nodes, queryScaled, relEmbK, relLogits, addInt64Const);
  buildRelativeToAbsolutePosition(nodes, relLogits, batchDim, headsDim, outputName, addInt64Const, addFloatConst);
  return outputName;
}
function buildApplyRelativeValues(nodes, initializers, pAttn, embRelV, batchDim, headsDim, windowSize, timeDim, outputName, addInt64Const, addFloatConst) {
  const relWeights = uniqueName("rel_weights");
  buildAbsoluteToRelativePosition(nodes, pAttn, batchDim, headsDim, relWeights, addInt64Const, addFloatConst);
  const relEmbV = uniqueName("rel_emb_v");
  buildGetRelativeEmbeddings(nodes, initializers, embRelV, windowSize, timeDim, relEmbV, addInt64Const, addFloatConst);
  buildMatmulWithRelativeValues(nodes, relWeights, relEmbV, outputName, addInt64Const);
  return outputName;
}
function buildMultiHeadAttention(nodes, initializers, weights, config, query, key, mask, prefix, phoneLen, addWeight, addConstant, addInt64Const, addScalar, addFloatConst) {
  const nHeads = config.nHeads;
  const channels = config.hiddenChannels;
  const kChannels = channels / nHeads;
  const hasRelativePos = weights.has(`${prefix}emb_rel_k`);
  let embRelK = null;
  let embRelV = null;
  let windowSize = 0;
  if (hasRelativePos) {
    embRelK = addWeight(`${prefix}emb_rel_k`);
    embRelV = addWeight(`${prefix}emb_rel_v`);
    const embShape = weights.get(`${prefix}emb_rel_k`).shape;
    windowSize = Math.floor((embShape[1] - 1) / 2);
  }
  const convQWeight = addWeight(`${prefix}conv_q.weight`);
  const convQBias = addWeight(`${prefix}conv_q.bias`);
  const convKWeight = addWeight(`${prefix}conv_k.weight`);
  const convKBias = addWeight(`${prefix}conv_k.bias`);
  const convVWeight = addWeight(`${prefix}conv_v.weight`);
  const convVBias = addWeight(`${prefix}conv_v.bias`);
  const convOWeight = addWeight(`${prefix}conv_o.weight`);
  const convOBias = addWeight(`${prefix}conv_o.bias`);
  const qProj = uniqueName("q_proj");
  const kProj = uniqueName("k_proj");
  const vProj = uniqueName("v_proj");
  nodes.push(conv1d(query, convQWeight, convQBias, qProj, 1));
  nodes.push(conv1d(key, convKWeight, convKBias, kProj, 1));
  nodes.push(conv1d(key, convVWeight, convVBias, vProj, 1));
  const qShape = uniqueName("q_shape");
  nodes.push(shape(qProj, qShape));
  const batchIdx = addInt64Const(uniqueName("batch_idx"), [0], [1]);
  const timeIdx = addInt64Const(uniqueName("time_idx"), [2], [1]);
  const batchDim = uniqueName("batch_dim");
  const timeDim = uniqueName("time_dim");
  nodes.push(gather(qShape, batchIdx, batchDim, 0));
  nodes.push(gather(qShape, timeIdx, timeDim, 0));
  const nHeadsConst = addInt64Const(uniqueName("n_heads"), [nHeads], [1]);
  const kChannelsConst = addInt64Const(uniqueName("k_channels"), [kChannels], [1]);
  const reshapeShape = uniqueName("reshape_shape");
  nodes.push(concat([batchDim, nHeadsConst, kChannelsConst, timeDim], reshapeShape, 0));
  const qReshaped = uniqueName("q_reshaped");
  nodes.push(reshape(qProj, reshapeShape, qReshaped));
  const qHeads = uniqueName("q_heads");
  nodes.push(transpose(qReshaped, qHeads, [0, 1, 3, 2]));
  const kReshaped = uniqueName("k_reshaped");
  nodes.push(reshape(kProj, reshapeShape, kReshaped));
  const kHeads = uniqueName("k_heads");
  nodes.push(transpose(kReshaped, kHeads, [0, 1, 3, 2]));
  const vReshaped = uniqueName("v_reshaped");
  nodes.push(reshape(vProj, reshapeShape, vReshaped));
  const vHeads = uniqueName("v_heads");
  nodes.push(transpose(vReshaped, vHeads, [0, 1, 3, 2]));
  const scaleFactor = addScalar(uniqueName("attn_scale"), 1 / Math.sqrt(kChannels));
  const qScaled = uniqueName("q_scaled");
  nodes.push(mul(qHeads, scaleFactor, qScaled));
  const kT = uniqueName("k_transposed");
  nodes.push(transpose(kHeads, kT, [0, 1, 3, 2]));
  let scoresWithRelative = uniqueName("attn_scores");
  nodes.push(matmul(qScaled, kT, scoresWithRelative));
  if (hasRelativePos && embRelK) {
    const relBatchDim = uniqueName("rel_batch_dim");
    const relHeadsDim = uniqueName("rel_heads_dim");
    const headsIdx = addInt64Const(uniqueName("heads_idx"), [1], [1]);
    nodes.push(gather(qShape, batchIdx, relBatchDim, 0));
    nodes.push(gather(qShape, headsIdx, relHeadsDim, 0));
    const relScores = uniqueName("rel_scores");
    buildComputeRelativeScores(nodes, initializers, qScaled, embRelK, relBatchDim, nHeadsConst, windowSize, timeDim, relScores, addInt64Const, addFloatConst);
    const scoresWithRel = uniqueName("scores_with_rel");
    nodes.push(add(scoresWithRelative, relScores, scoresWithRel));
    scoresWithRelative = scoresWithRel;
  }
  const zeroConst = addScalar(uniqueName("zero"), 0);
  const maskIsZero = uniqueName("mask_is_zero");
  nodes.push(node("Equal", [mask, zeroConst], [maskIsZero]));
  const negInf = addScalar(uniqueName("neg_inf"), -1e4);
  const scoresMasked = uniqueName("scores_masked");
  nodes.push(where(maskIsZero, negInf, scoresWithRelative, scoresMasked));
  const attnWeights = uniqueName("attn_weights");
  nodes.push(softmax(scoresMasked, attnWeights, -1));
  let attnOutput = uniqueName("attn_out");
  nodes.push(matmul(attnWeights, vHeads, attnOutput));
  if (hasRelativePos && embRelV) {
    const relValues = uniqueName("rel_values");
    buildApplyRelativeValues(nodes, initializers, attnWeights, embRelV, batchDim, nHeadsConst, windowSize, timeDim, relValues, addInt64Const, addFloatConst);
    const attnWithRel = uniqueName("attn_with_rel");
    nodes.push(add(attnOutput, relValues, attnWithRel));
    attnOutput = attnWithRel;
  }
  const attnOutT = uniqueName("attn_out_transposed");
  nodes.push(transpose(attnOutput, attnOutT, [0, 1, 3, 2]));
  const channelsConst = addInt64Const(uniqueName("channels"), [channels], [1]);
  const outShape = uniqueName("out_shape");
  nodes.push(concat([batchDim, channelsConst, timeDim], outShape, 0));
  const attnOutReshaped = uniqueName("attn_out_reshaped");
  nodes.push(reshape(attnOutT, outShape, attnOutReshaped));
  const output = uniqueName("mha_output");
  nodes.push(conv1d(attnOutReshaped, convOWeight, convOBias, output, 1));
  return output;
}
function buildFFN(nodes, initializers, weights, config, input, mask, prefix, addWeight, _addConstant, _addInt64Const, _addScalar) {
  const conv1Weight = addWeight(`${prefix}conv_1.weight`);
  const conv1Bias = addWeight(`${prefix}conv_1.bias`);
  const conv2Weight = addWeight(`${prefix}conv_2.weight`);
  const conv2Bias = addWeight(`${prefix}conv_2.bias`);
  const kernelSize = config.filterChannels ? config.kernelSize : 3;
  const padding = Math.floor((kernelSize - 1) / 2);
  const xMasked1 = uniqueName("ffn_x_masked1");
  nodes.push(mul(input, mask, xMasked1));
  const h = uniqueName("ffn_h");
  nodes.push(conv1d(xMasked1, conv1Weight, conv1Bias, h, kernelSize, 1, padding));
  const hAct = uniqueName("ffn_h_act");
  nodes.push(relu(h, hAct));
  const hMasked = uniqueName("ffn_h_masked");
  nodes.push(mul(hAct, mask, hMasked));
  const output = uniqueName("ffn_output");
  nodes.push(conv1d(hMasked, conv2Weight, conv2Bias, output, kernelSize, 1, padding));
  const outputMasked = uniqueName("ffn_output_masked");
  nodes.push(mul(output, mask, outputMasked));
  return outputMasked;
}
function buildResidualCouplingBlock(nodes, initializers, weights, config, input, mask, g, reverse, addWeight, addConstant, addInt64Const, addScalar) {
  let x2 = input;
  const nFlows = 4;
  const reversedIndices = Array.from({ length: config.interChannels }, (_, i2) => config.interChannels - 1 - i2);
  const flipIndicesName = addInt64Const(uniqueName("flip_indices"), reversedIndices, [config.interChannels]);
  if (!reverse) {
    for (let i2 = 0; i2 < nFlows; i2++) {
      const couplingPrefix = `flow.flows.${i2 * 2}.`;
      x2 = buildResidualCouplingLayer(
        nodes,
        initializers,
        weights,
        config,
        x2,
        mask,
        g,
        false,
        // forward
        couplingPrefix,
        addWeight,
        addConstant,
        addInt64Const,
        addScalar
      );
      const xFlipped = uniqueName("x_flipped");
      nodes.push(flip(x2, flipIndicesName, xFlipped, 1));
      x2 = xFlipped;
    }
  } else {
    for (let i2 = nFlows - 1; i2 >= 0; i2--) {
      const xFlipped = uniqueName("x_flipped_rev");
      nodes.push(flip(x2, flipIndicesName, xFlipped, 1));
      x2 = xFlipped;
      const couplingPrefix = `flow.flows.${i2 * 2}.`;
      x2 = buildResidualCouplingLayer(
        nodes,
        initializers,
        weights,
        config,
        x2,
        mask,
        g,
        true,
        // reverse
        couplingPrefix,
        addWeight,
        addConstant,
        addInt64Const,
        addScalar
      );
    }
  }
  return x2;
}
function buildResidualCouplingLayer(nodes, initializers, weights, config, input, mask, g, reverse, prefix, addWeight, addConstant, addInt64Const, _addScalar) {
  const channels = config.interChannels;
  const halfChannels = channels / 2;
  const hiddenChannels = config.hiddenChannels;
  const splitSizes = addInt64Const(uniqueName("split_sizes"), [halfChannels, halfChannels], [2]);
  const x0 = uniqueName("x0");
  const x1 = uniqueName("x1");
  nodes.push(splitWithSizes(input, splitSizes, [x0, x1], 1));
  const preWeight = addWeight(`${prefix}pre.weight`);
  const preBias = addWeight(`${prefix}pre.bias`);
  const hPre = uniqueName("h_pre");
  nodes.push(conv1d(x0, preWeight, preBias, hPre, 1));
  const hPreMasked = uniqueName("h_pre_masked");
  nodes.push(mul(hPre, mask, hPreMasked));
  let waveNetLayers = 0;
  for (let i2 = 0; i2 < 20; i2++) {
    const hasLayer = weights.has(`${prefix}enc.in_layers.${i2}.bias`) || weights.has(`${prefix}enc.in_layers.${i2}.weight`) || hasWeightNorm(weights, `${prefix}enc.in_layers.${i2}`);
    if (hasLayer) {
      waveNetLayers = i2 + 1;
    } else {
      break;
    }
  }
  if (waveNetLayers === 0)
    waveNetLayers = 4;
  let waveNetKernelSize = 5;
  const wnKeys = getWeightNormKeys(weights, `${prefix}enc.in_layers.0`);
  if (wnKeys) {
    const weightV = weights.get(wnKeys.weightV);
    if (weightV && weightV.shape.length >= 3) {
      waveNetKernelSize = weightV.shape[2];
    }
  } else if (weights.has(`${prefix}enc.in_layers.0.weight`)) {
    const weight = weights.get(`${prefix}enc.in_layers.0.weight`);
    if (weight && weight.shape.length >= 3) {
      waveNetKernelSize = weight.shape[2];
    }
  }
  const h = buildWaveNet(
    nodes,
    initializers,
    weights,
    hPreMasked,
    mask,
    g,
    `${prefix}enc.`,
    hiddenChannels,
    waveNetKernelSize,
    1,
    // dilationRate - typically 1 for RVC coupling layers
    waveNetLayers,
    addWeight,
    addInt64Const
  );
  const postWeight = addWeight(`${prefix}post.weight`);
  const postBias = addWeight(`${prefix}post.bias`);
  const statsRaw = uniqueName("stats_raw");
  nodes.push(conv1d(h, postWeight, postBias, statsRaw, 1));
  const stats = uniqueName("stats");
  nodes.push(mul(statsRaw, mask, stats));
  const m = stats;
  let xOut;
  if (!reverse) {
    const x1Masked = uniqueName("x1_masked");
    nodes.push(mul(x1, mask, x1Masked));
    const x1New = uniqueName("x1_new");
    nodes.push(add(m, x1Masked, x1New));
    xOut = uniqueName("x_coupled");
    nodes.push(concat([x0, x1New], xOut, 1));
  } else {
    const x1SubM = uniqueName("x1_sub_m");
    nodes.push(sub(x1, m, x1SubM));
    const x1New = uniqueName("x1_new");
    nodes.push(mul(x1SubM, mask, x1New));
    xOut = uniqueName("x_coupled");
    nodes.push(concat([x0, x1New], xOut, 1));
  }
  return xOut;
}
function buildHiFiGANDecoder(nodes, initializers, weights, config, input, f0Input, g, useF0, addWeight, addConstant, addInt64Const, addScalar) {
  const prefix = "dec.";
  const isNSF = useF0 && weights.has(`${prefix}m_source.l_linear.weight`);
  if (isNSF && f0Input) {
    return buildGeneratorNSF(nodes, initializers, weights, config, input, f0Input, g, prefix, addWeight, addConstant, addInt64Const, addScalar);
  }
  const convPreWeight = addWeight(`${prefix}conv_pre.weight`);
  const convPreBias = addWeight(`${prefix}conv_pre.bias`);
  let x2 = uniqueName("dec_x");
  nodes.push(conv1d(input, convPreWeight, convPreBias, x2, 7, 1, 3));
  if (weights.has(`${prefix}cond.weight`)) {
    const condWeight = addWeight(`${prefix}cond.weight`);
    const condBias = weights.has(`${prefix}cond.bias`) ? addWeight(`${prefix}cond.bias`) : null;
    const gCond = uniqueName("g_cond");
    nodes.push(conv1d(g, condWeight, condBias, gCond, 1));
    const xCond = uniqueName("x_cond");
    nodes.push(add(x2, gCond, xCond));
    x2 = xCond;
  }
  const numUpsamples = config.upsampleRates.length;
  const numKernels = config.resblockKernelSizes.length;
  for (let i2 = 0; i2 < numUpsamples; i2++) {
    const xAct = uniqueName("dec_x_act");
    nodes.push(leakyRelu(x2, xAct, 0.1));
    const upsPrefix = `${prefix}ups.${i2}`;
    const wnKeysUps = getWeightNormKeys(weights, upsPrefix);
    let upWeight;
    if (wnKeysUps) {
      upWeight = uniqueName(`ups_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysUps.weightG, wnKeysUps.weightV, upWeight);
    } else {
      upWeight = addWeight(`${upsPrefix}.weight`);
    }
    const upBias = weights.has(`${prefix}ups.${i2}.bias`) ? addWeight(`${prefix}ups.${i2}.bias`) : null;
    const rate = config.upsampleRates[i2];
    const kernelSize = config.upsampleKernelSizes[i2];
    const padding = rate % 2 === 0 ? Math.floor((kernelSize - rate) / 2) : Math.floor(rate / 2) + rate % 2;
    const outputPadding = rate % 2;
    const xUp = uniqueName("dec_x_up");
    nodes.push(convTranspose1d(xAct, upWeight, upBias, xUp, kernelSize, rate, padding, outputPadding));
    let xs = null;
    for (let j = 0; j < numKernels; j++) {
      const resIdx = i2 * numKernels + j;
      const resOut = buildResBlock(
        nodes,
        initializers,
        weights,
        config,
        xUp,
        // All resblocks take the same upsampled input
        `${prefix}resblocks.${resIdx}.`,
        j,
        addWeight,
        addConstant,
        addInt64Const,
        addScalar
      );
      if (xs === null) {
        xs = resOut;
      } else {
        const xsNew = uniqueName("xs_acc");
        nodes.push(add(xs, resOut, xsNew));
        xs = xsNew;
      }
    }
    const numKernelsScalar = addScalar(uniqueName("num_kernels_inv"), 1 / numKernels);
    x2 = uniqueName("dec_x_avg");
    nodes.push(mul(xs, numKernelsScalar, x2));
  }
  const xActFinal = uniqueName("dec_x_act_final");
  nodes.push(leakyRelu(x2, xActFinal, 0.1));
  const convPostWeight = addWeight(`${prefix}conv_post.weight`);
  const audio = uniqueName("audio_raw");
  nodes.push(conv1d(xActFinal, convPostWeight, null, audio, 7, 1, 3));
  const audioFinal = uniqueName("audio_final");
  nodes.push(tanh(audio, audioFinal));
  return audioFinal;
}
function buildResBlock(nodes, initializers, weights, config, input, prefix, kernelIdx, addWeight, _addConstant, _addInt64Const, _addScalar) {
  let x2 = input;
  const kernelSize = config.resblockKernelSizes[kernelIdx] || 3;
  const dilations = config.resblockDilationSizes[kernelIdx] || [1, 3, 5];
  for (let i2 = 0; i2 < dilations.length; i2++) {
    const residual = x2;
    const xAct1 = uniqueName("resblock_act1");
    nodes.push(leakyRelu(x2, xAct1, 0.1));
    const conv1Prefix = `${prefix}convs1.${i2}`;
    const wnKeysConv1 = getWeightNormKeys(weights, conv1Prefix);
    let conv1Weight;
    if (wnKeysConv1) {
      conv1Weight = uniqueName(`resblock_conv1_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysConv1.weightG, wnKeysConv1.weightV, conv1Weight);
    } else {
      conv1Weight = addWeight(`${conv1Prefix}.weight`);
    }
    const conv1Bias = weights.has(`${prefix}convs1.${i2}.bias`) ? addWeight(`${prefix}convs1.${i2}.bias`) : null;
    const dilation = dilations[i2];
    const padding = Math.floor((kernelSize * dilation - dilation) / 2);
    const h = uniqueName("resblock_h");
    nodes.push(conv1d(xAct1, conv1Weight, conv1Bias, h, kernelSize, 1, padding, dilation));
    const hAct = uniqueName("resblock_h_act");
    nodes.push(leakyRelu(h, hAct, 0.1));
    const conv2Prefix = `${prefix}convs2.${i2}`;
    const wnKeysConv2 = getWeightNormKeys(weights, conv2Prefix);
    let conv2Weight;
    if (wnKeysConv2) {
      conv2Weight = uniqueName(`resblock_conv2_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysConv2.weightG, wnKeysConv2.weightV, conv2Weight);
    } else {
      conv2Weight = addWeight(`${conv2Prefix}.weight`);
    }
    const conv2Bias = weights.has(`${prefix}convs2.${i2}.bias`) ? addWeight(`${prefix}convs2.${i2}.bias`) : null;
    const hConv = uniqueName("resblock_h_conv");
    const padding2 = Math.floor((kernelSize - 1) / 2);
    nodes.push(conv1d(hAct, conv2Weight, conv2Bias, hConv, kernelSize, 1, padding2, 1));
    const xNew = uniqueName("resblock_x_new");
    nodes.push(add(hConv, residual, xNew));
    x2 = xNew;
  }
  return x2;
}
function buildSineGenerator(nodes, initializers, f0, upsamplingFactor, samplingRate, sineAmplitude = 0.1, noiseStddev = 3e-3, voicedThreshold = 0, addScalar, addInt64Const) {
  const voicedThresholdConst = addScalar(uniqueName("voiced_threshold"), voicedThreshold);
  const voicedBool = uniqueName("voiced_bool");
  nodes.push(node("Greater", [f0, voicedThresholdConst], [voicedBool]));
  const voicedMaskF32 = uniqueName("voiced_mask_f32");
  nodes.push(cast(voicedBool, voicedMaskF32, OnnxDataType.FLOAT));
  const f0Expanded = uniqueName("f0_expanded");
  const unsqueezeAxesNeg1 = addInt64Const(uniqueName("unsqueeze_neg1"), [-1], [1]);
  nodes.push(unsqueeze(f0, unsqueezeAxesNeg1, f0Expanded));
  const oneConstInt = addInt64Const(uniqueName("one_int"), [1], []);
  const upFactorPlusOne = addInt64Const(uniqueName("up_factor_plus_one"), [upsamplingFactor + 1], []);
  const upsamplingGrid = uniqueName("upsampling_grid");
  nodes.push(range(oneConstInt, upFactorPlusOne, oneConstInt, upsamplingGrid));
  const upsamplingGridF32 = uniqueName("upsampling_grid_f32");
  nodes.push(cast(upsamplingGrid, upsamplingGridF32, OnnxDataType.FLOAT));
  const srConst = addScalar(uniqueName("sampling_rate"), samplingRate);
  const f0Normalized = uniqueName("f0_normalized");
  nodes.push(div(f0Expanded, srConst, f0Normalized));
  const phaseIncrementsRaw = uniqueName("phase_increments_raw");
  nodes.push(mul(f0Normalized, upsamplingGridF32, phaseIncrementsRaw));
  const sliceStart5a = addInt64Const(uniqueName("slice_start_5a"), [0, 0, upsamplingFactor - 1], [3]);
  const sliceEnd5a = addInt64Const(uniqueName("slice_end_5a"), [2147483647, -1, 2147483647], [3]);
  const sliceAxes5a = addInt64Const(uniqueName("slice_axes_5a"), [0, 1, 2], [3]);
  const sliceSteps5a = addInt64Const(uniqueName("slice_steps_5a"), [1, 1, 1], [3]);
  const phaseLastCol = uniqueName("phase_last_col");
  nodes.push(slice(phaseIncrementsRaw, sliceStart5a, sliceEnd5a, sliceAxes5a, sliceSteps5a, phaseLastCol));
  const halfConst = addScalar(uniqueName("half"), 0.5);
  const oneConstF32 = addScalar(uniqueName("one_f32"), 1);
  const phasePlusHalf = uniqueName("phase_plus_half");
  nodes.push(add(phaseLastCol, halfConst, phasePlusHalf));
  const phaseModOne = uniqueName("phase_mod_one");
  nodes.push(node("Mod", [phasePlusHalf, oneConstF32], [phaseModOne], [
    { name: "fmod", type: "INT", intValue: 1n }
  ]));
  const phaseRemainder = uniqueName("phase_remainder");
  nodes.push(sub(phaseModOne, halfConst, phaseRemainder));
  const cumulativePhaseRaw = uniqueName("cumulative_phase_raw");
  nodes.push(node("CumSum", [phaseRemainder, addInt64Const(uniqueName("cumsum_axis"), [1], [])], [cumulativePhaseRaw]));
  const cumulativePhase = uniqueName("cumulative_phase");
  nodes.push(node("Mod", [cumulativePhaseRaw, oneConstF32], [cumulativePhase], [
    { name: "fmod", type: "INT", intValue: 1n }
  ]));
  const padConst = addInt64Const(uniqueName("pad_const"), [0, 1, 0, 0, 0, 0], [6]);
  const zeroConstF32 = addScalar(uniqueName("zero_f32"), 0);
  const cumulativePhasePadded = uniqueName("cumulative_phase_padded");
  nodes.push(node("Pad", [cumulativePhase, padConst, zeroConstF32], [cumulativePhasePadded]));
  const phaseIncrements = uniqueName("phase_increments");
  nodes.push(add(phaseIncrementsRaw, cumulativePhasePadded, phaseIncrements));
  const batchIdxSine = addInt64Const(uniqueName("batch_idx_sine"), [0], [1]);
  const phaseShape = uniqueName("phase_shape");
  nodes.push(shape(phaseIncrements, phaseShape));
  const batchDimPhase = uniqueName("batch_dim_phase");
  nodes.push(gather(phaseShape, batchIdxSine, batchDimPhase, 0));
  const negOneConst = addInt64Const(uniqueName("neg_one"), [-1], [1]);
  const oneConstDim = addInt64Const(uniqueName("one_dim"), [1], [1]);
  const reshapePhaseShape = uniqueName("reshape_phase_shape");
  nodes.push(concat([batchDimPhase, negOneConst, oneConstDim], reshapePhaseShape, 0));
  const phaseIncrementsFlat = uniqueName("phase_increments_flat");
  nodes.push(reshape(phaseIncrements, reshapePhaseShape, phaseIncrementsFlat));
  const twoPi = addScalar(uniqueName("two_pi"), 2 * Math.PI);
  const phaseRadians = uniqueName("phase_radians");
  nodes.push(mul(phaseIncrementsFlat, twoPi, phaseRadians));
  const sineRaw = uniqueName("sine_raw");
  nodes.push(sin(phaseRadians, sineRaw));
  const sineAmpConst = addScalar(uniqueName("sine_amplitude"), sineAmplitude);
  const sineScaled = uniqueName("sine_scaled");
  nodes.push(mul(sineRaw, sineAmpConst, sineScaled));
  const voicedMaskExpanded = uniqueName("voiced_mask_expanded");
  nodes.push(unsqueeze(voicedMaskF32, unsqueezeAxesNeg1, voicedMaskExpanded));
  const voicedMaskT = uniqueName("voiced_mask_transposed");
  nodes.push(transpose(voicedMaskExpanded, voicedMaskT, [0, 2, 1]));
  const scalesData = new Float32Array([1, 1, upsamplingFactor]);
  const scalesConst = uniqueName("resize_scales");
  initializers.push(initializer(scalesConst, {
    data: scalesData,
    shape: [3],
    dtype: "float32"
  }));
  const voicedMaskResized = uniqueName("voiced_mask_resized");
  nodes.push(node("Resize", [voicedMaskT, "", scalesConst], [voicedMaskResized], [
    { name: "mode", type: "STRING", stringValue: "nearest" },
    { name: "coordinate_transformation_mode", type: "STRING", stringValue: "asymmetric" },
    { name: "nearest_mode", type: "STRING", stringValue: "floor" }
  ]));
  const voicedMaskUpsampled = uniqueName("voiced_mask_upsampled");
  nodes.push(transpose(voicedMaskResized, voicedMaskUpsampled, [0, 2, 1]));
  const noiseStdConst = addScalar(uniqueName("noise_stddev"), noiseStddev);
  const unvoicedAmp = addScalar(uniqueName("unvoiced_amp"), sineAmplitude / 3);
  const voicedNoiseAmp = uniqueName("voiced_noise_amp");
  nodes.push(mul(voicedMaskUpsampled, noiseStdConst, voicedNoiseAmp));
  const oneMinusVoiced = uniqueName("one_minus_voiced");
  nodes.push(sub(oneConstF32, voicedMaskUpsampled, oneMinusVoiced));
  const unvoicedNoiseAmp = uniqueName("unvoiced_noise_amp");
  nodes.push(mul(oneMinusVoiced, unvoicedAmp, unvoicedNoiseAmp));
  const noiseAmplitude = uniqueName("noise_amplitude");
  nodes.push(add(voicedNoiseAmp, unvoicedNoiseAmp, noiseAmplitude));
  const noiseRandom = uniqueName("noise_random");
  nodes.push(randomNormalLike(sineScaled, noiseRandom, 0, 1));
  const noise = uniqueName("noise");
  nodes.push(mul(noiseAmplitude, noiseRandom, noise));
  const sineVoiced = uniqueName("sine_voiced");
  nodes.push(mul(sineScaled, voicedMaskUpsampled, sineVoiced));
  const sineWaveforms = uniqueName("sine_waveforms");
  nodes.push(add(sineVoiced, noise, sineWaveforms));
  return {
    sineWaveforms,
    voicedMask: voicedMaskUpsampled,
    noise
  };
}
function buildSourceModuleHnNSF(nodes, initializers, weights, f0, upsamplingFactor, samplingRate, prefix, addWeight, addScalar, addInt64Const) {
  const { sineWaveforms } = buildSineGenerator(
    nodes,
    initializers,
    f0,
    upsamplingFactor,
    samplingRate,
    0.1,
    // sine_amplitude
    3e-3,
    // noise_stddev
    0,
    // voiced_threshold
    addScalar,
    addInt64Const
  );
  if (weights.has(`${prefix}l_linear.weight`)) {
    const linearWeight = addWeight(`${prefix}l_linear.weight`);
    const linearBias = weights.has(`${prefix}l_linear.bias`) ? addWeight(`${prefix}l_linear.bias`) : null;
    const linearOut = uniqueName("nsf_linear_out");
    nodes.push(...linearNodes(sineWaveforms, linearWeight, linearBias, linearOut));
    const tanhOut = uniqueName("nsf_tanh_out");
    nodes.push(tanh(linearOut, tanhOut));
    const source = uniqueName("nsf_source");
    nodes.push(transpose(tanhOut, source, [0, 2, 1]));
    return source;
  }
  const sourceTransposed = uniqueName("nsf_source_transposed");
  nodes.push(transpose(sineWaveforms, sourceTransposed, [0, 2, 1]));
  return sourceTransposed;
}
function buildGeneratorNSF(nodes, initializers, weights, config, input, f0, g, prefix, addWeight, addConstant, addInt64Const, addScalar) {
  const totalUpsample = config.upsampleRates.reduce((a, b) => a * b, 1);
  let source = null;
  if (weights.has(`${prefix}m_source.l_linear.weight`)) {
    source = buildSourceModuleHnNSF(nodes, initializers, weights, f0, totalUpsample, config.sr, `${prefix}m_source.`, addWeight, addScalar, addInt64Const);
  }
  const convPreWeight = addWeight(`${prefix}conv_pre.weight`);
  const convPreBias = addWeight(`${prefix}conv_pre.bias`);
  let x2 = uniqueName("nsf_x");
  nodes.push(conv1d(input, convPreWeight, convPreBias, x2, 7, 1, 3));
  if (weights.has(`${prefix}cond.weight`)) {
    const condWeight = addWeight(`${prefix}cond.weight`);
    const condBias = weights.has(`${prefix}cond.bias`) ? addWeight(`${prefix}cond.bias`) : null;
    const gCond = uniqueName("nsf_g_cond");
    nodes.push(conv1d(g, condWeight, condBias, gCond, 1));
    const xCond = uniqueName("nsf_x_cond");
    nodes.push(add(x2, gCond, xCond));
    x2 = xCond;
  }
  const numUpsamples = config.upsampleRates.length;
  const numKernels = config.resblockKernelSizes.length;
  for (let i2 = 0; i2 < numUpsamples; i2++) {
    const xAct = uniqueName("nsf_x_act");
    nodes.push(leakyRelu(x2, xAct, 0.1));
    const nsfUpsPrefix = `${prefix}ups.${i2}`;
    const wnKeysNsfUps = getWeightNormKeys(weights, nsfUpsPrefix);
    let upWeight;
    if (wnKeysNsfUps) {
      upWeight = uniqueName(`nsf_ups_${i2}_weight`);
      buildWeightNormReconstruction(nodes, initializers, weights, wnKeysNsfUps.weightG, wnKeysNsfUps.weightV, upWeight);
    } else {
      upWeight = addWeight(`${nsfUpsPrefix}.weight`);
    }
    const upBias = weights.has(`${prefix}ups.${i2}.bias`) ? addWeight(`${prefix}ups.${i2}.bias`) : null;
    const rate = config.upsampleRates[i2];
    const kernelSize = config.upsampleKernelSizes[i2];
    const padding = rate % 2 === 0 ? Math.floor((kernelSize - rate) / 2) : Math.floor(rate / 2) + rate % 2;
    const outputPadding = rate % 2;
    const xUp = uniqueName("nsf_x_up");
    nodes.push(convTranspose1d(xAct, upWeight, upBias, xUp, kernelSize, rate, padding, outputPadding));
    if (source && weights.has(`${prefix}noise_convs.${i2}.weight`)) {
      const noiseConvWeight = addWeight(`${prefix}noise_convs.${i2}.weight`);
      const noiseConvBias = weights.has(`${prefix}noise_convs.${i2}.bias`) ? addWeight(`${prefix}noise_convs.${i2}.bias`) : null;
      const noiseWeightTensor = weights.get(`${prefix}noise_convs.${i2}.weight`);
      const noiseKernelSize = noiseWeightTensor.shape[2];
      const remainingRates = config.upsampleRates.slice(i2 + 1);
      const noiseStride = remainingRates.reduce((a, b) => a * b, 1);
      const noisePadding = noiseStride === 1 ? 0 : Math.floor((noiseKernelSize - noiseStride) / 2);
      const sourceConv = uniqueName("nsf_source_conv");
      nodes.push(conv1d(source, noiseConvWeight, noiseConvBias, sourceConv, noiseKernelSize, noiseStride, noisePadding));
      const xWithSource = uniqueName("nsf_x_with_source");
      nodes.push(add(xUp, sourceConv, xWithSource));
      x2 = xWithSource;
    } else {
      x2 = xUp;
    }
    let xs = null;
    for (let j = 0; j < numKernels; j++) {
      const resIdx = i2 * numKernels + j;
      const resOut = buildResBlock(nodes, initializers, weights, config, x2, `${prefix}resblocks.${resIdx}.`, j, addWeight, addConstant, addInt64Const, addScalar);
      if (xs === null) {
        xs = resOut;
      } else {
        const xsNew = uniqueName("nsf_xs_acc");
        nodes.push(add(xs, resOut, xsNew));
        xs = xsNew;
      }
    }
    const numKernelsInv = addScalar(uniqueName("nsf_num_kernels_inv"), 1 / numKernels);
    x2 = uniqueName("nsf_x_avg");
    nodes.push(mul(xs, numKernelsInv, x2));
  }
  const xActFinal = uniqueName("nsf_x_act_final");
  nodes.push(leakyRelu(x2, xActFinal, 0.1));
  const convPostWeight = addWeight(`${prefix}conv_post.weight`);
  const audio = uniqueName("nsf_audio_raw");
  nodes.push(conv1d(xActFinal, convPostWeight, null, audio, 7, 1, 3));
  const audioFinal = uniqueName("nsf_audio_final");
  nodes.push(tanh(audio, audioFinal));
  return audioFinal;
}

// node_modules/rvc-onnx-web/dist/onnx-builder.js
function buildOnnxModel(checkpoint, options) {
  const { opsetVersion, phoneLen } = options;
  const graph = buildSynthesizerGraph(checkpoint, phoneLen);
  return {
    irVersion: 8n,
    // ONNX IR version 8
    opsetImports: [
      { domain: "", version: BigInt(opsetVersion) }
      // Default ONNX domain
    ],
    producerName: "browser-pth-to-onnx",
    producerVersion: "1.0.0",
    graph
  };
}
var _nameCounter = 0;
function resetNameCounter() {
  _nameCounter = 0;
}
function uniqueName(prefix) {
  return `${prefix}_${_nameCounter++}`;
}
function attrInt(name, value) {
  return {
    name,
    type: "INT",
    intValue: BigInt(value)
  };
}
function attrInts(name, values) {
  return {
    name,
    type: "INTS",
    intsValue: values.map((v) => BigInt(v))
  };
}
function attrFloat(name, value) {
  return {
    name,
    type: "FLOAT",
    floatValue: value
  };
}
function attrString(name, value) {
  return {
    name,
    type: "STRING",
    stringValue: value
  };
}
function valueInfo(name, elemType, shape2) {
  return {
    name,
    elemType,
    shape: shape2.map((dim) => typeof dim === "number" ? { dimValue: BigInt(dim) } : { dimParam: dim })
  };
}
function initializer(name, tensor) {
  return {
    name,
    data: tensor
  };
}
function node(opType, inputs, outputs, attributes = [], name) {
  return {
    opType,
    name: name || uniqueName(opType.toLowerCase()),
    inputs,
    outputs,
    attributes
  };
}
function conv1d(input, weight, bias, output, kernelSize, stride = 1, padding = 0, dilation = 1, groups = 1) {
  const inputs = bias ? [input, weight, bias] : [input, weight];
  return node("Conv", inputs, [output], [
    attrInts("kernel_shape", [kernelSize]),
    attrInts("strides", [stride]),
    attrInts("pads", [padding, padding]),
    attrInts("dilations", [dilation]),
    attrInt("group", groups)
  ]);
}
function convTranspose1d(input, weight, bias, output, kernelSize, stride = 1, padding = 0, outputPadding = 0, dilation = 1, groups = 1) {
  const inputs = bias ? [input, weight, bias] : [input, weight];
  return node("ConvTranspose", inputs, [output], [
    attrInts("kernel_shape", [kernelSize]),
    attrInts("strides", [stride]),
    attrInts("pads", [padding, padding]),
    attrInts("output_padding", [outputPadding]),
    attrInts("dilations", [dilation]),
    attrInt("group", groups)
  ]);
}
function linearNodes(input, weight, bias, output) {
  const nodes = [];
  const weightT = uniqueName("weight_transposed");
  nodes.push(node("Transpose", [weight], [weightT], [attrInts("perm", [1, 0])]));
  const matmulOut = bias ? uniqueName("matmul_out") : output;
  nodes.push(node("MatMul", [input, weightT], [matmulOut]));
  if (bias) {
    nodes.push(node("Add", [matmulOut, bias], [output]));
  }
  return nodes;
}
function matmul(a, b, output) {
  return node("MatMul", [a, b], [output]);
}
function layerNorm(input, scale, bias, output, axis = -1, epsilon = 1e-5) {
  return node("LayerNormalization", [input, scale, bias], [output], [
    attrInt("axis", axis),
    attrFloat("epsilon", epsilon)
  ]);
}
function relu(input, output) {
  return node("Relu", [input], [output]);
}
function leakyRelu(input, output, alpha = 0.01) {
  return node("LeakyRelu", [input], [output], [attrFloat("alpha", alpha)]);
}
function sigmoid(input, output) {
  return node("Sigmoid", [input], [output]);
}
function tanh(input, output) {
  return node("Tanh", [input], [output]);
}
function add(a, b, output) {
  return node("Add", [a, b], [output]);
}
function mul(a, b, output) {
  return node("Mul", [a, b], [output]);
}
function sub(a, b, output) {
  return node("Sub", [a, b], [output]);
}
function div(a, b, output) {
  return node("Div", [a, b], [output]);
}
function exp(input, output) {
  return node("Exp", [input], [output]);
}
function softmax(input, output, axis = -1) {
  return node("Softmax", [input], [output], [attrInt("axis", axis)]);
}
function transpose(input, output, perm) {
  return node("Transpose", [input], [output], [attrInts("perm", perm)]);
}
function reshape(input, shape2, output, allowzero = 0) {
  return node("Reshape", [input, shape2], [output], [
    attrInt("allowzero", allowzero)
  ]);
}
function unsqueeze(input, axes, output) {
  return node("Unsqueeze", [input, axes], [output]);
}
function concat(inputs, output, axis = 0) {
  return node("Concat", inputs, [output], [attrInt("axis", axis)]);
}
function gather(input, indices, output, axis = 0) {
  return node("Gather", [input, indices], [output], [attrInt("axis", axis)]);
}
function slice(input, starts, ends, axes, steps, output) {
  return node("Slice", [input, starts, ends, axes, steps], [output]);
}
function pad(input, pads, output, mode = "constant", constantValue) {
  const inputs = constantValue ? [input, pads, constantValue] : [input, pads];
  return node("Pad", inputs, [output], [attrString("mode", mode)]);
}
function sin(input, output) {
  return node("Sin", [input], [output]);
}
function randomNormalLike(input, output, mean = 0, scale = 1, dtype = 1) {
  return node("RandomNormalLike", [input], [output], [
    attrFloat("mean", mean),
    attrFloat("scale", scale),
    attrInt("dtype", dtype)
  ]);
}
function where(condition, x2, y, output) {
  return node("Where", [condition, x2, y], [output]);
}
function less(a, b, output) {
  return node("Less", [a, b], [output]);
}
function cast(input, output, to) {
  return node("Cast", [input], [output], [attrInt("to", to)]);
}
function range(start, limit, delta, output) {
  return node("Range", [start, limit, delta], [output]);
}
function shape(input, output) {
  return node("Shape", [input], [output]);
}
function splitWithSizes(input, splitSizes, outputs, axis = 0) {
  return node("Split", [input, splitSizes], outputs, [attrInt("axis", axis)]);
}
function flip(input, indicesName, output, axis) {
  return node("Gather", [input, indicesName], [output], [attrInt("axis", axis)]);
}

// node_modules/rvc-onnx-web/dist/onnx-serializer.js
function serializeOnnx(model) {
  const writer = new ProtobufWriter();
  writeModelProto(writer, model);
  return writer.finish();
}
var ProtobufWriter = class _ProtobufWriter {
  chunks = [];
  buffer = new Uint8Array(4096);
  pos = 0;
  /**
   * Write a varint (variable-length integer).
   * For negative numbers, protobuf encodes them as 10-byte varints
   * representing the two's complement 64-bit representation.
   */
  writeVarint(value) {
    let v = BigInt(value);
    if (v < 0n) {
      v = v + (1n << 64n);
    }
    while (v > 0x7fn) {
      this.writeByte(Number(v & 0x7fn) | 128);
      v >>= 7n;
    }
    this.writeByte(Number(v));
  }
  /**
   * Write a signed varint (zigzag encoded).
   */
  writeSignedVarint(value) {
    const v = BigInt(value);
    const encoded = v << 1n ^ v >> 63n;
    this.writeVarint(encoded);
  }
  /**
   * Write a field tag (field number + wire type).
   */
  writeTag(fieldNumber, wireType) {
    this.writeVarint(fieldNumber << 3 | wireType);
  }
  /**
   * Write a single byte.
   */
  writeByte(value) {
    this.ensureCapacity(1);
    this.buffer[this.pos++] = value;
  }
  /**
   * Write raw bytes.
   */
  writeBytes(data) {
    this.ensureCapacity(data.length);
    this.buffer.set(data, this.pos);
    this.pos += data.length;
  }
  /**
   * Write a fixed 32-bit value (little-endian).
   */
  writeFixed32(value) {
    this.ensureCapacity(4);
    const view = new DataView(this.buffer.buffer, this.buffer.byteOffset);
    view.setUint32(this.pos, value, true);
    this.pos += 4;
  }
  /**
   * Write a fixed 64-bit value (little-endian).
   */
  writeFixed64(value) {
    this.ensureCapacity(8);
    const view = new DataView(this.buffer.buffer, this.buffer.byteOffset);
    view.setBigUint64(this.pos, value, true);
    this.pos += 8;
  }
  /**
   * Write a float (32-bit).
   */
  writeFloat(value) {
    this.ensureCapacity(4);
    const view = new DataView(this.buffer.buffer, this.buffer.byteOffset);
    view.setFloat32(this.pos, value, true);
    this.pos += 4;
  }
  /**
   * Write a double (64-bit).
   */
  writeDouble(value) {
    this.ensureCapacity(8);
    const view = new DataView(this.buffer.buffer, this.buffer.byteOffset);
    view.setFloat64(this.pos, value, true);
    this.pos += 8;
  }
  /**
   * Write a length-delimited string.
   */
  writeString(fieldNumber, value) {
    const encoded = new TextEncoder().encode(value);
    this.writeTag(
      fieldNumber,
      2
      /* WireType.LengthDelimited */
    );
    this.writeVarint(encoded.length);
    this.writeBytes(encoded);
  }
  /**
   * Write a length-delimited bytes field.
   */
  writeBytesField(fieldNumber, value) {
    this.writeTag(
      fieldNumber,
      2
      /* WireType.LengthDelimited */
    );
    this.writeVarint(value.length);
    this.writeBytes(value);
  }
  /**
   * Write a varint field.
   */
  writeVarintField(fieldNumber, value) {
    this.writeTag(
      fieldNumber,
      0
      /* WireType.Varint */
    );
    this.writeVarint(value);
  }
  /**
   * Write a fixed64 field.
   */
  writeFixed64Field(fieldNumber, value) {
    this.writeTag(
      fieldNumber,
      1
      /* WireType.Fixed64 */
    );
    this.writeFixed64(value);
  }
  /**
   * Write a float field.
   */
  writeFloatField(fieldNumber, value) {
    this.writeTag(
      fieldNumber,
      5
      /* WireType.Fixed32 */
    );
    this.writeFloat(value);
  }
  /**
   * Write a double field.
   */
  writeDoubleField(fieldNumber, value) {
    this.writeTag(
      fieldNumber,
      1
      /* WireType.Fixed64 */
    );
    this.writeDouble(value);
  }
  /**
   * Write an embedded message.
   */
  writeMessage(fieldNumber, writeFn) {
    const subWriter = new _ProtobufWriter();
    writeFn(subWriter);
    const data = subWriter.finish();
    this.writeBytesField(fieldNumber, data);
  }
  /**
   * Write packed repeated int64 field.
   */
  writePackedInt64(fieldNumber, values) {
    if (values.length === 0)
      return;
    const subWriter = new _ProtobufWriter();
    for (const v of values) {
      subWriter.writeVarint(v);
    }
    this.writeBytesField(fieldNumber, subWriter.finish());
  }
  /**
   * Write packed repeated float field.
   */
  writePackedFloat(fieldNumber, values) {
    if (values.length === 0)
      return;
    const data = new Uint8Array(values.length * 4);
    const view = new DataView(data.buffer);
    for (let i2 = 0; i2 < values.length; i2++) {
      view.setFloat32(i2 * 4, values[i2], true);
    }
    this.writeBytesField(fieldNumber, data);
  }
  /**
   * Ensure we have enough buffer space.
   */
  ensureCapacity(needed) {
    if (this.pos + needed > this.buffer.length) {
      this.chunks.push(this.buffer.slice(0, this.pos));
      this.buffer = new Uint8Array(Math.max(4096, needed));
      this.pos = 0;
    }
  }
  /**
   * Finish writing and return the complete buffer.
   */
  finish() {
    if (this.pos > 0) {
      this.chunks.push(this.buffer.slice(0, this.pos));
    }
    const totalSize = this.chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const result = new Uint8Array(totalSize);
    let offset = 0;
    for (const chunk of this.chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }
};
var ModelProtoFields = {
  ir_version: 1,
  opset_import: 8,
  producer_name: 2,
  producer_version: 3,
  domain: 4,
  model_version: 5,
  doc_string: 6,
  graph: 7
};
function writeModelProto(writer, model) {
  writer.writeVarintField(ModelProtoFields.ir_version, model.irVersion);
  if (model.producerName) {
    writer.writeString(ModelProtoFields.producer_name, model.producerName);
  }
  if (model.producerVersion) {
    writer.writeString(ModelProtoFields.producer_version, model.producerVersion);
  }
  for (const opset of model.opsetImports) {
    writer.writeMessage(ModelProtoFields.opset_import, (w) => {
      if (opset.domain) {
        w.writeString(1, opset.domain);
      }
      w.writeVarintField(2, opset.version);
    });
  }
  writer.writeMessage(ModelProtoFields.graph, (w) => writeGraphProto(w, model.graph));
}
var GraphProtoFields = {
  node: 1,
  name: 2,
  initializer: 5,
  doc_string: 10,
  input: 11,
  output: 12,
  value_info: 13
};
function writeGraphProto(writer, graph) {
  if (graph.name) {
    writer.writeString(GraphProtoFields.name, graph.name);
  }
  for (const node2 of graph.nodes) {
    writer.writeMessage(GraphProtoFields.node, (w) => writeNodeProto(w, node2));
  }
  for (const input of graph.inputs) {
    writer.writeMessage(GraphProtoFields.input, (w) => writeValueInfoProto(w, input));
  }
  for (const output of graph.outputs) {
    writer.writeMessage(GraphProtoFields.output, (w) => writeValueInfoProto(w, output));
  }
  for (const init of graph.initializers) {
    writer.writeMessage(GraphProtoFields.initializer, (w) => writeTensorProto(w, init.name, init.data));
  }
}
var NodeProtoFields = {
  input: 1,
  output: 2,
  name: 3,
  op_type: 4,
  domain: 7,
  attribute: 5,
  doc_string: 6
};
function writeNodeProto(writer, node2) {
  for (const input of node2.inputs) {
    writer.writeString(NodeProtoFields.input, input);
  }
  for (const output of node2.outputs) {
    writer.writeString(NodeProtoFields.output, output);
  }
  if (node2.name) {
    writer.writeString(NodeProtoFields.name, node2.name);
  }
  writer.writeString(NodeProtoFields.op_type, node2.opType);
  for (const attr of node2.attributes) {
    writer.writeMessage(NodeProtoFields.attribute, (w) => writeAttributeProto(w, attr));
  }
}
var AttributeProtoFields = {
  name: 1,
  ref_attr_name: 21,
  doc_string: 13,
  type: 20,
  f: 2,
  // float
  i: 3,
  // int64
  s: 4,
  // bytes
  t: 5,
  // TensorProto
  g: 6,
  // GraphProto
  floats: 7,
  // repeated float
  ints: 8,
  // repeated int64
  strings: 9,
  // repeated bytes
  tensors: 10,
  graphs: 11
};
var AttributeType = {
  UNDEFINED: 0,
  FLOAT: 1,
  INT: 2,
  STRING: 3,
  TENSOR: 4,
  GRAPH: 5,
  FLOATS: 6,
  INTS: 7,
  STRINGS: 8,
  TENSORS: 9,
  GRAPHS: 10
};
function writeAttributeProto(writer, attr) {
  writer.writeString(AttributeProtoFields.name, attr.name);
  switch (attr.type) {
    case "INT":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.INT);
      writer.writeVarintField(AttributeProtoFields.i, attr.intValue);
      break;
    case "INTS":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.INTS);
      for (const v of attr.intsValue) {
        writer.writeVarintField(AttributeProtoFields.ints, v);
      }
      break;
    case "FLOAT":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.FLOAT);
      writer.writeFloatField(AttributeProtoFields.f, attr.floatValue);
      break;
    case "FLOATS":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.FLOATS);
      for (const v of attr.floatsValue) {
        writer.writeFloatField(AttributeProtoFields.floats, v);
      }
      break;
    case "STRING":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.STRING);
      writer.writeBytesField(AttributeProtoFields.s, new TextEncoder().encode(attr.stringValue));
      break;
    case "TENSOR":
      writer.writeVarintField(AttributeProtoFields.type, AttributeType.TENSOR);
      writer.writeMessage(AttributeProtoFields.t, (w) => writeTensorProto(w, attr.name, attr.tensorValue));
      break;
  }
}
var ValueInfoProtoFields = {
  name: 1,
  type: 2,
  doc_string: 3
};
function writeValueInfoProto(writer, info) {
  writer.writeString(ValueInfoProtoFields.name, info.name);
  writer.writeMessage(ValueInfoProtoFields.type, (w) => {
    w.writeMessage(1, (tw) => {
      tw.writeVarintField(1, info.elemType);
      tw.writeMessage(2, (sw) => {
        for (const dim of info.shape) {
          sw.writeMessage(1, (dw) => {
            if (dim.dimValue !== void 0) {
              dw.writeVarintField(1, dim.dimValue);
            } else if (dim.dimParam !== void 0) {
              dw.writeString(2, dim.dimParam);
            }
          });
        }
      });
    });
  });
}
var TensorProtoFields = {
  dims: 1,
  // repeated int64
  data_type: 2,
  segment: 3,
  float_data: 4,
  // repeated float (packed)
  int32_data: 5,
  // repeated int32 (packed)
  string_data: 6,
  int64_data: 7,
  // repeated int64 (packed)
  name: 8,
  doc_string: 12,
  raw_data: 9,
  // bytes
  double_data: 10,
  uint64_data: 11
};
function writeTensorProto(writer, name, tensor) {
  for (const dim of tensor.shape) {
    writer.writeVarintField(TensorProtoFields.dims, dim);
  }
  const dataType = dtypeToOnnxType(tensor.dtype);
  writer.writeVarintField(TensorProtoFields.data_type, dataType);
  writer.writeString(TensorProtoFields.name, name);
  const rawData = tensorDataToBytes(tensor);
  writer.writeBytesField(TensorProtoFields.raw_data, rawData);
}
function dtypeToOnnxType(dtype) {
  switch (dtype) {
    case "float32":
      return OnnxDataType.FLOAT;
    case "float64":
      return OnnxDataType.DOUBLE;
    case "int32":
      return OnnxDataType.INT32;
    case "int64":
      return OnnxDataType.INT64;
    case "uint8":
      return OnnxDataType.UINT8;
    default:
      return OnnxDataType.FLOAT;
  }
}
function tensorDataToBytes(tensor) {
  const data = tensor.data;
  if (data instanceof Uint8Array) {
    return data;
  }
  if (data instanceof Float32Array) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (data instanceof Int32Array) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  throw new Error(`Unsupported tensor data type: ${typeof data}`);
}

// node_modules/rvc-onnx-web/dist/converter.js
async function normalizeInput(input) {
  if (input instanceof ArrayBuffer) {
    return input;
  }
  if (input instanceof Uint8Array) {
    if (input.byteOffset !== 0 || input.byteLength !== input.buffer.byteLength) {
      return input.slice().buffer;
    }
    return input.buffer;
  }
  if (input instanceof Blob) {
    return await input.arrayBuffer();
  }
  if (input instanceof Response) {
    if (!input.ok) {
      throw new Error(`Failed to fetch: ${input.status} ${input.statusText}`);
    }
    return await input.arrayBuffer();
  }
  if (typeof ReadableStream !== "undefined" && input instanceof ReadableStream) {
    const reader = input.getReader();
    const chunks = [];
    let totalLength = 0;
    let done = false;
    while (!done) {
      const result = await reader.read();
      done = result.done;
      if (result.value) {
        chunks.push(result.value);
        totalLength += result.value.byteLength;
      }
    }
    const combined = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined.buffer;
  }
  if (typeof URL !== "undefined" && input instanceof URL) {
    const response = await fetch(input.href);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${input.href}: ${response.status} ${response.statusText}`);
    }
    return await response.arrayBuffer();
  }
  if (typeof input === "string") {
    if (!input.startsWith("http://") && !input.startsWith("https://") && !input.startsWith("blob:") && !input.startsWith("data:")) {
      throw new Error(`String input must be a valid URL (http://, https://, blob:, or data:). Got: "${input.substring(0, 50)}${input.length > 50 ? "..." : ""}"`);
    }
    const response = await fetch(input);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${input}: ${response.status} ${response.statusText}`);
    }
    return await response.arrayBuffer();
  }
  const typeName = input === null ? "null" : typeof input === "object" ? input.constructor?.name || "Object" : typeof input;
  throw new Error(`Unsupported input type: ${typeName}. Expected ArrayBuffer, Uint8Array, File, Blob, Response, ReadableStream, URL, or string URL.`);
}
async function pthToOnnx(input, options = {}) {
  const pthBuffer = await normalizeInput(input);
  const { opsetVersion = 17, phoneLen = 100, simplify = false } = options;
  const checkpoint = await parsePth(pthBuffer);
  const onnxModel = buildOnnxModel(checkpoint, {
    opsetVersion,
    phoneLen
  });
  const onnxBuffer = serializeOnnx(onnxModel);
  if (simplify) {
    console.warn("ONNX simplification not yet implemented in browser");
  }
  return {
    onnxBuffer,
    checkpoint,
    sampleRate: checkpoint.config.sr
  };
}

// convert.mjs
import { readFileSync, writeFileSync } from "fs";
async function convert() {
  console.log("Loading Johnny Silverhand .pth model...");
  const pthBuffer = readFileSync("JohnnyReeverhands/JohnnyReeverhands_385e_29645s.pth");
  console.log("Converting to ONNX format...");
  const { onnxBuffer } = await pthToOnnx(pthBuffer, { opsetVersion: 17 });
  writeFileSync("/home/gabdalfy/ai/piper/johnny.onnx", Buffer.from(onnxBuffer));
  console.log("SUCCESS! Saved model to: /home/gabdalfy/ai/piper/johnny.onnx");
}
convert().catch(console.error);
