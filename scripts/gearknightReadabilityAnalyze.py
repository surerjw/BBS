#!/usr/bin/env python3
"""CMD-20261225-011 P0 — 기어 나이트 래스터 최적화(A+B) 공격 가독성 최종 검증 분석.

입력(모두 로컬):
  - docs/data/gearknight-raster-cmd010/readability/{baseline,ab}/result.json + 같은 tick 캡처 PNG
  - docs/data/gearknight-raster-cmd010/readability/diagonal/result.json + 대각 회전(45/135/225/315°) base/cand PNG
  - .tmp-test/readability/seq/{baseline,ab}/seq-practice-throw-t0001..0070.png (게임 실프레임 연속 tick)
  - .tmp-test/readability/spinseq/{baseline,ab}/{r12out,r12ret,r9,cluster3}-f001..070.png (합성 회전 시퀀스)
출력:
  - docs/data/gearknight-raster-cmd010/readability/p0-analysis.json
  - docs/data/gearknight-raster-cmd010/readability/zoom/*.png (기준선 | 후보 | diff heat 확대 패널)

주의: 자동 픽셀 분석이며 사람의 시각·광과민 안전을 보증하지 않는다(정성 판독은 별도 문서).
"""
import json
import math
import os
import sys
import numpy as np
from PIL import Image

ROOT = 'docs/data/gearknight-raster-cmd010/readability'
SEQ = '.tmp-test/readability/seq'
SPIN = '.tmp-test/readability/spinseq'
ZOOM = os.path.join(ROOT, 'zoom')
os.makedirs(ZOOM, exist_ok=True)

W = H = 480


def load(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)


def lum(rgba):
    return 0.2126 * rgba[..., 0] + 0.7152 * rgba[..., 1] + 0.0722 * rgba[..., 2]


def premult_max_diff(a, b):
    """JS 계측과 같은 premultiplied 최대 채널 차이(색×alpha/255, alpha)."""
    pa = a[..., :3] * (a[..., 3:4] / 255.0)
    pb = b[..., :3] * (b[..., 3:4] / 255.0)
    d = np.maximum(np.abs(pa - pb).max(axis=2), np.abs(a[..., 3] - b[..., 3]))
    return d


def diff_summary(d):
    any_ = d > 0
    return {
        'diffPixels': int(any_.sum()),
        'diffPct': round(float(any_.mean() * 100), 3),
        'gt2': int((d > 2).sum()),
        'gt8': int((d > 8).sum()),
        'gt16': int((d > 16).sum()),
        'gt32': int((d > 32).sum()),
        'maxChannelDelta': float(d.max()),
        'meanAbsPerChangedPixel': round(float(d[any_].mean()), 2) if any_.any() else 0.0,
    }


def region_stats(Lb, Lc, mask):
    dl = (Lc - Lb)[mask]
    if dl.size == 0:
        return {'pixels': 0}
    return {
        'pixels': int(dl.size),
        'gt8': int((np.abs(dl) > 8).sum()),
        'gt16': int((np.abs(dl) > 16).sum()),
        'gt32': int((np.abs(dl) > 32).sum()),
        'nBrighter16': int((dl > 16).sum()),
        'nDarker16': int((dl < -16).sum()),
        'maxBrighter': round(float(dl.max()), 1),
        'maxDarker': round(float(-dl.min()), 1),
        'meanAbs': round(float(np.abs(dl).mean()), 2),
    }


def disk_mask(cx, cy, r):
    yy, xx = np.mgrid[0:H, 0:W]
    return np.hypot(xx - cx, yy - cy) <= r


def ring_metrics(L, cx, cy, r, lo, hi, n_ang=360):
    """반경 [lo,hi] 밴드에서 360각 방향 최대 밝기의 분포."""
    ang = np.linspace(0, 2 * math.pi, n_ang, endpoint=False)
    rs = np.linspace(lo, hi, max(3, int((hi - lo) * 2) + 1))
    prof = []
    for a in ang:
        xs = np.clip(np.round(cx + np.cos(a) * rs).astype(int), 0, W - 1)
        ys = np.clip(np.round(cy + np.sin(a) * rs).astype(int), 0, H - 1)
        prof.append(float(L[ys, xs].max()))
    prof = np.array(prof)
    return prof


def edge_profile(L, cx, cy, r0, r1, thresh, n_ang=360):
    """각 방향으로 바깥에서 안쪽으로 스캔해 L>=thresh인 가장 바깥 반경."""
    ang = np.linspace(0, 2 * math.pi, n_ang, endpoint=False)
    rs = np.arange(r0, r1, 0.25, dtype=np.float32)
    xs = np.clip(np.round(cx + np.cos(ang)[:, None] * rs[None, :]).astype(int), 0, W - 1)
    ys = np.clip(np.round(cy + np.sin(ang)[:, None] * rs[None, :]).astype(int), 0, H - 1)
    vals = L[ys, xs]  # (ang, r)
    above = vals >= thresh
    # 가장 바깥 인덱스
    any_ = above.any(axis=1)
    idx = above.shape[1] - 1 - np.argmax(above[:, ::-1], axis=1)
    out = np.where(any_, rs[idx], 0.0)
    return out


def count_peaks(prof, min_prom=0.6):
    n = len(prof)
    peaks = []
    for i in range(n):
        if prof[i] >= prof[(i - 1) % n] and prof[i] > prof[(i + 1) % n]:
            # prominence: min between neighbors within ±12 samples
            left = prof[(i - np.arange(1, 13)) % n].min()
            right = prof[(i + np.arange(1, 13)) % n].min()
            prom = prof[i] - max(left, right)
            if prom >= min_prom:
                peaks.append((i, float(prom)))
    return peaks


def tooth_profile(L, cx, cy, r, depth, n_ang=720):
    """톱니 끝단 반경 밴드(r+depth-1.2 .. r+depth+0.2)에서 720각 최대 밝기 프로파일."""
    ang = np.linspace(0, 2 * math.pi, n_ang, endpoint=False)
    rs = np.arange(r + depth - 1.2, r + depth + 0.2, 0.2, dtype=np.float32)
    xs = np.clip(np.round(cx + np.cos(ang)[:, None] * rs[None, :]).astype(int), 0, W - 1)
    ys = np.clip(np.round(cy + np.sin(ang)[:, None] * rs[None, :]).astype(int), 0, H - 1)
    return L[ys, xs].max(axis=1)


def tooth_metrics(L, cx, cy, r, depth, teeth):
    prof = tooth_profile(L, cx, cy, r, depth)
    f = np.abs(np.fft.rfft(prof - prof.mean()))
    band = f[1:60]
    top = (np.argsort(band)[::-1][:3] + 1).tolist()
    mag = float(f[teeth])
    rank = int((band > mag).sum() + 1)
    ratio = float(mag / max(f[teeth - 1], f[teeth + 1], 1e-6))
    return prof, {'dominantFreq': int(top[0]), 'top3': [int(x) for x in top], 'teethMag': round(mag, 1), 'teethRank': rank, 'teethNeighborRatio': round(ratio, 2), 'teethDuty': round(float((prof > (prof.min() + 0.45 * (prof.max() - prof.min()))).mean()), 3)}


def circular_shift(a, b):
    """b를 회전시켜 a와 가장 잘 맞는 shift(샘플 단위)와 상관계수."""
    a0 = a - a.mean()
    b0 = b - b.mean()
    fa = np.fft.rfft(a0)
    fb = np.fft.rfft(b0)
    cc = np.fft.irfft(fa * np.conj(fb), n=len(a))
    k = int(np.argmax(cc))
    if k > len(a) // 2:
        k -= len(a)
    denom = math.sqrt(float((a0 * a0).sum()) * float((b0 * b0).sum()))
    return k, (float(cc.max()) / denom if denom > 0 else 0.0)


def crop_zoom(a, b, cx, cy, half, name, scale=4):
    """기준선 | 후보 | diff heat (색×alpha) 나란히 확대 패널."""
    x0 = int(max(0, min(W - 2 * half, round(cx - half))))
    y0 = int(max(0, min(H - 2 * half, round(cy - half))))
    x1, y1 = x0 + 2 * half, y0 + 2 * half
    ca = a[y0:y1, x0:x1, :]
    cb = b[y0:y1, x0:x1, :]
    bg = np.array([11.0, 18.0, 32.0])
    def comp(img):  # alpha 합성(아레나 어두운 배경 위)
        al = img[..., 3:4] / 255.0
        return img[..., :3] * al + bg * (1 - al)
    va, vb = comp(ca), comp(cb)
    d = np.abs(va - vb).max(axis=2)
    heat = np.zeros((*d.shape, 3), dtype=np.float32)
    heat[..., 0] = np.clip(d * 4.0, 0, 255)
    heat[..., 1] = np.clip(d * 1.0, 0, 120)
    panel = np.concatenate([va, np.full((va.shape[0], 3, 3), 255.0), vb, np.full((va.shape[0], 3, 3), 255.0), heat], axis=1)
    im = Image.fromarray(panel.clip(0, 255).astype(np.uint8))
    im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    im.save(os.path.join(ZOOM, name))
    return f'{ROOT}/zoom/{name}'


# ---------------------------------------------------------------- still frames
def analyze_stills():
    meta_b = json.load(open(f'{ROOT}/baseline/result.json'))
    meta_c = json.load(open(f'{ROOT}/ab/result.json'))
    cb = {(c['scenario'], c['tick']): c for c in meta_b['captures']}
    cc = {(c['scenario'], c['tick']): c for c in meta_c['captures']}
    out = {'frames': [], 'framesSummary': {}}
    for key in sorted(set(cb) & set(cc), key=lambda k: (k[0], k[1])):
        b, c = cb[key], cc[key]
        a = load(b['file'])
        d = load(c['file'])
        st = b['state']
        diff = premult_max_diff(a, d)
        row = {'scenario': key[0], 'tick': key[1], 'fileBase': b['file'], 'fileCand': c['file'], **diff_summary(diff)}
        Lb, Lc = lum(a), lum(d)
        yy, xx = np.mgrid[0:H, 0:W]
        shake = st['fx']['shake']
        row['state'] = {'thrown': len(st['thrown']), 'returning': sum(1 for g in st['thrown'] if g[6]), 'slashes': len(st['slashes']), 'shake': shake, 'flash': st['fx']['flash'], 'hurtFlash': st['hurtFlash']}
        # 플레이어 영역 (player는 기어 위에 그려지지만 후보가 추가로 가리는지 확인)
        pm = disk_mask(st['px'], st['py'], 22)
        row['playerRegion'] = region_stats(Lb, Lc, pm)
        row['playerCoreRegion'] = region_stats(Lb, Lc, disk_mask(st['px'], st['py'], 14))
        # 검격 예고 띠 영역(미발사 경고 띠 + 발사 궤적 포함)
        sm = np.zeros((H, W), dtype=bool)
        for s in st['slashes']:
            ori, pos, width, windup, residue, fired, echo = s
            half = width / 2 + 3
            if ori == 'h':
                sm |= (yy >= pos - half) & (yy <= pos + half)
            else:
                sm |= (xx >= pos - half) & (xx <= pos + half)
        row['slashBandRegion'] = region_stats(Lb, Lc, sm) if sm.any() else None
        # 복귀 기어 점선 링 가시성(같은 위치 밴드 밝기 비교)
        ring_rows = []
        for i, g in enumerate(st['thrown']):
            gx, gy, r, spin, ret = g[0], g[1], g[4], g[5], g[6]
            if not ret:
                continue
            # 다른 기어/회전기어 중심이 링 밴드(반경 r+3.6~r+6.4)에 겹치면 제외
            conflict = False
            for j, h in enumerate(st['thrown']):
                if j == i:
                    continue
                if math.hypot(h[0] - gx, h[1] - gy) < r + h[4] + 8:
                    conflict = True
                    break
            if any(math.hypot(rt[0] - gx, rt[1] - gy) < rt[3] + r + 8 for rt in st.get('rotors', [])):
                conflict = True
            if gx < r + 8 or gx > W - r - 8 or gy < r + 8 or gy > H - r - 8:
                conflict = True
            profb = ring_metrics(Lb, gx, gy, r, r + 3.6, r + 6.4)
            profc = ring_metrics(Lc, gx, gy, r, r + 3.6, r + 6.4)
            ring_rows.append({
                'gearIndex': i, 'x': round(gx, 1), 'y': round(gy, 1), 'r': r, 'overlapExcluded': conflict,
                'baseP95': round(float(np.percentile(profb, 95)), 1), 'candP95': round(float(np.percentile(profc, 95)), 1),
                'baseMax': round(float(profb.max()), 1), 'candMax': round(float(profc.max()), 1),
                'baseTop30Mean': round(float(np.sort(profb)[-108:].mean()), 1), 'candTop30Mean': round(float(np.sort(profc)[-108:].mean()), 1),
            })
        row['returningRing'] = ring_rows
        # 외출/복귀 색 구분(몸통 원판 내 R-B)
        amber = []
        for i, g in enumerate(st['thrown']):
            gx, gy, r, ret = g[0], g[1], g[4], g[6]
            if gx < 20 or gx > W - 20 or gy < 20 or gy > H - 20:
                continue
            m = disk_mask(gx, gy, r + 1)
            rb = (a[..., 0] - a[..., 2])[m].mean()
            rc = (d[..., 0] - d[..., 2])[m].mean()
            amber.append({'gearIndex': i, 'r': r, 'returning': int(ret), 'baseRB': round(float(rb), 1), 'candRB': round(float(rc), 1)})
        row['amberIndex'] = amber
        # 고립 기어 형상 계측(다른 던진 기어가 주변을 가리지 않는 기어만)
        geo = []
        ygrid, xgrid = np.mgrid[0:H, 0:W]
        for i, g in enumerate(st['thrown']):
            gx, gy, r, spin, ret = g[0], g[1], g[4], g[5], g[6]
            heavy = r > 10
            depth = 4 if heavy else 3
            teeth = 8 if heavy else 7
            blur = 14 if ret else (5 if heavy else 0)
            Rc = r + depth + blur * 1.6 + 12
            if gx < Rc or gx > W - Rc or gy < Rc or gy > H - Rc:
                continue
            iso = True
            for j, h in enumerate(st['thrown']):
                if j == i:
                    continue
                if math.hypot(h[0] - gx, h[1] - gy) < Rc + h[4] + 14:
                    iso = False
                    break
            if iso and any(math.hypot(rt[0] - gx, rt[1] - gy) < Rc + rt[3] for rt in st.get('rotors', [])):
                iso = False
            if not iso:
                continue
            bg_ring = disk_mask(gx, gy, Rc) & ~disk_mask(gx, gy, Rc - 6)
            bg = float(np.median(Lb[bg_ring]))
            thr_solid = bg + 70 if bg < 120 else bg + 40
            eb = edge_profile(Lb, gx, gy, max(2.0, r - 4.0), r + depth + 3.0, thr_solid)
            ec = edge_profile(Lc, gx, gy, max(2.0, r - 4.0), r + depth + 3.0, thr_solid)
            profb, tb = tooth_metrics(Lb, gx, gy, r, depth, teeth)
            profc, tc = tooth_metrics(Lc, gx, gy, r, depth, teeth)
            shift, corr = circular_shift(profb, profc)
            degree_per_sample = 360.0 / len(profb)
            wb = np.clip(Lb - bg - 20, 0, None) * disk_mask(gx, gy, r + 6)
            wc = np.clip(Lc - bg - 20, 0, None) * disk_mask(gx, gy, r + 6)
            centb = (float((wb * xgrid).sum() / wb.sum()), float((wb * ygrid).sum() / wb.sum()))
            centc = (float((wc * xgrid).sum() / wc.sum()), float((wc * ygrid).sum() / wc.sum()))
            halo_b = halo_c = None
            if ret:
                hb = edge_profile(Lb, gx, gy, max(2.0, r - 4.0), r + depth + blur * 1.6 + 2.0, bg + 6)
                hc = edge_profile(Lc, gx, gy, max(2.0, r - 4.0), r + depth + blur * 1.6 + 2.0, bg + 6)
                halo_b = {'p95': round(float(np.percentile(hb, 95)), 2), 'max': round(float(hb.max()), 2)}
                halo_c = {'p95': round(float(np.percentile(hc, 95)), 2), 'max': round(float(hc.max()), 2)}
            geo.append({
                'gearIndex': i, 'x': round(gx, 1), 'y': round(gy, 1), 'r': r, 'returning': int(ret), 'bg': round(bg, 1),
                'base': {'edgeMean': round(float(eb.mean()), 2), 'edgeMax': round(float(eb.max()), 2), 'edgeP95': round(float(np.percentile(eb, 95)), 2), 'teeth': tb, 'centroid': [round(centb[0], 3), round(centb[1], 3)], 'halo': halo_b},
                'cand': {'edgeMean': round(float(ec.mean()), 2), 'edgeMax': round(float(ec.max()), 2), 'edgeP95': round(float(np.percentile(ec, 95)), 2), 'teeth': tc, 'centroid': [round(centc[0], 3), round(centc[1], 3)], 'halo': halo_c},
                'centroidDeltaPx': round(math.hypot(centb[0] - centc[0], centb[1] - centc[1]), 3),
                'edgeMaxDeltaPx': round(float(ec.max() - eb.max()), 2),
                'edgeP95DeltaPx': round(float(np.percentile(ec, 95) - np.percentile(eb, 95)), 2),
                'toothPhaseShiftDeg': round(shift * degree_per_sample, 3), 'toothProfileCorr': round(corr, 4),
                'haloMaxDeltaPx': (round(halo_c['max'] - halo_b['max'], 2) if ret else None),
                'haloP95DeltaPx': (round(halo_c['p95'] - halo_b['p95'], 2) if ret else None),
            })
        row['isolatedGears'] = geo
        out['frames'].append(row)
    # 요약
    fr = out['frames']
    out['framesSummary'] = {
        'pairs': len(fr),
        'totalDiffPixels': sum(f['diffPixels'] for f in fr),
        'maxDiffPct': max(f['diffPct'] for f in fr),
        'maxChannelDelta': max(f['maxChannelDelta'] for f in fr),
        'framesWithAnyDiff': sum(1 for f in fr if f['diffPixels'] > 0),
        'playerRegion': {'pairsWithPlayer': sum(1 for f in fr if f['playerRegion'].get('pixels', 0) > 0), 'maxGt16': max((f['playerRegion'].get('gt16', 0) for f in fr), default=0), 'totalBrighter16': sum(f['playerRegion'].get('nBrighter16', 0) for f in fr), 'totalDarker16': sum(f['playerRegion'].get('nDarker16', 0) for f in fr), 'maxAbsDelta': max((max(f['playerRegion'].get('maxBrighter', 0), f['playerRegion'].get('maxDarker', 0)) for f in fr), default=0)},
        'slashBandRegion': {'pairsWithSlashes': sum(1 for f in fr if f['slashBandRegion']), 'totalGt16': sum((f['slashBandRegion']['gt16'] if f['slashBandRegion'] else 0) for f in fr), 'totalBrighter16': sum((f['slashBandRegion']['nBrighter16'] if f['slashBandRegion'] else 0) for f in fr), 'totalDarker16': sum((f['slashBandRegion']['nDarker16'] if f['slashBandRegion'] else 0) for f in fr), 'maxAbsDelta': max((max(f['slashBandRegion']['maxBrighter'], f['slashBandRegion']['maxDarker']) if f['slashBandRegion'] else 0) for f in fr)},
        'returningRing': [r for f in fr for r in f['returningRing'] if not r['overlapExcluded']],
        'isolatedGears': [g for f in fr for g in f['isolatedGears']],
    }
    return out


# ---------------------------------------------------------------- diagonal stills
def analyze_diagonal():
    d = json.load(open(f'{ROOT}/diagonal/result.json'))
    rows = [r for r in d['rows'] if r['group'] in ('r12-outbound-spin-sweep', 'r12-returning-spin-sweep', 'r9-chain-bullet-spin-sweep') and any(r['name'].endswith(f'spin{a}') for a in (45, 135, 225, 315))]
    out = []
    yy, xx = np.mgrid[0:H, 0:W]
    for r in rows:
        name = r['name']
        a = load(f"{ROOT}/diagonal/base-{name}.png")
        b = load(f"{ROOT}/diagonal/cand-{name}.png")
        La = lum(a) * (a[..., 3] / 255.0)
        Lb = lum(b) * (b[..., 3] / 255.0)
        rr = 12 if name.startswith('r12') else 9
        depth = 4 if rr == 12 else 3
        teeth = 8 if rr == 12 else 7
        ret = name.startswith('r12ret')
        blur = 14 if ret else (5 if rr == 12 else 0)
        eb = edge_profile(La, 240, 240, rr - 4, rr + depth + 3, 60)
        ec = edge_profile(Lb, 240, 240, rr - 4, rr + depth + 3, 60)
        profb, tb = tooth_metrics(La, 240, 240, rr, depth, teeth)
        profc, tc = tooth_metrics(Lb, 240, 240, rr, depth, teeth)
        shift, corr = circular_shift(profb, profc)
        def centroid(L):
            m = np.hypot(xx - 240, yy - 240) <= rr + 8
            w = np.clip(L - 20, 0, None) * m
            return float((w * xx).sum() / w.sum()), float((w * yy).sum() / w.sum())
        cb, cc = centroid(La), centroid(Lb)
        hb = edge_profile(La, 240, 240, rr - 4, rr + depth + blur * 1.6 + 2, 6)
        hc = edge_profile(Lb, 240, 240, rr - 4, rr + depth + blur * 1.6 + 2, 6)
        ring_b = ring_metrics(La, 240, 240, rr, rr + 3.6, rr + 6.4)
        ring_c = ring_metrics(Lb, 240, 240, rr, rr + 3.6, rr + 6.4)
        disk = disk_mask(240, 240, rr + 1)
        rb_b = float(((a[..., 0] - a[..., 2]) * (a[..., 3] / 255.0))[disk].mean())
        rb_c = float(((b[..., 0] - b[..., 2]) * (b[..., 3] / 255.0))[disk].mean())
        out.append({
            'name': name, 'angleDeg': int(name.split('spin')[-1]),
            **{k: r[k] for k in ('diffPixels', 'diffPct', 'gt8', 'gt16', 'gt32', 'maxChannelDelta', 'bbox')},
            'base': {'edgeMean': round(float(eb.mean()), 2), 'edgeMax': round(float(eb.max()), 2), 'edgeP95': round(float(np.percentile(eb, 95)), 2), 'teeth': tb, 'centroid': [round(cb[0], 3), round(cb[1], 3)], 'haloP95': round(float(np.percentile(hb, 95)), 2), 'haloMax': round(float(hb.max()), 2), 'ringP90': round(float(np.percentile(ring_b, 90)), 1), 'ringMax': round(float(ring_b.max()), 1), 'rb': round(rb_b, 1)},
            'cand': {'edgeMean': round(float(ec.mean()), 2), 'edgeMax': round(float(ec.max()), 2), 'edgeP95': round(float(np.percentile(ec, 95)), 2), 'teeth': tc, 'centroid': [round(cc[0], 3), round(cc[1], 3)], 'haloP95': round(float(np.percentile(hc, 95)), 2), 'haloMax': round(float(hc.max()), 2), 'ringP90': round(float(np.percentile(ring_c, 90)), 1), 'ringMax': round(float(ring_c.max()), 1), 'rb': round(rb_c, 1)},
            'centroidDeltaPx': round(math.hypot(cb[0] - cc[0], cb[1] - cc[1]), 3),
            'edgeMaxDeltaPx': round(float(ec.max() - eb.max()), 2),
            'edgeP95DeltaPx': round(float(np.percentile(ec, 95) - np.percentile(eb, 95)), 2),
            'haloMaxDeltaPx': round(float(hc.max() - hb.max()), 2),
            'haloP95DeltaPx': round(float(np.percentile(hc, 95) - np.percentile(hb, 95)), 2),
            'toothPhaseShiftDeg': round(shift * 360.0 / len(profb), 3), 'toothProfileCorr': round(corr, 4),
        })
    return out


# ---------------------------------------------------------------- sequences
def flicker_stats(Ls, mask=None):
    """프레임 스택 Ls: (T,H,W). 국소 밝기 반복(flicker) 지표."""
    T = Ls.shape[0]
    if mask is None:
        mask = np.ones(Ls.shape[1:], dtype=bool)
    # 상대 휘도(WCAG sRGB 선형화)
    def lin(v):
        c = v / 255.0
        return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    Y = lin(Ls)
    # 프레임 간 변화
    d1 = np.abs(np.diff(Ls, axis=0))
    # 이계 차분(가속/떨림)
    d2 = np.abs(np.diff(Ls, n=2, axis=0))
    # 10% 상대 휘도 전이(어두운 쪽 < 0.8) — 점멸 전이 횟수
    y0, y1 = Y[:-1], Y[1:]
    lo = np.minimum(y0, y1)
    hi = np.maximum(y0, y1)
    trans = ((hi - lo) / np.maximum(hi, 1e-6) >= 0.10) & (lo < 0.80)
    transitions_per_px = trans[:, mask].sum(axis=0)
    # 부호 반전(밝아졌다 어두워졌다) — 방향이 반대로 바뀌는 수
    dl = np.diff(Ls, axis=0)
    sign = np.sign(np.where(np.abs(dl) < 2.0, 0, dl))
    # 0 제거 후 부호 변화
    rev_counts = np.zeros(Ls.shape[1] * Ls.shape[2], dtype=np.int32)
    m_flat = mask.reshape(-1)
    sg = sign.reshape(T - 1, -1)[:, m_flat]
    last = np.zeros(sg.shape[1], dtype=np.int8)
    rev = np.zeros(sg.shape[1], dtype=np.int16)
    for t in range(sg.shape[0]):
        cur = sg[t]
        nz = cur != 0
        ch = nz & (last != 0) & (cur != last)
        rev += ch
        last = np.where(nz, cur, last)
    a = d1[:, mask]
    b = d2[:, mask]
    return {
        'pixels': int(mask.sum()),
        'frameDeltaMean': round(float(a.mean()), 3),
        'frameDeltaP99': round(float(np.percentile(a, 99)), 2),
        'frameDeltaMax': round(float(a.max()), 1),
        'framesGt16PerFrameMean': round(float((a > 16).sum(axis=1).mean()), 1),
        'framesGt32PerFrameMean': round(float((a > 32).sum(axis=1).mean()), 1),
        'accelMean': round(float(b.mean()), 3),
        'accelP99': round(float(np.percentile(b, 99)), 2),
        'accelP999': round(float(np.percentile(b, 99.9)), 2),
        'accelMax': round(float(b.max()), 1),
        'accelGt16PerFrameMean': round(float((b > 16).sum(axis=1).mean()), 1),
        'accelGt32PerFrameMean': round(float((b > 32).sum(axis=1).mean()), 1),
        'transitionsPerPixelMax': int(transitions_per_px.max()),
        'pixelsTransitionsGe4': int((transitions_per_px >= 4).sum()),
        'pixelsTransitionsGe8': int((transitions_per_px >= 8).sum()),
        'pixelsTransitionsGe12': int((transitions_per_px >= 12).sum()),
        'reversalMax': int(rev.max()),
        'pixelsReversalsGe6': int((rev >= 6).sum()),
        'pixelsReversalsGe12': int((rev >= 12).sum()),
    }


def analyze_game_seq():
    fb = sorted(f for f in os.listdir(f'{SEQ}/baseline') if f.endswith('.png'))
    fc = sorted(f for f in os.listdir(f'{SEQ}/ab') if f.endswith('.png'))
    assert len(fb) == len(fc) == 70, (len(fb), len(fc))
    Lb = np.stack([lum(load(f'{SEQ}/baseline/{f}')) for f in fb])
    Lc = np.stack([lum(load(f'{SEQ}/ab/{f}')) for f in fc])
    # 프레임별 차이 요약
    per_frame = []
    for i in range(len(fb)):
        d = premult_max_diff(load(f'{SEQ}/baseline/{fb[i]}'), load(f'{SEQ}/ab/{fc[i]}'))
        per_frame.append({'frame': i + 1, 'diffPixels': int((d > 0).sum()), 'gt16': int((d > 16).sum()), 'maxChannelDelta': float(d.max())})
    # 기어 영향 영역(어느 프레임에서든 기준선-후보 차이가 8 초과인 픽셀의 팽창 없음)
    union = (np.abs(Lb - Lc) > 8).any(axis=0)
    # 팽창(옆 픽셀 포함) — 3×3
    pad = np.pad(union, 1)
    dil = np.zeros_like(union)
    for dy in range(3):
        for dx in range(3):
            dil |= pad[dy:dy + H, dx:dx + W]
    out = {
        'frames': 70,
        'perFrame': per_frame,
        'perFrameSummary': {
            'maxDiffPixels': max(p['diffPixels'] for p in per_frame),
            'maxDiffPct': round(max(p['diffPixels'] for p in per_frame) / (W * H) * 100, 3),
            'maxChannelDelta': max(p['maxChannelDelta'] for p in per_frame),
            'frame1Identical': per_frame[0]['diffPixels'] == 0,
        },
        'gearZonePixels': int(dil.sum()),
        'wholeFrame': {'baseline': flicker_stats(Lb), 'candidate': flicker_stats(Lc)},
        'gearZone': {'baseline': flicker_stats(Lb, dil), 'candidate': flicker_stats(Lc, dil)},
    }
    # 후보에서 새로 커진 가속(이계 차분) 픽셀 수 — 점멸 후보 위치
    d2b = np.abs(np.diff(Lb, n=2, axis=0))
    d2c = np.abs(np.diff(Lc, n=2, axis=0))
    mb = d2b.max(axis=0)
    mc = d2c.max(axis=0)
    out['gearZone']['accelPeakCandidateLargerBy16'] = int(((mc - mb) > 16)[dil].sum())
    out['gearZone']['accelPeakBaselineLargerBy16'] = int(((mb - mc) > 16)[dil].sum())
    # 대표 프레임 패널(10, 30, 55): 기준선 | 후보 | diff
    for t in (10, 30, 55):
        a = load(f'{SEQ}/baseline/{fb[t - 1]}')
        b = load(f'{SEQ}/ab/{fc[t - 1]}')
        crop_zoom(a, b, 240, 240, 120, f'seq-practice-throw-t{t:02d}-full.png', scale=2)
    return out


def analyze_spin_seq():
    res = {}
    for scene in ('r12out', 'r12ret', 'r9', 'cluster3'):
        fb = [f'{scene}-f{i:03d}.png' for i in range(1, 71)]
        Lb = np.stack([lum(load(f'{SPIN}/baseline/{f}')) for f in fb])
        Lc = np.stack([lum(load(f'{SPIN}/ab/{f}')) for f in fb])
        union = (np.abs(Lb - Lc) > 8).any(axis=0)
        pad = np.pad(union, 2)
        dil = np.zeros_like(union)
        for dy in range(5):
            for dx in range(5):
                dil |= pad[dy:dy + H, dx:dx + W]
        row = {
            'gearZonePixels': int(dil.sum()),
            'gearZone': {'baseline': flicker_stats(Lb, dil), 'candidate': flicker_stats(Lc, dil)},
            'wholeFrame': {'baseline': flicker_stats(Lb), 'candidate': flicker_stats(Lc)},
        }
        d2b = np.abs(np.diff(Lb, n=2, axis=0)).max(axis=0)
        d2c = np.abs(np.diff(Lc, n=2, axis=0)).max(axis=0)
        row['gearZone']['accelPeakCandidateLargerBy16'] = int(((d2c - d2b) > 16)[dil].sum())
        row['gearZone']['accelPeakBaselineLargerBy16'] = int(((d2b - d2c) > 16)[dil].sum())
        if scene != 'cluster3':
            r0 = 12 if scene.startswith('r12') else 9
            # 1프레임(정지 기준선) 대비 프레임 간 형상(윤곽) 떨림
            edges_b, edges_c = [], []
            for t in range(70):
                edges_b.append(edge_profile(Lb[t], 240, 240, r0 - 4, 45, 90))
                edges_c.append(edge_profile(Lc[t], 240, 240, r0 - 4, 45, 90))
            EB = np.stack(edges_b)
            EC = np.stack(edges_c)
            def contour_metrics(E):
                de = np.abs(np.diff(E, axis=0))
                d2e = np.abs(np.diff(E, n=2, axis=0))
                peaks = [len(count_peaks(E[t])) for t in range(E.shape[0])]
                # 회전 각도 추정(프레임 간 각도 프로파일 위상 이동)
                shifts = []
                for t in range(0, E.shape[0] - 1):
                    k, _ = circular_shift(E[t], E[t + 1])
                    shifts.append(k)
                return {
                    'edgeMeanPerFrame': round(float(E.mean()), 2),
                    'edgeMeanStdAcrossFrames': round(float(E.mean(axis=1).std()), 3),
                    'contourStepMeanPx': round(float(de.mean()), 3),
                    'contourStepStdPx': round(float(de.std()), 3),
                    'contourAccelMeanPx': round(float(d2e.mean()), 3),
                    'contourAccelP99Px': round(float(np.percentile(d2e, 99)), 2),
                    'contourAccelMaxPx': round(float(d2e.max()), 2),
                    'phaseShiftSamplesPerFrameMean': round(float(np.mean(shifts)), 3),
                    'phaseShiftSamplesMinMax': [int(min(shifts)), int(max(shifts))],
                    'phaseShiftExpectedSamples': 14.32,
                }
            row['contour'] = {'baseline': contour_metrics(EB), 'candidate': contour_metrics(EC)}
            # 무게중심 떨림
            def centroid_series(Ls):
                yy, xx = np.mgrid[0:H, 0:W]
                m = np.hypot(xx - 240, yy - 240) <= r0 + 8
                cx, cy = [], []
                for t in range(Ls.shape[0]):
                    w = np.clip(Ls[t] - 30, 0, None) * m
                    cx.append(float((w * xx).sum() / w.sum()))
                    cy.append(float((w * yy).sum() / w.sum()))
                cx, cy = np.array(cx), np.array(cy)
                return {'centroidStdPx': round(float(math.hypot(cx.std(), cy.std())), 4), 'centroidRangePx': round(float(max(np.hypot(cx - 240, cy - 240))), 4)}
            row['centroid'] = {'baseline': centroid_series(Lb), 'candidate': centroid_series(Lc)}
            teeth_n = 8 if r0 == 12 else 7
            depth_n = 4 if r0 == 12 else 3
            tf = {'baseline': [], 'candidate': []}
            for t in (0, 9, 19, 29, 39, 49, 59, 69):
                _, tb = tooth_metrics(Lb[t], 240, 240, r0, depth_n, teeth_n)
                _, tc = tooth_metrics(Lc[t], 240, 240, r0, depth_n, teeth_n)
                tf['baseline'].append({'frame': t + 1, 'dominantFreq': tb['dominantFreq'], 'teethRank': tb['teethRank'], 'teethNeighborRatio': tb['teethNeighborRatio']})
                tf['candidate'].append({'frame': t + 1, 'dominantFreq': tc['dominantFreq'], 'teethRank': tc['teethRank'], 'teethNeighborRatio': tc['teethNeighborRatio']})
            row['toothFreqAcrossFrames'] = tf

            # 복귀 점선 링(복귀 기어만): 프레임별 링 밴드 p90 시계열 — 맥동 유지 확인
            if scene == 'r12ret':
                rb = np.array([float(np.percentile(ring_metrics(Lb[t], 240, 240, r0, r0 + 3.6, r0 + 6.4), 90)) for t in range(70)])
                rc = np.array([float(np.percentile(ring_metrics(Lc[t], 240, 240, r0, r0 + 3.6, r0 + 6.4), 90)) for t in range(70)])
                row['returningRingP90Series'] = {
                    'baseline': {'mean': round(float(rb.mean()), 1), 'min': round(float(rb.min()), 1), 'max': round(float(rb.max()), 1)},
                    'candidate': {'mean': round(float(rc.mean()), 1), 'min': round(float(rc.min()), 1), 'max': round(float(rc.max()), 1)},
                    'corr': round(float(np.corrcoef(rb, rc)[0, 1]), 4),
                }
            # 후보에서 새로 생긴 국소 밝기 반복: 가속 상위 픽셀 위치 기록
        # 패널: f001..f004 4프레임 확대 (장면별 중앙)
        if scene in ('r12out', 'r12ret', 'r9'):
            for t in (1, 2, 3, 4):
                crop_zoom(load(f'{SPIN}/baseline/{fb[t - 1]}'), load(f'{SPIN}/ab/{fb[t - 1]}'), 240, 240, 44, f'spin-{scene}-f{t:02d}.png', scale=4)
        res[scene] = row
    return res


def make_panels():
    meta_b = json.load(open(f'{ROOT}/baseline/result.json'))
    meta_c = json.load(open(f'{ROOT}/ab/result.json'))
    cb = {(c['scenario'], c['tick']): c for c in meta_b['captures']}
    cc = {(c['scenario'], c['tick']): c for c in meta_c['captures']}
    made = []

    def panel(scenario, tick, cx, cy, half, name, scale=4):
        a = load(cb[(scenario, tick)]['file'])
        b = load(cc[(scenario, tick)]['file'])
        made.append({'name': name, 'scenario': scenario, 'tick': tick, 'center': [round(cx, 1), round(cy, 1)], 'half': half, 'path': crop_zoom(a, b, cx, cy, half, name, scale=scale)})

    # 1) playtest-8 t180 — 16개 기어 밀집(복귀 12개) + 검격 예고선 주변 기어
    st = cb[('playtest-8', 180)]['state']
    th = st['thrown']
    # 검격 예고 띠(h 195.52) 위에 걸친 기어(313.7,188.1)
    g_slash = min(th, key=lambda g: abs(g[1] - 195.52) + abs(g[0] - 313.7))
    panel('playtest-8', 180, g_slash[0], g_slash[1], 55, 'playtest-8-t180-slashband-gear.png')
    # 복귀 기어 + 외출 기어 밀집 지점(복귀 기어 하나 중심)
    rets = [g for g in th if g[6]]
    g_ret = rets[0]
    panel('playtest-8', 180, g_ret[0], g_ret[1], 60, 'playtest-8-t180-returning-dense.png')
    # 2) hit-shake t84 — 최대 채널 차 픽셀 주변
    a = load(cb[('hit-shake', 84)]['file']); b = load(cc[('hit-shake', 84)]['file'])
    d = premult_max_diff(a, b)
    ym, xm = np.unravel_index(int(np.argmax(d)), d.shape)
    panel('hit-shake', 84, xm, ym, 55, 'hit-shake-t84-maxdiff.png')
    # 3) diff-impossible t90 — 플레이어 인접 기어(플레이어 포함 크롭)
    st = cb[('diff-impossible', 90)]['state']
    panel('diff-impossible', 90, st['px'], st['py'], 62, 'diff-impossible-t90-player-adjacent.png')
    # 4) diff-impossible t240 — 최대 차 픽셀 주변(37개 밀집)
    a = load(cb[('diff-impossible', 240)]['file']); b = load(cc[('diff-impossible', 240)]['file'])
    d = premult_max_diff(a, b)
    ym, xm = np.unravel_index(int(np.argmax(d)), d.shape)
    panel('diff-impossible', 240, xm, ym, 60, 'diff-impossible-t240-dense-maxdiff.png')
    # 5) practice-throw-enhanced t180 — 복귀 기어 밀집(4개)
    st = cb[('practice-throw-enhanced', 180)]['state']
    g = [g for g in st['thrown'] if g[6]][0]
    panel('practice-throw-enhanced', 180, g[0], g[1], 55, 'practice-throw-enhanced-t180-returning.png')
    # 7) 모바일 320/390 — 던지는 기어 장면
    for sc in ('mobile-320-throw', 'mobile-390-throw'):
        for t in (80, 120, 180):
            st = cb[(sc, t)]['state']
            th = st['thrown']
            if not th:
                continue
            g = max(th, key=lambda x: x[4] + (6 if x[6] else 0))
            panel(sc, t, g[0], g[1], 50, f'{sc}-t{t}-gear.png')
    # 8) view(화면 표시 스크린숏) 비교 — 모바일 320/390
    vb = {v['scenario'] + '@' + str(v['tickWanted']): v for v in meta_b['viewShots']}
    vc = {v['scenario'] + '@' + str(v['tickWanted']): v for v in meta_c['viewShots']}
    view_rows = []
    for k in sorted(set(vb) & set(vc)):
        va = load(vb[k]['file']); vc_ = load(vc[k]['file'])
        dd = premult_max_diff(va, vc_)
        view_rows.append({'key': k, 'base': vb[k]['file'], 'cand': vc[k]['file'], 'size': [va.shape[1], va.shape[0]], 'cssRect': vb[k]['rect'], 'dpr': vb[k]['dpr'], 'scaleCss': round(vb[k]['rect']['w'] / 480.0, 3), **diff_summary(dd)})
        if k.endswith('@120') or k.endswith('@180'):
            yy, xx = np.mgrid[0:va.shape[0], 0:va.shape[1]]
            # 뷰 스크린숏은 캔버스 CSS 영역만 크롭 → 캔버스 좌표 = (px - rect.x) * dpr
            st = cb[(vb[k]['scenario'], vb[k]['tickWanted'])]['state']
            th = st['thrown']
            if th:
                g = max(th, key=lambda x: x[4] + (6 if x[6] else 0))
                kx = va.shape[1] / 480.0
                ky = va.shape[0] / 480.0
                devx = g[0] * kx
                devy = g[1] * ky
                crop_zoom(va, vc_, devx, devy, 70, f'view-{vb[k]["scenario"]}-t{vb[k]["tickWanted"]}.png', scale=3)
                made.append({'name': f'view-{vb[k]["scenario"]}-t{vb[k]["tickWanted"]}.png', 'scenario': vb[k]['scenario'], 'tick': vb[k]['tickWanted'], 'centerDevicePx': [round(devx, 1), round(devy, 1)]})
    return {'panels': made, 'viewShots': view_rows}


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    out_path = f'{ROOT}/p0-analysis.json'
    doc = json.load(open(out_path)) if os.path.exists(out_path) else {}
    if which in ('all', 'stills'):
        doc['stills'] = analyze_stills()
        print('stills done')
    if which in ('all', 'diagonal'):
        doc['diagonal'] = analyze_diagonal()
        print('diagonal done')
    if which in ('all', 'seq'):
        doc['gameSeq'] = analyze_game_seq()
        print('gameSeq done')
    if which in ('all', 'spin'):
        doc['spinSeq'] = analyze_spin_seq()
        print('spinSeq done')
    if which in ('all', 'panels'):
        doc['panels'] = make_panels()
        print('panels done')
    doc['method'] = 'pixel analysis (numpy/PIL) — 자동 픽셀 계측이며 사람 시각·광과민 안전 보증이 아니다'
    doc['generatedAt'] = '2026-12-25 KST'
    def _np(o):
        if isinstance(o, np.integer):
            return int(o)
        if isinstance(o, np.floating):
            return float(o)
        if isinstance(o, np.bool_):
            return bool(o)
        raise TypeError(type(o))
    json.dump(doc, open(out_path, 'w'), ensure_ascii=False, indent=1, default=_np)
    print('written', out_path)


if __name__ == '__main__':
    main()
