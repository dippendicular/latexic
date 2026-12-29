// The engine of LaTeXic 0.4.0, made from engine/ by scripts/sdk/sdk-engine.mjs. Changes made here are lost.
// Copyright (C) 2026 LaTeXic contributors. AGPL-3.0-only, see LICENSE. Source: https://github.com/dippendicular/latexic
/* It contains fflate, under this licence:
MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { createRequire } from "node:module";
import { existsSync, watch as watch$1 } from "node:fs";
import { access, chmod, copyFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs, promisify } from "node:util";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire as createRequire$1 } from "module";
import { execFile, execFileSync, spawn } from "node:child_process";
import { Worker as Worker$1 } from "node:worker_threads";
import http from "node:http";
import { Readable } from "node:stream";
// \0rolldown/runtime.js
var __require = /* #__PURE__ */ (() => createRequire(import.meta.url))();
// node_modules/fflate/esm/index.mjs
var require$1 = createRequire$1("/");
var _a;
try {
	_a = require$1("worker_threads"), _a.Worker, _a.isMarkedAsUntransferable;
} catch (e) {}
var u8 = Uint8Array, u16 = Uint16Array, i32 = Int32Array;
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
	0,
	0,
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
	0,
	0
]);
var clim = new u8([
	16,
	17,
	18,
	0,
	8,
	7,
	9,
	6,
	10,
	5,
	11,
	4,
	12,
	3,
	13,
	2,
	14,
	1,
	15
]);
var freb = function(eb, start) {
	var b = new u16(31);
	for (var i = 0; i < 31; ++i) b[i] = start += 1 << eb[i - 1];
	var r = new i32(b[30]);
	for (var i = 1; i < 30; ++i) for (var j = b[i]; j < b[i + 1]; ++j) r[j] = j - b[i] << 5 | i;
	return {
		b,
		r
	};
};
var _a = freb(fleb, 2), fl = _a.b, revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0), fd = _b.b, revfd = _b.r;
var rev = new u16(32768);
for (var i = 0; i < 32768; ++i) {
	var x = (i & 43690) >> 1 | (i & 21845) << 1;
	x = (x & 52428) >> 2 | (x & 13107) << 2;
	x = (x & 61680) >> 4 | (x & 3855) << 4;
	rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var hMap = (function(cd, mb, r) {
	var s = cd.length;
	var i = 0;
	var l = new u16(mb);
	for (; i < s; ++i) if (cd[i]) ++l[cd[i] - 1];
	var le = new u16(mb);
	for (i = 1; i < mb; ++i) le[i] = le[i - 1] + l[i - 1] << 1;
	var co;
	if (r) {
		co = new u16(1 << mb);
		var rvb = 15 - mb;
		for (i = 0; i < s; ++i) if (cd[i]) {
			var sv = i << 4 | cd[i];
			var r_1 = mb - cd[i];
			var v = le[cd[i] - 1]++ << r_1;
			for (var m = v | (1 << r_1) - 1; v <= m; ++v) co[rev[v] >> rvb] = sv;
		}
	} else {
		co = new u16(s);
		for (i = 0; i < s; ++i) if (cd[i]) co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
	}
	return co;
});
var flt = new u8(288);
for (var i = 0; i < 144; ++i) flt[i] = 8;
for (var i = 144; i < 256; ++i) flt[i] = 9;
for (var i = 256; i < 280; ++i) flt[i] = 7;
for (var i = 280; i < 288; ++i) flt[i] = 8;
var fdt = new u8(32);
for (var i = 0; i < 32; ++i) fdt[i] = 5;
var flm = /*#__PURE__*/ hMap(flt, 9, 0), flrm = /*#__PURE__*/ hMap(flt, 9, 1);
var fdm = /*#__PURE__*/ hMap(fdt, 5, 0), fdrm = /*#__PURE__*/ hMap(fdt, 5, 1);
var max = function(a) {
	var m = a[0];
	for (var i = 1; i < a.length; ++i) if (a[i] > m) m = a[i];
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
	if (s == null || s < 0) s = 0;
	if (e == null || e > v.length) e = v.length;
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
	"no callback",
	"invalid UTF-8 data",
	"invalid extra field",
	"date not in range 1980-2099",
	"filename too long",
	"stream finishing",
	"invalid zip data",
	"comment too long"
];
var err = function(ind, msg, nt) {
	var e = new Error(msg || ec[ind]);
	e.code = ind;
	if (Error.captureStackTrace) Error.captureStackTrace(e, err);
	if (!nt) throw e;
	return e;
};
var inflt = function(dat, st, buf, dict) {
	var sl = dat.length, dl = dict ? dict.length : 0, tbts = sl * 8;
	var noBuf = !buf, fst = st.i;
	var resize = noBuf || fst != 2;
	var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
	if (!sl || final && !lm) return noBuf ? new u8(0) : buf.subarray(0, st.b || 0);
	if (noBuf) buf = new u8(sl * 3);
	var cbuf = function(l) {
		var bl = buf.length;
		if (l > bl) {
			var nbuf = new u8(Math.max(bl * 2, l));
			nbuf.set(buf);
			buf = nbuf;
		}
	};
	do {
		if (!lm) {
			final = bits(dat, pos, 1);
			var type = bits(dat, pos + 1, 3);
			pos += 3;
			if (!type) {
				var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
				if (t > sl) {
					if (fst) err(0);
					break;
				}
				if (resize) cbuf(bt + l);
				buf.set(dat.subarray(s, Math.min(t, s + buf.length - bt)), bt);
				st.b = bt += l, st.p = pos = t * 8, st.f = final;
				continue;
			} else if (type == 1) lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
			else if (type == 2) {
				var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
				var tl = hLit + bits(dat, pos + 5, 31) + 1;
				pos += 14;
				var ldt = new u8(tl);
				var clt = new u8(19);
				for (var i = 0; i < hcLen; ++i) clt[clim[i]] = bits(dat, pos + i * 3, 7);
				pos += hcLen * 3;
				var clb = max(clt), clbmsk = (1 << clb) - 1;
				var clm = hMap(clt, clb, 1);
				for (var i = 0; i < tl;) {
					var r = clm[bits(dat, pos, clbmsk)];
					pos += r & 15;
					var s = r >> 4;
					if (s < 16) ldt[i++] = s;
					else {
						var c = 0, n = 0;
						if (s == 16) n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
						else if (s == 17) n = 3 + bits(dat, pos, 7), pos += 3;
						else if (s == 18) n = 11 + bits(dat, pos, 127), pos += 7;
						while (n--) ldt[i++] = c;
					}
				}
				var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
				lbt = max(lt);
				dbt = max(dt);
				lm = hMap(lt, lbt, 1);
				dm = hMap(dt, dbt, 1);
			} else err(1);
			if (pos > tbts) {
				if (fst) err(0);
				break;
			}
		}
		if (resize) cbuf(bt + 131072);
		var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
		var lpos = pos;
		for (;; lpos = pos) {
			var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
			pos += c & 15;
			if (pos > tbts) {
				if (fst) err(0);
				break;
			}
			if (!c) err(2);
			if (sym < 256) buf[bt++] = sym;
			else if (sym == 256) {
				lpos = pos, lm = null;
				break;
			} else {
				var add = sym - 254;
				if (sym > 264) {
					var i = sym - 257, b = fleb[i];
					add = bits(dat, pos, (1 << b) - 1) + fl[i];
					pos += b;
				}
				var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
				if (!d) err(3);
				pos += d & 15;
				var dt = fd[dsym];
				if (dsym > 3) {
					var b = fdeb[dsym];
					dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
				}
				if (pos > tbts) {
					if (fst) err(0);
					break;
				}
				if (resize) cbuf(bt + 131072);
				var end = bt + add;
				if (bt < dt) {
					var shift = dl - dt, dend = Math.min(dt, end);
					if (shift + bt < 0) err(3);
					for (; bt < dend; ++bt) buf[bt] = dict[shift + bt];
				}
				for (; bt < end; ++bt) buf[bt] = buf[bt - dt];
			}
		}
		st.l = lm, st.p = lpos, st.b = bt, st.f = final;
		if (lm) final = 1, st.m = lbt, st.d = dm, st.n = dbt;
	} while (!final && (resize || bt < buf.length));
	return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d, p, v) {
	v <<= p & 7;
	var o = p / 8 | 0;
	d[o] |= v;
	d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
	v <<= p & 7;
	var o = p / 8 | 0;
	d[o] |= v;
	d[o + 1] |= v >> 8;
	d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
	var t = [];
	for (var i = 0; i < d.length; ++i) if (d[i]) t.push({
		s: i,
		f: d[i]
	});
	var s = t.length;
	var t2 = t.slice();
	if (s <= 1) {
		var c = s && t[0].s;
		var v = new u8(c + 1);
		v[c] = 1;
		return {
			t: v,
			l: 1
		};
	}
	t.sort(function(a, b) {
		return a.f - b.f;
	});
	t.push({
		s: -1,
		f: 25001
	});
	var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
	t[0] = {
		s: -1,
		f: l.f + r.f,
		l,
		r
	};
	while (i1 != s - 1) {
		l = t[t[i0].f < t[i2].f ? i0++ : i2++];
		r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
		t[i1++] = {
			s: -1,
			f: l.f + r.f,
			l,
			r
		};
	}
	var maxSym = t2[0].s;
	for (var i = 1; i < s; ++i) if (t2[i].s > maxSym) maxSym = t2[i].s;
	var tr = new u16(maxSym + 1);
	var mbt = ln(t[i1 - 1], tr, 0);
	if (mbt > mb) {
		var i = 0, dt = 0;
		var lft = mbt - mb, cst = 1 << lft;
		t2.sort(function(a, b) {
			return tr[b.s] - tr[a.s] || a.f - b.f;
		});
		for (; i < s; ++i) {
			var i2_1 = t2[i].s;
			if (tr[i2_1] > mb) {
				dt += cst - (1 << mbt - tr[i2_1]);
				tr[i2_1] = mb;
			} else break;
		}
		dt >>= lft;
		while (dt > 0) {
			var i2_2 = t2[i].s;
			if (tr[i2_2] < mb) dt -= 1 << mb - tr[i2_2]++ - 1;
			else ++i;
		}
		for (; i >= 0 && dt; --i) {
			var i2_3 = t2[i].s;
			if (tr[i2_3] == mb) {
				--tr[i2_3];
				++dt;
			}
		}
		mbt = mb;
	}
	return {
		t: new u8(tr),
		l: mbt
	};
};
var ln = function(n, l, d) {
	return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
	var s = c.length;
	while (s && !c[--s]);
	var cl = new u16(++s);
	var cli = 0, cln = c[0], cls = 1;
	var w = function(v) {
		cl[cli++] = v;
	};
	for (var i = 1; i <= s; ++i) if (c[i] == cln && i != s) ++cls;
	else {
		if (!cln && cls > 2) {
			for (; cls > 138; cls -= 138) w(32754);
			if (cls > 2) {
				w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
				cls = 0;
			}
		} else if (cls > 3) {
			w(cln), --cls;
			for (; cls > 6; cls -= 6) w(8304);
			if (cls > 2) w(cls - 3 << 5 | 8208), cls = 0;
		}
		while (cls--) w(cln);
		cls = 1;
		cln = c[i];
	}
	return {
		c: cl.subarray(0, cli),
		n: s
	};
};
var clen = function(cf, cl) {
	var l = 0;
	for (var i = 0; i < cl.length; ++i) l += cf[i] * cl[i];
	return l;
};
var wfblk = function(out, pos, dat) {
	var s = dat.length;
	var o = shft(pos + 2);
	out[o] = s;
	out[o + 1] = s >> 8;
	out[o + 2] = out[o] ^ 255;
	out[o + 3] = out[o + 1] ^ 255;
	for (var i = 0; i < s; ++i) out[o + i + 4] = dat[i];
	return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
	wbits(out, p++, final);
	++lf[256];
	var _a = hTree(lf, 15), dlt = _a.t, mlb = _a.l;
	var _b = hTree(df, 15), ddt = _b.t, mdb = _b.l;
	var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
	var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
	var lcfreq = new u16(19);
	for (var i = 0; i < lclt.length; ++i) ++lcfreq[lclt[i] & 31];
	for (var i = 0; i < lcdt.length; ++i) ++lcfreq[lcdt[i] & 31];
	var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
	var nlcc = 19;
	for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc);
	var flen = bl + 5 << 3;
	var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
	var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
	if (bs >= 0 && flen <= ftlen && flen <= dtlen) return wfblk(out, p, dat.subarray(bs, bs + bl));
	var lm, ll, dm, dl;
	wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
	if (dtlen < ftlen) {
		lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
		var llm = hMap(lct, mlcb, 0);
		wbits(out, p, nlc - 257);
		wbits(out, p + 5, ndc - 1);
		wbits(out, p + 10, nlcc - 4);
		p += 14;
		for (var i = 0; i < nlcc; ++i) wbits(out, p + 3 * i, lct[clim[i]]);
		p += 3 * nlcc;
		var lcts = [lclt, lcdt];
		for (var it = 0; it < 2; ++it) {
			var clct = lcts[it];
			for (var i = 0; i < clct.length; ++i) {
				var len = clct[i] & 31;
				wbits(out, p, llm[len]), p += lct[len];
				if (len > 15) wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
			}
		}
	} else lm = flm, ll = flt, dm = fdm, dl = fdt;
	for (var i = 0; i < li; ++i) {
		var sym = syms[i];
		if (sym > 255) {
			var len = sym >> 18 & 31;
			wbits16(out, p, lm[len + 257]), p += ll[len + 257];
			if (len > 7) wbits(out, p, sym >> 23 & 31), p += fleb[len];
			var dst = sym & 31;
			wbits16(out, p, dm[dst]), p += dl[dst];
			if (dst > 3) wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
		} else wbits16(out, p, lm[sym]), p += ll[sym];
	}
	wbits16(out, p, lm[256]);
	return p + ll[256];
};
var deo = /*#__PURE__*/ new i32([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]);
var et = /*#__PURE__*/ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
	var s = st.z == null ? dat.length : st.z;
	var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
	var w = o.subarray(pre, o.length - post);
	var lst = st.l;
	var pos = (st.r || 0) & 7, wi = st.w || 0;
	if (lvl) {
		if (pos) w[0] = st.r >> 3;
		var opt = deo[lvl - 1];
		var n = opt >> 13, c = opt & 8191;
		var msk_1 = (1 << plvl) - 1;
		var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
		var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
		var hsh = function(i) {
			return (dat[i] ^ dat[i + 1] << bs1_1 ^ dat[i + 2] << bs2_1) & msk_1;
		};
		var syms = new i32(25e3);
		var lf = new u16(288), df = new u16(32);
		var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, bs = wi;
		for (; i + 2 < s; ++i) {
			var hv = hsh(i);
			var imod = i & 32767, pimod = head[hv];
			prev[imod] = pimod;
			head[hv] = imod;
			if (wi <= i) {
				var rem = s - i;
				if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
					pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
					li = lc_1 = eb = 0, bs = i;
					for (var j = 0; j < 286; ++j) lf[j] = 0;
					for (var j = 0; j < 30; ++j) df[j] = 0;
				}
				var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
				if (rem > 2 && hv == hsh(i - dif)) {
					var maxn = Math.min(n, rem) - 1;
					var maxd = Math.min(32767, i);
					var ml = Math.min(258, rem);
					while (dif <= maxd && --ch_1 && imod != pimod) {
						if (dat[i + l] == dat[i + l - dif]) {
							var nl = 0;
							for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl);
							if (nl > l) {
								l = nl, d = dif;
								if (nl > maxn) break;
								var mmd = Math.min(dif, nl - 2);
								var md = 0;
								for (var j = 0; j < mmd; ++j) {
									var ti = i - dif + j & 32767;
									var cd = ti - prev[ti] & 32767;
									if (cd > md) md = cd, pimod = ti;
								}
							}
						}
						imod = pimod, pimod = prev[imod];
						dif += imod - pimod & 32767;
					}
				}
				if (d) {
					syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
					var lin = revfl[l] & 31, din = revfd[d] & 31;
					eb += fleb[lin] + fdeb[din];
					++lf[257 + lin];
					++df[din];
					wi = i + l;
					++lc_1;
				} else {
					syms[li++] = dat[i];
					++lf[dat[i]];
				}
			}
		}
		for (i = Math.max(i, wi); i < s; ++i) {
			syms[li++] = dat[i];
			++lf[dat[i]];
		}
		pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
		if (!lst) {
			st.r = pos & 7 | w[pos / 8 | 0] << 3;
			pos -= 7;
			st.h = head, st.p = prev, st.i = i;
		}
	} else {
		var z = Math.max(s, wi + lst);
		for (var i = wi; i < z; i += 65535) {
			var e = i + 65535;
			if (e >= s) {
				w[pos / 8 | 0] = lst;
				e = s;
			}
			pos = wfblk(w, pos + 1, dat.subarray(i, e));
		}
		st.i = s;
	}
	return slc(o, 0, pre + shft(pos) + post);
};
var crct = /*#__PURE__*/ (function() {
	var t = /* @__PURE__ */ new Int32Array(256);
	for (var i = 0; i < 256; ++i) {
		var c = i, k = 9;
		while (--k) c = (c & 1 && -306674912) ^ c >>> 1;
		t[i] = c;
	}
	return t;
})();
var crc = function() {
	var c = -1;
	return {
		p: function(d) {
			var cr = c;
			for (var i = 0; i < d.length; ++i) cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
			c = cr;
		},
		d: function() {
			return ~c;
		}
	};
};
var dopt = function(dat, opt, pre, post, st) {
	if (!st) {
		st = { l: 1 };
		if (opt.dictionary) {
			var dict = opt.dictionary.subarray(-32768);
			var newDat = new u8(dict.length + dat.length);
			newDat.set(dict);
			newDat.set(dat, dict.length);
			dat = newDat;
			st.w = dict.length;
		}
	}
	return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
	var o = {};
	for (var k in a) o[k] = a[k];
	for (var k in b) o[k] = b[k];
	return o;
};
var b2 = function(d, b) {
	return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
	return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
	return b4(d, b) + b4(d, b + 4) * 4294967296;
};
var wbytes = function(d, b, v) {
	for (; v; ++b) d[b] = v, v >>>= 8;
};
var wbytes8 = function(d, b, v) {
	for (; v; ++b) v -= d[b] = v % 256, v /= 256;
};
var gzs = function(d) {
	if (d[0] != 31 || d[1] != 139 || d[2] != 8) err(6, "invalid gzip data");
	var flg = d[3];
	var st = 10;
	if (flg & 4) st += (d[10] | d[11] << 8) + 2;
	for (var zs = (flg >> 3 & 1) + (flg >> 4 & 1); zs > 0; zs -= !d[st++]);
	return st + (flg & 2);
};
var gzl = function(d) {
	var l = d.length;
	return (d[l - 4] | d[l - 3] << 8 | d[l - 2] << 16 | d[l - 1] << 24) >>> 0;
};
/**
* Compresses data with DEFLATE without any wrapper
* @param data The data to compress
* @param opts The compression options
* @returns The deflated version of the data
*/
function deflateSync(data, opts) {
	return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
	return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function gunzipSync(data, opts) {
	var st = gzs(data), sc = data.length - st - 8, su = gzl(data);
	if (sc < 0 || su > sc * 1032) err(6, "invalid gzip data");
	return inflt(data.subarray(st, -8), { i: 2 }, opts && opts.out || new u8(su), opts && opts.dictionary);
}
var fltn = function(d, p, t, o) {
	for (var k in d) {
		var val = d[k], n = p + k, op = o;
		if (Array.isArray(val)) op = mrg(o, val[1]), val = val[0];
		if (ArrayBuffer.isView(val)) t[n] = [val, op];
		else {
			t[n += "/"] = [new u8(0), op];
			fltn(val, n, t, o);
		}
	}
};
var te = typeof TextEncoder != "undefined" && /*#__PURE__*/ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /*#__PURE__*/ new TextDecoder();
try {
	td.decode(et, { stream: true });
} catch (e) {}
var dutf8 = function(d) {
	for (var r = "", i = 0;;) {
		var c = d[i++];
		var eb = (c > 127) + (c > 223) + (c > 239);
		if (i + eb > d.length) return {
			s: r,
			r: slc(d, i - 1)
		};
		if (!eb) r += String.fromCharCode(c);
		else if (eb == 3) c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
		else if (eb & 1) r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
		else r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
	}
};
/**
* Converts a string into a Uint8Array for use with compression/decompression methods
* @param str The string to encode
* @param latin1 Whether or not to interpret the data as Latin-1. This should
*               not need to be true unless decoding a binary string.
* @returns The string encoded in UTF-8/Latin-1 binary
*/
function strToU8(str, latin1) {
	if (latin1) {
		var ar_1 = new u8(str.length);
		for (var i = 0; i < str.length; ++i) ar_1[i] = str.charCodeAt(i);
		return ar_1;
	}
	if (te) return te.encode(str);
	var l = str.length;
	var ar = new u8(str.length + (str.length >> 1));
	var ai = 0;
	var w = function(v) {
		ar[ai++] = v;
	};
	for (var i = 0; i < l; ++i) {
		if (ai + 5 > ar.length) {
			var n = new u8(ai + 8 + (l - i << 1));
			n.set(ar);
			ar = n;
		}
		var c = str.charCodeAt(i);
		if (c < 128 || latin1) w(c);
		else if (c < 2048) w(192 | c >> 6), w(128 | c & 63);
		else if (c > 55295 && c < 57344) c = 65536 + ((c & 1023) << 10) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
		else w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
	}
	return slc(ar, 0, ai);
}
/**
* Converts a Uint8Array to a string
* @param dat The data to decode to string
* @param latin1 Whether or not to interpret the data as Latin-1. This should
*               not need to be true unless encoding to binary string.
* @returns The original UTF-8/Latin-1 string
*/
function strFromU8(dat, latin1) {
	if (latin1) {
		var r = "";
		for (var i = 0; i < dat.length; i += 16384) r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
		return r;
	} else if (td) return td.decode(dat);
	else {
		var _a = dutf8(dat), s = _a.s, r = _a.r;
		if (r.length) err(8);
		return s;
	}
}
var slzh = function(d, b) {
	return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var dzs = function(d, u, c) {
	return u ? strFromU8(d) : c ? c(d) : strFromU8(d, true);
};
var rzd = function(e) {
	return /* @__PURE__ */ new Date((e >> 25) + 1980, (e >> 21 & 15) - 1, e >> 16 & 31, e >> 11 & 31, e >> 5 & 63, (e & 31) << 1);
};
var zh = function(d, b, c) {
	var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = dzs(d.subarray(b + 46, b + 46 + fnl), b2(d, b + 8) & 2048, c), es = b + 46 + fnl;
	var _a = z64hs(d, es, efl, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a[0], su = _a[1], off = _a[2];
	return [
		b2(d, b + 10),
		rzd(b4(d, b + 12)),
		sc,
		su,
		fn,
		es + efl + b2(d, b + 32),
		b4(d, b + 38),
		off
	];
};
var z64hs = function(d, b, l, sc, su, off) {
	var nsc = sc == 0xffffffff, nsu = su == 0xffffffff, noff = off == 0xffffffff, e = b + l;
	if (nsc + nsu + noff) {
		for (; b + 4 < e; b += 4 + b2(d, b + 2)) if (b2(d, b) == 1) return [
			nsc ? b8(d, b + 4 + 8 * nsu) : sc,
			nsu ? b8(d, b + 4) : su,
			noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
			1
		];
	}
	return [
		sc,
		su,
		off,
		0
	];
};
var exfl = function(ex) {
	var le = 0;
	if (ex) for (var k in ex) {
		var l = ex[k].length;
		le += l + 4;
	}
	if (le > 65535) err(9);
	return le;
};
var z64es = function(su, sc, lh) {
	return Math.max(su, sc, lh) > 0xffffffff ? lh < 0 ? 20 : 28 : 0;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
	var fl = fn.length, col = co && co.length;
	var ex = f.extra, su = f.size;
	if (ex && ex[1]) err(9);
	wbytes(d, b, ce >= 0 ? 33639248 : 67324752), b += 4;
	if (ce >= 0) d[b++] = 20, d[b++] = f.os;
	d[b] = 20, b += 2;
	d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
	d[b++] = f.compression, d[b++] = f.compression >> 8;
	var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
	if (y < 0 || y > 119) err(10);
	wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
	if (c >= 0) {
		var z64s = z64es(su, c, ce);
		if (z64s) {
			var z64e = new u8(z64s - 4);
			ex = mrg(ex || {}, { 1: z64e });
			wbytes8(z64e, 0, su);
			wbytes8(z64e, 8, c);
			if (ce >= 0) {
				wbytes8(z64e, 16, ce);
				ce = 0xffffffff;
			}
			su = c = 0xffffffff;
		}
		wbytes(d, b, f.crc);
		wbytes(d, b + 4, c);
		wbytes(d, b + 8, su);
	}
	wbytes(d, b + 12, fl);
	wbytes(d, b + 14, exfl(ex)), b += 16;
	if (ce >= 0) {
		wbytes(d, b, col);
		wbytes(d, b + 6, f.attrs);
		wbytes(d, b + 10, ce), b += 14;
	}
	d.set(fn, b);
	b += fl;
	for (var k in ex) {
		var exf = ex[k], l = exf.length;
		wbytes(d, b, +k);
		wbytes(d, b + 2, l);
		d.set(exf, b + 4), b += 4 + l;
	}
	if (col) d.set(co, b), b += col;
	return b;
};
var zfl = function(c, e) {
	return c > 65535 || e > 0xffffffff ? 98 : 22;
};
var wzf = function(o, b, p, c, d, e) {
	if (c > 65535 || e > 0xffffffff) {
		wbytes(o, b, 0x6064b50);
		o[b + 4] = 44;
		o[b + 12] = o[b + 14] = 45;
		wbytes8(o, b + 24, c);
		wbytes8(o, b + 32, c);
		wbytes8(o, b + 40, d);
		wbytes8(o, b + 48, e);
		wbytes(o, b + 56, 0x7064b50);
		wbytes8(o, b + 64, b + p);
		o[b + 72] = 1;
		c = 65535, d = e = 0xffffffff, b += 76;
	}
	wbytes(o, b, 0x6054b50);
	wbytes(o, b + 8, c);
	wbytes(o, b + 10, c);
	wbytes(o, b + 12, d);
	wbytes(o, b + 16, e);
};
/**
* Synchronously creates a ZIP file. Prefer using `zip` for better performance
* with more than one file.
* @param data The directory structure for the ZIP archive
* @param opts The main options, merged with per-file options
* @returns The generated ZIP archive
*/
function zipSync(data, opts) {
	if (!opts) opts = {};
	var r = Object.create(null);
	var files = [];
	fltn(data, "", r, opts);
	var o = 0;
	var tot = 0;
	for (var fn in r) {
		var _a = r[fn], file = _a[0], p = _a[1];
		var compression = p.level == 0 ? 0 : 8;
		var f = strToU8(fn), s = f.length;
		var com = p.comment, m = com && strToU8(com), ms = m ? m.length : 0;
		var exl = exfl(p.extra);
		if (s > 65535) err(11);
		if (ms > 65535) err(15);
		var d = compression ? deflateSync(file, p) : file, l = d.length;
		var c = crc();
		c.p(file);
		files.push(mrg(p, {
			size: file.length,
			crc: c.d(),
			c: d,
			f,
			m,
			u: s != fn.length || m && com.length != ms,
			o,
			compression
		}));
		var linc = 30 + s + exl + z64es(file.length, l, -1) + l;
		tot += linc + 46 + s + exl + z64es(file.length, l, o) + ms;
		o += linc;
	}
	var out = new u8(tot + zfl(files.length, o)), oe = o, cdl = tot - o;
	for (var i = 0; i < files.length; ++i) {
		var f = files[i];
		out.set(f.c, wzh(out, f.o, f, f.f, f.u, f.c.length, -1));
		o = wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m);
	}
	wzf(out, o, 0, files.length, cdl, oe);
	return out;
}
/**
* Synchronously decompresses a ZIP archive. Prefer using `unzip` for better
* performance with more than one file.
* @param data The raw compressed ZIP file
* @param opts The ZIP extraction options
* @returns The decompressed files
*/
function unzipSync(data, opts) {
	var files = Object.create(null);
	var l = data.length;
	var e = l - 22;
	for (; b4(data, e) != 0x6054b50; --e) if (e < 0 || l - e > 65558) err(13);
	var c = b2(data, e + 8);
	var o = b4(data, e + 16);
	if (b4(data, e - 20) == 0x7064b50) {
		var ze = b8(data, e - 12);
		if (b4(data, ze) == 0x6064b50) {
			c = b4(data, ze + 32);
			o = b8(data, ze + 48);
		}
	}
	if (!c) return files;
	var fltr = opts && opts.filter;
	var fnd = opts && opts.filenameDecoder;
	for (var i = 0; i < c; ++i) {
		var _a = zh(data, o, fnd), c_1 = _a[0], mtm = _a[1], sc = _a[2], su = _a[3], fn = _a[4], no = _a[5], ea = _a[6], b = slzh(data, _a[7]);
		o = no;
		if (o > l || b + sc > l || c_1 == 8 && su > sc * 1032) err(13);
		if (!fltr || fltr({
			name: fn,
			compression: c_1,
			mtime: mtm,
			attrs: ea,
			size: sc,
			originalSize: su
		})) {
			if (!c_1) files[fn] = slc(data, b, b + sc);
			else if (c_1 == 8) files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
			else err(14, "unknown compression type " + c_1);
		}
	}
	return files;
}
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\.git)(\/|$)/i;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
/** Returns a clean relative path, or null when the path is unsafe or cannot exist on Windows. */
function safePath(raw) {
	const p = String(raw).replace(/\\/g, "/").replace(/^(\.\/)+/, "");
	if (!p || p.startsWith("/") || /[<>:"|?*\u0000-\u001f]/.test(p)) return null;
	const parts = p.split("/");
	if (parts.some((s) => !s || s === "." || s === ".." || /[. ]$/.test(s) || RESERVED.test(s))) return null;
	return parts.join("/");
}
/** Unpacks a zip into { files: {path: bytes}, skipped: [names] }. */
function readZip(bytes) {
	let total = 0;
	const skipped = [];
	const raw = unzipSync(bytes, { filter: (f) => {
		if (f.name.endsWith("/") || f.name.endsWith("\\") || JUNK.test(f.name)) return false;
		if (!safePath(f.name)) {
			skipped.push(f.name);
			return false;
		}
		total += f.originalSize;
		if (total > 314572800) throw new Error("This archive is larger than 300 MB when unpacked.");
		return true;
	} });
	const files = {};
	for (const [name, data] of Object.entries(raw)) files[safePath(name)] = data;
	return {
		files,
		skipped
	};
}
/** Removes a single folder that wraps the whole project, as in "paper/main.tex". */
function stripWrapper(files) {
	let names = Object.keys(files);
	while (names.length) {
		const first = names[0].split("/")[0] + "/";
		if (!names.every((n) => n.startsWith(first))) break;
		files = Object.fromEntries(names.map((n) => [n.slice(first.length), files[n]]));
		names = Object.keys(files);
	}
	return files;
}
function writeZip(files, level = 6) {
	return zipSync(files, { level });
}
// engine/references/bib.js
const CITE = /\\([a-z]*cite[a-z]*)\*?/gi;
const NOT_CITES = /^(?:(?:set)?cite(?:style|text|reset|setup)|bibcite|(?:new|renew|provide|declare)\w*cite\w*|defcitealias|citetrackerfalse|citetrackertrue)$/i;
const SPACE = "[ \\t]*(?:\\n[ \\t]*)?";
const NOTES = new RegExp(`${SPACE}(?:\\[[^\\[\\]]*(?:\\[[^\\]]*\\][^\\[\\]]*)*\\]${SPACE}){0,2}`, "y");
const BRACES = /\{([^{}]*)\}/y;
const ROUND = new RegExp(`(?:${SPACE}\\([^()]*\\)){0,2}`, "y");
const lineAt = (s, i) => s.slice(0, i).split("\n").length;
/** Parses BibTeX into entries: { type, key, fields, start, end, bodyStart, line }. */
function parseBib(source) {
	const entries = [];
	const errors = [];
	const strings = {
		jan: "January",
		feb: "February",
		mar: "March",
		apr: "April",
		may: "May",
		jun: "June",
		jul: "July",
		aug: "August",
		sep: "September",
		oct: "October",
		nov: "November",
		dec: "December"
	};
	const head = /@\s*([A-Za-z]+)\s*([{(])/g;
	for (let m; m = head.exec(source);) {
		const type = m[1].toLowerCase();
		if (type === "comment") continue;
		const close = m[2] === "{" ? "}" : ")";
		let i = head.lastIndex;
		let key = "";
		if (type !== "string" && type !== "preamble") {
			const k = /^\s*([^,\s{}()=]*)\s*(,|(?=[})]))/.exec(source.slice(i, i + 500));
			if (!k) {
				errors.push({
					line: lineAt(source, m.index),
					message: `The @${type} entry has no key.`
				});
				continue;
			}
			key = k[1];
			i += k[0].length;
		}
		if (type === "preamble") continue;
		const bodyStart = i;
		const fields = {};
		let ok = true;
		for (;;) {
			i += /^[\s,]*/.exec(source.slice(i))[0].length;
			if (source[i] === close) {
				i++;
				break;
			}
			const f = /^([A-Za-z][\w:+-]*)\s*=\s*/.exec(source.slice(i, i + 300));
			if (!f) {
				ok = false;
				break;
			}
			i += f[0].length;
			const value = readValue(source, i, strings);
			if (!value) {
				ok = false;
				break;
			}
			const name = f[1].toLowerCase();
			if (type === "string") strings[name] = value.text;
			else fields[name] = value.text.replace(/\s+/g, " ").trim();
			i = value.end;
			if (!/^\s*[,})]/.test(source.slice(i, i + 200))) {
				ok = false;
				break;
			}
		}
		if (!ok) errors.push({
			line: lineAt(source, i),
			message: `The entry "${key || type}" cannot be read here. A comma, quote or brace is probably missing.`
		});
		if (type !== "string") entries.push({
			type,
			key,
			fields,
			start: m.index,
			end: i,
			bodyStart,
			line: lineAt(source, m.index),
			broken: !ok
		});
		head.lastIndex = Math.max(i, head.lastIndex);
	}
	return {
		entries,
		errors
	};
}
function readValue(s, i, strings) {
	let text = "";
	for (;;) {
		if (s[i] === "{" || s[i] === "\"") {
			const quote = s[i] === "\"";
			let depth = quote ? 0 : 1;
			let j = i + 1;
			for (; j < s.length; j++) if (s[j] === "\\") j++;
			else if (s[j] === "{") depth++;
			else if (s[j] === "}") {
				if (--depth === 0 && !quote) break;
				if (depth < 0) return null;
			} else if (quote && s[j] === "\"" && depth === 0) break;
			if (j >= s.length) return null;
			text += s.slice(i + 1, j);
			i = j + 1;
		} else {
			const w = /^[^\s,#{}()"=]+/.exec(s.slice(i, i + 200));
			if (!w) return null;
			text += strings[w[0].toLowerCase()] ?? w[0];
			i += w[0].length;
		}
		const join = /^\s*#\s*/.exec(s.slice(i, i + 100));
		if (!join) return {
			text,
			end: i
		};
		i += join[0].length;
	}
}
/** Every citation in LaTeX source: { key, start, end, line }. Comments are ignored. */
function findCites(source) {
	const live = source.replace(/(^|[^\\])%.*$/gm, (c, a) => a + " ".repeat(c.length - a.length));
	const out = [];
	const read = (re, i) => {
		re.lastIndex = i;
		return re.exec(live);
	};
	for (const m of live.matchAll(CITE)) {
		if (NOT_CITES.test(m[1])) continue;
		const many = /cites$/i.test(m[1]);
		const volume = /volcites?$/i.test(m[1]);
		let i = m.index + m[0].length;
		if (many) i += read(ROUND, i)[0].length;
		const keys = [];
		do {
			let next = i + read(NOTES, i)[0].length;
			let group = read(BRACES, next);
			if (group && volume) {
				next += group[0].length;
				next += read(NOTES, next)[0].length;
				group = read(BRACES, next);
			}
			if (!group) break;
			keys.push([next + 1, group[1]]);
			i = next + group[0].length;
		} while (many);
		for (const [from, list] of keys) {
			let at = from;
			for (const part of list.split(",")) {
				const key = part.trim();
				const start = at + part.indexOf(key);
				if (key && key !== "*") out.push({
					key,
					start,
					end: start + key.length,
					line: lineAt(live, start),
					from: m.index,
					to: i
				});
				at += part.length + 1;
			}
		}
	}
	return out;
}
/** Plain, lower-case text without LaTeX markup or accents, for comparing titles and names. */
const plain = (s) => (s ?? "").replace(/\\[`'^"~=.](?=[\s{A-Za-z\\])/g, "").replace(/\\[uvHckrbd](?:\s+|(?=\{))/g, "").replace(/\\([A-Za-z]+)/g, (_, c) => ({
	ss: "ss",
	ae: "ae",
	oe: "oe",
	o: "o",
	l: "l",
	i: "i",
	aa: "a"
})[c.toLowerCase()] ?? " ").replace(/<[^>]+>/g, "").replace(/[{}$]/g, "").replace(/ß/g, "ss").replace(/[øØ]/g, "o").replace(/[łŁ]/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** 0 to 1: how alike two titles are. */
function similarity(a, b) {
	const pairs = (s) => {
		const t = plain(s).replace(/ /g, "");
		return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
	};
	const x = pairs(a);
	const y = pairs(b);
	if (!x.length || !y.length) return plain(a) === plain(b) ? 1 : 0;
	const left = /* @__PURE__ */ new Map();
	for (const p of y) left.set(p, (left.get(p) ?? 0) + 1);
	let hits = 0;
	for (const p of x) if (left.get(p) > 0) {
		hits++;
		left.set(p, left.get(p) - 1);
	}
	return 2 * hits / (x.length + y.length);
}
const NEEDS = {
	article: [
		"author",
		"title",
		"journal",
		"year"
	],
	book: [
		"author",
		"title",
		"publisher",
		"year"
	],
	inproceedings: [
		"author",
		"title",
		"booktitle",
		"year"
	],
	conference: [
		"author",
		"title",
		"booktitle",
		"year"
	],
	incollection: [
		"author",
		"title",
		"booktitle",
		"publisher",
		"year"
	],
	inbook: [
		"author",
		"title",
		"publisher",
		"year"
	],
	phdthesis: [
		"author",
		"title",
		"school",
		"year"
	],
	mastersthesis: [
		"author",
		"title",
		"school",
		"year"
	],
	thesis: [
		"author",
		"title",
		"school",
		"year"
	],
	techreport: [
		"author",
		"title",
		"institution",
		"year"
	],
	report: [
		"author",
		"title",
		"institution",
		"year"
	],
	proceedings: ["title", "year"],
	online: ["title", "url"],
	unpublished: [
		"author",
		"title",
		"note"
	],
	misc: ["title"]
};
const SAME = {
	journal: ["journaltitle"],
	year: ["date"],
	school: ["institution"],
	author: ["editor"]
};
const yearOf = (f) => /\d{4}/.exec(f.year ?? f.date ?? "")?.[0] ?? null;
const doiOf = (f) => /10\.\d{4,9}\/[^\s{}]+/.exec(`${f.doi ?? ""} ${/doi\.org/.test(f.url ?? "") ? f.url : ""}`)?.[0].replace(/\\_/g, "_") ?? (/arxiv/i.test(`${f.archiveprefix ?? ""}${f.eprinttype ?? ""}`) && f.eprint ? `10.48550/arXiv.${f.eprint.replace(/^arxiv:/i, "").replace(/v\d+$/, "")}` : null);
/** Offline checks on one entry. Returns { level: 'bad'|'warn', text } items; empty means nothing is wrong. */
function checkEntry(entry, thisYear = (/* @__PURE__ */ new Date()).getFullYear()) {
	const f = entry.fields;
	const out = [];
	if (entry.broken) out.push({
		level: "bad",
		text: "The entry is not written correctly: a comma, quote or brace is probably missing."
	});
	const missing = (NEEDS[entry.type] ?? ["title"]).filter((n) => ![n, ...SAME[n] ?? []].some((x) => f[x]) && !f.crossref);
	if (missing.length) out.push({
		level: "warn",
		text: `Missing: ${missing.join(", ")}`
	});
	const year = yearOf(f);
	if (f.year && !year && !/press|appear|forthcoming|submitted/i.test(f.year)) out.push({
		level: "warn",
		text: `The year "${f.year}" is not a year.`
	});
	if (year && (+year > thisYear + 1 || +year < 1450)) out.push({
		level: "warn",
		text: `The year ${year} looks wrong.`
	});
	if (f.doi && !doiOf(f)) out.push({
		level: "warn",
		text: `"${f.doi}" is not a valid DOI.`
	});
	if (f.author && !/ and /i.test(f.author) && (f.author.match(/,/g) ?? []).length > 2) out.push({
		level: "warn",
		text: "Separate authors with \"and\", not commas."
	});
	if (/\bet al\b/i.test(f.author ?? "")) out.push({
		level: "warn",
		text: "Write \"and others\" in place of \"et al.\""
	});
	if (f.pages && /^\d+-\d+$/.test(f.pages)) out.push({
		level: "warn",
		text: "Page ranges use two hyphens, such as 10--20."
	});
	if (Object.entries(f).some(([n, v]) => !/^(url|doi|file|eprint|abstract|keywords|note|howpublished)$/.test(n) && /(^|[^\\])[&%#]/.test(v))) out.push({
		level: "bad",
		text: "A &, % or # needs a backslash before it, or compiling will fail."
	});
	return out;
}
/** Splits where `at` matches outside braces. */
function splitOutside(s, at) {
	const out = [""];
	let depth = 0;
	for (let i = 0; i < s.length;) {
		const m = depth ? null : at.exec(s.slice(i));
		if (m) {
			out.push("");
			i += m[0].length;
			continue;
		}
		if (s[i] === "\\") {
			out[out.length - 1] += s.slice(i, i + 2);
			i += 2;
			continue;
		}
		depth += s[i] === "{" ? 1 : s[i] === "}" ? -1 : 0;
		out[out.length - 1] += s[i++];
	}
	return out;
}
const SUFFIX = /^(?:jr|sr|ii|iii|iv)$/;
const person = (family, given, shown) => ({
	family: plain(family).split(" ").filter((w, i) => !i || !SUFFIX.test(w)),
	given: plain(given).split(" ").filter((w) => w && !SUFFIX.test(w)),
	shown: shown.replace(/[{}]/g, "").trim()
});
/** The people in an author field: { people: [{ family, given, shown }], more } where `more` tells that it ends with "and others". */
function readAuthors(field) {
	const names = splitOutside((field ?? "").replace(/\s+/g, " ").trim(), /^ and (?=\S)/i).map((s) => s.trim()).filter(Boolean);
	const more = names.some((n) => /^(?:others|et al\.?)$/i.test(n)) || /\bet al\b/i.test(names.at(-1) ?? "");
	return {
		people: names.filter((n) => !/^(?:others|et al\.?)$/i.test(n)).map((n) => n.replace(/,?\s*\bet al\b\.?$/i, "")).map((n) => {
			const parts = splitOutside(n, /^\s*,\s*/);
			if (parts.length > 1) return person(parts[0], parts.at(-1), n);
			const list = splitOutside(n, /^[ ~]+/).filter(Boolean);
			while (list.length > 1 && SUFFIX.test(plain(list.at(-1)))) list.pop();
			const von = list.findIndex((w, i) => i && i < list.length - 1 && /^\p{Ll}/u.test(w));
			const at = von > 0 ? von : list.length - 1;
			return person(list.slice(at).join(" "), list.slice(0, at).join(" "), n);
		}),
		more
	};
}
const surname = (author) => readAuthors(author).people[0]?.family.join(" ") ?? "";
const fold = (w) => w.replace(/([aou])e/g, "$1");
const within = (few, many) => few.length > 0 && few.every((w) => many.some((x) => x === w || fold(x) === fold(w)));
const sameFamily = (a, b) => a.family.join("") === b.family.join("") || within(a.family, b.family) || within(b.family, a.family);
/** Whether two given names can be of one person: "D. E." and "Donald" can, "Peter" and "Donald" cannot. */
const sameGiven = (a, b) => {
	if (!a.given.length || !b.given.length) return true;
	const fits = (x, y) => x.length < y.length ? y.startsWith(x) : x.startsWith(y);
	return a.given.some((x) => b.given.some((y) => fits(x, y))) || [[a, b], [b, a]].some(([x, y]) => x.given[0].length <= 3 && x.given[0] === y.given.map((w) => w[0]).join("").slice(0, x.given[0].length));
};
/** Some sources, and some people, put the family name first. */
const swapped = (a, b) => within(a.family, b.given) && within(b.family, a.given);
const named = (list) => list.length > 6 ? `${list.slice(0, 5).join(", ")} and ${list.length - 5} more` : list.join(", ");
/** Compares every author, because an entry that was made up often has the right first one. */
function compareAuthors(field, published) {
	const { people: mine, more } = readAuthors(field);
	if (!mine.length || !published.length) return [];
	const free = new Set(published.keys());
	const place = mine.map(() => -1);
	const other = /* @__PURE__ */ new Set();
	for (const [same, wrong] of [
		[(a, b) => sameFamily(a, b) && sameGiven(a, b), false],
		[swapped, false],
		[sameFamily, true]
	]) mine.forEach((a, i) => {
		if (place[i] >= 0) return;
		const at = [...free].find((k) => same(a, published[k]));
		if (at === void 0) return;
		place[i] = at;
		free.delete(at);
		if (wrong) other.add(i);
	});
	const out = [];
	const strangers = mine.filter((_, i) => place[i] < 0).map((a) => a.shown);
	const theirs = named(published.map((p) => p.shown));
	if (strangers.length) out.push({
		level: "bad",
		text: `Not among the published authors: ${named(strangers)}. The published ${published.length === 1 ? "author is" : "authors are"} ${theirs}.`
	});
	for (const i of other) out.push({
		level: "bad",
		text: `The entry has ${mine[i].shown}, but the published author is ${published[place[i]].shown}.`
	});
	const left = [...free].map((k) => published[k].shown);
	if (left.length && !more && !strangers.length) out.push({
		level: "warn",
		text: `${left.length === 1 ? "An author is" : `${left.length} authors are`} missing: ${named(left)}.`
	});
	const order = place.filter((k) => k >= 0);
	if (order.some((k, i) => i && k < order[i - 1]) || more && !strangers.length && order.some((k, i) => k !== i)) out.push({
		level: "warn",
		text: `The authors are in a different order. Published: ${theirs}.`
	});
	if (!out.length) out.push({
		level: "ok",
		text: left.length ? `The ${mine.length === 1 ? "author" : `${mine.length} authors`} named here match. ${left.length} more ${left.length === 1 ? "is" : "are"} published.` : mine.length === 1 ? "The author matches." : `All ${mine.length} authors match.`
	});
	return out;
}
/** Compares an entry with a published record { titles, authors: [{ family, given, shown }], years, doi }. */
function compareRecord(entry, record) {
	const f = entry.fields;
	const out = [];
	const alike = Math.max(...record.titles.map((t) => similarity(f.title ?? "", t)), 0);
	if (f.title) out.push(alike > .85 ? {
		level: "ok",
		text: "The title matches."
	} : {
		level: alike > .55 ? "warn" : "bad",
		text: `The published title is "${record.titles[0]}".`
	});
	out.push(...compareAuthors(f.author, record.authors));
	const year = yearOf(f);
	if (year && record.source === "OpenAlex" && record.years.some((y) => Math.abs(y - year) === 1)) out.push({
		level: "ok",
		text: `The year is close: OpenAlex has ${record.years[0]}, which may be the preprint.`
	});
	else if (year && record.years.length) out.push(record.years.includes(+year) ? {
		level: "ok",
		text: "The year matches."
	} : {
		level: "warn",
		text: `Published in ${[...new Set(record.years)].join(" or ")}, but the entry says ${year}.`
	});
	return out;
}
const crossrefRecord = (w) => ({
	doi: w.DOI,
	titles: (w.title ?? []).flatMap((t) => [t, ...(w.subtitle ?? []).map((s) => `${t}: ${s}`)]),
	authors: (w.author ?? []).filter((a) => a.family ?? a.name).map((a) => person(a.family ?? a.name, a.given ?? "", [a.given, a.family ?? a.name].filter(Boolean).join(" "))),
	years: [
		"issued",
		"published-print",
		"published-online",
		"published"
	].map((k) => w[k]?.["date-parts"]?.[0]?.[0]).filter(Boolean),
	source: "Crossref"
});
const fromDatacite = (a) => ({
	doi: a.doi,
	titles: (a.titles ?? []).map((t) => t.title),
	authors: (a.creators ?? []).filter((c) => c.familyName ?? c.name).map((c) => c.familyName ? person(c.familyName, c.givenName ?? "", [c.givenName, c.familyName].filter(Boolean).join(" ")) : c.nameType === "Organizational" ? person(c.name, "", c.name) : readAuthors(c.name).people[0]).filter(Boolean),
	years: [a.publicationYear, ...(a.dates ?? []).map((d) => +String(d.date).slice(0, 4))].filter(Boolean),
	source: "DataCite"
});
const fromOpenAlex = (w) => ({
	doi: w.doi?.replace(/^https:\/\/doi\.org\//, ""),
	titles: [w.display_name].filter(Boolean),
	authors: (w.authorships ?? []).flatMap((a) => readAuthors(a.author?.display_name).people.slice(0, 1)),
	years: [w.publication_year].filter(Boolean),
	source: "OpenAlex"
});
/** Looks an entry up in Crossref, DataCite and OpenAlex. Resolves to { items, doi } where doi is a suggestion. */
async function checkOnline(entry, get = fetch) {
	const ask = async (url) => {
		const r = await get(url, {
			signal: AbortSignal.timeout(2e4),
			credentials: "omit"
		});
		if (r.status === 404) return null;
		if (!r.ok) throw new Error(r.status === 429 ? "The lookup service is busy. Try again in a minute." : `The lookup service answered with an error (${r.status}).`);
		return r.json();
	};
	const f = entry.fields;
	const doi = doiOf(f);
	if (doi) {
		const path = doi.split("/").map(encodeURIComponent).join("/");
		let record = null;
		if (!/^10\.48550\//.test(doi)) record = (await ask(`https://api.crossref.org/works/${path}`))?.message;
		if (record) record = crossrefRecord(record);
		else {
			const d = await ask(`https://api.datacite.org/dois/${path}`);
			record = d && fromDatacite(d.data.attributes);
		}
		if (!record) return { items: [{
			level: "bad",
			text: `The DOI ${doi} was not found in Crossref or DataCite. Check it for typing mistakes.`
		}] };
		return { items: [{
			level: "ok",
			text: `The DOI exists (${record.source}).`
		}, ...compareRecord(entry, record)] };
	}
	if (!f.title) return { items: [{
		level: "warn",
		text: "There is no title or DOI to look up."
	}] };
	const [first] = readAuthors(f.author).people;
	const alike = (r) => Math.max(...r.titles.map((t) => similarity(f.title, t)));
	const score = (r) => alike(r) + (first && r.authors.some((a) => sameFamily(a, first)) ? .1 : 0) + (r.years.includes(+yearOf(f)) ? .05 : 0);
	const crossref = async () => ((await ask(`https://api.crossref.org/works?${new URLSearchParams({
		"query.bibliographic": `${plain(f.title)} ${surname(f.author)} ${yearOf(f) ?? ""}`.trim(),
		rows: "5"
	})}`))?.message.items ?? []).map(crossrefRecord);
	const openAlex = async () => ((await ask(`https://api.openalex.org/works?${new URLSearchParams({
		filter: `title.search:${plain(f.title)}`,
		"per-page": "5",
		select: "display_name,publication_year,authorships,doi"
	})}`))?.results ?? []).map(fromOpenAlex);
	let failed = null;
	let answered = 0;
	for (const [source, look] of [["Crossref", crossref], ["OpenAlex", openAlex]]) {
		let best;
		try {
			[best] = (await look()).filter((r) => r.titles.length).sort((a, b) => score(b) - score(a));
			answered++;
		} catch (e) {
			failed = e;
			continue;
		}
		if (!best || alike(best) < .85 || source === "OpenAlex" && f.author && best.authors.length && !best.authors.some((a) => first && sameFamily(a, first))) continue;
		return {
			items: [{
				level: "ok",
				text: `A matching publication was found in ${source}.`
			}, ...compareRecord(entry, best)],
			doi: best.doi && !/^10\.48550\//.test(best.doi) ? best.doi : void 0
		};
	}
	if (!answered) throw failed;
	return { items: [{
		level: "warn",
		text: `No match was found in ${failed ? "the index that answered" : "Crossref or OpenAlex"}. That is common for books, theses and websites, so check this one yourself.`
	}] };
}
// engine/project/project.js
const encode = (s) => new TextEncoder().encode(s);
function decode(bytes) {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("windows-1252").decode(bytes);
	}
}
const isTypst = (p) => /\.typ$/i.test(p);
const isTex = (p) => /\.(tex|ltx)$/i.test(p);
/** Picks the file to compile: one with \documentclass, preferring usual names and shallow folders. */
function detectMain(files) {
	const score = (p) => {
		const source = decode(files[p]).replace(/(^|[^\\])%.*$/gm, "$1");
		if (!/\\documentclass|\\documentstyle/.test(source)) return -1;
		const name = p.split("/").pop().toLowerCase();
		return (/\\begin\{document\}/.test(source) ? 100 : 0) - p.split("/").length * 10 + (/^(main|ms|root)\./.test(name) ? 8 : /^(paper|article|thesis|report|manuscript|index|document)\./.test(name) ? 5 : 0) - (/template|sample|example|supp|appendix|response|cover/.test(name) ? 4 : 0);
	};
	const ranked = Object.keys(files).filter(isTex).map((p) => [score(p), p]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
	if (ranked.length) return ranked[0][1];
	return Object.keys(files).filter(isTypst).sort((a, b) => a.split("/").length - b.split("/").length || Number(/(^|\/)main\.typ$/i.test(b)) - Number(/(^|\/)main\.typ$/i.test(a)) || a.localeCompare(b))[0] ?? null;
}
// engine/references/citations.js
/** Everything that is wrong with a key, without going online. */
function localIssues(key, library) {
	const found = library.entries.filter((e) => e.key === key);
	if (!found.length) {
		if (library.bibitems.has(key)) return [];
		return [{
			level: "bad",
			text: library.entries.length ? "This key is not in any .bib file." : "This project has no .bib entries yet. Add your .bib file first."
		}];
	}
	return [...found.length > 1 ? [{
		level: "warn",
		text: `The key is used by ${found.length} entries.`
	}] : [], ...checkEntry(found[0])];
}
/** Reads every bibliography entry and citation in `files`. */
function readCitations(files) {
	const entries = [];
	const errors = [];
	const bibitems = /* @__PURE__ */ new Set();
	const cites = [];
	for (const [file, bytes] of Object.entries(files)) if (/\.bib$/i.test(file)) {
		const r = parseBib(decode(bytes));
		entries.push(...r.entries.map((e) => ({
			...e,
			file
		})));
		errors.push(...r.errors.map((e) => ({
			...e,
			file
		})));
	} else if (isTex(file)) {
		const text = decode(bytes);
		for (const m of text.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\{([^{}]+)\}/g)) bibitems.add(m[1].trim());
		cites.push(...findCites(text).map((c) => ({
			key: c.key,
			file,
			line: c.line
		})));
	}
	return {
		library: {
			entries,
			errors,
			bibitems,
			keys: /* @__PURE__ */ new Set([...entries.map((e) => e.key), ...bibitems])
		},
		cites
	};
}
/**
* Resolves to { ok, citations: [{ key, places, missing, notes, suggestedDoi }], bibErrors, unused }.
* With `online`, each entry is also looked up in Crossref, DataCite and OpenAlex, one at a time.
*/
async function checkCitations(files, { online = false, fetch = globalThis.fetch } = {}) {
	const { library, cites } = readCitations(files);
	const places = /* @__PURE__ */ new Map();
	for (const { key, file, line } of cites) places.set(key, [...places.get(key) ?? [], {
		file,
		line
	}]);
	const citations = [];
	for (const [key, where] of places) {
		const c = {
			key,
			places: where,
			missing: !library.keys.has(key),
			notes: localIssues(key, library)
		};
		const entry = library.entries.find((e) => e.key === key);
		if (online && entry) try {
			const r = await checkOnline(entry, fetch);
			c.notes.push(...r.items);
			if (r.doi) c.suggestedDoi = r.doi;
		} catch (e) {
			c.notes.push({
				level: "warn",
				text: `Not checked online: ${e.message}`
			});
		}
		citations.push(c);
	}
	return {
		ok: !library.errors.length && citations.every((c) => !c.missing),
		citations,
		bibErrors: library.errors.map(({ file, line, message }) => ({
			file,
			line,
			message
		})),
		unused: library.entries.map((e) => e.key).filter((k) => !places.has(k))
	};
}
// engine/compilation/environment.mjs
const WIN$3 = process.platform === "win32";
/** A document can read the environment of its engine, so keys and passwords stay out of it. */
const cleanEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !/^LATEXIC_|KEY$|TOKEN|SECRET|PASSW/i.test(k)));
function killTree(child) {
	if (WIN$3 && child.pid) execFile("taskkill", [
		"/PID",
		String(child.pid),
		"/T",
		"/F"
	], { windowsHide: true }, () => {});
	else child.kill("SIGKILL");
}
/** { size, time } of files outside the project, or null for one that is gone. */
const stampOf = (file) => stat(file).then((s) => `${s.size}:${s.mtimeMs}`, () => null);
const home = os.homedir();
const FONTS = WIN$3 ? [path.join(process.env.SystemRoot ?? "C:\\Windows", "Fonts"), path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "Windows", "Fonts")] : process.platform === "darwin" ? [
	"/Library/Fonts",
	"/System/Library/Fonts",
	path.join(home, "Library", "Fonts")
] : [
	"/usr/share/fonts",
	"/usr/local/share/fonts",
	path.join(home, ".fonts"),
	path.join(home, ".local", "share", "fonts")
];
/** Changes when a font is installed or removed. */
const fontsStamp = async () => (await Promise.all(FONTS.map(stampOf))).join("|");
// engine/media/images.mjs
const MARK = "LatexicPicture";
const WORTH = 25e4;
const sha$1 = (b) => createHash("sha1").update(b).digest();
/** The parts of a PNG that can be handled here, or null. */
function readPng(b) {
	if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0xd0a1a0a) return null;
	const png = {
		idat: [],
		palette: null,
		x: null,
		y: null
	};
	for (let p = 8; p + 12 <= b.length;) {
		const n = b.readUInt32BE(p);
		const type = b.toString("latin1", p + 4, p + 8);
		const data = b.subarray(p + 8, p + 8 + n);
		if (data.length !== n) return null;
		if (type === "IHDR") Object.assign(png, {
			w: data.readUInt32BE(0),
			h: data.readUInt32BE(4),
			depth: data[8],
			type: data[9],
			interlaced: data[12]
		});
		else if (type === "PLTE") png.palette = data;
		else if (type === "IDAT") png.idat.push(data);
		else if (type === "tRNS" || type === "iCCP") return null;
		else if (type === "gAMA" && Math.abs(data.readUInt32BE(0) - 45455) > 100) return null;
		else if (type === "pHYs" && data[8] === 1 && data.readUInt32BE(0) && data.readUInt32BE(4)) {
			png.x = data.readUInt32BE(0);
			png.y = data.readUInt32BE(4);
		}
		p += 12 + n;
	}
	const { w, h, depth, type, interlaced } = png;
	if (!png.idat.length || depth !== 8 || interlaced || ![
		0,
		2,
		3,
		4,
		6
	].includes(type) || type === 3 && !png.palette || w * h < WORTH || w * h > 2e8 || w > 65500 || h > 65500) return null;
	return png;
}
function resolution({ x, y }) {
	if (!x) return [
		72,
		72,
		2
	];
	const allowed = x === y ? 2e-4 : 1e-5;
	for (const [perMetre, unit] of [[.0254, 2], [.01, 3]]) {
		const whole = [x, y].map((v) => Math.round(v * perMetre));
		if ([x, y].every((v, i) => Math.abs(v * perMetre / whole[i] - 1) < allowed)) return [...whole, unit];
	}
	return null;
}
function standIn(png, id) {
	const segment = (type, ...parts) => {
		const data = Buffer.concat(parts);
		return Buffer.concat([Buffer.from([
			255,
			type,
			data.length + 2 >> 8,
			data.length + 2 & 255
		]), data]);
	};
	const u16 = (...v) => Buffer.from(v.flatMap((n) => [n >> 8, n & 255]));
	const u32 = (...v) => Buffer.from(v.flatMap((n) => [
		n >>> 24,
		n >> 16 & 255,
		n >> 8 & 255,
		n & 255
	]));
	const res = resolution(png);
	if (!res) return null;
	const [x, y, unit] = res;
	const exif = Buffer.concat([
		Buffer.from("Exif\0\0MM\0*", "latin1"),
		u32(8),
		u16(3),
		u16(282, 5),
		u32(1, 50),
		u16(283, 5),
		u32(1, 58),
		u16(296, 3),
		u32(1),
		u16(unit, 0),
		u32(0),
		u32(x, 1),
		u32(y, 1)
	]);
	return Buffer.concat([
		Buffer.from([255, 216]),
		segment(225, exif),
		segment(219, Buffer.from([0]), Buffer.alloc(64, 1)),
		segment(192, Buffer.from([8]), u16(png.h, png.w), Buffer.from([
			1,
			1,
			17,
			0
		])),
		segment(218, Buffer.from([
			1,
			1,
			0,
			0,
			63,
			0
		])),
		Buffer.from(`${MARK}:${id.toString("hex", 0, 8)};`, "latin1"),
		Buffer.from([255, 217])
	]);
}
function separate() {
	const { parentPort } = __require("node:worker_threads");
	const { deflateSync, inflateSync } = __require("node:zlib");
	parentPort.on("message", ({ data, w, h, colours }) => {
		try {
			const all = inflateSync(data);
			const step = colours + 1;
			if (all.length < h * (w * step + 1)) throw new Error("The picture is cut short.");
			const colour = Buffer.allocUnsafe(h * (w * colours + 1));
			const alpha = Buffer.allocUnsafe(h * (w + 1));
			let opaque = true;
			let before = new Uint8Array(w);
			let row = new Uint8Array(w);
			let [i, c, a] = [
				0,
				0,
				0
			];
			for (let y = 0; y < h; y++) {
				const filter = all[i++];
				colour[c++] = filter;
				alpha[a++] = filter;
				for (let x = 0; x < w; x++) {
					colour[c++] = all[i++];
					if (colours === 3) {
						colour[c++] = all[i++];
						colour[c++] = all[i++];
					}
					const v = alpha[a++] = all[i++];
					if (!opaque) continue;
					const left = x ? row[x - 1] : 0;
					const up = before[x];
					let guess = 0;
					if (filter === 1) guess = left;
					else if (filter === 2) guess = up;
					else if (filter === 3) guess = left + up >> 1;
					else if (filter === 4) {
						const corner = x ? before[x - 1] : 0;
						const [p, q, r] = [
							Math.abs(up - corner),
							Math.abs(left - corner),
							Math.abs(left + up - 2 * corner)
						];
						guess = p <= q && p <= r ? left : q <= r ? up : corner;
					}
					if ((row[x] = v + guess) !== 255) opaque = false;
				}
				[before, row] = [row, before];
			}
			parentPort.postMessage({
				colour: deflateSync(colour, { level: 6 }),
				alpha: opaque ? null : deflateSync(alpha, { level: 6 })
			});
		} catch (e) {
			parentPort.postMessage({ error: e.message });
		}
	});
}
function createImages(folder) {
	const known = /* @__PURE__ */ new Map();
	let preparing = Promise.resolve();
	const checked = /* @__PURE__ */ new Map();
	async function split(jobs) {
		const count = Math.min(jobs.length, Math.max(1, Math.min(4, os.availableParallelism() - 1)));
		await Promise.all(Array.from({ length: count }, async () => {
			const worker = new Worker$1(`(${separate})()`, { eval: true });
			worker.unref();
			try {
				for (let job; job = jobs.shift();) {
					const r = await new Promise((resolve, reject) => {
						worker.once("message", resolve).once("error", reject);
						worker.postMessage({
							data: Buffer.concat(job.png.idat),
							w: job.png.w,
							h: job.png.h,
							colours: job.png.type === 6 ? 3 : 1
						});
					}).finally(() => worker.removeAllListeners("error"));
					job.done(r);
				}
			} finally {
				worker.terminate();
			}
		}));
	}
	/** Resolves to `files` with large pictures replaced by their stand-ins, and starts preparing the pictures. */
	async function lighten(files) {
		const out = { ...files };
		const jobs = [];
		const using = [];
		for (const [name, bytes] of Object.entries(files)) {
			if (!/\.png$/i.test(name)) continue;
			const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
			const hash = sha$1(data);
			const id = hash.toString("hex", 0, 8);
			using.push([name, id]);
			if (checked.has(id)) continue;
			const png = readPng(data);
			const tiny = png && standIn(png, hash);
			checked.set(id, tiny);
			if (!tiny) continue;
			const facts = {
				w: png.w,
				h: png.h,
				type: png.type,
				palette: png.palette && Buffer.from(png.palette)
			};
			if (png.type < 4) {
				known.set(id, {
					...facts,
					colour: Buffer.concat(png.idat),
					alpha: null
				});
				continue;
			}
			const kept = path.join(folder, `${hash.toString("hex")}.bin`);
			const saved = await readFile(kept).catch(() => null);
			if (saved?.length > 8 && saved.length === 8 + saved.readUInt32BE(0) + saved.readUInt32BE(4)) {
				const cut = 8 + saved.readUInt32BE(0);
				known.set(id, {
					...facts,
					colour: saved.subarray(8, cut),
					alpha: cut < saved.length ? saved.subarray(cut) : null
				});
				continue;
			}
			jobs.push({
				png,
				done: (r) => {
					if (r.error) {
						checked.set(id, null);
						console.error("Picture left as it is:", r.error);
						return;
					}
					const colour = Buffer.from(r.colour);
					const alpha = r.alpha && Buffer.from(r.alpha);
					known.set(id, {
						...facts,
						colour,
						alpha
					});
					const sizes = Buffer.alloc(8);
					sizes.writeUInt32BE(colour.length, 0);
					sizes.writeUInt32BE(alpha?.length ?? 0, 4);
					const temp = `${kept}.${process.pid}.new`;
					mkdir(folder, { recursive: true }).then(() => writeFile(temp, Buffer.concat([
						sizes,
						colour,
						...alpha ? [alpha] : []
					]))).then(() => rename(temp, kept)).catch(() => {});
				}
			});
		}
		if (jobs.length) {
			const before = preparing;
			preparing = split(jobs).catch(() => {}).then(() => before);
		}
		for (const [name, id] of using) if (checked.get(id)) out[name] = checked.get(id);
		if (checked.size > 400) {
			const now = new Set(using.map(([, id]) => id));
			for (const id of [...checked.keys()]) if (!now.has(id)) {
				checked.delete(id);
				known.delete(id);
			}
		}
		return out;
	}
	/** Puts the real pictures into a PDF, as an update at its end. Throws when it cannot. */
	async function restore(pdf) {
		await preparing;
		const text = pdf.toString("latin1");
		const found = [];
		for (const m of text.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*(<<(?:[^<>]|<<[^<>]*>>){0,600}>>)\s*stream\r?\n/g)) {
			if (!/\/DCTDecode/.test(m[2])) continue;
			const start = m.index + m[0].length;
			const id = new RegExp(`${MARK}:([0-9a-f]{16});`).exec(text.slice(start, start + 1e3))?.[1];
			if (!id) continue;
			const picture = known.get(id);
			if (!picture) {
				checked.delete(id);
				throw new Error("A picture is missing.");
			}
			found.push([Number(m[1]), picture]);
		}
		if (found.length !== text.split(`${MARK}:`).length - 1) throw new Error("A picture was not found in the PDF.");
		if (!found.length) return pdf;
		const previous = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)?.[1]);
		const trailer = /^\d+ 0 obj\s*(<<(?:[^<>]|<[0-9a-f]*>)*>>)/i.exec(text.slice(previous, previous + 4e3))?.[1];
		const [root, info, ids, size] = [
			/\/Root\s+\d+ 0 R/,
			/\/Info\s+\d+ 0 R/,
			/\/ID\s*\[[^\]]*\]/,
			/\/Size\s+(\d+)/
		].map((r) => r.exec(trailer ?? ""));
		if (!root || !size) throw new Error("The PDF has an unknown form.");
		const parts = [pdf, Buffer.from("\n")];
		let at = pdf.length + 1;
		let next = Number(size[1]);
		const places = /* @__PURE__ */ new Map();
		const write = (n, dict, data) => {
			places.set(n, at);
			for (const b of [
				Buffer.from(`${n} 0 obj\n<<${dict}/Length ${data.length}>>\nstream\n`, "latin1"),
				data,
				Buffer.from("\nendstream\nendobj\n")
			]) {
				parts.push(b);
				at += b.length;
			}
		};
		const masks = /* @__PURE__ */ new Map();
		for (const [n, p] of found) {
			const picture = (space, colours) => `/Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/BitsPerComponent 8/ColorSpace${space}/Filter/FlateDecode/DecodeParms<</Predictor 15/Colors ${colours}/BitsPerComponent 8/Columns ${p.w}>>`;
			if (p.alpha && !masks.has(p)) {
				masks.set(p, next);
				write(next++, picture("/DeviceGray", 1), p.alpha);
			}
			const mask = p.alpha ? `/SMask ${masks.get(p)} 0 R` : "";
			write(n, picture(p.type === 3 ? `[/Indexed/DeviceRGB ${p.palette.length / 3 - 1}<${p.palette.toString("hex")}>]` : p.type === 2 || p.type === 6 ? "/DeviceRGB" : "/DeviceGray", p.type === 2 || p.type === 6 ? 3 : 1) + mask, p.colour);
		}
		const self = next++;
		places.set(self, at);
		const numbers = [...places.keys()].sort((a, b) => a - b);
		const table = Buffer.alloc(numbers.length * 6);
		numbers.forEach((n, i) => {
			table[i * 6] = 1;
			table.writeUInt32BE(places.get(n), i * 6 + 1);
		});
		const start = at;
		write(self, `/Type/XRef/Size ${next}${root[0]}${info?.[0] ?? ""}${ids?.[0] ?? ""}/Prev ${previous}/W[1 4 1]/Index[${numbers.map((n) => `${n} 1`).join(" ")}]`, table);
		parts.push(Buffer.from(`startxref\n${start}\n%%EOF\n`));
		return Buffer.concat(parts);
	}
	return {
		lighten,
		restore
	};
}
// engine/setup/fetch.mjs
const VERSION$1 = "0.17.0";
const TYPST_VERSION = "0.15.1";
const TYPSTS = {
	"win32-x64": ["x86_64-pc-windows-msvc.zip", "19ce3551153c2fe7ee9fa2f95208310c8f4d3209fedb699e0333faf8913f6736"],
	"win32-arm64": ["aarch64-pc-windows-msvc.zip", "4ab28e1b71ec3184d38d580ab797f499b6770d952b6b19167be5cea5c2662e14"],
	"linux-x64": ["x86_64-unknown-linux-musl.tar.xz", "a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c"],
	"linux-arm64": ["aarch64-unknown-linux-musl.tar.xz", "5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee"],
	"darwin-x64": ["x86_64-apple-darwin.tar.xz", "7f9fdd9584866245de9a79e0add8f9236fae6f40a8a45e2c4771ccc14db4e0fa"],
	"darwin-arm64": ["aarch64-apple-darwin.tar.xz", "48f62ed034aa3a7978309579ac6ca00045e2ef0da73114e8af27cfd8e74dc05a"]
};
const BUILDS = {
	"win32-x64": ["x86_64-pc-windows-msvc.zip", "f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f"],
	"linux-x64": ["x86_64-unknown-linux-musl.tar.gz", "8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7"],
	"linux-arm64": ["aarch64-unknown-linux-musl.tar.gz", "b10954a95404f3ab2328d2fa59a5ebab8e657f893fab096f98be8db7c0c979b8"],
	"darwin-x64": ["x86_64-apple-darwin.tar.gz", "7c90ef5b6ddb1eb1937e4337add5237b79338e4b9676459fa91187d24d6cdf80"],
	"darwin-arm64": ["aarch64-apple-darwin.tar.gz", "a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667"]
};
const MAC_BIBER = ["MacOS/biber-darwin_universal.tar.gz", "182e1efa074d8a2a23a8893f2a22440d4e463cce55e4ed02076ac4c0ee0614b2"];
const BIBERS = {
	"win32-x64": ["Windows/biber-MSWIN64.zip", "c103bffc5ae0a7f513e7c26b6d394e9be6cf41952959c5d604ee2e6581b5dea2"],
	"linux-x64": ["Linux/biber-linux_x86_64.tar.gz", "129d2e0332a57e985ffa253e5e9fbd28ef99af5a068d1b141145211969aa8999"],
	"darwin-x64": MAC_BIBER,
	"darwin-arm64": MAC_BIBER
};
const exists$2 = (p) => access(p).then(() => true, () => false);
async function download(url, expected) {
	const res = await fetch(url).catch((e) => {
		throw new Error(`${new URL(url).host} could not be reached: ${e.cause?.message ?? e.message}`);
	});
	if (!res.ok) throw new Error(`Download failed: HTTP ${res.status} for ${url}`);
	const data = new Uint8Array(await res.arrayBuffer());
	const got = createHash("sha256").update(data).digest("hex");
	if (got !== expected) throw new Error(`Checksum mismatch for ${url}: expected ${expected}, got ${got}`);
	return data;
}
/** Puts the engine for `target` (such as "linux-x64") in `dir`, unless it is there already. */
async function fetchEngine({ dir, target = `${process.platform}-${process.arch}`, onProgress = () => {} }) {
	const exeEnding = target.startsWith("win32") ? ".exe" : "";
	if (!BUILDS[target]) throw new Error(`There is no LaTeX engine for ${target}.`);
	const [suffix, sum] = BUILDS[target];
	async function install(name, url, expected) {
		const file = name + exeEnding;
		if (await exists$2(path.join(dir, name, file))) return;
		onProgress(`downloading ${name}`);
		const data = await download(url, expected);
		await mkdir(dir, { recursive: true });
		const temp = await mkdtemp(path.join(dir, `.${name}-`));
		try {
			if (url.endsWith(".zip")) await writeFile(path.join(temp, file), unzipSync(data)[file]);
			else {
				await writeFile(path.join(temp, "download.tar.gz"), data);
				execFileSync("tar", ["-xzf", "download.tar.gz"], { cwd: temp });
				const found = (await readdir(temp)).find((f) => f.startsWith(name));
				if (found !== file) await rename(path.join(temp, found), path.join(temp, file));
				await chmod(path.join(temp, file), 493);
			}
			await mkdir(path.join(dir, name), { recursive: true });
			await rename(path.join(temp, file), path.join(dir, name, file));
		} finally {
			await rm(temp, {
				recursive: true,
				force: true
			});
		}
	}
	const biber = BIBERS[target];
	if (!biber) onProgress(`There is no Biber for ${target}, so documents that use biblatex will not compile.`);
	await Promise.all([install("tectonic", `https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${VERSION$1}/tectonic-${VERSION$1}-${suffix}`, sum), biber && install("biber", `https://downloads.sourceforge.net/project/biblatex-biber/biblatex-biber/2.17/binaries/${biber[0]}`, biber[1])]);
}
/** Puts the Typst program for `target` in `dir`, with its licence, unless it is there already. */
async function fetchTypst({ dir, target = `${process.platform}-${process.arch}`, onProgress = () => {} }) {
	const file = `typst${target.startsWith("win32") ? ".exe" : ""}`;
	if (await exists$2(path.join(dir, "typst", file))) return;
	if (!TYPSTS[target]) throw new Error(`There is no Typst for ${target}.`);
	const [suffix, sum] = TYPSTS[target];
	onProgress("Downloading Typst (only the first time)");
	const data = await download(`https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${suffix}`, sum);
	const folder = `typst-${suffix.replace(/\.(zip|tar\.xz)$/, "")}`;
	await mkdir(dir, { recursive: true });
	const temp = await mkdtemp(path.join(dir, ".typst-"));
	try {
		if (suffix.endsWith(".zip")) {
			const all = unzipSync(data);
			await mkdir(path.join(temp, folder));
			for (const n of [
				file,
				"LICENSE",
				"NOTICE"
			]) if (all[`${folder}/${n}`]) await writeFile(path.join(temp, folder, n), all[`${folder}/${n}`]);
		} else {
			await writeFile(path.join(temp, "download.tar.xz"), data);
			execFileSync("tar", ["-xJf", "download.tar.xz"], { cwd: temp });
			await chmod(path.join(temp, folder, file), 493);
		}
		await rename(path.join(temp, folder), path.join(dir, "typst"));
	} finally {
		await rm(temp, {
			recursive: true,
			force: true
		});
	}
}
// engine/compilation/problems.mjs
const stripComment = (s) => s.replace(/\s+$/, "");
/** Finds the offending source text for each "! message" in a TeX log. */
function logErrors(log) {
	const lines = log.split(/\r?\n/);
	const found = [];
	for (let i = 0; i < lines.length; i++) {
		if (!lines[i].startsWith("! ")) continue;
		const message = lines[i].slice(2);
		for (let j = i + 1; j < Math.min(i + 25, lines.length) && !lines[j].startsWith("! "); j++) {
			const m = /^l\.(\d+) ?(.*)$/.exec(lines[j]);
			if (m) {
				found.push({
					message,
					line: +m[1],
					context: stripComment(m[2])
				});
				break;
			}
		}
	}
	return found;
}
function resolveFile(name, files) {
	const clean = name.replace(/\\/g, "/").replace(/^\.\//, "");
	return [clean, `${clean}.tex`].find((n) => files.includes(n)) ?? null;
}
function parseProblems(stderr, log, files, main, blg = "") {
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (p) => {
		const key = [
			p.severity,
			p.file,
			p.line,
			p.message
		].join("|");
		if (!seen.has(key)) {
			seen.add(key);
			out.push(p);
		}
	};
	const details = logErrors(log);
	for (const line of stderr.split(/\r?\n/)) {
		const m = /^(error|warning): (.*)$/.exec(line);
		if (!m) continue;
		const [, severity, rest] = m;
		if (/^\s{2,}\S|Requested font "|^\S+:\d+:\s+->|warnings were issued by|ToUnicode CMap|nullfont|Object @page\.\d+ already defined|xdvipdfmx|omitting circular Makefile|did not produce ".*\.xdv"/.test(rest)) continue;
		const at = /^(.*?):(\d+): (.*)$/.exec(rest);
		if (at) {
			const file = resolveFile(at[1], files);
			let message = at[3];
			if (severity === "error") {
				const d = details.find((e) => e.line === +at[2] && e.message.startsWith(message.slice(0, 40)));
				const token = d && /Undefined control sequence/.test(message) && /\\([A-Za-z@]+|.)$/.exec(d.context);
				if (token) message = `Undefined control sequence ${token[0]}`;
			}
			if (/runsystem\(/.test(message)) message = "Running shell commands from a document is turned off.";
			if (message.trim()) add({
				severity,
				file,
				line: file ? +at[2] : null,
				message
			});
		} else if (/program not found/.test(rest)) add({
			severity,
			file: null,
			line: null,
			message: "This document needs a helper program (such as Biber) that is not installed."
		});
		else if (/Access is denied/.test(rest)) add({
			severity,
			file: null,
			line: null,
			message: "The document tried to write a file outside its own folder, so it was blocked."
		});
		else if (!/accessing absolute path|errors were issued by|halted on potentially-recoverable/.test(rest)) add({
			severity,
			file: null,
			line: null,
			message: rest
		});
	}
	for (const m of blg.matchAll(/^(?:Warning--(.*)|(I couldn't open (?:database|style) file .*|I found no .*)|(?:\[\d+\] \S+> )?(WARN|ERROR) - (.*))\r?$/gm)) add({
		severity: m[2] || m[3] === "ERROR" ? "error" : "warning",
		file: null,
		line: null,
		message: `Bibliography: ${m[1] ?? m[2] ?? m[4]}`
	});
	for (const m of log.replace(/\r/g, "").matchAll(/^(?:LaTeX|Package (\S+)) Warning: ([\s\S]*?)(?:\n\s*\n|$(?![\s\S]))/gm)) {
		const text = m[2].replace(/\n\([^)]*\)\s*/g, " ").replace(/\n/g, "").replace(/\s+/g, " ").trim();
		if (/There were undefined|Label\(s\) may have changed|rerun|inputenc package ignored/i.test(text)) continue;
		const at = / on input line (\d+)\.?$/.exec(text);
		const single = files.filter((f) => f.endsWith(".tex")).length === 1;
		add({
			severity: "warning",
			file: at && single ? main : null,
			line: at && single ? +at[1] : null,
			message: (m[1] ? `${m[1]}: ` : "") + (single ? text.replace(/ on input line \d+\.?$/, "") : text)
		});
	}
	return out.sort((a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1));
}
// engine/compilation/progress.mjs
const INPUT = /(?:^|[^\\])%.*$|\\(?:input|include|subfile)\s*\{?\s*([^\s{}\\]+)\s*\}?/gm;
const PIECE = /(?:^|[^\\])%.*$|\\(part|chapter|section|subsection)\*?\s*(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}|\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}|\\begin\s*\{(tikzpicture|tabular[x*]?|longtable)\}/gm;
const utf8 = (s) => Buffer.from(s, "latin1").toString("utf8");
const readable = (s) => utf8(s).replace(/\\label\s*\{[^{}]*\}/g, "").replace(/\\(?:texorpdfstring)\s*\{([^{}]*)\}\s*\{[^{}]*\}/g, "$1").replace(/\\[a-zA-Z]+\*?\s*/g, "").replace(/[{}$~]/g, (c) => c === "~" ? " " : "").replace(/\s+/g, " ").trim();
/** Where each source file starts, and the headings, pictures and tables in between, as parts (0 to 1) of all the source in reading order. */
function readDocument(files, main) {
	const starts = /* @__PURE__ */ new Map();
	const pieces = [];
	let total = 0;
	const visit = (name, depth) => {
		const text = Buffer.from(files[name]).toString("latin1");
		starts.set(name, total);
		const body = name === main ? Math.max(0, text.indexOf("\\begin{document}")) : 0;
		let from = 0;
		const take = (to) => {
			for (const m of text.slice(from, to).matchAll(PIECE)) {
				if (from + m.index < body || !m[1] && m[3] === void 0 && !m[4]) continue;
				const after = text.slice(from + m.index + m[0].length, from + m.index + m[0].length + 2500);
				const label = /^(?:(?!\\(?:section|subsection|chapter|part|begin\s*\{(?:figure|table|equation|align))\b)[\s\S])*?\\label\s*\{([^{}]+)\}/.exec(after)?.[1];
				pieces.push({
					kind: m[1] ? "section" : m[4] ? m[4] === "tikzpicture" ? "drawing" : "table" : "image",
					name: m[1] ? readable(m[2]) : m[4] ? "" : utf8(m[3]).trim(),
					level: [
						"part",
						"chapter",
						"section",
						"subsection"
					].indexOf(m[1]),
					file: name,
					at: total + m.index,
					label
				});
			}
			total += to - from;
			from = to;
		};
		if (depth < 8) for (const m of text.matchAll(INPUT)) {
			if (!m[1]) continue;
			const wanted = m[1].replace(/^\.\//, "");
			const folder = main.includes("/") ? main.slice(0, main.lastIndexOf("/") + 1) : "";
			const file = [wanted, `${wanted}.tex`].map((n) => folder + n).find((n) => files[n] && isTex(n));
			if (!file || starts.has(file)) continue;
			take(m.index);
			visit(file, depth + 1);
		}
		take(text.length);
	};
	visit(main, 0);
	const whole = Math.max(1, total);
	return {
		starts: new Map([...starts].map(([n, at]) => [n, at / whole])),
		pieces: pieces.filter((p) => p.name || p.kind !== "section").map((p) => ({
			...p,
			at: p.at / whole
		}))
	};
}
/** The steps of a document that was made earlier, when nobody wrote them down. */
function retell(files, main) {
	const { pieces } = readDocument(files, main);
	return [{
		type: "round",
		round: 1,
		of: 1,
		pieces: pieces.map(({ kind, name, file, level }) => ({
			kind,
			name,
			file,
			level
		}))
	}, {
		type: "done",
		pieces: [...pieces.keys()]
	}];
}
/** The pages that things were on in the pass before: { labels: Map, titles: Map }, from the .aux files. */
function pagesBefore(refs) {
	const labels = /* @__PURE__ */ new Map();
	const titles = /* @__PURE__ */ new Map();
	for (const [name, data] of refs) {
		if (!name.endsWith(".aux")) continue;
		const text = data.toString("latin1");
		for (const m of text.matchAll(/^\\newlabel\{([^{}]+)\}\{\{[^\n]*?\}\{(\d+)\}/gm)) labels.set(m[1], Number(m[2]));
		for (const m of text.matchAll(/^\\@writefile\{toc\}\{\\contentsline \{\w+\}\{(?:\\numberline \{[^{}]*\})?(.*?)\}\{(\d+)\}/gm)) titles.set(readable(m[1]), Number(m[2]));
	}
	return {
		labels,
		titles
	};
}
const TEX = .7;
/**
* `pages` is the number of pages last time (0 when unknown), `settled` whether references from last time are there.
* `report(message, percent)` is called when the percentage goes up, and `step(what)` for each thing that is finished:
* { type: 'round', round, of, pieces } first, then { type: 'done', pieces: [index] }, { type: 'page', page }, { type: 'write', page, of },
* { type: 'bibliography' } and { type: 'package', name }.
*/
function createMeter({ files, main, pages = 0, settled = false, report, step = () => {} }) {
	const all = Object.entries(files).filter(([n]) => isTex(n)).map(([, b]) => Buffer.from(b).toString("latin1")).join("\n");
	const { starts, pieces } = readDocument(files, main);
	const expected = settled ? 1 : /\\[a-zA-Z]*cite|\\bibliography|\\printbibliography/.test(all) ? 4 : /\\(?:ref|eqref|pageref|autoref|cref|tableofcontents|label)\b/.test(all) ? 3 : 2;
	let passes = 0;
	let shown = 0;
	let known = pages;
	let writing = false;
	let tail = "";
	let count = 0;
	let reached = 0;
	let reachedAt = 0;
	let message = "Compiling";
	let left = /* @__PURE__ */ new Set();
	let on = [];
	const send = (part) => {
		const total = Math.max(expected, passes);
		const percent = Math.min(99, Math.round((passes - 1 + part) / total * 100));
		if (percent > shown) {
			shown = percent;
			report(message, percent);
		}
	};
	/** Ticks off what was read before `to`, or was on a page up to `page`. */
	function finish(to, page = 0) {
		const done = [...left].filter((i) => on[i] ? on[i] <= page || to === 1e400 : pieces[i].at < to);
		for (const i of done) left.delete(i);
		if (done.length) step({
			type: "done",
			pieces: done
		});
	}
	function update() {
		if (writing) {
			send(TEX + .30000000000000004 * Math.min(1, count / Math.max(1, known, count)));
			return;
		}
		if (known) {
			send(TEX * Math.min(1, count / known));
			return;
		}
		const perPage = reachedAt > 1 ? reached / reachedAt : .03;
		const next = Math.min(1, ...[...starts.values()].filter((s) => s > reached));
		send(TEX * Math.min(next, reached + (count - reachedAt) * perPage));
	}
	return {
		pages: () => known,
		/** Starts a round. `refs` are the reference files that the round before left. */
		pass(refs = /* @__PURE__ */ new Map()) {
			passes++;
			writing = false;
			count = reached = reachedAt = 0;
			tail = "";
			message = passes === 1 ? "Compiling" : `Compiling, pass ${passes}`;
			const { labels, titles } = pagesBefore(refs);
			on = pieces.map((p) => (p.kind === "section" ? titles.get(p.name) : void 0) ?? labels.get(p.label));
			left = new Set(pieces.keys());
			step({
				type: "round",
				round: passes,
				of: Math.max(expected, passes),
				pieces: pieces.map(({ kind, name, file, level }, i) => ({
					kind,
					name,
					file,
					level,
					...on[i] ? { page: on[i] } : {}
				}))
			});
			report(message, shown);
			send(0);
		},
		read(data) {
			const lines = (tail + data).split("\n");
			tail = lines.pop();
			const digest = (line) => {
				const note = /^note: (?:(downloading) (\S+)|Running (\S+)|(generating format))/.exec(line);
				if (note?.[1]) {
					report(`Downloading ${note[2]}`, shown);
					step({
						type: "package",
						name: note[2]
					});
					return;
				}
				if (note?.[4]) {
					report("Preparing LaTeX for the first time", shown);
					return;
				}
				if (/^(bibtex|biber)/i.test(note?.[3] ?? "")) {
					finish(1e400);
					step({ type: "bibliography" });
					return;
				}
				if (/^xdvipdfmx/i.test(note?.[3] ?? "")) {
					finish(1e400);
					if (count) known = count;
					writing = true;
					count = 0;
					message = "Writing the PDF";
					step({
						type: "write",
						page: 0,
						of: known
					});
				}
				for (const m of line.matchAll(/\[(\d+)(?=[\]{<\s])|\(([^()\s]+)/g)) if (m[1]) {
					count++;
					if (writing) step({
						type: "write",
						page: count,
						of: known
					});
					else {
						step({
							type: "page",
							page: count
						});
						finish(reached, Number(m[1]));
					}
				} else if (!writing) {
					const name = m[2].replace(/^\.\//, "").replace(/\\/g, "/");
					const at = starts.get(name) ?? starts.get(`${name}.tex`);
					if (at > reached) {
						reached = at;
						reachedAt = count;
						finish(at);
					}
				}
			};
			lines.forEach(digest);
			const whole = tail.lastIndexOf("]") + 1;
			if (whole && !tail.startsWith("note:")) {
				digest(tail.slice(0, whole));
				tail = tail.slice(whole);
			}
			update();
		}
	};
}
// engine/compilation/results.mjs
const LIMIT = 4e8;
const VARIANTS = 8;
const ASSET = /\.(png|jpe?g|gif|svg|webp|bmp|tiff?|pdf|eps|ps|zip|gz|tar|7z|mp[34]|mov|avi|wav|docx?|xlsx?|pptx?|npy|npz|pkl|pt|h5|parquet)$/i;
const sha = (data) => createHash("sha256").update(data).digest("hex");
/** `version` changes when what is kept here changes its form. */
function createResults(folder, version) {
	/** The state apart from its pictures. `context` says what compiles it: any plain values. */
	function keyOf(files, main, context = {}) {
		const h = createHash("sha256").update(`3\n${version}\n${(/* @__PURE__ */ new Date()).toDateString()}\n${main}\n${JSON.stringify(Object.entries(context).sort(([a], [b]) => a < b ? -1 : 1))}\n`);
		for (const name of Object.keys(files).sort()) h.update(`${JSON.stringify(name)}\n${ASSET.test(name) ? "" : sha(files[name])}\n`);
		return h.digest("hex");
	}
	const place = (name) => path.join(folder, `${name}.bin`);
	const listOf = (key) => path.join(folder, `${key}.json`);
	const variants = async (key) => {
		try {
			const l = JSON.parse(await readFile(listOf(key), "utf8"));
			return Array.isArray(l) ? l : [];
		} catch {
			return [];
		}
	};
	async function replace(file, data) {
		const temp = `${file}.${process.pid}.new`;
		await writeFile(temp, data);
		await rename(temp, file);
	}
	let writing = Promise.resolve();
	async function get(key, files) {
		await writing;
		const hashes = /* @__PURE__ */ new Map();
		const hash = (n) => {
			if (!hashes.has(n)) hashes.set(n, files[n] ? sha(files[n]) : null);
			return hashes.get(n);
		};
		for (const v of await variants(key)) {
			if (!Object.entries(v.assets).every(([n, h]) => hash(n) === h)) continue;
			if (!(await Promise.all(Object.entries(v.outside).map(async ([f, s]) => await stampOf(f) === s))).every(Boolean)) continue;
			try {
				const all = await readFile(place(v.id));
				const [about, pdf, sync] = [
					0,
					4,
					8
				].map((at) => all.readUInt32BE(at));
				if (all.length !== 12 + about + pdf + sync) continue;
				for (const f of [place(v.id), listOf(key)]) utimes(f, /* @__PURE__ */ new Date(), /* @__PURE__ */ new Date()).catch(() => {});
				const from = 12 + about;
				return {
					...JSON.parse(all.toString("utf8", 12, from)),
					pdf: all.subarray(from, from + pdf),
					sync: sync ? all.subarray(from + pdf) : null
				};
			} catch {}
		}
		return null;
	}
	/**
	* Keeps a result, and drops those not used for the longest time when there are too many. `read` is what the compiler says
	* it read: { inside: names in the project, outside: { path: stamp } }. Without it every file counts.
	*/
	function put(key, files, { pdf, sync, ...rest }, read = null) {
		const used = Object.keys(files).filter((n) => ASSET.test(n) && (!read?.inside || read.inside.has(n)));
		const assets = Object.fromEntries(used.map((n) => [n, sha(files[n])]));
		const outside = read?.outside ?? {};
		const id = sha(`${key}\n${JSON.stringify(assets)}\n${JSON.stringify(outside)}`);
		writing = writing.then(async () => {
			const about = Buffer.from(JSON.stringify(rest));
			const sizes = Buffer.alloc(12);
			[
				about,
				pdf,
				sync ?? []
			].forEach((b, i) => sizes.writeUInt32BE(b.length, i * 4));
			await mkdir(folder, { recursive: true });
			await replace(place(id), Buffer.concat([
				sizes,
				about,
				pdf,
				...sync ? [sync] : []
			]));
			await replace(listOf(key), JSON.stringify([{
				id,
				assets,
				outside
			}, ...(await variants(key)).filter((v) => v.id !== id)].slice(0, VARIANTS)));
			const all = (await Promise.all((await readdir(folder)).map(async (n) => {
				const s = await stat(path.join(folder, n)).catch(() => null);
				return s && {
					n,
					size: s.size,
					time: s.mtimeMs
				};
			}))).filter(Boolean).sort((a, b) => b.time - a.time);
			let total = 0;
			for (const f of all) {
				total += f.size;
				if (total > LIMIT) await rm(path.join(folder, f.n), { force: true });
			}
		}).catch((e) => console.error("Result not kept:", e.message));
		return writing;
	}
	return {
		keyOf,
		get,
		put,
		settled: () => writing
	};
}
// engine/compilation/compiler.mjs
const run$1 = promisify(execFile);
const WIN$2 = process.platform === "win32";
const EXE$1 = WIN$2 ? ".exe" : "";
const MAX_PASSES$1 = 5;
const REFERENCE_FILE$1 = /\.(aux|bbl|bcf|run\.xml|toc|lof|lot|lol|loa|out|nav|snm|vrb|thm|tdo|brf|idx|ind|glo|gls|acn|acr|ist|ent|mtc\d*|maf)$/i;
const digest$3 = (data) => createHash("sha1").update(data).digest("hex");
const TIMEOUT$2 = 9e5;
const minutes = (ms) => {
	const n = Math.round(ms / 6e3) / 10;
	return n < 1 ? `${Math.round(ms / 1e3)} seconds` : `${n} ${n === 1 ? "minute" : "minutes"}`;
};
const alive$1 = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return e.code === "EPERM";
	}
};
const exists$1 = (p) => access(p).then(() => true, () => false);
const ICACLS = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "icacls.exe");
async function allowEngineWrites(target, isDir = true) {
	if (WIN$2) await run$1(ICACLS, [
		target,
		"/setintegritylevel",
		isDir ? "(OI)(CI)Low" : "Low"
	], { windowsHide: true });
}
async function copyIfChanged(from, to) {
	const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
	if (b?.size === a.size) return;
	const temp = `${to}.${process.pid}.new`;
	await copyFile(from, temp);
	await rename(temp, to);
}
let made$2 = 0;
/** With `shared`, several processes can use the same `dataDir` at once; call `dispose` when done. */
function createCompiler({ vendorDir, dataDir, shared = false, timeLimit = TIMEOUT$2 }) {
	const own = shared ? `-${process.pid}-${++made$2}` : "";
	const dirs = Object.fromEntries([
		"bin",
		"cache",
		"tmp",
		"work",
		"out"
	].map((d) => [d, path.join(dataDir, "engine", d + (["work", "out"].includes(d) ? own : ""))]));
	const exe = path.join(dirs.bin, `tectonic${EXE$1}`);
	const fonts = path.join(dirs.bin, "fonts.conf");
	const images = createImages(path.join(dataDir, "engine", "images"));
	const memory = path.join(dataDir, "engine", "refs");
	let results = null;
	const running = /* @__PURE__ */ new Map();
	let ready;
	let version = "";
	let biberReady = Promise.resolve();
	function engineEnv() {
		const env = {
			...cleanEnv(),
			TECTONIC_CACHE_DIR: dirs.cache,
			TEMP: dirs.tmp,
			TMP: dirs.tmp,
			TMPDIR: dirs.tmp,
			PATH: `${dirs.bin}${path.delimiter}${process.env.PATH ?? process.env.Path ?? ""}`
		};
		if (WIN$2) {
			env.FONTCONFIG_FILE = fonts;
			delete env.Path;
		}
		return env;
	}
	async function prepare() {
		const source = path.join(vendorDir, "tectonic", `tectonic${EXE$1}`);
		if (!await exists$1(source)) throw new Error("The LaTeX engine is not installed yet. Run \"latexic setup\" first.");
		await Promise.all([dirs.work, dirs.out].map((d) => rm(d, {
			recursive: true,
			force: true
		})));
		if (shared) for (const name of await readdir(path.join(dataDir, "engine")).catch(() => [])) {
			const pid = Number(/^(?:work|out)-(\d+)(?:-\d+)?$/.exec(name)?.[1]);
			if (pid && !alive$1(pid)) await rm(path.join(dataDir, "engine", name), {
				recursive: true,
				force: true
			}).catch(() => {});
		}
		for (const d of Object.values(dirs)) await mkdir(d, { recursive: true });
		for (const d of [
			"cache",
			"tmp",
			"out"
		]) await allowEngineWrites(dirs[d]);
		results = createResults(path.join(dataDir, "engine", "results"), "2");
		version = `${(await stat(source)).size}`;
		await copyIfChanged(source, exe);
		await allowEngineWrites(exe, false);
		const biber = path.join(vendorDir, "biber", `biber${EXE$1}`);
		if (await exists$1(biber)) {
			version += `-${(await stat(biber)).size}`;
			const target = path.join(dirs.bin, `biber${EXE$1}`);
			await copyIfChanged(biber, target);
			await allowEngineWrites(target, false);
			biberReady = run$1(target, ["--version"], {
				env: engineEnv(),
				windowsHide: true,
				timeout: TIMEOUT$2
			}).catch((e) => console.error("Biber setup failed:", e.message));
		}
		const seed = path.join(vendorDir, "engine-cache");
		const seeded = path.join(dirs.bin, "cache-seeded");
		if (await exists$1(seed)) {
			const has = String((await readdir(seed, { recursive: true })).length);
			if (await readFile(seeded, "utf8").catch(() => null) !== has) {
				await cp(seed, dirs.cache, {
					recursive: true,
					force: false
				});
				await writeFile(seeded, has);
				(async () => {
					const list = (await readdir(dirs.cache, {
						recursive: true,
						withFileTypes: true
					})).filter((f) => f.isFile());
					await Promise.all(Array.from({ length: 6 }, async () => {
						for (let f; f = list.pop();) await readFile(path.join(f.parentPath, f.name));
					}));
				})().catch(() => {});
			}
		}
		for (const folder of [memory, path.join(dataDir, "engine", "images")]) readdir(folder).then((names) => Promise.all(names.map(async (n) => {
			const f = path.join(folder, n);
			if (Date.now() - (await stat(f)).mtimeMs > 5184e6) await rm(f, {
				force: true,
				recursive: true
			});
		}))).catch(() => {});
		if (WIN$2) {
			const esc = (s) => s.replace(/\\/g, "/").replace(/&/g, "&amp;").replace(/</g, "&lt;");
			const userFonts = path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "Windows", "Fonts");
			await writeFile(fonts, `<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n<dir>${esc(path.join(process.env.SystemRoot ?? "C:\\Windows", "Fonts"))}</dir>\n<dir>${esc(userFonts)}</dir>\n<cachedir>${esc(path.join(dirs.tmp, "fontconfig"))}</cachedir>\n</fontconfig>\n`);
		}
	}
	const sessions = /* @__PURE__ */ new Map();
	const MAX_SESSIONS = 6;
	const memoryOf = (id) => path.join(memory, `${digest$3(String(id))}.json`);
	async function recall(id) {
		try {
			const { preamble, pages, refs } = JSON.parse(await readFile(memoryOf(id), "utf8"));
			return {
				preamble,
				pages,
				refs: new Map(refs.map(([n, b]) => [n, Buffer.from(b, "base64")]))
			};
		} catch {
			return {};
		}
	}
	async function remember(id, s) {
		const text = JSON.stringify({
			preamble: s.preamble,
			pages: s.pages,
			refs: [...s.refs].map(([n, b]) => [n, b.toString("base64")])
		});
		if (text.length > 2e7) return;
		const temp = `${memoryOf(id)}.${process.pid}.new`;
		await mkdir(memory, { recursive: true });
		await writeFile(temp, text);
		await rename(temp, memoryOf(id));
	}
	async function openSession(id, keep) {
		let s = sessions.get(id);
		sessions.delete(id);
		if (!s) s = {
			dir: await mkdtemp(path.join(dirs.work, "job-")),
			written: /* @__PURE__ */ new Map(),
			refs: /* @__PURE__ */ new Map(),
			preamble: "",
			pages: 0,
			...keep ? await recall(id) : {},
			queue: Promise.resolve()
		};
		sessions.set(id, s);
		for (const [key, old] of sessions) {
			if (sessions.size <= MAX_SESSIONS) break;
			if (running.has(key)) continue;
			sessions.delete(key);
			rm(old.dir, {
				recursive: true,
				force: true
			}).catch(() => {});
		}
		return s;
	}
	/** Makes the source folder match `files`, writing only what changed since last time. */
	async function syncFiles(s, wanted) {
		const gone = [...s.written.keys()].filter((n) => !wanted.has(n));
		await Promise.all(gone.map((n) => rm(path.join(s.dir, n), { force: true })));
		gone.forEach((n) => s.written.delete(n));
		const changed = [...wanted].filter(([n, data]) => s.written.get(n) !== digest$3(data));
		for (const folder of new Set(changed.map(([n]) => path.dirname(path.join(s.dir, n))))) await mkdir(folder, { recursive: true });
		await Promise.all(changed.map(async ([n, data]) => {
			s.written.delete(n);
			await writeFile(path.join(s.dir, n), data);
			s.written.set(n, digest$3(data));
		}));
	}
	async function runEngine(job, s, main, onOutput, draft = false) {
		const out = await mkdtemp(path.join(dirs.out, "run-"));
		try {
			const source = path.join(s.dir, main);
			const child = spawn(exe, [
				"-X",
				"compile",
				source,
				"--outdir",
				out,
				"--untrusted",
				"--print",
				"--synctex",
				"--keep-logs",
				"--keep-intermediates",
				"--reruns",
				"0",
				"--makefile-rules",
				path.join(out, "read.mk"),
				...draft ? ["--outfmt", "xdv"] : [],
				"-Z",
				"continue-on-errors"
			], {
				cwd: path.dirname(source),
				env: engineEnv(),
				windowsHide: true,
				stdio: [
					"ignore",
					"pipe",
					"pipe"
				]
			});
			job.child = child;
			if (job.cancelled) killTree(child);
			let stderr = "";
			let timedOut = false;
			const timer = setTimeout(() => {
				timedOut = true;
				killTree(child);
			}, job.limit);
			child.stderr.setEncoding("utf8").on("data", (d) => {
				if (stderr.length < 5e6) stderr += d;
			});
			child.stdout.setEncoding("utf8").on("data", onOutput);
			const code = await new Promise((resolve, reject) => {
				child.on("error", reject);
				child.on("close", resolve);
			}).finally(() => {
				clearTimeout(timer);
				job.child = null;
			});
			const base = path.basename(main).replace(/\.[^.]+$/, "");
			const read = (ext) => readFile(path.join(out, `${base}.${ext}`)).catch(() => null);
			const [pdf, log, blg, sync, used] = await Promise.all([
				read("pdf"),
				read("log"),
				read("blg"),
				read("synctex.gz"),
				readFile(path.join(out, "read.mk"), "utf8").catch(() => null)
			]);
			job.used = used === null || job.used === null ? null : job.used + used;
			const refs = /* @__PURE__ */ new Map();
			const folder = path.posix.dirname(main) === "." ? "" : `${path.posix.dirname(main)}/`;
			for (const entry of await readdir(out, {
				recursive: true,
				withFileTypes: true
			})) {
				if (!entry.isFile() || !REFERENCE_FILE$1.test(entry.name)) continue;
				const full = path.join(entry.parentPath, entry.name);
				const name = safePath(folder + path.relative(out, full));
				if (name) refs.set(name, await readFile(full));
			}
			return {
				code,
				stderr,
				timedOut,
				pdf,
				sync,
				refs,
				log: log?.toString("utf8") ?? "",
				blg: blg?.toString("utf8") ?? ""
			};
		} finally {
			rm(out, {
				recursive: true,
				force: true,
				maxRetries: 5,
				retryDelay: 100
			}).catch(() => {});
		}
	}
	const sameRefs = (a, b) => a.size === b.size && [...a].every(([n, data]) => b.get(n)?.equals(data));
	function finished({ code, stderr, pdf, sync, log }, problems, passes, started) {
		const clean = stderr.split(/\r?\n/).filter((l) => !/^note: downloading|accessing absolute path/.test(l)).join("\n");
		return {
			ok: code === 0 && !!pdf && !problems.some((p) => p.severity === "error"),
			pdf,
			sync,
			problems,
			passes,
			log: `${clean}\n${log}`,
			seconds: (Date.now() - started) / 1e3
		};
	}
	/**
	* Compiles `main` and resolves to { ok, pdf, sync (gzipped SyncTeX data), log, problems, seconds, passes, cancelled }.
	* `onPreview(pdf)` is called with an early PDF when references still need another pass.
	* `onStep` hears of each thing that is finished; see progress.mjs. A project in a state that was compiled before is answered at once.
	*/
	async function compile({ id, files, main, onProgress = () => {}, onPreview = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
		const names = Object.keys(files);
		if (names.some((n) => safePath(n) !== n)) throw new Error("The project contains an unsafe file name.");
		if (!names.includes(main)) throw new Error(`The main file "${main}" is not in the project.`);
		running.get(id)?.cancel();
		const limit = Math.min(timeLimit, shorter > 0 ? shorter : 1e400);
		const job = {
			limit,
			cancelled: false,
			used: "",
			child: null,
			cancel() {
				this.cancelled = true;
				if (this.child) killTree(this.child);
			}
		};
		running.set(id, job);
		const started = Date.now();
		let release;
		try {
			ready ??= prepare();
			try {
				await ready;
			} catch (e) {
				ready = null;
				throw e;
			}
			const key = keep ? results.keyOf(files, main, {
				engine: "tectonic",
				version,
				fonts: await fontsStamp()
			}) : null;
			const same = key && await results.get(key, files);
			if (job.cancelled) return {
				ok: false,
				cancelled: true
			};
			if (same) {
				const { steps, ...answer } = same;
				for (const s of steps ?? retell(files, main)) onStep(s);
				return {
					...answer,
					seconds: (Date.now() - started) / 1e3
				};
			}
			const s = await openSession(id, keep);
			const before = s.queue;
			s.queue = new Promise((resolve) => {
				release = resolve;
			});
			await before;
			if (job.cancelled) return {
				ok: false,
				cancelled: true
			};
			const sources = names.filter((n) => /\.(tex|ltx|sty|cls)$/i.test(n));
			if (sources.some((n) => Buffer.from(files[n]).includes("biblatex"))) {
				onProgress("Preparing Biber (the first time takes about a minute)");
				await biberReady;
				if (job.cancelled) return {
					ok: false,
					cancelled: true
				};
			}
			const preamble = digest$3(Buffer.concat([
				Buffer.from(main),
				Buffer.from(Buffer.from(files[main]).toString("latin1").split("\\begin{document}")[0]),
				...sources.filter((n) => /\.(sty|cls)$/i.test(n)).map((n) => Buffer.from(files[n]))
			]));
			if (preamble !== s.preamble) s.refs = /* @__PURE__ */ new Map();
			s.preamble = preamble;
			let light = await images.lighten(files).catch((e) => {
				console.error("Pictures:", e.message);
				return files;
			});
			if (job.cancelled) return {
				ok: false,
				cancelled: true
			};
			const steps = [];
			const meter = createMeter({
				files,
				main,
				pages: s.pages,
				settled: s.refs.size > 0,
				report: onProgress,
				step(what) {
					if (what.type === steps.at(-1)?.type && ["page", "write"].includes(what.type)) steps.pop();
					steps.push(what);
					onStep(what);
				}
			});
			let refs = s.refs;
			let result;
			let problems;
			let passes = 0;
			let draft = false;
			for (;;) {
				const wanted = new Map(names.map((n) => [n, light[n]]));
				for (const [n, data] of refs) wanted.set(n, data);
				await syncFiles(s, wanted);
				if (job.cancelled) return {
					ok: false,
					cancelled: true
				};
				meter.pass(refs);
				result = await runEngine(job, s, main, meter.read, draft);
				if (draft && !job.cancelled) {
					draft = false;
					if (result.code === 0 && !result.timedOut && !sameRefs(result.refs, refs)) {
						passes++;
						refs = result.refs;
						continue;
					}
					if (!result.timedOut) continue;
				}
				if (result.pdf && light !== files && !job.cancelled) try {
					result.pdf = await images.restore(result.pdf);
				} catch (e) {
					console.error("Pictures:", e.message);
					light = files;
					continue;
				}
				passes++;
				if (job.cancelled) return {
					ok: false,
					cancelled: true
				};
				problems = parseProblems(result.stderr, result.log, names, main, result.blg);
				const errors = problems.filter((p) => p.severity === "error");
				if (result.timedOut) break;
				if (errors.length && refs === s.refs && refs.size) {
					if (errors.every((p) => p.file)) break;
					s.refs = refs = /* @__PURE__ */ new Map();
					continue;
				}
				if (sameRefs(result.refs, refs) || passes >= MAX_PASSES$1 || !result.pdf) {
					if (!errors.length) {
						s.refs = result.refs;
						s.pages = meter.pages() || s.pages;
						if (keep) remember(id, s).catch(() => {});
					}
					break;
				}
				const bibliography = (list) => [...list.keys()].some((n) => n.endsWith(".bbl"));
				draft = passes === 1 && bibliography(result.refs) && !bibliography(refs);
				refs = result.refs;
				onPreview(result.pdf);
			}
			const { stderr, timedOut, pdf } = result;
			if (timedOut) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: `Compiling took longer than ${minutes(limit)} and was stopped.`
			});
			if (!pdf && !problems.some((p) => p.severity === "error")) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: /did not produce ".*\.xdv"/.test(stderr) ? "The document is empty. Add some text to make a PDF." : "No PDF was produced. See the log for details."
			});
			const answer = finished(result, problems, passes, started);
			if (key && answer.ok) {
				const used = job.used?.replace(/\\ /g, " ");
				results.put(key, files, {
					...answer,
					steps
				}, used ? { inside: new Set(names.filter((n) => used.includes(path.posix.basename(n)))) } : null);
			}
			return answer;
		} finally {
			release?.();
			if (running.get(id) === job) running.delete(id);
		}
	}
	/** Sets the engine up ahead of the first compile. */
	const warmUp = () => {
		ready ??= prepare();
		return ready.catch((e) => {
			ready = null;
			console.error(e.message);
		});
	};
	/** Drops what is kept of a project between compiles. */
	async function forget(id) {
		const s = sessions.get(id);
		if (!s || running.has(id)) return;
		sessions.delete(id);
		await rm(s.dir, {
			recursive: true,
			force: true,
			maxRetries: 5,
			retryDelay: 100
		}).catch(() => {});
	}
	const cancel = (id) => running.get(id)?.cancel();
	const dispose = () => Promise.all([results?.settled(), ...[dirs.work, dirs.out].map((d) => rm(d, {
		recursive: true,
		force: true,
		maxRetries: 5,
		retryDelay: 100
	}).catch(() => {}))]);
	/** It can always be used: its programs are downloaded at the first compile. */
	const about = async () => ({
		available: true,
		version: `Tectonic ${VERSION$1}`,
		distribution: "comes with LaTeXic"
	});
	return {
		id: "tectonic",
		runtime: "native",
		execution: "local",
		about,
		compile,
		cancel,
		forget,
		warmUp,
		dispose,
		cancelAll: () => {
			for (const job of running.values()) job.cancel();
		}
	};
}
// engine/compilation/enginenames.js
const DEFAULT_ENGINE = "tectonic";
/** `runsCode`: documents for it can hold a program that the engine runs, so it is only for documents that are trusted. */
const ENGINES = {
	tectonic: {
		name: "Tectonic",
		language: "latex",
		about: "Comes with LaTeXic and fetches packages by itself"
	},
	pdflatex: {
		name: "pdfLaTeX",
		language: "latex",
		about: "What most journals use"
	},
	xelatex: {
		name: "XeLaTeX",
		language: "latex",
		about: "Unicode, and the fonts of this computer"
	},
	lualatex: {
		name: "LuaLaTeX",
		language: "latex",
		about: "Unicode, fonts, and Lua programs inside documents",
		runsCode: true
	},
	typst: {
		name: "Typst",
		language: "typst",
		about: "For Typst documents (.typ)"
	}
};
/** The engine for a document when nobody chose one. */
const usualEngine = (main) => /\.typ$/i.test(main ?? "") ? "typst" : DEFAULT_ENGINE;
const languageOf = (main) => /\.typ$/i.test(main ?? "") ? "typst" : "latex";
const isEngine = (id) => typeof id === "string" && Object.hasOwn(ENGINES, id);
// engine/compilation/engines.mjs
const WIN$1 = process.platform === "win32";
const EXE = WIN$1 ? ".exe" : "";
const names = (dir) => readdir(dir).catch(() => []);
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);
const newestFirst = (list) => list.sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
/** The folders where TeX Live, MiKTeX and TinyTeX put their programs, the most likely first. */
async function programFolders(env = process.env, home = os.homedir()) {
	const out = env.LATEXIC_TEX_DIR ? [env.LATEXIC_TEX_DIR] : [];
	out.push(...(env.PATH ?? env.Path ?? "").split(path.delimiter).filter((d) => path.isAbsolute(d)));
	const inside = async (root) => {
		for (const n of newestFirst(await names(path.join(root, "bin")))) out.push(path.join(root, "bin", n));
	};
	const roots = WIN$1 ? ["C:\\texlive", path.join(home, "texlive")] : [
		"/usr/local/texlive",
		"/opt/texlive",
		path.join(home, "texlive")
	];
	for (const r of roots) for (const year of newestFirst((await names(r)).filter((n) => /^\d{4}/.test(n)))) await inside(path.join(r, year));
	if (WIN$1) {
		out.push(path.join(home, ".cargo", "bin"));
		if (env.APPDATA) await inside(path.join(env.APPDATA, "TinyTeX"));
		for (const base of [env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs"), env.ProgramFiles]) if (base) out.push(path.join(base, "MiKTeX", "miktex", "bin", "x64"));
	} else {
		out.push("/Library/TeX/texbin");
		await inside(path.join(home, ".TinyTeX"));
		await inside(path.join(home, "Library", "TinyTeX"));
		out.push(path.join(home, "bin"), "/usr/local/bin", "/opt/homebrew/bin");
	}
	return [...new Set(out)];
}
const say = (program, args) => new Promise((resolve) => {
	execFile(program, args, {
		windowsHide: true,
		timeout: 2e4,
		env: {
			...process.env,
			LC_ALL: "C"
		}
	}, (e, out, err) => resolve(e && !out ? "" : `${out}\n${err}`));
});
/** Reads "pdfTeX 3.141592653-2.6-1.40.29 (TeX Live 2026)" as { version, distribution }. */
function readVersion(text) {
	const line = text.split(/\r?\n/).find((l) => /\d+\.\d+/.test(l))?.trim() ?? "";
	const miktex = /MiKTeX(?: ([\d.]+))/i.exec(line) ?? /MiKTeX()/i.exec(line);
	const live = /TeX Live (\d{4})/.exec(line);
	return {
		version: line,
		distribution: miktex ? `MiKTeX${miktex[1] ? ` ${miktex[1]}` : ""}` : live ? `TeX Live ${live[1]}` : null
	};
}
/**
* Finds the installed TeX engines. `find(id)` resolves to { program, folder, version, distribution, root } or null.
* What was found is kept until `refresh()`, because starting each program to ask its version takes a moment.
*/
function createDiscovery({ folders = programFolders, ask = say } = {}) {
	let known = /* @__PURE__ */ new Map();
	let places = null;
	async function search(id) {
		places ??= Promise.resolve(folders());
		for (const folder of await places) {
			const program = path.join(folder, id + EXE);
			if (!await isFile(program)) continue;
			const { version, distribution } = readVersion(await ask(program, ["--version"]));
			if (!version) continue;
			const real = path.dirname(await realpath(program).catch(() => program));
			const up = /^(.*?)[\\/](?:miktex[\\/])?bin(?:[\\/]|$)/.exec(real + path.sep);
			return {
				program,
				folder,
				version,
				distribution: distribution ?? "another TeX",
				root: up?.[1] ?? null
			};
		}
		return null;
	}
	return {
		find(id) {
			if (!known.has(id)) known.set(id, search(id));
			return known.get(id);
		},
		refresh() {
			known = /* @__PURE__ */ new Map();
			places = null;
		}
	};
}
// engine/compilation/compilers.mjs
/** What was asked for cannot be used here. Nothing else is used instead, because another engine can give another document. */
var EngineError = class extends Error {
	constructor(message, code) {
		super(message);
		this.code = code;
	}
};
const POLICIES = [
	"local",
	"prefer-local",
	"remote"
];
/**
* `engines` limits what may be chosen (default: all). A provider that runs somewhere else is only used when the policy
* names it and `authorized` says that the person agreed to send this project; that is never assumed.
*/
function createCompilers({ providers, engines = null }) {
	const allowed = (id) => !engines || engines.includes(id);
	const of = (id) => providers.filter((p) => p.id === id);
	async function choose(wanted, { main, policy = "local", authorized = false } = {}) {
		const engine = wanted ?? usualEngine(main);
		if (!isEngine(engine)) throw new EngineError(`There is no engine "${engine}". Known are: ${Object.keys(ENGINES).join(", ")}.`, "UNKNOWN_ENGINE");
		if (main && ENGINES[engine].language !== languageOf(main)) throw new EngineError(`${ENGINES[engine].name} cannot read ${main}. Choose another engine or another main document.`, "WRONG_LANGUAGE");
		if (!POLICIES.includes(policy)) throw new EngineError(`There is no policy "${policy}".`, "UNKNOWN_POLICY");
		if (!allowed(engine)) throw new EngineError(`${ENGINES[engine].name} is not offered here.`, "NOT_OFFERED");
		const local = of(engine).filter((p) => p.execution === "local");
		const remote = of(engine).filter((p) => p.execution === "remote");
		let reason = `${ENGINES[engine].name} cannot be used here.`;
		if (policy !== "remote") for (const p of local) {
			const a = await p.about();
			if (a.available) return p;
			reason = a.reason ?? reason;
		}
		if (policy !== "local" && remote.length) {
			if (!authorized) throw new EngineError("Compiling elsewhere sends the whole project there. This was not allowed.", "NOT_AUTHORIZED");
			for (const p of remote) {
				const a = await p.about();
				if (a.available) return p;
				reason = a.reason ?? reason;
			}
		}
		throw new EngineError(reason, "NOT_AVAILABLE");
	}
	return {
		choose,
		/** What can be chosen here, with why something cannot. */
		async list() {
			return Promise.all(Object.entries(ENGINES).filter(([id]) => allowed(id)).map(async ([id, e]) => {
				const found = await Promise.all(of(id).map(async (p) => ({
					runtime: p.runtime,
					execution: p.execution,
					...await p.about()
				})));
				const best = found.find((f) => f.available) ?? found[0] ?? {
					available: false,
					reason: "Not on this computer."
				};
				return {
					id,
					name: e.name,
					language: e.language,
					about: e.about,
					runsCode: !!e.runsCode,
					isDefault: id === DEFAULT_ENGINE,
					...best
				};
			}));
		},
		cancel: (id) => providers.forEach((p) => p.cancel(id)),
		forget: (id) => Promise.all(providers.map((p) => p.forget(id))),
		cancelAll: () => providers.forEach((p) => p.cancelAll()),
		dispose: () => Promise.all(providers.map((p) => p.dispose()))
	};
}
// engine/project/outline.js
const LEVELS = [
	"part",
	"chapter",
	"section",
	"subsection",
	"subsubsection"
];
function outline(source) {
	const text = source.replace(/\r\n?/g, "\n").replace(/(^|[^\\])%.*$/gm, "$1");
	const out = [];
	let line = 1;
	let from = 0;
	for (const m of text.matchAll(/\\(part|chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g)) {
		for (; from < m.index; from++) if (text[from] === "\n") line++;
		const title = m[2].replace(/\\(?:label|index)\{[^{}]*\}/g, "").replace(/\\([&%$#_{}])/g, "$1").replace(/\\[a-zA-Z]+\*?\s*/g, "").replace(/[{}$]/g, "").replace(/~|\s+/g, " ").trim();
		out.push({
			level: LEVELS.indexOf(m[1]),
			title: title || "Untitled",
			line
		});
	}
	const top = Math.min(...out.map((o) => o.level));
	return out.map((o) => ({
		...o,
		level: o.level - top,
		kind: LEVELS[o.level]
	}));
}
// engine/programs/kernel.mjs
function createKernels({ dataDir }) {
	const open = /* @__PURE__ */ new Map();
	const script = path.join(dataDir, "code", "latexic_kernel.py");
	/** Starts one with `python` in the folder `cwd`. `onMessage` gets what the cells print and show; it resolves when the kernel ends. */
	async function start({ id, python, cwd, env = process.env }, onMessage) {
		stop(id);
		await mkdir(path.dirname(script), { recursive: true });
		await writeFile(script, await readFile(new URL("../helpers/latexic_kernel.py", import.meta.url)));
		const child = spawn(python, ["-u", script], {
			cwd,
			env: {
				...env,
				PYTHONIOENCODING: "utf-8",
				PYTHONUTF8: "1"
			},
			windowsHide: true,
			stdio: [
				"pipe",
				"pipe",
				"pipe"
			]
		});
		open.set(id, child);
		child.stdin.on("error", () => {});
		let rest = "";
		child.stdout.setEncoding("utf8").on("data", (d) => {
			const lines = (rest + d).split("\n");
			rest = lines.pop();
			for (const l of lines) if (l) onMessage(JSON.parse(l));
		});
		child.stderr.setEncoding("utf8").on("data", (text) => onMessage({
			id: null,
			type: "stream",
			name: "stderr",
			text
		}));
		return { code: await new Promise((resolve, reject) => {
			child.on("error", reject);
			child.on("close", resolve);
		}).finally(() => {
			if (open.get(id) === child) open.delete(id);
		}) };
	}
	const send = (id, message) => {
		const c = open.get(id);
		if (!c) return false;
		c.stdin.write(`${JSON.stringify(message)}\n`);
		return true;
	};
	const stop = (id) => {
		open.get(id)?.kill();
		open.delete(id);
	};
	return {
		start,
		run: (id, cell, code) => send(id, {
			id: cell,
			code
		}),
		interrupt: (id) => send(id, { interrupt: true }),
		stop,
		stopAll: () => {
			for (const id of [...open.keys()]) stop(id);
		}
	};
}
// engine/programs/runner.mjs
const exec = promisify(execFile);
const WIN = process.platform === "win32";
const exists = (p) => access(p).then(() => true, () => false);
const digest$2 = (b) => createHash("sha1").update(b).digest("hex");
const RUN_LIMIT = 6e5;
const TOOLS = {
	python: {
		name: "Python",
		exe: WIN ? "python" : "python3",
		version: ["--version"],
		winget: "Python.Python.3.13",
		extensions: ["py"]
	},
	node: {
		name: "Node.js (JavaScript)",
		exe: "node",
		version: ["--version"],
		winget: "OpenJS.NodeJS.LTS",
		extensions: [
			"js",
			"mjs",
			"cjs"
		]
	},
	gcc: {
		name: "GCC (C and C++)",
		exe: "gcc",
		version: ["--version"],
		winget: "BrechtSanders.WinLibs.POSIX.UCRT",
		extensions: [
			"c",
			"cpp",
			"cc"
		]
	},
	java: {
		name: "Java",
		exe: "javac",
		version: ["-version"],
		winget: "EclipseAdoptium.Temurin.21.JDK",
		extensions: ["java"]
	},
	r: {
		name: "R",
		exe: "Rscript",
		version: ["--version"],
		winget: "RProject.R",
		extensions: ["r"]
	},
	go: {
		name: "Go",
		exe: "go",
		version: ["version"],
		winget: "GoLang.Go",
		extensions: ["go"]
	},
	rust: {
		name: "Rust",
		exe: "cargo",
		version: ["--version"],
		winget: "Rustlang.Rustup",
		extensions: []
	},
	dotnet: {
		name: ".NET",
		exe: "dotnet",
		version: ["--version"],
		winget: "Microsoft.DotNet.SDK.9",
		extensions: []
	},
	php: {
		name: "PHP",
		exe: "php",
		version: ["--version"],
		winget: "PHP.PHP.8.4",
		extensions: ["php"]
	},
	ruby: {
		name: "Ruby",
		exe: "ruby",
		version: ["--version"],
		winget: "RubyInstallerTeam.Ruby.3.4",
		extensions: ["rb"]
	},
	julia: {
		name: "Julia",
		exe: "julia",
		version: ["--version"],
		winget: "Julialang.Julia",
		extensions: ["jl"]
	},
	cmake: {
		name: "CMake",
		exe: "cmake",
		version: ["--version"],
		winget: "Kitware.CMake",
		extensions: []
	},
	bun: {
		name: "Bun",
		exe: "bun",
		version: ["--version"],
		winget: "Oven-sh.Bun",
		extensions: []
	},
	docker: {
		name: "Docker",
		exe: "docker",
		version: ["--version"],
		winget: "Docker.DockerDesktop",
		extensions: []
	}
};
const toolFor = (file) => Object.keys(TOOLS).find((t) => TOOLS[t].extensions.includes(file.split(".").pop().toLowerCase())) ?? null;
const PACKAGE = /^(@[a-z0-9][\w.-]*\/)?[A-Za-z0-9][\w.-]*(\[[\w,-]+\])?((==|>=|<=|~=|@)[\w.*]+)?$/;
function createRunner({ dataDir }) {
	const home = path.join(dataDir, "code");
	const venv = path.join(home, "python");
	const venvPython = path.join(venv, WIN ? "Scripts/python.exe" : "bin/python");
	const jobs = /* @__PURE__ */ new Map();
	let searchPath = null;
	let detected = null;
	/** PATH as a new program would see it, including tools installed since this app started. */
	async function currentPath() {
		if (searchPath) return searchPath;
		let extra = "";
		if (process.platform === "darwin") extra = "/opt/homebrew/bin:/usr/local/bin";
		if (WIN) {
			const ps = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
			extra = await exec(ps, [
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				"[Environment]::ExpandEnvironmentVariables([Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine'))"
			], {
				windowsHide: true,
				timeout: 2e4
			}).then((r) => r.stdout.trim(), () => "");
			const r = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "R");
			const versions = await readdir(r).catch(() => []);
			if (versions.length) extra += `;${path.join(r, versions.sort().at(-1), "bin")}`;
		}
		const all = `${process.env.PATH ?? process.env.Path ?? ""}${path.delimiter}${extra}`.split(path.delimiter).map((p) => p.trim()).filter((p) => p && path.isAbsolute(p));
		searchPath = [...new Set(all)].join(path.delimiter);
		return searchPath;
	}
	async function locate(tool) {
		const t = TOOLS[tool];
		for (const dir of (await currentPath()).split(path.delimiter)) {
			const full = path.join(dir, t.exe + (WIN ? ".exe" : ""));
			if (!await exists(full)) continue;
			const out = await exec(full, t.version, {
				windowsHide: true,
				timeout: 15e3
			}).catch(() => null);
			if (out) return {
				path: full,
				version: /\d+(\.\d+)+/.exec(out.stdout + out.stderr)?.[0] ?? ""
			};
		}
		return null;
	}
	const detect = () => detected ??= Promise.all(Object.keys(TOOLS).map(async (t) => [t, await locate(t)])).then(Object.fromEntries);
	async function status() {
		const found = await detect();
		const [python, node] = await Promise.all([exists(venvPython).then((yes) => yes ? exec(venvPython, [
			"-m",
			"pip",
			"list",
			"--format=json",
			"--disable-pip-version-check"
		], {
			windowsHide: true,
			timeout: 6e4
		}).then((r) => JSON.parse(r.stdout).filter((p) => p.name !== "pip").map((p) => `${p.name} ${p.version}`), () => []) : []), readFile(path.join(home, "node", "package.json"), "utf8").then((s) => Object.entries(JSON.parse(s).dependencies ?? {}).map(([n, v]) => `${n} ${v.replace(/^\^/, "")}`), () => [])]);
		return {
			canInstall: WIN,
			tools: Object.entries(TOOLS).map(([id, t]) => ({
				id,
				name: t.name,
				version: found[id]?.version ?? null
			})),
			packages: {
				python,
				node
			}
		};
	}
	function kill(child) {
		if (WIN && child.pid) execFile("taskkill", [
			"/PID",
			String(child.pid),
			"/T",
			"/F"
		], { windowsHide: true }, () => {});
		else child.kill("SIGKILL");
	}
	async function launch(job, file, args, options, onOutput) {
		if (job.stopped) return { code: null };
		const child = spawn(file, args, {
			windowsHide: true,
			stdio: [
				"ignore",
				"pipe",
				"pipe"
			],
			...options
		});
		job.child = child;
		if (job.stopped) kill(child);
		let sent = 0;
		for (const s of [child.stdout, child.stderr]) s.setEncoding("utf8").on("data", (d) => {
			if (sent > 2e6) return;
			sent += d.length;
			onOutput(sent > 2e6 ? "\n[There is more output than can be shown.]\n" : d);
		});
		const timer = options.limit ? setTimeout(() => {
			onOutput(`\n[Stopped after ${options.limit / 6e4} minutes.]\n`);
			kill(child);
		}, options.limit) : null;
		return { code: await new Promise((resolve, reject) => {
			child.on("error", reject);
			child.on("close", resolve);
		}).finally(() => {
			clearTimeout(timer);
			job.child = null;
		}) };
	}
	function begin(id) {
		jobs.get(id)?.stop();
		const job = {
			stopped: false,
			child: null,
			stop() {
				this.stopped = true;
				if (this.child) kill(this.child);
			}
		};
		jobs.set(id, job);
		return job;
	}
	const missing = (tool) => /* @__PURE__ */ new Error(`${TOOLS[tool].name} is not installed. Open Tools to install it.`);
	/** Installs a tool ("tool") or packages ("python", "node"). Resolves to { code }. */
	async function install({ id, kind, names }, onOutput) {
		const job = begin(id);
		const env = {
			...process.env,
			PATH: await currentPath()
		};
		delete env.Path;
		try {
			if (kind === "tool") {
				const tool = TOOLS[names[0]];
				if (!tool || !WIN) throw new Error("This tool cannot be installed from here.");
				const r = await launch(job, path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WindowsApps", "winget.exe"), [
					"install",
					"--id",
					tool.winget,
					"-e",
					"--source",
					"winget",
					"--accept-source-agreements",
					"--accept-package-agreements",
					"--disable-interactivity"
				], { env }, onOutput).catch(() => {
					throw new Error("Windows Package Manager (winget) was not found. Install \"App Installer\" from the Microsoft Store first.");
				});
				searchPath = null;
				detected = null;
				return r;
			}
			if (!names.length || !names.every((n) => PACKAGE.test(n))) throw new Error("Use package names such as numpy or pandas==2.2.");
			const found = await detect();
			if (kind === "python") {
				if (!found.python) throw missing("python");
				if (!await exists(venvPython)) {
					onOutput("Setting up a Python environment for Latexic\n");
					await mkdir(home, { recursive: true });
					const r = await launch(job, found.python.path, [
						"-m",
						"venv",
						venv
					], { env }, onOutput);
					if (r.code !== 0) return r;
				}
				return await launch(job, venvPython, [
					"-m",
					"pip",
					"install",
					"--disable-pip-version-check",
					"--no-input",
					"--progress-bar",
					"off",
					"--",
					...names
				], { env }, onOutput);
			}
			if (kind === "node") {
				if (!found.node) throw missing("node");
				const dir = path.join(home, "node");
				await mkdir(dir, { recursive: true });
				if (!await exists(path.join(dir, "package.json"))) await writeFile(path.join(dir, "package.json"), "{ \"private\": true }\n");
				const npm = path.join(path.dirname(found.node.path), WIN ? "" : "../lib", "node_modules", "npm", "bin", "npm-cli.js");
				return await launch(job, found.node.path, [
					npm,
					"install",
					"--no-audit",
					"--no-fund",
					"--",
					...names
				], {
					cwd: dir,
					env
				}, onOutput);
			}
			throw new Error("Unknown kind of package.");
		} finally {
			if (jobs.get(id) === job) jobs.delete(id);
		}
	}
	/** The full path of a program on the PATH, or null. */
	async function which(name) {
		for (const dir of (await currentPath()).split(path.delimiter)) for (const end of WIN ? [
			".exe",
			".cmd",
			".bat"
		] : [""]) if (await exists(path.join(dir, name + end))) return path.join(dir, name + end);
		return null;
	}
	/** Runs one step of setting a project up, in its folder. `args[0]` is a full path, or the name of a program. */
	async function step({ id, cwd, args: [file, ...args] }, onOutput) {
		const job = begin(id);
		try {
			const env = {
				...process.env,
				PATH: await currentPath(),
				PYTHONUTF8: "1"
			};
			delete env.Path;
			delete env.ELECTRON_RUN_AS_NODE;
			const full = path.isAbsolute(file) ? file : await which(file);
			if (!full) throw new Error(`"${file}" is not installed on this computer.`);
			if (/^npm$/.test(file)) {
				const nodeExe = (await detect()).node;
				if (!nodeExe) throw missing("node");
				return await launch(job, nodeExe.path, [path.join(path.dirname(nodeExe.path), WIN ? "" : "../lib", "node_modules", "npm", "bin", "npm-cli.js"), ...args], {
					cwd,
					env
				}, onOutput);
			}
			if (/\.(cmd|bat)$/i.test(full)) {
				if (args.some((a) => /[&|<>^%"!\r\n]/.test(a))) throw new Error("This step cannot be run safely.");
				return await launch(job, process.env.ComSpec ?? "cmd.exe", [
					"/d",
					"/s",
					"/c",
					`""${full}" ${args.map((a) => /\s/.test(a) ? `"${a}"` : a).join(" ")}"`
				], {
					cwd,
					env,
					windowsVerbatimArguments: true
				}, onOutput);
			}
			return await launch(job, full, args, {
				cwd,
				env
			}, onOutput);
		} finally {
			if (jobs.get(id) === job) jobs.delete(id);
		}
	}
	/** Runs one file of a project. Resolves to { code, files, stopped, seconds } where files are new or changed. */
	async function run({ id, files, main }, onOutput) {
		const names = Object.keys(files);
		if (names.some((n) => safePath(n) !== n) || !names.includes(main)) throw new Error("The project contains an unsafe file name.");
		const tool = toolFor(main);
		if (!tool) throw new Error("This kind of file cannot be run.");
		const job = begin(id);
		const started = Date.now();
		let dir;
		try {
			const found = (await detect())[tool];
			if (!found) throw missing(tool);
			const runs = path.join(home, "node", "runs");
			await mkdir(runs, { recursive: true });
			dir = await mkdtemp(path.join(runs, "run-"));
			const work = path.join(dir, "project");
			for (const folder of new Set(names.map((n) => path.dirname(path.join(work, n))))) await mkdir(folder, { recursive: true });
			await Promise.all(names.map((n) => writeFile(path.join(work, n), files[n])));
			const env = {
				...process.env,
				PATH: await currentPath(),
				PYTHONIOENCODING: "utf-8",
				PYTHONUNBUFFERED: "1",
				PYTHONDONTWRITEBYTECODE: "1",
				PYTHONPATH: path.join(dir, "helpers"),
				MPLBACKEND: "module://latexic_backend",
				LATEXIC_SCRIPT: path.basename(main).replace(/\.\w+$/, "")
			};
			delete env.Path;
			delete env.ELECTRON_RUN_AS_NODE;
			const options = {
				cwd: work,
				env,
				limit: RUN_LIMIT
			};
			const script = path.join(work, main);
			let result;
			if (tool === "python") {
				await mkdir(path.join(dir, "helpers"));
				await writeFile(path.join(dir, "helpers", "latexic_backend.py"), await readFile(new URL("../helpers/latexic_backend.py", import.meta.url)));
				result = await launch(job, await exists(venvPython) ? venvPython : found.path, [script], options, onOutput);
			} else if (tool === "gcc") {
				const compiler = !/\.c$/i.test(main) ? path.join(path.dirname(found.path), `g++${WIN ? ".exe" : ""}`) : found.path;
				const exe = path.join(dir, WIN ? "program.exe" : "program");
				result = await launch(job, compiler, [
					script,
					"-O2",
					"-Wall",
					"-o",
					exe,
					"-lm"
				], options, onOutput);
				if (result.code === 0) result = await launch(job, exe, [], options, onOutput);
			} else if (tool === "java") result = await launch(job, path.join(path.dirname(found.path), `java${WIN ? ".exe" : ""}`), [script], options, onOutput);
			else result = await launch(job, found.path, tool === "go" ? ["run", script] : [script], options, onOutput);
			const fresh = {};
			let total = 0;
			for (const entry of await readdir(work, {
				recursive: true,
				withFileTypes: true
			})) {
				if (!entry.isFile()) continue;
				const full = path.join(entry.parentPath, entry.name);
				const name = safePath(path.relative(work, full));
				if (!name || /(^|\/)(__pycache__|node_modules|\.git)\//.test(name)) continue;
				total += (await stat(full)).size;
				if (total > 404857600) {
					onOutput("\n[The program wrote too much data, so some files were left out.]\n");
					break;
				}
				const bytes = await readFile(full);
				if (!files[name] || digest$2(bytes) !== digest$2(files[name])) fresh[name] = new Uint8Array(bytes);
			}
			return {
				code: result.code,
				stopped: job.stopped,
				files: fresh,
				seconds: (Date.now() - started) / 1e3
			};
		} finally {
			if (jobs.get(id) === job) jobs.delete(id);
			if (dir) rm(dir, {
				recursive: true,
				force: true,
				maxRetries: 5,
				retryDelay: 200
			}).catch(() => {});
		}
	}
	return {
		status,
		install,
		run,
		step,
		detect,
		currentPath,
		venvPython,
		stopped: (id) => !jobs.has(id),
		stop: (id) => jobs.get(id)?.stop(),
		stopAll: () => {
			for (const j of jobs.values()) j.stop();
		},
		zip: (f) => Buffer.from(writeZip(f, 0))
	};
}
// engine/compilation/texlive.mjs
const MAX_PASSES = 6;
const MAX_SESSIONS$1 = 6;
const TIMEOUT$1 = 9e5;
const MAX_LOG = 2e7;
const REFERENCE_FILE = /\.(aux|bbl|bcf|toc|lof|lot|lol|loa|out|nav|snm|vrb|thm|tdo|brf|ind|gls|acr|ent|mtc\d*|maf|xmpdata)$/i;
const FLAGS = [
	"-interaction=nonstopmode",
	"-file-line-error",
	"-synctex=1",
	"-no-shell-escape",
	"-recorder"
];
const digest$1 = (data) => createHash("sha1").update(data).digest("hex");
const alive = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return e.code === "EPERM";
	}
};
const slashes$1 = (p) => p.replace(/\\/g, "/");
const same$1 = (a, b) => a.size === b.size && [...a].every(([n, h]) => b.get(n) === h);
/** Brings "./chap.tex:3: Undefined control sequence." into the form that problems.mjs reads. */
function tidyLog(log) {
	const errors = [];
	const text = log.replace(/\r/g, "").replace(/^(.+?\.[A-Za-z]+):(\d+): (.+)$/gm, (_all, file, line, message) => {
		errors.push(`error: ${file.replace(/^\.\//, "")}:${line}: ${message}`);
		return `! ${message}`;
	});
	if (!errors.length) {
		for (const m of text.matchAll(/^! (.+)$/gm)) if (!/^==>|Emergency stop/.test(m[1])) errors.push(`error: ${m[1]}`);
	}
	return {
		text,
		errors: errors.filter((e) => !/:\s+(==>|Emergency stop)/.test(e)).join("\n")
	};
}
/** Reads the list of files that TeX opened: { inside: names in the project, outside: full paths }. */
function readRecord(text, dir) {
	const root = `${slashes$1(dir).toLowerCase()}/`;
	const inside = /* @__PURE__ */ new Set();
	const outside = /* @__PURE__ */ new Set();
	let cwd = slashes$1(dir);
	for (const line of text.split(/\r?\n/)) {
		const m = /^(PWD|INPUT) (.+)$/.exec(line);
		if (!m) continue;
		const file = slashes$1(m[2]);
		if (m[1] === "PWD") {
			cwd = file;
			continue;
		}
		const full = path.posix.normalize(/^([A-Za-z]:)?\//.test(file) ? file : `${cwd}/${file}`);
		if (full.toLowerCase().startsWith(root)) inside.add(full.slice(root.length));
		else outside.add(full);
	}
	return {
		inside,
		outside
	};
}
let made$1 = 0;
/** `id` is the engine and `discovery` finds it (engines.mjs). */
function createTexCompiler({ id, discovery, dataDir, shared = false, timeLimit = TIMEOUT$1 }) {
	const base = path.join(dataDir, "engine", "native");
	const home = path.join(base, `work-${process.pid}-${++made$1}`);
	const results = createResults(path.join(dataDir, "engine", "results"), "2");
	const sessions = /* @__PURE__ */ new Map();
	const running = /* @__PURE__ */ new Map();
	let ready = null;
	async function prepare() {
		for (const name of await readdir(base).catch(() => [])) {
			const pid = Number(/^work-(\d+)-\d+$/.exec(name)?.[1]);
			if (pid && pid !== process.pid && (!shared || !alive(pid))) await rm(path.join(base, name), {
				recursive: true,
				force: true
			}).catch(() => {});
		}
		await mkdir(home, { recursive: true });
	}
	async function about() {
		const found = await discovery.find(id);
		return found ? {
			available: true,
			version: found.version,
			distribution: found.distribution,
			program: found.program
		} : {
			available: false,
			reason: `${ENGINES[id].name} is not on this computer. It comes with TeX Live (tug.org/texlive) or MiKTeX (miktex.org).`
		};
	}
	/** Runs one program in the folder of the main file. */
	async function start(job, program, args, cwd, found, onOutput = () => {}) {
		const env = {
			...cleanEnv(),
			openout_any: "p",
			shell_escape: "f",
			max_print_line: "10000",
			error_line: "254",
			half_error_line: "238",
			PATH: `${found.folder}${path.delimiter}${process.env.PATH ?? process.env.Path ?? ""}`
		};
		if (EXE) delete env.Path;
		const child = spawn(program, args, {
			cwd,
			env,
			windowsHide: true,
			stdio: [
				"ignore",
				"pipe",
				"pipe"
			]
		});
		job.child = child;
		if (job.cancelled) killTree(child);
		const timer = setTimeout(() => {
			job.late = true;
			killTree(child);
		}, job.limit);
		let out = "";
		for (const s of [child.stdout, child.stderr]) s.setEncoding("utf8").on("data", (d) => {
			if (out.length < 1e6) out += d;
		});
		child.stdout.on("data", onOutput);
		return {
			code: await new Promise((resolve, reject) => {
				child.on("error", reject);
				child.on("close", resolve);
			}).finally(() => {
				clearTimeout(timer);
				job.child = null;
			}),
			out
		};
	}
	async function session(key) {
		let s = sessions.get(key);
		sessions.delete(key);
		s ??= {
			dir: await mkdtemp(path.join(home, "job-")),
			written: /* @__PURE__ */ new Map(),
			clean: true,
			state: "",
			pages: 0,
			bib: "",
			index: "",
			queue: Promise.resolve()
		};
		sessions.set(key, s);
		for (const [k, old] of sessions) {
			if (sessions.size <= MAX_SESSIONS$1) break;
			if (running.has(k)) continue;
			sessions.delete(k);
			rm(old.dir, {
				recursive: true,
				force: true
			}).catch(() => {});
		}
		return s;
	}
	/** Starts again in another folder: Windows can take a while to really remove one that was in use a moment ago. */
	async function empty(s) {
		rm(s.dir, {
			recursive: true,
			force: true,
			maxRetries: 5,
			retryDelay: 100
		}).catch(() => {});
		Object.assign(s, {
			dir: await mkdtemp(path.join(home, "job-")),
			written: /* @__PURE__ */ new Map(),
			clean: true,
			bib: "",
			index: ""
		});
	}
	/** Makes the folder match the project, writing only what changed. What TeX made stays. */
	async function fill(s, files) {
		for (const n of [...s.written.keys()].filter((x) => !files[x])) {
			await rm(path.join(s.dir, n), { force: true });
			s.written.delete(n);
		}
		const changed = Object.keys(files).filter((n) => s.written.get(n) !== digest$1(files[n]));
		for (const folder of new Set(changed.map((n) => path.dirname(path.join(s.dir, n))))) await mkdir(folder, { recursive: true });
		await Promise.all(changed.map(async (n) => {
			s.written.delete(n);
			await writeFile(path.join(s.dir, n), files[n]);
			s.written.set(n, digest$1(files[n]));
		}));
	}
	/** The reference files that are there now: { hashes, data }. */
	async function references(s) {
		const hashes = /* @__PURE__ */ new Map();
		const data = /* @__PURE__ */ new Map();
		for (const e of await readdir(s.dir, {
			recursive: true,
			withFileTypes: true
		})) {
			if (!e.isFile() || !REFERENCE_FILE.test(e.name)) continue;
			const full = path.join(e.parentPath, e.name);
			const bytes = await readFile(full);
			const name = slashes$1(path.relative(s.dir, full));
			hashes.set(name, digest$1(bytes));
			if (e.name.endsWith(".aux")) data.set(name, bytes);
		}
		return {
			hashes,
			data
		};
	}
	/** Runs BibTeX or Biber when what they read changed. Resolves to { ran, blg, missing }. */
	async function bibliography(job, s, found, cwd, stem, refs, files) {
		const at = path.join(cwd, stem);
		const control = await readFile(`${at}.bcf`).catch(() => null);
		const aux = [...refs.data.values()].map((b) => b.toString("latin1").split("\n").filter((l) => /^\\(citation|bibdata|bibstyle)/.test(l)).join("\n")).join("\n");
		if (!control && !/\\bibdata/.test(aux)) return { ran: false };
		const lists = Object.keys(files).filter((n) => /\.(bib|bst)$/i.test(n)).map((n) => digest$1(files[n])).join();
		const state = digest$1(`${control ? digest$1(control) : aux}|${lists}`);
		if (state === s.bib) return { ran: false };
		if (!control && files[slashes$1(path.relative(s.dir, `${at}.bbl`))] && !lists) return { ran: false };
		const name = control ? "biber" : "bibtex";
		const program = path.join(found.folder, name + EXE);
		if (!await stat(program).catch(() => null)) return {
			ran: false,
			missing: `This document needs ${control ? "Biber" : "BibTeX"}, which is not part of this ${found.distribution}. Install it there, or choose Tectonic.`
		};
		await start(job, program, [stem], cwd, found);
		s.bib = state;
		return {
			ran: true,
			blg: await readFile(`${at}.blg`, "utf8").catch(() => "")
		};
	}
	async function compile({ id: key, files: given, main, onProgress = () => {}, onPreview = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
		running.get(key)?.cancel();
		const job = {
			limit: Math.min(timeLimit, shorter > 0 ? shorter : 1e400),
			cancelled: false,
			late: false,
			child: null,
			cancel() {
				this.cancelled = true;
				if (this.child) killTree(this.child);
			}
		};
		running.set(key, job);
		const started = Date.now();
		const gone = {
			ok: false,
			cancelled: true
		};
		let release;
		let s;
		try {
			const found = await discovery.find(id);
			if (!found) throw new Error((await about()).reason);
			const folder = path.posix.dirname(main) === "." ? "" : `${path.posix.dirname(main)}/`;
			const stem = path.posix.basename(main).replace(/\.[^.]+$/, "");
			const { [`${folder}${stem}.pdf`]: _old, ...files } = given;
			const state = keep ? results.keyOf(files, main, {
				engine: id,
				version: found.version,
				program: found.program,
				flags: FLAGS.join(" "),
				fonts: id === "pdflatex" ? "" : await fontsStamp(),
				config: await configStamp(found)
			}) : null;
			const before = state && await results.get(state, files);
			if (job.cancelled) return gone;
			if (before) {
				const { steps = [], ...answer } = before;
				steps.forEach(onStep);
				return {
					...answer,
					seconds: (Date.now() - started) / 1e3
				};
			}
			ready ??= prepare();
			try {
				await ready;
			} catch (e) {
				ready = null;
				throw e;
			}
			s = await session(key);
			const earlier = s.queue;
			s.queue = new Promise((resolve) => {
				release = resolve;
			});
			await earlier;
			if (job.cancelled) return gone;
			const sources = Object.keys(files).filter((n) => /\.(sty|cls)$/i.test(n));
			const preamble = digest$1([
				main,
				Buffer.from(files[main]).toString("latin1").split("\\begin{document}")[0],
				...sources.map((n) => digest$1(files[n]))
			].join("\n"));
			if (!s.clean || preamble !== s.state) await empty(s);
			s.state = preamble;
			const steps = [];
			let refs = await references(s);
			let fresh = !refs.hashes.size;
			const meter = createMeter({
				files,
				main,
				pages: s.pages,
				settled: !fresh,
				report: onProgress,
				step(what) {
					if (what.type === steps.at(-1)?.type && what.type === "page") steps.pop();
					steps.push(what);
					onStep(what);
				}
			});
			let cwd;
			let problems = [];
			let blg = "";
			let missing = null;
			let last;
			let text = "";
			let pdf = null;
			let passes = 0;
			const read = {
				inside: /* @__PURE__ */ new Set(),
				outside: /* @__PURE__ */ new Set(),
				known: true
			};
			for (;;) {
				s.clean = false;
				cwd = path.join(s.dir, folder);
				await fill(s, files);
				if (job.cancelled) return gone;
				await rm(path.join(cwd, `${stem}.pdf`), { force: true });
				meter.pass(refs.data);
				last = await start(job, found.program, [...FLAGS, path.posix.basename(main)], cwd, found, meter.read);
				passes++;
				if (job.cancelled) return gone;
				const [log, record] = await Promise.all([readFile(path.join(cwd, `${stem}.log`), "utf8").catch(() => last.out), readFile(path.join(cwd, `${stem}.fls`), "utf8").catch(() => null)]);
				pdf = await readFile(path.join(cwd, `${stem}.pdf`)).catch(() => null);
				if (record === null) read.known = false;
				else {
					const r = readRecord(record, s.dir);
					r.inside.forEach((n) => read.inside.add(n));
					r.outside.forEach((n) => read.outside.add(n));
				}
				const tidy = tidyLog(log.slice(0, MAX_LOG));
				text = tidy.text;
				const report = () => {
					problems = parseProblems(tidy.errors, tidy.text, Object.keys(files), main, blg);
				};
				report();
				if (job.late) break;
				const errors = problems.filter((p) => p.severity === "error");
				if (errors.length && !fresh && !errors.every((p) => p.file)) {
					await empty(s);
					refs = await references(s);
					fresh = true;
					continue;
				}
				const after = await references(s);
				const bib = await bibliography(job, s, found, cwd, stem, after, files);
				if (job.cancelled) return gone;
				missing = bib.missing ?? null;
				if (bib.ran) {
					blg = bib.blg;
					report();
					onStep({ type: "bibliography" });
					steps.push({ type: "bibliography" });
				}
				const index = await makeIndex(job, s, found, cwd, stem);
				if (job.cancelled) return gone;
				const now = bib.ran || index ? await references(s) : after;
				if (!pdf || passes >= MAX_PASSES || same$1(now.hashes, refs.hashes) && !index) break;
				refs = now;
				onPreview(pdf);
			}
			s.pages = meter.pages() || s.pages;
			s.clean = !job.late && last.code === 0;
			if (missing) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: missing
			});
			if (job.late) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: `Compiling took longer than ${Math.round(job.limit / 1e3)} seconds and was stopped.`
			});
			if (!pdf && !problems.some((p) => p.severity === "error")) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: /No pages of output/.test(text) ? "The document is empty. Add some text to make a PDF." : "No PDF was produced. See the log for details."
			});
			const answer = {
				ok: last.code === 0 && !!pdf && !problems.some((p) => p.severity === "error"),
				pdf,
				sync: await readFile(path.join(cwd, `${stem}.synctex.gz`)).catch(() => null),
				problems,
				passes,
				log: text,
				seconds: (Date.now() - started) / 1e3
			};
			if (state && answer.ok) {
				const outside = Object.fromEntries((await Promise.all([...read.outside].map(async (f) => [f, await stampOf(f)]))).filter(([, v]) => v));
				results.put(state, files, {
					...answer,
					steps
				}, read.known ? {
					inside: read.inside,
					outside
				} : null);
			}
			return answer;
		} finally {
			release?.();
			if (running.get(key) === job) running.delete(key);
		}
	}
	/** Makes the index when the words for it changed. */
	async function makeIndex(job, s, found, cwd, stem) {
		const words = await readFile(path.join(cwd, `${stem}.idx`)).catch(() => null);
		if (!words?.length || s.index === digest$1(words)) return false;
		const program = path.join(found.folder, `makeindex${EXE}`);
		if (!await stat(program).catch(() => null)) return false;
		await start(job, program, [`${stem}.idx`], cwd, found);
		s.index = digest$1(words);
		return true;
	}
	/** Settings and the list of packages of the distribution. */
	const configStamp = async (found) => found.root ? (await Promise.all([
		"texmf.cnf",
		"tlpkg/texlive.tlpdb",
		"texmf-local/ls-R",
		"texmf-dist/ls-R",
		"texmf-var/web2c/fmtutil.cnf",
		"miktex/config/miktex.ini"
	].map((f) => stampOf(path.join(found.root, f))))).join("|") : "";
	async function forget(key) {
		const s = sessions.get(key);
		if (!s || running.has(key)) return;
		sessions.delete(key);
		await rm(s.dir, {
			recursive: true,
			force: true,
			maxRetries: 5,
			retryDelay: 100
		}).catch(() => {});
	}
	const cancel = (key) => running.get(key)?.cancel();
	return {
		id,
		runtime: "native",
		execution: "local",
		about,
		compile,
		cancel,
		forget,
		warmUp: about,
		cancelAll: () => {
			for (const j of running.values()) j.cancel();
		},
		dispose: () => Promise.all([results.settled(), rm(home, {
			recursive: true,
			force: true,
			maxRetries: 5,
			retryDelay: 100
		}).catch(() => {})])
	};
}
// engine/compilation/typst.mjs
const TIMEOUT = 3e5;
const MAX_SESSIONS = 6;
const digest = (data) => createHash("sha1").update(data).digest("hex");
const slashes = (p) => p.replace(/^\\\\\?\\/, "").replace(/\\/g, "/");
/** Reads "main.typ:3:5: error: unknown variable: x", with full paths, as problems. */
function typstProblems(text, root) {
	const base = `${slashes(root).toLowerCase()}/`;
	return text.split(/\r?\n/).flatMap((l) => {
		const m = /^(?:(.+?):(\d+):\d+: )?(error|warning): (.*)$/.exec(l);
		if (!m) return [];
		const full = m[1] && slashes(m[1]);
		const file = !full ? null : full.toLowerCase().startsWith(base) ? full.slice(base.length) : /^([a-z]:)?\//i.test(full) ? null : full;
		return [{
			severity: m[3],
			file,
			line: file ? Number(m[2]) : null,
			message: file || !full ? m[4] : `${path.posix.basename(full)}: ${m[4]}`
		}];
	});
}
const headings = (files) => Object.keys(files).filter(isTypst).flatMap((file) => [...decode(files[file]).matchAll(/^(={1,3})\s+(.+?)\s*(?:<[\w:.-]+>)?\s*$/gm)].map((m) => ({
	kind: "section",
	name: m[2],
	file,
	level: m[1].length
})));
let made = 0;
function createTypstCompiler({ discovery, vendorDir, dataDir, timeLimit = TIMEOUT }) {
	const home = path.join(dataDir, "engine", "native", `typst-${process.pid}-${++made}`);
	const packages = path.join(dataDir, "engine", "typst-packages");
	const results = createResults(path.join(dataDir, "engine", "results"), "2");
	const downloads = path.join(dataDir, "vendor");
	const places = [vendorDir, downloads].map((dir) => path.join(dir, "typst", `typst${EXE}`));
	const running = /* @__PURE__ */ new Map();
	const sessions = /* @__PURE__ */ new Map();
	let fetching = null;
	const installed = async () => {
		for (const own of places) if (await stat(own).catch(() => null)) return {
			program: own,
			version: `typst ${TYPST_VERSION}`,
			distribution: "comes with LaTeXic"
		};
		return discovery.find("typst").then((f) => f && {
			...f,
			distribution: "installed by you"
		});
	};
	const about = async () => ({
		available: true,
		...await installed() ?? {
			version: `typst 0.15.1`,
			distribution: "downloaded when it is first used",
			download: true
		}
	});
	const setup = (onProgress = () => {}) => fetching ??= fetchTypst({
		dir: downloads,
		onProgress
	}).finally(() => {
		fetching = null;
	});
	async function session(key) {
		const s = sessions.get(key) ?? {
			dir: await mkdir(home, { recursive: true }).then(() => mkdtemp(path.join(home, "job-"))),
			written: /* @__PURE__ */ new Map(),
			queue: Promise.resolve()
		};
		sessions.delete(key);
		sessions.set(key, s);
		for (const [k, old] of sessions) {
			if (sessions.size <= MAX_SESSIONS) break;
			if (!running.has(k)) {
				sessions.delete(k);
				rm(old.dir, {
					recursive: true,
					force: true
				}).catch(() => {});
			}
		}
		return s;
	}
	async function fill(s, root, files) {
		for (const n of [...s.written.keys()].filter((x) => !files[x])) {
			await rm(path.join(root, n), { force: true });
			s.written.delete(n);
		}
		const changed = Object.keys(files).filter((n) => s.written.get(n) !== digest(files[n]));
		for (const folder of new Set(changed.map((n) => path.dirname(path.join(root, n))))) await mkdir(folder, { recursive: true });
		await Promise.all(changed.map(async (n) => {
			s.written.delete(n);
			await writeFile(path.join(root, n), files[n]);
			s.written.set(n, digest(files[n]));
		}));
	}
	async function compile({ id: key, files, main, onProgress = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
		running.get(key)?.cancel();
		const job = {
			cancelled: false,
			child: null,
			cancel() {
				this.cancelled = true;
				if (this.child) killTree(this.child);
			}
		};
		running.set(key, job);
		const started = Date.now();
		const gone = {
			ok: false,
			cancelled: true
		};
		const limit = Math.min(timeLimit, shorter > 0 ? shorter : 1e400);
		let release;
		try {
			let found = await installed();
			if (!found) {
				await setup(onProgress);
				found = await installed();
			}
			if (job.cancelled) return gone;
			const pieces = headings(files);
			onStep({
				type: "round",
				round: 1,
				of: 1,
				pieces
			});
			const done = () => onStep({
				type: "done",
				pieces: [...pieces.keys()]
			});
			const state = keep ? results.keyOf(files, main, {
				engine: "typst",
				version: found.version,
				fonts: await fontsStamp()
			}) : null;
			const before = state && await results.get(state, files);
			if (job.cancelled) return gone;
			if (before) {
				done();
				return {
					...before,
					seconds: (Date.now() - started) / 1e3
				};
			}
			onProgress("Compiling");
			const s = await session(key);
			const earlier = s.queue;
			s.queue = new Promise((resolve) => {
				release = resolve;
			});
			await earlier;
			if (job.cancelled) return gone;
			const root = path.join(s.dir, "project");
			const [out, deps] = [path.join(s.dir, "out.pdf"), path.join(s.dir, "read.json")];
			await mkdir(root, { recursive: true });
			await Promise.all([
				fill(s, root, files),
				rm(out, { force: true }),
				rm(deps, { force: true })
			]);
			const child = spawn(found.program, [
				"compile",
				"--root",
				root,
				"--diagnostic-format",
				"short",
				"--deps",
				deps,
				"--deps-format",
				"json",
				"--package-cache-path",
				packages,
				path.join(root, main),
				out
			], {
				cwd: root,
				env: cleanEnv(),
				windowsHide: true,
				stdio: [
					"ignore",
					"ignore",
					"pipe"
				]
			});
			job.child = child;
			if (job.cancelled) killTree(child);
			let late = false;
			const timer = setTimeout(() => {
				late = true;
				killTree(child);
			}, limit);
			let log = "";
			child.stderr.setEncoding("utf8").on("data", (d) => {
				if (log.length < 2e6) log += d;
			});
			const code = await new Promise((resolve, reject) => {
				child.on("error", reject);
				child.on("close", resolve);
			}).finally(() => {
				clearTimeout(timer);
				job.child = null;
			});
			if (job.cancelled) return gone;
			const problems = typstProblems(log, root);
			const pdf = await readFile(out).catch(() => null);
			if (late) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: `Compiling took longer than ${Math.round(limit / 1e3)} seconds and was stopped.`
			});
			else if (!pdf && !problems.some((p) => p.severity === "error")) problems.unshift({
				severity: "error",
				file: null,
				line: null,
				message: log.trim() || "No PDF was produced."
			});
			if (pdf) done();
			const answer = {
				ok: code === 0 && !!pdf,
				pdf,
				sync: null,
				problems: problems.sort((a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1)),
				passes: 1,
				log,
				seconds: (Date.now() - started) / 1e3
			};
			if (state && answer.ok) {
				const list = await readFile(deps, "utf8").then((t) => JSON.parse(t).inputs, () => null);
				const base = `${slashes(root)}/`;
				const read = list?.map(slashes);
				results.put(state, files, answer, read ? {
					inside: new Set(read.filter((f) => f.startsWith(base)).map((f) => f.slice(base.length))),
					outside: Object.fromEntries(await Promise.all(read.filter((f) => !f.startsWith(base)).map(async (f) => [f, await stampOf(f)])))
				} : null);
			}
			return answer;
		} finally {
			release?.();
			if (running.get(key) === job) running.delete(key);
		}
	}
	return {
		id: "typst",
		runtime: "native",
		execution: "local",
		about,
		setup,
		compile,
		warmUp: about,
		cancel: (key) => running.get(key)?.cancel(),
		cancelAll: () => {
			for (const j of running.values()) j.cancel();
		},
		async forget(key) {
			const s = sessions.get(key);
			if (!s || running.has(key)) return;
			sessions.delete(key);
			await rm(s.dir, {
				recursive: true,
				force: true
			}).catch(() => {});
		},
		dispose: () => Promise.all([results.settled(), rm(home, {
			recursive: true,
			force: true,
			maxRetries: 5,
			retryDelay: 100
		}).catch(() => {})])
	};
}
// engine/compilation/synctex.js
const SP_PER_POINT = 65781.76;
/** Returns { find(page, x, y) } with positions in PDF points from the top left; `find` gives { file, line } or null. */
function readSync(gz, files) {
	const text = new TextDecoder().decode(gunzipSync(gz));
	const names = new Map(files.map((f) => [f.toLowerCase(), f]));
	const inputs = /* @__PURE__ */ new Map();
	const pages = /* @__PURE__ */ new Map();
	const head = (name) => Number(new RegExp(`^${name}:(-?\\d+)`, "m").exec(text)?.[1] ?? 0);
	const unit = (head("Unit") || 1) * ((head("Magnification") || 1e3) / 1e3) / SP_PER_POINT;
	const [dx, dy] = [head("X Offset") * unit, head("Y Offset") * unit];
	let page = null;
	for (const line of text.split("\n")) {
		const c = line[0];
		if (c === "I" && line.startsWith("Input:")) {
			const m = /^Input:(\d+):(.*?)\r?$/.exec(line);
			const parts = m[2].replace(/\\/g, "/").replace(/\/\.\//g, "/").toLowerCase().split("/");
			for (let i = 0; i < parts.length; i++) {
				const hit = names.get(parts.slice(i).join("/")) ?? names.get(`${parts.slice(i).join("/")}.tex`);
				if (hit) {
					inputs.set(m[1], hit);
					break;
				}
			}
		} else if (c === "{") pages.set(+line.slice(1), page = []);
		else if (c === "}") page = null;
		else if (page && (c === "x" || c === "k" || c === "g" || c === "$" || c === "h" || c === "(")) {
			const m = /^.(\d+),(\d+):(-?\d+),(-?\d+)/.exec(line);
			if (m && inputs.has(m[1])) page.push([
				m[1],
				+m[2],
				m[3] * unit + dx,
				m[4] * unit + dy,
				c === "(" ? 60 : 0
			]);
		}
	}
	return { find(number, x, y) {
		let best = null;
		let least = 1e400;
		for (const [input, line, px, py, extra] of pages.get(number) ?? []) {
			const d = Math.abs(py - 3 - y) * 6 + Math.abs(px - x) + extra;
			if (d < least) {
				least = d;
				best = {
					file: inputs.get(input),
					line
				};
			}
		}
		return best;
	} };
}
// templates/shared.js
const COMMON = String.raw`\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
`;
const BIB = String.raw`@article{knuth1984,
  author  = {Knuth, Donald E.},
  title   = {Literate Programming},
  journal = {The Computer Journal},
  volume  = {27},
  number  = {2},
  pages   = {97--111},
  year    = {1984},
  doi     = {10.1093/comjnl/27.2.97}
}

@book{lamport1994,
  author    = {Lamport, Leslie},
  title     = {{LaTeX}: A Document Preparation System},
  publisher = {Addison-Wesley},
  edition   = {2nd},
  year      = {1994}
}
`;
const RESULTS = String.raw`\begin{table}[ht]
  \centering
  \caption{Replace these example values with your results}
  \label{tab:results}
  \begin{tabular}{lrr}
    \toprule
    Method & Accuracy & Time (s) \\
    \midrule
    Baseline & 0.81 & 12.4 \\
    Ours & 0.89 & 9.7 \\
    \bottomrule
  \end{tabular}
\end{table}
`;
const PAPER_BODY = String.raw`\section{Introduction}
\label{sec:introduction}

Say what problem you solve and why it matters. Earlier work~\cite{knuth1984} is cited like this, and a book~\cite{lamport1994} in the same way.

The main contributions are:
\begin{itemize}
  \item the first contribution;
  \item the second contribution.
\end{itemize}

\section{Method}
\label{sec:method}

Describe your approach. Equations get a number, so Equation~\ref{eq:loss} can be mentioned in the text.
\begin{equation}
  \label{eq:loss}
  L(\theta) = \frac{1}{n} \sum_{i=1}^{n} \left( y_i - f(x_i; \theta) \right)^2
\end{equation}

\section{Results}

Table~\ref{tab:results} compares the methods.

${RESULTS}
\section{Conclusion}

Sum up what was found and what comes next.
`.replace("${RESULTS}", () => RESULTS);
const paper = (source) => ({
	"main.tex": source,
	"references.bib": BIB
});
const only = (source) => ({ "main.tex": source });
// templates/latex/papers/articles/article.js
var article_default = {
	id: "article",
	category: "Papers",
	name: "Article",
	about: "General paper or essay",
	files: paper(String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
${COMMON}\usepackage{hyperref}

\title{Untitled article}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
  Summarise the article in a few sentences.
\end{abstract}

${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}

\end{document}
`)
};
// templates/latex/papers/conferences/ieee/ieee.js
var ieee_default = {
	id: "ieee",
	category: "Papers",
	name: "IEEE conference",
	about: "Two columns, IEEEtran",
	files: paper(String.raw`\documentclass[conference]{IEEEtran}
${COMMON}\usepackage{cite}
\usepackage{hyperref}

\title{Paper Title}
\author{\IEEEauthorblockN{First Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
first@example.org}
\and
\IEEEauthorblockN{Second Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
second@example.org}}

\begin{document}
\maketitle

\begin{abstract}
Summarise the problem, the approach and the main result in 150 to 250 words.
\end{abstract}

\begin{IEEEkeywords}
first keyword, second keyword, third keyword
\end{IEEEkeywords}

${PAPER_BODY}
\bibliographystyle{IEEEtran}
\bibliography{references}

\end{document}
`)
};
// templates/latex/papers/conferences/acm/acm.js
var acm_default = {
	id: "acm",
	category: "Papers",
	name: "ACM conference",
	about: "Two columns, acmart",
	files: paper(String.raw`\documentclass[sigconf,nonacm]{acmart}

\begin{document}

\title{Paper Title}
\author{First Author}
\affiliation{%
  \institution{University}
  \city{City}
  \country{Country}}
\email{first@example.org}

\begin{abstract}
Summarise the problem, the approach and the main result.
\end{abstract}

\keywords{first keyword, second keyword}

\maketitle

${PAPER_BODY}
\bibliographystyle{ACM-Reference-Format}
\bibliography{references}

\end{document}
`)
};
// templates/latex/papers/journals/elsevier/elsevier.js
var elsevier_default = {
	id: "elsevier",
	category: "Papers",
	name: "Elsevier journal",
	about: "Manuscript, elsarticle",
	files: paper(String.raw`\documentclass[preprint,12pt]{elsarticle}
${COMMON}\usepackage{hyperref}

\journal{Journal Name}

\begin{document}

\begin{frontmatter}
\title{Paper Title}
\author[uni]{First Author\corref{cor}}
\ead{first@example.org}
\author[uni]{Second Author}
\cortext[cor]{Corresponding author}
\affiliation[uni]{organization={University}, city={City}, country={Country}}

\begin{abstract}
Summarise the problem, the approach and the main result.
\end{abstract}

\begin{keyword}
first keyword \sep second keyword
\end{keyword}
\end{frontmatter}

${PAPER_BODY}
\bibliographystyle{elsarticle-num}
\bibliography{references}

\end{document}
`)
};
// templates/latex/papers/conferences/springer-lncs/springer.js
var springer_default = {
	id: "springer",
	category: "Papers",
	name: "Springer LNCS",
	about: "Lecture Notes, llncs",
	files: paper(String.raw`\documentclass[runningheads]{llncs}
${COMMON}\usepackage{hyperref}

\begin{document}

\title{Paper Title}
\author{First Author\inst{1} \and Second Author\inst{2}}
\authorrunning{F. Author and S. Author}
\institute{First University, City, Country \\ \email{first@example.org}
\and Second University, City, Country}

\maketitle

\begin{abstract}
Summarise the paper in 150 to 250 words.
\keywords{First keyword \and Second keyword}
\end{abstract}

${PAPER_BODY}
\bibliographystyle{splncs04}
\bibliography{references}

\end{document}
`)
};
// templates/latex/papers/conferences/general/conference.js
var conference_default = {
	id: "conference",
	category: "Papers",
	name: "Conference paper",
	about: "A general two-column paper",
	code: "Conference paper\n\nAbstract\n\n1 Introduction\n\n2 Method",
	files: paper(String.raw`\documentclass[10pt,twocolumn]{article}
\usepackage[margin=0.75in]{geometry}
${COMMON}\usepackage{hyperref}
\title{Conference paper title}
\author{Your name \\ Your institution}
\date{}
\begin{document}
\maketitle
\begin{abstract}
Summarise the question, method and main result.
\end{abstract}
${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}
\end{document}
`)
};
// templates/latex/papers/journals/general/journal.js
var journal_default = {
	id: "journal",
	category: "Papers",
	name: "Journal manuscript",
	about: "A general single-column manuscript",
	code: "Journal manuscript\n\nAbstract\n\n1 Introduction\n\n2 Method",
	files: paper(String.raw`\documentclass[12pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{setspace}
${COMMON}\usepackage{hyperref}
\doublespacing
\title{Manuscript title}
\author{Your name \\ Your institution}
\date{}
\begin{document}
\maketitle
\begin{abstract}
Summarise the question, method and main result.
\end{abstract}
\noindent\textbf{Keywords:} first keyword, second keyword
${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}
\end{document}
`)
};
// templates/latex/resumes/resume.js
var resume_default = {
	id: "resume",
	category: "Resume and letters",
	name: "Resume",
	about: "One page, plain and easy to scan",
	files: only(String.raw`\documentclass[10pt,a4paper]{extarticle}
\usepackage[margin=0.75in]{geometry}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=1.2em, itemsep=1pt, topsep=2pt}
\titleformat{\section}{\large\bfseries}{}{0pt}{}[\titlerule]
\titlespacing*{\section}{0pt}{12pt}{6pt}

% \entry{what}{dates}{where}{place}
\newcommand{\entry}[4]{\textbf{#1}\hfill #2\par\textit{#3}\hfill\textit{#4}\par}

\begin{document}

\begin{center}
  {\Huge\bfseries Your Name}\\[6pt]
  City, Country \quad\textbar\quad 555-0100 \quad\textbar\quad
  \href{mailto:you@example.org}{you@example.org} \quad\textbar\quad
  \href{https://example.org}{example.org}
\end{center}

\section{Summary}
Two sentences on what you do, what you are good at, and the kind of work you want next.

\section{Experience}
\entry{Job title}{Jan 2024 -- present}{Company}{City}
\begin{itemize}
  \item Start with a verb and give a result, with a number where you can.
  \item Say what you were responsible for and what changed because of it.
\end{itemize}
\medskip
\entry{Earlier job title}{Jun 2021 -- Dec 2023}{Earlier company}{City}
\begin{itemize}
  \item One achievement that matters for the job you want.
  \item Another one, kept to a single line.
\end{itemize}

\section{Projects}
\textbf{Project name} \hfill \href{https://example.org}{example.org}
\begin{itemize}
  \item What it does, what you built it with, and who uses it.
\end{itemize}

\section{Education}
\entry{Degree, subject}{2017 -- 2021}{University}{City}

\section{Skills}
\textbf{Technical:} first, second, third, fourth\\
\textbf{Tools:} first, second, third\\
\textbf{Languages:} first (native), second (fluent)

\end{document}
`)
};
// templates/latex/academic-cvs/cv.js
var cv_default = {
	id: "cv",
	category: "Resume and letters",
	name: "Academic CV",
	about: "With publications and teaching, moderncv",
	files: only(String.raw`\documentclass[11pt,a4paper,sans]{moderncv}
\moderncvstyle{classic}
\moderncvcolor{blue}
\usepackage[scale=0.8]{geometry}

\name{Your}{Name}
\title{Your field}
\address{Department}{University}{City, Country}
\email{you@example.org}
\homepage{example.org}

\begin{document}
\makecvtitle

\section{Education}
\cventry{2021--2025}{PhD, Subject}{University}{City}{}{Thesis: \emph{Title of your thesis}}
\cventry{2019--2021}{MSc, Subject}{University}{City}{}{}

\section{Research experience}
\cventry{2025--now}{Postdoctoral researcher}{University}{City}{}{What you work on, in one or two lines.}

\section{Publications}
\cvitem{2025}{\textbf{Y. Name} and A. Coauthor. Title of the paper. \emph{Journal}, 1(2):3--4.}
\cvitem{2024}{\textbf{Y. Name}. Title of an earlier paper. \emph{Conference}.}

\section{Teaching}
\cvitem{2024}{Course name, teaching assistant}

\section{Awards}
\cvitem{2023}{Name of the award}

\section{Skills}
\cvdoubleitem{Programming}{First, second}{Languages}{First, second}

\end{document}
`)
};
// templates/latex/cover-letters/cover.js
var cover_default = {
	id: "cover",
	category: "Resume and letters",
	name: "Cover letter",
	about: "To go with a job application",
	files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{parskip}
\usepackage[hidelinks]{hyperref}
\pagestyle{empty}

\begin{document}

{\LARGE\bfseries Your Name}\\
City, Country \quad\textbar\quad 555-0100 \quad\textbar\quad \href{mailto:you@example.org}{you@example.org}

\bigskip
\today

\bigskip
Hiring manager\\
Company\\
City, Country

\bigskip
\textbf{Application for: job title}

Dear hiring manager,

Say which job you are applying for and, in one sentence, why you fit it.

Give one or two examples of work that shows this. Pick the ones closest to what the job asks for, and say what came of them.

Say why this company in particular, and what you would like to work on there.

I would be glad to talk further. Thank you for your time.

Yours sincerely,

\vspace{1.5cm}
Your Name

\end{document}
`)
};
// templates/latex/formal-letters/letter.js
var letter_default = {
	id: "letter",
	category: "Resume and letters",
	name: "Formal letter",
	about: "With addresses and signature",
	files: only(String.raw`\documentclass[11pt]{letter}
\usepackage[margin=1in]{geometry}

\signature{Your name}
\address{Your street \\ Your city}

\begin{document}
\begin{letter}{Recipient \\ Their street \\ Their city}

\opening{Dear Sir or Madam,}

Write your letter here.

\closing{Yours faithfully,}

\end{letter}
\end{document}
`)
};
// templates/latex/theses/thesis.js
var thesis_default = {
	id: "thesis",
	category: "Study and reports",
	name: "Thesis",
	about: "Title page, chapters in their own files",
	files: {
		"main.tex": String.raw`\documentclass[12pt,a4paper,oneside]{report}
\usepackage[a4paper,left=1.5in,right=1in,top=1in,bottom=1in]{geometry}
\usepackage{setspace}
${COMMON}\usepackage{hyperref}
\onehalfspacing

\begin{document}

\begin{titlepage}
  \centering
  {\Large University Name\par}
  \vspace{0.5cm}
  {\large Department\par}
  \vspace{4cm}
  {\huge\bfseries Title of the Thesis\par}
  \vspace{2cm}
  {\Large Your Name\par}
  \vfill
  A thesis submitted for the degree of\par
  \textbf{Name of the degree}\par
  \vspace{1cm}
  Supervisor: Name of supervisor\par
  \vspace{1cm}
  {\large \today\par}
\end{titlepage}

\pagenumbering{roman}

\chapter*{Abstract}
\addcontentsline{toc}{chapter}{Abstract}
Summarise the thesis on one page.

\chapter*{Acknowledgements}
\addcontentsline{toc}{chapter}{Acknowledgements}
Thank the people who helped you.

\tableofcontents
\listoffigures
\listoftables
\clearpage
\pagenumbering{arabic}

\include{chapters/introduction}
\include{chapters/method}
\include{chapters/results}
\include{chapters/conclusion}

\bibliographystyle{plain}
\bibliography{references}

\end{document}
`,
		"chapters/introduction.tex": "\\chapter{Introduction}\n\\label{ch:introduction}\n\nSay what the thesis is about and why it matters. Cite earlier work~\\cite{knuth1984,lamport1994}.\n\n\\section{Research questions}\n\n\\begin{enumerate}\n  \\item The first question.\n  \\item The second question.\n\\end{enumerate}\n",
		"chapters/method.tex": "\\chapter{Method}\n\\label{ch:method}\n\nDescribe how you answered the questions from Chapter~\\ref{ch:introduction}.\n",
		"chapters/results.tex": `\\chapter{Results}\n\\label{ch:results}\n\nReport what you found.\n\n${RESULTS}`,
		"chapters/conclusion.tex": "\\chapter{Conclusion}\n\\label{ch:conclusion}\n\nAnswer the research questions and say what is left to do.\n",
		"references.bib": BIB
	}
};
// templates/latex/reports/report.js
var report_default = {
	id: "report",
	category: "Study and reports",
	name: "Report",
	about: "Contents, numbered sections, header",
	files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{fancyhdr}
${COMMON}\usepackage{hyperref}

\pagestyle{fancy}
\fancyhf{}
\lhead{Report title}
\rhead{\today}
\cfoot{\thepage}
\setlength{\headheight}{14pt}

\title{Report title}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

\section*{Summary}
Give the conclusion first, then what the reader should do about it.

\tableofcontents

\section{Background}
Explain what led to this report.

\section{Findings}
Report what you found.

${RESULTS}
\section{Recommendations}
\begin{enumerate}
  \item The first recommendation.
  \item The second recommendation.
\end{enumerate}

\end{document}
`)
};
// templates/latex/assignments/homework.js
var homework_default = {
	id: "homework",
	category: "Study and reports",
	name: "Assignment",
	about: "Numbered problems and solutions",
	files: only(String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{amsthm}
\usepackage{enumitem}
${COMMON}
\newcounter{problem}
\newcommand{\problem}{\stepcounter{problem}\section*{Problem \theproblem}}
\newenvironment{solution}{\par\medskip\noindent\textbf{Solution.} }{\par}

\title{Course name: Assignment 1}
\author{Your name (student number)}
\date{\today}

\begin{document}
\maketitle

\problem
Show that the sum of the first $n$ positive integers is $n(n+1)/2$.

\begin{proof}
For $n = 1$ both sides are $1$. If it holds for $n$, then
\begin{align*}
  \sum_{i=1}^{n+1} i &= \frac{n(n+1)}{2} + (n+1) \\
                     &= \frac{(n+1)(n+2)}{2},
\end{align*}
so it holds for $n+1$ as well.
\end{proof}

\problem
Write the question here.
\begin{enumerate}[label=(\alph*)]
  \item First part.
  \item Second part.
\end{enumerate}

\begin{solution}
Write your answer here.
\end{solution}

\end{document}
`)
};
// templates/latex/lab-reports/lab.js
var lab_default = {
	id: "lab",
	category: "Study and reports",
	name: "Lab report",
	about: "Aim, method, data, discussion",
	files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{siunitx}
${COMMON}\usepackage{hyperref}

\title{Experiment 1: Title of the experiment}
\author{Your name \\ Group and course}
\date{Performed on \today}

\begin{document}
\maketitle

\section{Aim}
State what the experiment measures or tests.

\section{Theory}
The period of a simple pendulum of length $\ell$ is
\begin{equation}
  \label{eq:period}
  T = 2\pi \sqrt{\frac{\ell}{g}}.
\end{equation}

\section{Method}
\begin{enumerate}
  \item List the steps in order.
  \item Give the settings of each instrument.
\end{enumerate}

\section{Results}
\begin{table}[ht]
  \centering
  \caption{Example values, to be replaced with your measurements}
  \label{tab:data}
  \begin{tabular}{rrr}
    \toprule
    Length (\si{\metre}) & Period (\si{\second}) & Uncertainty (\si{\second}) \\
    \midrule
    0.25 & 1.00 & 0.02 \\
    0.50 & 1.42 & 0.02 \\
    1.00 & 2.01 & 0.02 \\
    \bottomrule
  \end{tabular}
\end{table}

\section{Discussion}
Compare Table~\ref{tab:data} with Equation~\ref{eq:period} and explain any difference.

\section{Conclusion}
Say whether the aim was met.

\end{document}
`)
};
// templates/latex/books/book.js
var book_default = {
	id: "book",
	category: "Study and reports",
	name: "Book",
	about: "Front matter, chapters, two-sided",
	files: only(String.raw`\documentclass[11pt]{book}
\usepackage[paperwidth=6in,paperheight=9in,inner=0.85in,outer=0.65in,top=0.8in,bottom=0.8in]{geometry}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Book title}
\author{Your name}
\date{}

\begin{document}
\frontmatter
\maketitle
\tableofcontents

\chapter{Preface}
Say who the book is for.

\mainmatter
\part{First part}

\chapter{First chapter}
Start writing here.

\section{A section}
Continue here.

\chapter{Second chapter}
Continue here.

\backmatter
\chapter{Afterword}
Close the book.

\end{document}
`)
};
// templates/latex/presentations/slides.js
var slides_default = {
	id: "slides",
	category: "Slides and more",
	name: "Slides",
	about: "Presentation with Beamer",
	files: only(String.raw`\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\usepackage{booktabs}

\title{Untitled presentation}
\author{Your name}
\institute{Your organisation}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Outline}
  \tableofcontents
\end{frame}

\section{Introduction}

\begin{frame}{The problem}
  \begin{itemize}
    \item First point
    \item Second point
  \end{itemize}
\end{frame}

\section{Approach}

\begin{frame}{Two columns}
  \begin{columns}
    \begin{column}{0.5\textwidth}
      Text on the left.
    \end{column}
    \begin{column}{0.5\textwidth}
      \begin{block}{Key idea}
        $E = mc^2$
      \end{block}
    \end{column}
  \end{columns}
\end{frame}

\begin{frame}{Summary}
  Leave one sentence people should remember.
\end{frame}

\end{document}
`)
};
// templates/latex/meeting-notes/minutes.js
var minutes_default = {
	id: "minutes",
	category: "Slides and more",
	name: "Meeting notes",
	about: "Agenda, decisions, actions",
	files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{booktabs}
\usepackage{parskip}
\pagestyle{empty}

\begin{document}

\section*{Meeting: subject}

\textbf{Date:} \today \\
\textbf{Present:} first name, second name \\
\textbf{Absent:} third name

\section*{Agenda}
\begin{enumerate}
  \item First subject
  \item Second subject
\end{enumerate}

\section*{Decisions}
\begin{itemize}
  \item What was decided, and why.
\end{itemize}

\section*{Actions}
\begin{tabular}{p{8cm}ll}
  \toprule
  Action & Who & By when \\
  \midrule
  What needs doing & Name & Date \\
  What else needs doing & Name & Date \\
  \bottomrule
\end{tabular}

\end{document}
`)
};
// templates/latex/invoices/invoice.js
var invoice_default = {
	id: "invoice",
	category: "Slides and more",
	name: "Invoice",
	about: "Items and total to fill in",
	files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{booktabs}
\usepackage{tabularx}
\usepackage{parskip}
\pagestyle{empty}

\begin{document}

{\Huge\bfseries Invoice}\hfill
\begin{tabular}[b]{rl}
  Number: & 0001 \\
  Date: & \today \\
  Due: & within 30 days
\end{tabular}

\vspace{1cm}
\begin{minipage}[t]{0.48\textwidth}
  \textbf{From}\\
  Your name or company\\
  Your address\\
  you@example.org
\end{minipage}\hfill
\begin{minipage}[t]{0.48\textwidth}
  \textbf{To}\\
  Client name\\
  Client address
\end{minipage}

\vspace{1cm}
\begin{tabularx}{\textwidth}{Xrrr}
  \toprule
  Description & Quantity & Price & Amount \\
  \midrule
  First item & 2 & 50.00 & 100.00 \\
  Second item & 1 & 75.00 & 75.00 \\
  \midrule
  \multicolumn{3}{r}{\textbf{Total}} & \textbf{175.00} \\
  \bottomrule
\end{tabularx}

\vspace{1cm}
\textbf{Payment}\\
Bank, account name and account number

\end{document}
`)
};
// templates/latex/blank-documents/blank.js
var blank_default = {
	id: "blank",
	category: "Slides and more",
	name: "Blank",
	about: "Only the essentials",
	files: only(String.raw`\documentclass{article}

\begin{document}

\end{document}
`)
};
// templates/latex/papers/articles/typst.js
var typst_default = {
	id: "typst",
	category: "Papers",
	name: "Typst article",
	about: "The same kind of paper, written in Typst",
	code: "= Introduction\nWrite here. A formula:\n\n$ e^(i pi) + 1 = 0 $\n\n#figure(\n  table(columns: 2,\n    [A], [B]),\n  caption: [Results],\n)",
	files: {
		"main.typ": `#set document(title: "Title of the paper", author: "Your name")
#set page(paper: "a4", margin: 2.5cm, numbering: "1")
#set text(size: 11pt, lang: "en")
#set par(justify: true)
#set heading(numbering: "1.1")

#align(center)[
  #text(size: 17pt, weight: "bold")[Title of the paper]

  Your name \\
  Your university
]

#align(center, block(width: 85%)[
  *Abstract.* What you did, how, and what came out of it.
])

= Introduction <introduction>
Say what the problem is. Refer to a part as @introduction and to earlier work as @example.

= Method
A formula gets a number when it has one to refer to:
#set math.equation(numbering: "(1)")
$ x = (-b plus.minus sqrt(b^2 - 4 a c)) / (2 a) $ <solution>

= Results
@results shows how a table is written.

#figure(
  table(
    columns: 3,
    table.header([*Method*], [*Size*], [*Score*]),
    [First], [100], [0.81],
    [Second], [100], [0.87],
  ),
  caption: [Example values. Replace them with your own.],
) <results>

= Conclusion
Say what follows from @results and @solution.

#bibliography("references.bib")
`,
		"references.bib": `@article{example,
  author  = {Author, Anna and Writer, Ben},
  title   = {An example entry to replace},
  journal = {Name of the journal},
  year    = {2024},
}
`
	}
};
// templates/programs/notebooks/notebook.js
var notebook_default = {
	id: "notebook",
	category: "Code",
	name: "Jupyter notebook",
	about: "Python cells, text and plots",
	code: "In [1]:\nimport numpy as np\nimport matplotlib\n  .pyplot as plt\n\nx = np.linspace(0, 6)\nplt.plot(x, np.sin(x))",
	files: {
		"notebook.ipynb": `${JSON.stringify({
			cells: [{
				cell_type: "markdown",
				id: "intro",
				metadata: {},
				source: [
					"# My notebook\n",
					"\n",
					"Double-click to change this text. Formulas work too: $e^{i\\pi} + 1 = 0$."
				]
			}, {
				cell_type: "code",
				execution_count: null,
				id: "plot",
				metadata: {},
				outputs: [],
				source: [
					"import numpy as np\n",
					"import matplotlib.pyplot as plt\n",
					"\n",
					"x = np.linspace(0, 6, 200)\n",
					"plt.plot(x, np.sin(x))\n",
					"plt.savefig(\"figure.pdf\")"
				]
			}],
			metadata: { kernelspec: {
				display_name: "Python 3",
				language: "python",
				name: "python3"
			} },
			nbformat: 4,
			nbformat_minor: 5
		}, null, 1)}\n`,
		"requirements.txt": "numpy\nmatplotlib\npandas\n"
	}
};
// templates/programs/papers-with-analysis/paper-notebook.js
var paper_notebook_default = {
	id: "paper-notebook",
	category: "Code",
	name: "Paper with analysis",
	about: "A notebook makes the figures of the paper",
	code: "paper/\n  main.tex\n  references.bib\nanalysis/\n  figures.ipynb\n  requirements.txt\n\nplt.savefig(\n  '../figures/a.pdf')",
	files: {
		"main.tex": String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Paper with analysis}
\author{Your name}

\begin{document}
\maketitle

\section{Results}
Run the notebook \texttt{analysis/figures.ipynb}. Its picture then appears here.

\IfFileExists{figures/waves.pdf}{%
\begin{figure}[ht]
  \centering
  \includegraphics[width=0.8\linewidth]{figures/waves.pdf}
  \caption{Made by the notebook}
  \label{fig:waves}
\end{figure}}{}

\end{document}
`,
		"analysis/requirements.txt": "numpy\nmatplotlib\n",
		"analysis/figures.ipynb": `${JSON.stringify({
			cells: [{
				cell_type: "code",
				execution_count: null,
				id: "waves",
				metadata: {},
				outputs: [],
				source: [
					"from pathlib import Path\n",
					"import numpy as np\n",
					"import matplotlib.pyplot as plt\n",
					"\n",
					"x = np.linspace(0, 12, 400)\n",
					"fig, ax = plt.subplots(figsize=(6, 3))\n",
					"ax.plot(x, np.sin(x) * np.exp(-x / 6))\n",
					"Path(\"../figures\").mkdir(exist_ok=True)\n",
					"fig.savefig(\"../figures/waves.pdf\", bbox_inches=\"tight\")"
				]
			}],
			metadata: { kernelspec: {
				display_name: "Python 3",
				language: "python",
				name: "python3"
			} },
			nbformat: 4,
			nbformat_minor: 5
		}, null, 1)}\n`
	}
};
// templates/programs/web-apis/fastapi/fastapi.js
var fastapi_default = {
	id: "fastapi",
	category: "Code",
	name: "FastAPI",
	about: "A web API in Python",
	code: "from fastapi import FastAPI\n\napp = FastAPI()\n\n@app.get('/')\ndef hello():\n  return {'hello':\n          'world'}",
	files: {
		"main.py": "from fastapi import FastAPI\n\napp = FastAPI(title=\"My API\")\n\n\n@app.get(\"/\")\ndef hello(name: str = \"world\"):\n    return {\"hello\": name}\n",
		"requirements.txt": "fastapi\nuvicorn\n"
	}
};
// templates/programs/python/python.js
var python_default = {
	id: "python",
	category: "Code",
	name: "Python program",
	about: "One script and its packages",
	code: "def main():\n  print('Hello')\n\n\nif __name__ ==\n    '__main__':\n  main()",
	files: { "main.py": "def main():\n    print(\"Hello from Latexic\")\n\n\nif __name__ == \"__main__\":\n    main()\n" }
};
// templates/programs/web-servers/nodejs/node.js
var node_default = {
	id: "node",
	category: "Code",
	name: "Node.js server",
	about: "JavaScript without any packages",
	code: "import { createServer }\n  from 'node:http';\n\ncreateServer(\n  (req, res) =>\n    res.end('Hello')\n).listen(3000);",
	files: {
		"package.json": "{\n  \"name\": \"my-server\",\n  \"private\": true,\n  \"type\": \"module\",\n  \"scripts\": { \"dev\": \"node --watch server.js\" }\n}\n",
		"server.js": "import { createServer } from 'node:http';\n\ncreateServer((request, response) => {\n  response.setHeader('content-type', 'application/json');\n  response.end(JSON.stringify({ hello: 'world', path: request.url }));\n}).listen(3000, () => console.log('http://localhost:3000'));\n"
	}
};
// templates/index.js
const CATEGORIES = [
	"Papers",
	"Resume and letters",
	"Study and reports",
	"Slides and more",
	"Code"
];
const TEMPLATES = [
	article_default,
	ieee_default,
	acm_default,
	elsevier_default,
	springer_default,
	conference_default,
	journal_default,
	resume_default,
	cv_default,
	cover_default,
	letter_default,
	thesis_default,
	report_default,
	homework_default,
	lab_default,
	book_default,
	slides_default,
	minutes_default,
	invoice_default,
	blank_default,
	typst_default,
	notebook_default,
	paper_notebook_default,
	fastapi_default,
	python_default,
	node_default
];
// engine/api/index.mjs
/** A mistake in what the engine was asked to do, as opposed to a mistake in the document. */
var InputError = class extends Error {};
const here = path.dirname(fileURLToPath(import.meta.url));
const program = (dir) => path.join(dir, "tectonic", process.platform === "win32" ? "tectonic.exe" : "tectonic");
const defaultDataDir = () => path.join(process.env.LOCALAPPDATA ?? (process.platform === "darwin" ? path.join(os.homedir(), "Library", "Application Support") : path.join(os.homedir(), ".local", "share")), "latexic-engine");
/** Where the TeX programs are: beside the packaged app, in this repository, or in the data folder. */
function findVendor(dataDir) {
	const asar = /^(.*)[\\/]app\.asar[\\/]/.exec(here + path.sep);
	return [asar && path.join(asar[1], "vendor"), path.join(here, "..", "..", "vendor")].find((d) => d && existsSync(program(d))) ?? path.join(dataDir, "vendor");
}
const SKIP$1 = /^(node_modules|__pycache__|\..*)$/i;
const HUGE = 5e7;
/** Whether a folder only holds what a tool made or downloaded, such as a Python environment or Rust's build folder. */
const isMade = (dir) => existsSync(path.join(dir, "pyvenv.cfg")) || existsSync(path.join(dir, "CACHEDIR.TAG"));
/** Files that stay where they are without being part of the project here, such as data sets. */
const isHuge = (name, size) => size > HUGE && !/\.(png|jpe?g|svg|pdf|eps|tex|bib)$/i.test(name);
/** Reads a folder as { path: bytes }, leaving out hidden folders and names a project cannot hold. */
async function readFolder(dir, { except = null } = {}) {
	const files = {};
	let total = 0;
	const visit = async (folder) => {
		for (const e of await readdir(folder, { withFileTypes: true })) {
			if (SKIP$1.test(e.name)) continue;
			const full = path.join(folder, e.name);
			if (e.isDirectory()) {
				if (!isMade(full)) await visit(full);
				continue;
			}
			const name = safePath(path.relative(dir, full));
			if (!e.isFile() || !name || full === except) continue;
			const { size } = await stat(full);
			if (isHuge(name, size)) continue;
			total += size;
			if (total > 314572800) throw new InputError(`${dir} holds more than 300 MB. Put the document in a folder of its own.`);
			files[name] = new Uint8Array(await readFile(full));
		}
	};
	await visit(dir);
	return files;
}
/** Turns { path: text or bytes } into bytes, checks the names and finds the main document. With `parts`, there need not be one. */
function prepareProject(input, main, { parts = false } = {}) {
	const files = {};
	for (const [name, content] of Object.entries(input)) {
		const clean = safePath(name);
		if (!clean) throw new InputError(`"${name}" cannot be used as a file name.`);
		files[clean] = typeof content === "string" ? encode(content) : content;
	}
	const chosen = main === void 0 || main === null ? detectMain(files) : safePath(main);
	if (!chosen && parts && !main) return {
		files,
		main: null
	};
	if (!chosen) throw new InputError("No LaTeX document was found. It needs a .tex file with \\documentclass, or a .typ file.");
	if (!files[chosen]) throw new InputError(`${chosen} is not in this project.`);
	return {
		files,
		main: chosen
	};
}
/** Reads a .tex file, a folder or a .zip. Resolves to { dir, files, main, skipped }; `dir` is null for a zip. */
async function loadProject(target, { main, except } = {}) {
	const full = path.resolve(target);
	const info = await stat(full).catch(() => null);
	if (!info) throw new InputError(`${target} does not exist.`);
	if (info.isFile() && /\.zip$/i.test(full)) {
		const { files, skipped } = readZip(new Uint8Array(await readFile(full)));
		return {
			dir: null,
			skipped,
			...prepareProject(stripWrapper(files), main)
		};
	}
	if (info.isFile() && !isTex(full) && !isTypst(full)) throw new InputError(`${target} is not a .tex or .typ file, a folder or a .zip.`);
	const dir = info.isFile() ? path.dirname(full) : full;
	return {
		dir,
		skipped: [],
		...prepareProject(await readFolder(dir, { except }), main ?? (info.isFile() ? path.basename(full) : void 0))
	};
}
/**
* Starts an engine. Options:
*   dataDir      where caches are kept (default: a folder for this user)
*   vendorDir    where the TeX programs are; they are downloaded there on first use when missing
*   shared       allow several processes to use the same dataDir (default true)
*   timeLimit    longest time for one TeX pass, in milliseconds (default 15 minutes)
*   engines      ids of the engines that may be chosen (default: all that are found)
*   discovery    how installed engines are found, see engines.mjs
*   runPrograms  also offer `engine.programs`, which runs code with this user's full rights (default false)
*/
function createEngine({ dataDir = defaultDataDir(), vendorDir = findVendor(dataDir), shared = true, timeLimit, engines = null, discovery = createDiscovery(), runPrograms = false } = {}) {
	const tectonic = createCompiler({
		vendorDir,
		dataDir,
		shared,
		timeLimit
	});
	const compilers = createCompilers({
		engines,
		providers: [
			tectonic,
			...[
				"pdflatex",
				"xelatex",
				"lualatex"
			].map((id) => createTexCompiler({
				id,
				discovery,
				dataDir,
				shared,
				timeLimit
			})),
			createTypstCompiler({
				discovery,
				vendorDir,
				dataDir,
				timeLimit
			})
		]
	});
	const programs = runPrograms ? Object.assign(createRunner({ dataDir }), { kernels: createKernels({ dataDir }) }) : null;
	let fetching = null;
	/** Downloads the TeX programs if they are missing. Compiling does this by itself. */
	function setup(onProgress = () => {}) {
		if (existsSync(program(vendorDir))) return Promise.resolve();
		fetching ??= fetchEngine({
			dir: vendorDir,
			onProgress
		}).finally(() => {
			fetching = null;
		});
		return fetching;
	}
	/**
	* Compiles `files` ({ path: text or bytes }) or `path` (a .tex file, folder or .zip).
	* Give the same `id` each time for one project: later compiles are then faster, and a new one replaces one in progress.
	* `engine` is one of ENGINES (default: Tectonic, or Typst for a .typ file). An engine that is not on this computer throws an EngineError; another is
	* never used in its place. `timeLimit` can shorten the engine's own limit for this compile.
	* Mistakes in the document do not throw; they are in `problems`.
	*/
	async function compile({ files: given, path: from, main: wanted, id, engine: wantedEngine, policy, onProgress = () => {}, onPreview, onStep, signal, timeLimit: shorter }) {
		if (!given && !from) throw new InputError("Give either files or a path.");
		signal?.throwIfAborted();
		const { files, main } = given ? prepareProject(given, wanted) : await loadProject(from, { main: wanted });
		const engine = wantedEngine ?? usualEngine(main);
		const compiler = await compilers.choose(engine, {
			main,
			policy
		});
		if (compiler === tectonic) await setup(onProgress);
		signal?.throwIfAborted();
		const key = id ?? randomUUID();
		const stop = () => compiler.cancel(key);
		compilers.cancel(key);
		const work = compiler.compile({
			id: key,
			files,
			main,
			onProgress,
			onPreview,
			onStep,
			timeLimit: shorter,
			keep: id !== void 0
		});
		signal?.addEventListener("abort", stop, { once: true });
		try {
			const r = await work;
			signal?.throwIfAborted();
			let sync = null;
			return {
				...r,
				main,
				engine,
				/** The source line behind a place on a page, in points from its top left: { file, line } or null. */
				sourceAt(page, x, y) {
					return r.sync ? (sync ??= readSync(r.sync, Object.keys(files))).find(page, x, y) : null;
				}
			};
		} finally {
			signal?.removeEventListener("abort", stop);
			if (id === void 0) await compiler.forget(key);
		}
	}
	return {
		compile,
		setup,
		programs,
		/** The engines, and which of them can be used on this computer. `refresh` looks for them again. */
		engines({ refresh = false } = {}) {
			if (refresh) discovery.refresh();
			return compilers.list();
		},
		/** Prepares the engine ahead of the first compile. */
		warmUp: () => setup().then(() => tectonic.warmUp()),
		cancel: compilers.cancel,
		forget: compilers.forget,
		/** Stops everything and removes temporary files. */
		async close() {
			compilers.cancelAll();
			programs?.stopAll();
			programs?.kernels.stopAll();
			await compilers.dispose();
		}
	};
}
// engine/api/http.mjs
const json = (status, value) => new Response(JSON.stringify(value), {
	status,
	headers: {
		"content-type": "application/json",
		"cache-control": "no-store",
		"x-content-type-options": "nosniff"
	}
});
var HttpError = class extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
};
const same = (a, b) => timingSafeEqual(...[a, b].map((s) => createHash("sha256").update(String(s)).digest()));
async function readBody(request, limit) {
	const parts = [];
	let size = 0;
	for await (const part of request.body ?? []) {
		size += part.length;
		if (size > limit) throw new HttpError(413, `The request is larger than ${Math.round(limit / 1e6)} MB.`);
		parts.push(part);
	}
	return Buffer.concat(parts);
}
/** Reads a project from a zip, a single .tex document, or JSON { files: { path: text | { base64 } }, main }. */
async function readProject(request, url, limit, options) {
	const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
	const body = await readBody(request, limit);
	const main = url.searchParams.get("main") ?? void 0;
	if (type === "application/json") {
		let data;
		try {
			data = JSON.parse(body.toString("utf8"));
		} catch {
			throw new HttpError(400, "The request is not valid JSON.");
		}
		if (typeof data?.files !== "object" || data.files === null || Array.isArray(data.files)) throw new HttpError(400, "Send { \"files\": { \"main.tex\": \"...\" } }.");
		return prepareProject(Object.fromEntries(Object.entries(data.files).map(([name, v]) => {
			if (typeof v === "string") return [name, v];
			if (typeof v?.base64 === "string") return [name, new Uint8Array(Buffer.from(v.base64, "base64"))];
			throw new HttpError(400, `The content of "${name}" must be text or { "base64": "..." }.`);
		})), data.main ?? main, options);
	}
	if (/^(application|text)\/(x-)?(tex|latex)$|^text\/plain$/.test(type)) return prepareProject({ "main.tex": new Uint8Array(body) }, "main.tex");
	let files;
	try {
		({files} = readZip(new Uint8Array(body)));
	} catch (e) {
		throw new HttpError(400, `The request is not a readable zip: ${e.message}`);
	}
	return prepareProject(stripWrapper(files), main, options);
}
/** Lets `max` jobs run at once and up to `waiting` more wait. */
function queue(max, waiting) {
	let active = 0;
	const line = [];
	return async (work) => {
		if (active >= max) {
			if (line.length >= waiting) throw new HttpError(503, "The service is busy. Try again in a moment.");
			await new Promise((resolve) => line.push(resolve));
		} else active++;
		try {
			return await work();
		} finally {
			const next = line.shift();
			if (next) next();
			else active--;
		}
	};
}
/** Answers requests under /v1/. Options: key, maxBytes, parallel, waiting. */
function createApi(engine, { key = null, maxBytes = 5e7, parallel = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2))), waiting = 20 } = {}) {
	const inTurn = queue(parallel, waiting);
	async function answer(request, url) {
		const route = `${request.method} ${url.pathname.replace(/\/+$/, "")}`;
		if (route === "GET /v1/health") return json(200, { ok: true });
		if (key && !same(/^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "", key)) throw new HttpError(401, "Send the key as \"Authorization: Bearer <key>\".");
		if (route === "GET /v1/templates") return json(200, {
			categories: CATEGORIES,
			templates: TEMPLATES.map(({ id, name, about, category }) => ({
				id,
				name,
				about,
				category
			}))
		});
		if (route.startsWith("GET /v1/templates/")) {
			const t = TEMPLATES.find((x) => x.id === url.pathname.split("/")[3]);
			if (!t) throw new HttpError(404, "There is no such template. GET /v1/templates lists them.");
			if (url.searchParams.get("format") === "zip") return new Response(writeZip(Object.fromEntries(Object.entries(t.files).map(([n, s]) => [n, encode(s)]))), { headers: {
				"content-type": "application/zip",
				"content-disposition": `attachment; filename="${t.id}.zip"`
			} });
			return json(200, t);
		}
		if (route === "GET /v1/engines") return json(200, { engines: (await engine.engines()).map(({ id, name, language, available, version, distribution, isDefault }) => ({
			id,
			name,
			language,
			available,
			version: version ?? null,
			distribution: distribution ?? null,
			default: isDefault
		})) });
		if (route === "POST /v1/compile") {
			const { files, main } = await readProject(request, url, maxBytes);
			const project = url.searchParams.get("project");
			const r = await inTurn(() => engine.compile({
				files,
				main,
				id: project ? `api-${project}` : void 0,
				engine: url.searchParams.get("engine") ?? void 0,
				signal: request.signal
			}));
			if (r.cancelled) throw new HttpError(409, "A newer compile of the same project replaced this one.");
			if (/application\/pdf/.test(request.headers.get("accept") ?? "")) {
				if (r.pdf && (r.ok || url.searchParams.has("allowErrors"))) return new Response(r.pdf, { headers: {
					"content-type": "application/pdf",
					"x-latexic-errors": String(r.problems.filter((p) => p.severity === "error").length)
				} });
				return json(422, {
					ok: false,
					main,
					problems: r.problems
				});
			}
			return json(200, {
				ok: r.ok,
				main,
				engine: r.engine,
				seconds: r.seconds,
				passes: r.passes,
				problems: r.problems,
				pdf: r.pdf?.toString("base64") ?? null,
				...url.searchParams.has("log") ? { log: r.log } : {},
				...url.searchParams.has("synctex") ? { synctex: r.sync?.toString("base64") ?? null } : {}
			});
		}
		if (route === "POST /v1/citations") {
			const { files } = await readProject(request, url, maxBytes, { parts: true });
			return json(200, await checkCitations(files, { online: url.searchParams.has("online") }));
		}
		if (route === "POST /v1/outline") {
			const { files, main } = await readProject(request, url, maxBytes, { parts: true });
			return json(200, {
				main,
				files: Object.fromEntries(Object.keys(files).filter((n) => /\.(tex|ltx)$/i.test(n)).map((n) => [n, outline(decode(files[n]))]))
			});
		}
		throw new HttpError(404, "There is nothing here. See the README of latexic-engine for the requests.");
	}
	return async (request) => {
		try {
			return await answer(request, new URL(request.url));
		} catch (e) {
			if (e instanceof HttpError) return json(e.status, { error: e.message });
			if (e instanceof EngineError) return json(e.code === "NOT_AVAILABLE" ? 501 : 400, {
				error: e.message,
				code: e.code
			});
			if (e instanceof InputError) return json(400, { error: e.message });
			if (request.signal.aborted) return json(499, { error: "The request was cancelled." });
			const id = randomUUID();
			console.error(id, e);
			return json(500, { error: `Something went wrong (${id}).` });
		}
	};
}
const LOOPBACK = [
	"127.0.0.1",
	"::1",
	"localhost"
];
const isLoopback = (host) => LOOPBACK.includes(host);
/** Runs a Request -> Response function on Node's HTTP server. `allow(req)` can refuse a request first. */
function serveHandler(handle, { port, host = "127.0.0.1", allow = () => true }) {
	const server = http.createServer(async (req, res) => {
		const gone = new AbortController();
		res.on("close", () => {
			if (!res.writableFinished) gone.abort();
		});
		try {
			if (!allow(req)) {
				res.writeHead(403).end("Forbidden");
				return;
			}
			const hasBody = req.method !== "GET" && req.method !== "HEAD";
			const response = await handle(new Request(new URL(req.url.replace(/^\/+/, "/"), "http://" + (req.headers.host ?? "localhost")), {
				method: req.method,
				headers: Object.entries(req.headers).filter(([, v]) => typeof v === "string"),
				signal: gone.signal,
				...hasBody ? {
					body: Readable.toWeb(req),
					duplex: "half"
				} : {}
			}));
			res.writeHead(response.status, Object.fromEntries(response.headers));
			if (!response.body || req.method === "HEAD") {
				res.end();
				return;
			}
			Readable.fromWeb(response.body).on("error", () => res.destroy()).pipe(res);
		} catch (e) {
			if (gone.signal.aborted) return;
			console.error(e);
			if (!res.headersSent) res.writeHead(500);
			res.end("Internal error");
		}
	});
	return new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(port, host, () => resolve(server));
	});
}
/** Starts the HTTP service. Without a key it only accepts programs on this computer. */
async function serveApi(engine, { port = 4681, host = "127.0.0.1", key = null, ...options } = {}) {
	if (!key && !isLoopback(host)) throw new InputError("Set a key before letting other computers use the service.");
	return serveHandler(createApi(engine, {
		key,
		...options
	}), {
		port,
		host,
		allow: (req) => !!key || !req.headers.origin && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "")
	});
}
// engine/package.json
var version = "0.4.0";
// engine/cli/cli.mjs
const dataDir = process.env.LATEXIC_CLI_DATA;
const VERSION = version;
const HELP = `Latexic: write, compile and check LaTeX from the command line

  latexic compile [path]             Make a PDF from a .tex or .typ file, a folder or a .zip
  latexic watch [path]               Compile again whenever a file changes
  latexic new <template> [folder]    Start a project from a template
  latexic templates                  List the templates
  latexic check [path]               Check citations against the .bib files
  latexic run <file>                 Run a program (Python, JavaScript, C, C++, Java, R, Go)
  latexic tools                      Show installed languages and packages
  latexic engines                    Show the compilers, and which are on this computer
  latexic serve                      Answer HTTP requests from other programs (port 4681)
  latexic setup                      Download the TeX engine now, not at the first compile
  latexic install <kind> <name...>   Install: python <packages>, node <packages>, or tool <language>

Options
  -o, --output <file>   Where to save the PDF (default: beside the main file)
  -m, --main <file>     The main document, when it is not found by itself
  -e, --engine <name>   ${Object.keys(ENGINES).join(", ")} (default: ${DEFAULT_ENGINE}, and typst for .typ files)
      --engines <names> With serve: what else than ${DEFAULT_ENGINE} and typst may be asked for, separated by commas
      --online          With check: also look entries up in Crossref and DataCite
  -p, --port <number>   With serve: the port to use
      --host <address>  With serve: accept other computers too; needs LATEXIC_API_KEY
      --attached        With serve, for programs that start it: print the address as JSON, and stop when their end closes
      --log             Also print the full TeX log
      --json            Print the result as JSON (compile, check, templates, tools, engines)
  -h, --help            Show this help
  -v, --version         Show the version

Without a path, the current folder is used.
The exit code is 0 on success, 1 when there are errors, and 2 when the command cannot be used.`;
const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => colour ? `\x1b[${code}m${s}\x1b[0m` : s;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const SKIP = /^(node_modules|__pycache__|\..*)$/i;
/** Finds the project behind a path, and where its PDF goes. */
async function load(target = ".", o = {}) {
	const output = o.output ? path.resolve(o.output) : null;
	const p = await loadProject(target, {
		main: o.main,
		except: output
	});
	if (p.skipped.length) console.error(`Left out ${plural(p.skipped.length, "file")} with a name that cannot be used.`);
	return {
		...p,
		output: output ?? (p.dir ? path.join(p.dir, p.main.replace(/\.\w+$/, ".pdf")) : path.resolve(target).replace(/\.zip$/i, ".pdf"))
	};
}
let engine = null;
const getEngine = () => engine ??= createEngine({
	dataDir,
	runPrograms: true
});
async function compileOnce(target, o) {
	const p = await load(target, o);
	const progress = process.stderr.isTTY && !o.json;
	const clear = () => {
		if (progress) process.stderr.write("\r\x1B[K");
	};
	const r = await getEngine().compile({
		id: "cli",
		files: p.files,
		main: p.main,
		engine: o.engine,
		onProgress: (m, percent) => {
			clear();
			if (progress) process.stderr.write(`${percent === void 0 ? "" : `${percent}% `}${m}`.slice(0, 78));
		}
	});
	clear();
	if (r.cancelled) return 1;
	if (r.pdf) {
		await mkdir(path.dirname(p.output), { recursive: true });
		await writeFile(`${p.output}.new`, r.pdf);
		await rename(`${p.output}.new`, p.output).catch(() => {
			throw new InputError(`${p.output} could not be replaced. Close the program that has it open.`);
		});
	}
	if (o.json) console.log(JSON.stringify({
		ok: r.ok,
		output: r.pdf ? p.output : null,
		main: p.main,
		engine: r.engine,
		seconds: r.seconds,
		problems: r.problems,
		...o.log ? { log: r.log } : {}
	}, null, 2));
	else {
		if (o.log) console.log(r.log);
		for (const x of r.problems) console.log(`${x.file ? `${x.file}:${x.line}: ` : ""}${x.severity === "error" ? paint(31, "error") : paint(33, "warning")}: ${x.message}`);
		const errors = r.problems.filter((x) => x.severity === "error").length;
		if (r.pdf) console.log(`${errors ? `Saved with ${plural(errors, "error")}` : paint(32, "Saved")} ${path.relative(process.cwd(), p.output) || p.output} (${r.seconds.toFixed(1)} s)`);
	}
	return r.ok ? 0 : 1;
}
async function watch(target, o) {
	const p = await load(target, o);
	if (!p.dir) throw new InputError("A zip cannot be watched. Unpack it and give the folder.");
	let timer = null;
	let busy = false;
	let again = false;
	const compile = async () => {
		if (busy) {
			again = true;
			return;
		}
		busy = true;
		try {
			await compileOnce(target, o);
		} catch (e) {
			console.error(e.message);
		}
		busy = false;
		if (again) {
			again = false;
			compile();
		}
	};
	await compile();
	console.log("Watching for changes. Press Ctrl+C to stop.");
	const seen = /* @__PURE__ */ new Map();
	watch$1(p.dir, { recursive: true }, async (_event, name) => {
		if (!name || !/\.(tex|ltx|typ|bib|sty|cls|bst|png|jpe?g|pdf|eps|csv|dat|txt|tikz)$/i.test(name) || name.split(/[\\/]/).some((s) => SKIP.test(s))) return;
		const full = path.join(p.dir, name);
		if (full === p.output) return;
		const at = await stat(full).then((s) => s.mtimeMs, () => 0);
		if (seen.get(name) === at || at && !seen.has(name) && Date.now() - at > 5e3) return;
		seen.set(name, at);
		clearTimeout(timer);
		timer = setTimeout(compile, 200);
	});
	return new Promise(() => {});
}
async function create(id, folder) {
	const t = TEMPLATES.find((x) => x.id === id);
	if (!t) throw new InputError(id ? `There is no template "${id}". Run "latexic templates" to see them.` : "Say which template to use. Run \"latexic templates\" to see them.");
	const dir = path.resolve(folder ?? id);
	const taken = Object.keys(t.files).filter((f) => existsSync(path.join(dir, f)));
	if (taken.length) throw new InputError(`${dir} already has ${taken.join(", ")}. Nothing was changed.`);
	for (const [name, text] of Object.entries(t.files)) {
		await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
		await writeFile(path.join(dir, name), text, { flag: "wx" });
	}
	const shown = path.relative(process.cwd(), dir) || ".";
	console.log(`Created ${t.name} in ${shown}\nNext: latexic compile ${/\s/.test(shown) ? `"${shown}"` : shown}`);
	return 0;
}
function templates(o) {
	if (o.json) console.log(JSON.stringify(TEMPLATES.map(({ id, name, about, category }) => ({
		id,
		name,
		about,
		category
	})), null, 2));
	else console.log(CATEGORIES.map((c) => `${c}\n${TEMPLATES.filter((t) => t.category === c).map((t) => `  ${t.id.padEnd(10)} ${t.name}: ${t.about}`).join("\n")}`).join("\n\n"));
	return 0;
}
async function check(target, o) {
	const { files } = await load(target, o);
	const r = await checkCitations(files, { online: o.online });
	if (o.json) console.log(JSON.stringify(r, null, 2));
	else {
		const worth = (c) => c.notes.filter((n) => n.level !== "ok");
		for (const c of r.citations) for (const n of worth(c)) console.log(`${c.places[0].file}:${c.places[0].line}: ${c.missing ? paint(31, "error") : paint(33, "warning")}: ${c.key}: ${n.text}`);
		for (const e of r.bibErrors) console.log(`${e.file}:${e.line}: ${paint(31, "error")}: ${e.message}`);
		if (r.unused.length) console.log(`Not cited: ${r.unused.join(", ")}`);
		console.log(`${plural(r.citations.length, "citation key")} checked, ${r.citations.filter((c) => worth(c).length).length} with something to look at.`);
	}
	return r.ok ? 0 : 1;
}
/** Runs a program with its folder as the project, and saves what it makes in that folder. */
async function run(file) {
	if (!file) throw new InputError("Say which file to run.");
	const full = path.resolve(file);
	if (!existsSync(full)) throw new InputError(`${file} does not exist.`);
	if (!toolFor(full)) throw new InputError("This kind of file cannot be run.");
	const inside = path.relative(process.cwd(), full);
	const dir = inside.startsWith("..") || path.isAbsolute(inside) ? path.dirname(full) : process.cwd();
	const files = await readFolder(dir);
	const main = path.relative(dir, full).replace(/\\/g, "/");
	const r = await getEngine().programs.run({
		id: "cli",
		files,
		main
	}, (t) => process.stdout.write(t));
	for (const [name, bytes] of Object.entries(r.files)) {
		await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
		await writeFile(path.join(dir, name), bytes);
	}
	const made = Object.keys(r.files);
	if (made.length) console.error(`Saved ${made.join(", ")}`);
	return r.code ?? 1;
}
async function tools(o) {
	const s = await getEngine().programs.status();
	if (o.json) {
		console.log(JSON.stringify(s, null, 2));
		return 0;
	}
	for (const t of s.tools) console.log(`${t.id.padEnd(8)} ${t.version ?? "not installed"}`);
	for (const [kind, list] of Object.entries(s.packages)) if (list.length) console.log(`\n${kind} packages\n  ${list.join("\n  ")}`);
	return 0;
}
async function engines(o) {
	const list = await getEngine().engines();
	if (o.json) {
		console.log(JSON.stringify(list, null, 2));
		return 0;
	}
	for (const e of list) console.log(`${e.id.padEnd(9)} ${e.available ? `${paint(32, "ready")}  ${e.version}${e.distribution ? `, ${e.distribution}` : ""}` : `not here: ${e.reason}`}${e.isDefault ? " (default)" : ""}`);
	return 0;
}
async function install(kind, names) {
	if (![
		"python",
		"node",
		"tool"
	].includes(kind) || !names.length) throw new InputError(`Use one of:\n  latexic install python numpy matplotlib\n  latexic install node d3\n  latexic install tool ${Object.keys(TOOLS).join("|")}`);
	for (const group of kind === "tool" ? names.map((n) => [n]) : [names]) {
		const { code } = await getEngine().programs.install({
			id: "cli",
			kind,
			names: group
		}, (t) => process.stdout.write(t));
		if (code !== 0) return 1;
	}
	return 0;
}
async function serve(o) {
	const port = Number(o.port ?? (o.attached ? 0 : 4681));
	if (!Number.isInteger(port) || port < 0 || port > 65535) throw new InputError("The port must be a number up to 65535.");
	const server = await serveApi(createEngineForService(o), {
		port,
		host: o.host,
		key: process.env.LATEXIC_API_KEY || null,
		...o.attached ? { maxBytes: 42e7 } : {}
	});
	if (o.attached) {
		server.keepAliveTimeout = 0;
		const gone = new Promise((resolve) => {
			process.stdin.on("end", resolve).on("close", resolve).on("error", resolve).resume();
		});
		console.log(JSON.stringify({
			url: `http://${o.host ?? "127.0.0.1"}:${server.address().port}`,
			version: VERSION
		}));
		await gone;
		server.close();
		server.closeAllConnections();
		return 0;
	}
	console.log(`The Latexic engine is listening at http://${o.host ?? "127.0.0.1"}:${server.address().port}/v1/${process.env.LATEXIC_API_KEY ? " and needs the key" : " for programs on this computer"}`);
	return new Promise(() => {});
}
const createEngineForService = (o) => {
	engine = createEngine({
		dataDir,
		engines: [.../* @__PURE__ */ new Set([
			DEFAULT_ENGINE,
			"typst",
			...(o.engines ?? "").split(",").map((s) => s.trim()).filter(Boolean)
		])]
	});
	engine.warmUp().catch((e) => console.error(e.message));
	return engine;
};
async function setup() {
	await getEngine().setup((m) => console.log(m));
	await getEngine().warmUp();
	console.log("The LaTeX engine is ready.");
	return 0;
}
const COMMANDS = {
	serve: (_a, o) => serve(o),
	setup,
	compile: (a, o) => compileOnce(a[0], o),
	watch: (a, o) => watch(a[0], o),
	new: (a) => create(a[0], a[1]),
	templates: (_a, o) => templates(o),
	check: (a, o) => check(a[0], o),
	run: (a) => run(a[0]),
	tools: (_a, o) => tools(o),
	engines: (_a, o) => engines(o),
	install: (a) => install(a[0], a.slice(1))
};
async function start() {
	let parsed;
	try {
		parsed = parseArgs({
			allowPositionals: true,
			options: {
				output: {
					type: "string",
					short: "o"
				},
				main: {
					type: "string",
					short: "m"
				},
				engine: {
					type: "string",
					short: "e"
				},
				engines: { type: "string" },
				log: { type: "boolean" },
				online: { type: "boolean" },
				attached: { type: "boolean" },
				port: {
					type: "string",
					short: "p"
				},
				host: { type: "string" },
				json: { type: "boolean" },
				help: {
					type: "boolean",
					short: "h"
				},
				version: {
					type: "boolean",
					short: "v"
				}
			}
		});
	} catch (e) {
		throw new InputError(e.message);
	}
	const { values, positionals: [name, ...args] } = parsed;
	if (values.version) {
		console.log(VERSION);
		return 0;
	}
	if (values.help || !name || name === "help") {
		console.log(HELP);
		return 0;
	}
	if (!Object.hasOwn(COMMANDS, name)) throw new InputError(`There is no command "${name}". Run "latexic --help" to see them.`);
	return COMMANDS[name](args, values);
}
async function finish(code) {
	await engine?.close();
	process.exitCode = code;
	process.stdout.write("", () => process.exit(code));
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => finish(130));
start().then(finish, (error) => {
	const e = error instanceof EngineError ? new InputError(error.message) : error;
	console.error(e instanceof InputError || !process.env.DEBUG ? e.message : e.stack);
	return finish(e instanceof InputError ? 2 : 1);
});
export {};
