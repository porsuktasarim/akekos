#!/usr/bin/env python3
"""AFAD form şablonu PDF'inden yerleşim çıkarır (kelimeler + kutu/hücreler), uygulamanın form doldurucusu bunu kullanır.
Kullanım: python3 tools/formlar/kutu_cikar.py sablon.pdf cikti.layout.json
Şablon: orijinal Word/Excel formun LibreOffice ile PDF'e çevrilmiş hâli (görünüm değiştirilmez)."""
import sys, json, pdfplumber

def r(x): return round(float(x), 1)

def main(src, dst):
    out = {'sayfalar': []}
    with pdfplumber.open(src) as pdf:
        for p in pdf.pages:
            words = [{'t': w['text'], 'x0': r(w['x0']), 'y0': r(w['top']), 'x1': r(w['x1']), 'y1': r(w['bottom'])}
                     for w in p.extract_words(keep_blank_chars=False)]
            cells = []
            ts = p.find_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines",
                                "snap_tolerance": 3, "join_tolerance": 3, "intersection_tolerance": 3})
            for t in ts:
                for c in t.cells:
                    cells.append({'x0': r(c[0]), 'y0': r(c[1]), 'x1': r(c[2]), 'y1': r(c[3])})
            for c in p.curves + p.rects:
                w, h = c['x1'] - c['x0'], c['bottom'] - c['top']
                if w > 12 and h > 8:
                    cells.append({'x0': r(c['x0']), 'y0': r(c['top']), 'x1': r(c['x1']), 'y1': r(c['bottom'])})
            out['sayfalar'].append({'w': r(p.width), 'h': r(p.height), 'kelimeler': words, 'hucreler': cells})
    json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
